(() => {
  "use strict";
  const PD=window.PD, esc=PD.esc, root=document.querySelector('#den-space');
  const $=s=>root.querySelector(s), list=document.querySelector('#den-list');
  const tr=(zh,en)=>PD.state.lang==='zh'?zh:en;
  const papers=()=>PD.state.library?.papers||[];
  const text=()=>({
    entrance:tr('大厅','Atrium'),shelf:tr('书架','Shelf'),notes:tr('笔记本','Notebook'),map:tr('关系图','Source map'),
    ai:tr('研究台','Research'),window:tr('窗边','Window'),desk:tr('书桌','Desk'),compare:tr('对读','Compare'),
    find:tr('找论文','Find papers'),list:tr('列表','List'),guided:tr('导览','Guided'),free:tr('漫游','Explore'),
    settings:tr('环境','Atmosphere'),exit:tr('离馆','Exit'),close:tr('关闭','Close'),read:tr('打开论文','Open paper')
  });
  const button=(action,label=text()[action],extra='')=>`<button type="button" data-action="${esc(action)}" ${extra}>${label}</button>`;
  const options=(a,v)=>a.map(([id,name])=>`<option value="${esc(id)}"${id===v?' selected':''}>${esc(name)}</option>`).join('');
  const pref=id=>{try{return localStorage.getItem('den.atrium.'+id)||'auto'}catch{return 'auto'}};
  const drafts=new Map(), pageSize=18;
  let mode='gallery', quality=pref('quality'), light=pref('light'), station='',page=0,activeId='',room,loading,lang,painting='',audio,failed=false;
  let timer=0,end=0,editingId='',request;
  root.innerHTML=`<canvas tabindex="0"></canvas><div class="sky-bar"></div><div class="hints"></div><nav class="rail"></nav>
    <aside hidden></aside><div class="pad" hidden></div><div class="clock" hidden></div><div class="wait" role="status"></div>`;
  const canvas=$('canvas'), panel=$('aside');
  const inside=()=>PD.state.view==='library'&&['guided','free'].includes(mode);
  // The new hall owns its camera and keyboard. Mount it only on first entry,
  // then keep its position and unsaved research drafts when switching views.
  let gallery, destination;
  function syncGallery(){
    const hall=gallery?.contentWindow?.paperDenHall;
    if(!hall)return;
    const active=PD.state.view==='library'&&mode==='gallery';
    hall.visible(active);
    if(!active)return;
    if(PD.state.library)hall.sync(PD.state.library);
    if(destination){
      const next=destination;
      destination=null;
      hall.open(next);
    }
  }
  function mountGallery(){
    if(gallery)return;
    gallery=document.createElement('iframe');
    gallery.id='den-gallery';
    gallery.title=tr('环廊图书馆与研究台','Paper Den · Library and research desk');
    gallery.src='/v7/';
    gallery.addEventListener('load',()=>{
      syncGallery();
      if(PD.state.view==='library' && mode==='gallery' && !PD.views.isSheetOpen())gallery.focus({preventScroll:true});
    });
    gallery.addEventListener('den-comparison',e=>{
      const c=e.detail;
      const current=PD.state.compare;
      if(current.a===c.paper_a && current.b===c.paper_b){
        Object.assign(current,{id:c.id,dimension:c.dimension,note:c.note});
      }
    });
    gallery.addEventListener('den-change',()=>PD.app.refreshLibrary());
    gallery.addEventListener('den-record',e=>PD.app.openPaper(e.detail,gallery));
    gallery.addEventListener('den-search',e=>PD.app.loadStoredSearch(e.detail));
    gallery.addEventListener('den-mode',e=>{
      if(['list','classic'].includes(e.detail))location.hash='#/library/'+e.detail;
    });
    root.append(gallery);
  }
  function showGallery(next){
    destination=next;
    PD.app.navigate('library');
  }
  function routeMode(){
    const view=location.hash.split('/')[2];
    let next='gallery';
    if(view==='list'||(view==='classic'&&failed))next='list';
    else if(view==='classic')next=mode==='free'?'free':'guided';
    if(next!==mode){
      room?.stop();silence();stopTimer();close();
      mode=next;
      room?.explore(mode==='free');
      window.scrollTo(0,0);
    }
    if(mode==='gallery')mountGallery();
    sync();
    if(mode==='gallery' && !PD.views.isSheetOpen() && document.activeElement!==gallery)gallery.focus({preventScroll:true});
  }
  function menus(){
    lang=PD.state.lang;
    const labels=text();
    canvas.setAttribute('aria-label',tr('三维图书馆，可用下方导览按钮前往各处','3D library. Use the navigation buttons to visit stations.'));
    $('.sky-bar').innerHTML=`<div class="signature"><i></i><strong>${tr('云上图书馆','Aero Library')}</strong><span></span></div>
      <div class="modes">${button('gallery',tr('环廊图书馆','3D library'))}${button('list')}${button('guided',tr('经典馆','Classic'))}${button('free')}${button('settings')}${button('exit','↗ '+labels.exit)}</div>`;
    $('.rail').innerHTML=['entrance','shelf','notes','map','ai','compare','window'].map(id=>button(id)).join('');
    $('.pad').innerHTML=['a','w','s','d'].map((k,i)=>`<button type="button" data-key="${k}" aria-label="${k}">${'←↑↓→'[i]}</button>`).join('');
    if(!failed)$('.wait').textContent=tr('正在打开天窗…','Opening the skylight…');
    sync();
  }
  function sync(){
    root.dataset.mode=mode;
    $('.wait').hidden=mode==='list' ? !failed : !!room;
    $('.signature strong').textContent=mode==='list'?tr('论文手账','Paper Den'):tr('云上图书馆','Aero Library');
    root.dataset.open=String(!panel.hidden);
    list.hidden=mode!=='list';
    $('.signature span').textContent=papers().length+' '+tr('篇收藏','saved');
    $('.pad').hidden=mode!=='free'||!panel.hidden;
    $('.hints').textContent=mode==='free'?tr('拖动环顾 · WASD 或方向键移动','Drag to look · WASD or arrows to walk'):
      tr('点书架、电脑或窗边座椅，也可以用下方导览','Click a shelf, screen or seat, or choose a stop below');
    for(const b of root.querySelectorAll('.modes button,.rail button')){
      b.setAttribute('aria-pressed',String([mode,station||'entrance'].includes(b.dataset.action)));
    }
  }
  function refresh(){
    if(!lang)return;
    syncGallery();
    if(mode==='gallery')return;
    if(activeId&&!papers().some(e=>e.paper_id===activeId))activeId='';
    page=Math.min(page,Math.max(0,Math.ceil(papers().length/pageSize)-1));
    const chunk=papers().slice(page*pageSize,(page+1)*pageSize);
    const signature=JSON.stringify(chunk.map(e=>[e.paper_id,e.paper.title,e.paper.year]));
    if(room&&signature!==painting){room.books(chunk);painting=signature}
    sync();
    if(station==='shelf'||station==='map'||(station==='notes'&&!editingId&&papers().length)||(station==='ai'&&!$('#ask')&&papers().length))show(station);
  }
  const loadScript=name=>new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src='/static/v4/'+name+'.js';s.onload=resolve;s.onerror=reject;document.head.append(s);
  });
  function fallback(e){
    console.warn('Paper Den • 3D unavailable',e);failed=true;
    if(inside())location.hash='#/library/list';
    $('.wait').textContent=tr('3D 暂时不可用，请开启硬件加速并刷新。收藏仍可使用。','3D unavailable. Enable hardware acceleration and reload. Your saved library is available below.');
    $('.wait').hidden=false;
  }
  async function boot(){
    if(!window.THREE)await loadScript('three.min');
    if(!window.DenGLTF)await loadScript('gltf');
    if(!window.buildAtrium)await loadScript('atrium');
    room=window.buildAtrium(window.THREE,canvas,visit,quality,light,PD.reducedMotion.matches);
    room.explore(mode==='free');if(station)room.travel(['notes','ai'].includes(station)?'desk':station);refresh();$('.wait').hidden=true;
    if(inside()&&!document.hidden)room.start();
  }
  function run(){
    if(!inside()||document.hidden){room?.stop();return}
    if(room){room.start()}
    else if(!loading)loading=boot().catch(fallback);
  }
  function close(){
    request?.abort();request=null;editingId='';
    station='';panel.hidden=true;panel.replaceChildren();room?.release();sync();
  }
  function switchMode(id){
    if(failed){PD.toast($('.wait').textContent);return}
    mode=id;close();window.scrollTo(0,0);
    room?.explore(id==='free');
    if(id==='guided')room?.travel('entrance');
    run();canvas.focus({preventScroll:true});
  }
  function visit(id,opener=canvas){
    if(id==='gallery')return showGallery();
    if(id==='list'){location.hash='#/library/list';return}
    if(mode==='list'&&id==='guided'){location.hash='#/library/classic';return}
    if(end)stopTimer();
    if(id.startsWith('paper:'))return read(papers()[page*pageSize+Number(id.split(':')[1])]?.paper_id,opener);
    if(['guided','free'].includes(id))return switchMode(id);
    if(['compare','find','exit'].includes(id))return PD.app.navigate(id==='exit'?'find':id);
    close();
    if(id==='close')return canvas.focus({preventScroll:true});
    if(id!=='settings')room?.travel(['notes','ai'].includes(id)?'desk':id);
    if(id!=='entrance')show(id);
  }
  function read(id,opener){
    room?.release();
    if(id)PD.app.openPaper(id,opener);
  }
  function entry(e){
    return `<button type="button" class="entry" data-read="${esc(e.paper_id)}"><b>${esc(e.paper.title)}</b><small>${esc([PD.formatAuthors(e.paper.authors,2),e.paper.year].filter(Boolean).join(' · '))}</small></button>`;
  }
  function shelf(a){
    const pages=Math.ceil(a.length/pageSize);
    return `<div class="row">${button('find')}${button('list',tr('管理与备份','Manage & back up'))}</div>
      ${pages>1?`<div class="row">${button('prev','←',!page?'disabled':'')}${page+1} / ${pages}${button('next','→',page+1>=pages?'disabled':'')}</div>`:''}`+
      a.slice(page*pageSize,(page+1)*pageSize).map(entry).join('');
  }
  function notebook(a){
    const i=Math.max(0,a.findIndex(e=>e.paper_id===activeId)), e=a[i];
    activeId=editingId=e.paper_id;
    const items=a.map(p=>[p.paper_id,p.paper.title]);
    return `<div class="row">${button('page-left','←',!i?'disabled':'')}<span>${i+1} / ${a.length}</span>${button('page-right','→',i+1===a.length?'disabled':'')}</div>
      <select id="note-paper" aria-label="${text().shelf}">${options(items,e.paper_id)}</select>${entry(e)}
      <textarea maxlength="4000" rows="8" id="writing" aria-label="${text().notes}" placeholder="${tr('写下想法，或插入下方的引用…','Take notes or add a citation below…')}">${esc(drafts.get(activeId)??e.note??'')}</textarea>
      <label>${tr('引用来源','Citation source')}<select id="source">${options(items,e.paper_id)}</select></label>
      <div class="row">${button('cite',tr('插入引用','Insert citation'))}${button('save',tr('保存笔记','Save note'),'class="primary"')}</div>
      <small id="saved" role="status">${drafts.has(activeId)?tr('未保存','Unsaved'):''}</small>`;
  }
  function links(a){
    const focus=a.find(p=>p.paper_id===activeId)||a[0];
    activeId=focus.paper_id;
    let connected='';
    for(const e of a){
      if(e===focus)continue;
      const reasons=(e.tags||[]).filter(tag=>focus.tags?.includes(tag));
      if(e.collection_id&&e.collection_id===focus.collection_id)reasons.push(PD.state.library.collections.find(c=>c.id===e.collection_id)?.name||tr('同组','Collection'));
      if((focus.note||'').includes(PD.citationText(e.paper))||(e.note||'').includes(PD.citationText(focus.paper)))reasons.push(tr('笔记引用','Note citation'));
      if(reasons.length)connected+=`<div class="edge"><small>${esc(reasons.join(' · '))}</small>${entry(e)}</div>`;
    }
    return `<select id="map-paper" aria-label="${text().shelf}">${options(a.map(e=>[e.paper_id,e.paper.title]),activeId)}</select>${entry(focus)}
      ${connected||`<p>${tr('在笔记里插入另一篇论文的引用并保存，或在列表里把论文放进同一个分组，就会出现连线。','Save a citation in a note or put papers in the same collection to see connections.')}</p>`}
      <div class="row">${button('notes')}${button('list')}</div>`;
  }
  function research(a){
    return `${button('find')}<h3>AI Research</h3>
      <p>${tr('选择 1 到 4 篇。发送时会把问题、所选标题和摘要交给指定服务，可能收费。密钥仅用于本次请求，笔记不会发送。','Choose 1–4 papers. Your question, selected titles and abstracts go to the provider on submit. Charges may apply. Key used once. Notes stay local.')}</p>
      <form id="ask" autocomplete="off">
      <div class="sources">${a.map(e=>`<label><input type="checkbox" name="paper" value="${esc(e.paper_id)}" ${e.paper_id===(activeId||a[0].paper_id)?'checked':''}> ${esc(e.paper.title)}</label>`).join('')}</div>
      <select name="provider" aria-label="Provider"><option value="openai">OpenAI</option><option value="gemini">Google Gemini</option></select>
      <input required name="model" aria-label="Model ID" placeholder="${tr('输入模型 ID','Enter model ID')}" pattern="[a-zA-Z0-9._\\-]{1,80}">
      <input required name="secret" type="password" autocomplete="off" aria-label="API key" placeholder="API key">
      <textarea name="question" required rows="3" maxlength="1400" aria-label="Question" placeholder="${tr('这些研究的结论有何不同？','How do the findings differ?')}"></textarea>
      <button type="submit" class="primary">${tr('发送给所选服务','Send to selected provider')}</button></form>
      <div id="answer" role="status"></div>`;
  }
  function settings(){
    return `<label>${tr('画质','Quality')}<select id="quality">${options([['auto',tr('自动','Auto')],['low',tr('低','Low')],['medium',tr('中','Medium')],['high',tr('高','High')],['ultra',tr('极高','Ultra')]],quality)}</select></label>
      <label>${tr('光线','Light')}<select id="light">${options([['auto',tr('跟随本地时间','Local time')],['day',tr('晴空','Daylight')],['sunset',tr('傍晚','Sunset')]],light)}</select></label>
      ${button('sound',audio?tr('关闭风声','Mute breeze'):tr('听风声','Play breeze'))}`;
  }
  function show(id){
    station=id;room?.release();
    const a=papers();
    let html='';
    if(['notes','map','shelf','ai'].includes(id)&&!a.length){
      html=`<p>${tr('书架还空着。先找一篇论文，点「收藏」，再回来打开它。','Find a paper, press Save, then return to see it on the shelf.')}</p>${button('find')}${button('list',tr('导入 JSON','Import JSON'))}`;
    }else if(id==='window'){
      html=`<p>${tr('把视线放远，让眼睛休息一下。','Look out over the hills and let your eyes rest.')}</p>${button('focus',end?tr('结束专注','End focus'):tr('专注 25 分钟','Focus for 25 minutes'))}${settings()}`;
    }else if(id==='desk')html=['notes','find','ai','compare'].map(x=>button(x)).join('');
    else html=({shelf,notes:notebook,ai:research,map:links,settings}[id])?.(a)||'';
    panel.innerHTML=`<header><h2>${text()[id]}</h2>${button('close','×',`aria-label="${text().close}"`)}</header>${html}`;
    panel.hidden=false;panel.scrollTop=0;sync();
  }
  function silence(){audio?.close();audio=null}
  function wind(){
    if(audio){silence();return}
    const ctx=audio=new AudioContext(),noise=ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    src.buffer=noise;src.loop=true;filter.frequency.value=460;gain.gain.value=.135;
    const wave=ctx.createOscillator(),swell=ctx.createGain();wave.frequency.value=.12;swell.gain.value=195;
    wave.connect(swell).connect(filter.frequency);wave.start();src.connect(filter).connect(gain).connect(ctx.destination);src.start();
  }
  function stopTimer(){
    end=0;clearInterval(timer);$('.clock').hidden=true;root.classList.remove('focus');
  }
  function focus(){
    if(end){stopTimer();close();return}
    close();end=Date.now()+1500000;root.classList.add('focus');
    const tick=()=>{
      const t=Math.ceil((end-Date.now())/1000);
      if(t<=0){stopTimer();PD.toast(tr('专注结束，休息一下吧。','Session complete. Take a break.'));return}
      $('.clock').hidden=false;
      $('.clock').innerHTML=button('unfocus',`${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}  ·  ${tr('结束专注','End focus')}`);
    };
    tick();timer=setInterval(tick,1000);
  }
  root.addEventListener('input',e=>{
    if(e.target.id==='writing'){drafts.set(editingId,e.target.value);$('#saved').textContent=tr('未保存','Unsaved')}
  });
  root.addEventListener('change',e=>{
    const {id,value,name}=e.target;
    if(name==='provider'){e.target.form.elements.secret.value='';e.target.form.elements.model.value=''}
    if(id==='note-paper'||id==='map-paper'){activeId=value;show(station)}
    if(id==='light'||id==='quality'){
      if(id==='light'){light=value;room?.lighting(value)}else{quality=value;room?.setQuality(value)}
      try{localStorage.setItem('den.atrium.'+id,value)}catch{}
    }
  });
  root.addEventListener('submit',async e=>{
    e.preventDefault();
    const form=e.target,fields=form.elements,result=$('#answer'),send=$('#ask button');
    const selected=Array.from(form.querySelectorAll('input:checked'),field=>field.value);
    if(!selected.length||selected.length>4){result.textContent=tr('请选择 1 到 4 篇','Choose 1–4 papers');return}
    const opts=PD.jsonRequest('POST',{provider:fields.provider.value,model:fields.model.value.trim(),paper_ids:selected,question:fields.question.value.trim()});
    opts.headers['X-Den-Key']=fields.secret.value.trim();fields.secret.value='';
    request=new AbortController();opts.signal=request.signal;send.disabled=true;
    result.textContent=tr('正在阅读摘要…','Reading abstracts…');
    try{
      const data=await PD.api('/studio/ask',opts);
      result.textContent=data.answer;
      selected.forEach((id,i)=>result.insertAdjacentHTML('beforeend',button('ref:'+id,`[${i+1}] ${esc(papers().find(x=>x.paper_id===id)?.paper.title||id)}`)));
    }catch(err){if(err.name!=='AbortError')result.textContent=err.message}
    finally{send.disabled=false}
  });
  root.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.read)return read(b.dataset.read,b);
    const id=b.dataset.action;if(!id)return;
    if(id.startsWith('ref:'))return read(id.slice(4),b);
    if(id==='sound'){
      try{wind();show(station)}catch{silence();PD.toast(tr('浏览器无法播放声音','Audio unavailable'))}
    }else if(id==='focus')focus();
    else if(id==='unfocus')stopTimer();
    else if(['prev','next'].includes(id)){page+=id==='prev'?-1:1;refresh()}
    else if(id.startsWith('page-')){
      const i=papers().findIndex(e=>e.paper_id===editingId);
      activeId=papers()[i+(id==='page-left'?-1:1)]?.paper_id;show('notes');
    }else if(id==='cite'){
      const area=$('#writing'),item=papers().find(e=>e.paper_id===$('#source').value);
      if(!item)return;
      const value='\n'+PD.citationText(item.paper)+'\n';
      if(area.value.length+value.length>4000)return PD.toast(tr('笔记长度上限为 4000 字','Notes are limited to 4000 characters'));
      area.setRangeText(value,area.selectionStart,area.selectionEnd,'end');area.dispatchEvent(new Event('input',{bubbles:true}));area.focus();
    }else if(id==='save'){
      const key=editingId,area=$('#writing'),value=area.value;
      if(!papers().some(e=>e.paper_id===key))return PD.toast(tr('收藏已移除','Paper no longer saved'));
      b.disabled=true;
      if(await PD.app.saveNote(key,value)){
        if(drafts.get(key)===value)drafts.delete(key);
        if(area.isConnected&&area.value===value)$('#saved').textContent=tr('已保存','Saved');
        PD.views.renderLibrary();
      }
      b.disabled=false;
    }else visit(id,b);
  });
  function move(e){
    const key=e.key.toLowerCase();
    if(!['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key))return;
    if(e.type==='keyup')return room?.key(key,false);
    if(mode!=='free'||!inside()||PD.views.isSheetOpen()||station||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,textarea,select,[contenteditable]'))return;
    e.preventDefault();room?.key(key,true);
  }
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&inside()&&!e.defaultPrevented&&!PD.views.isSheetOpen()){
      if(station)visit('close');else if(end)stopTimer();else if(mode==='free')switchMode('guided');
    }else move(e);
  });
  window.addEventListener('keyup',move);
  window.addEventListener('blur',()=>room?.release());
  $('.pad').addEventListener('pointerdown',e=>{
    if(!e.target.dataset.key)return;
    e.target.setPointerCapture(e.pointerId);room?.key(e.target.dataset.key,true);
  });
  $('.pad').addEventListener('lostpointercapture',e=>room?.key(e.target.dataset.key,false));
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback('Context lost')});
  document.addEventListener('visibilitychange',()=>{
    run();if(audio){if(document.hidden)audio.suspend();else audio.resume()}
  });
  PD.studio={
    refresh,showGallery,
    openShelf(){
      if(PD.state.view!=='library'||mode!=='gallery')return false;
      destination={shelf:true};
      syncGallery();
      return true;
    },
    leave(){destination=null;gallery?.contentWindow?.paperDenHall?.visible(false);room?.stop();silence();stopTimer();if(lang)close()},
    render(){
      if(PD.state.view!=='library')return;
      if(lang!==PD.state.lang){if(lang)close();menus()}
      routeMode();refresh();run();
    }
  };
})();

// A neutral centre and a refractive four-pixel rim. Unsupported engines keep CSS blur.
(() => {
  if(!window.ResizeObserver || !window.CSS || !CSS.supports('backdrop-filter','url("#lens")') ||
      !/Chrom(e|ium)\//.test(navigator.userAgent))return;
  const ns='http://www.w3.org/2000/svg';
  const defs=document.createElementNS(ns,'svg');
  defs.style.cssText='position:absolute;width:0;height:0;pointer-events:none';
  defs.setAttribute('aria-hidden','true');document.body.append(defs);
  const map=document.createElement('canvas'),ctx=map.getContext('2d');
  if(!ctx)return;
  let serial=0;
  const filters=new WeakMap();
  const obs=new ResizeObserver(entries=>{
    for(const {target:el} of entries){
      const w=el.offsetWidth,h=el.offsetHeight;
      if(w<12||h<12||w*h>80000)continue;
      map.width=w;map.height=h;
      const pixels=ctx.createImageData(w,h);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const dx=x+.5-w/2,dy=y+.5-h/2;
        const nx=Math.max(0,Math.abs(dx)-w/2+7),ny=Math.max(0,Math.abs(dy)-h/2+7);
        const r=Math.hypot(nx,ny),f=115*Math.max(0,Math.min(1,(r-2)/4))**2/(r||1);
        const k=4*(y*w+x);
        pixels.data[k]=128-Math.sign(dx)*nx*f;pixels.data[k+1]=128-Math.sign(dy)*ny*f;pixels.data[k+3]=255;
      }
      ctx.putImageData(pixels,0,0);
      let filter=filters.get(el);
      if(!filter){
        filter=document.createElementNS(ns,'filter');filter.id='den-optic-'+(++serial);
        filter.setAttribute('filterUnits','userSpaceOnUse');filter.setAttribute('color-interpolation-filters','sRGB');
        filters.set(el,filter);defs.append(filter);
      }
      for(const [a,b] of Object.entries({x:0,y:0,width:w,height:h}))filter.setAttribute(a,b);
      filter.innerHTML='<feImage href="'+map.toDataURL()+'" width="'+w+'" height="'+h+'" result="offset"/><feDisplacementMap in="SourceGraphic" in2="offset" xChannelSelector="R" yChannelSelector="G" scale="9"/>';
      el.style.setProperty('--lens','url("#'+filter.id+'") saturate(128%) blur(.7px)');
    }
  });
  document.querySelectorAll('.main-nav .nav-link,#hero-search,#myshelf-pill,#lang-toggle,#theme-toggle').forEach(el=>obs.observe(el));
})();
