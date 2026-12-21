/* Folio Room: local notebook, source-linked evidence, saved bookshelf and pointer. */
(() => {
  const D=window.DEN, {$:unused}=D, {state,prefs,esc,en,icon,papers,paperById,reduced}=D;
  const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
  let data={};const storage="paper-den-v31-folio-room";
  try{data=JSON.parse(localStorage.getItem(storage)||"{}")||{}}catch{}
  let pages=Array.isArray(data.pages)&&data.pages.length?data.pages:[{id:Date.now().toString(36),title:"",body:"",citations:[]}];
  let active=Math.max(0,Math.min(pages.length-1,Number(data.active)||0)), mode="journal", source=papers[0].id;
  let libraryView=data.libraryView==="grid"?"grid":"room", pointerMode=["adaptive","classic","native"].includes(data.pointerMode)?data.pointerMode:"adaptive", particles=!!data.particles;
  function persist(){try{localStorage.setItem(storage,JSON.stringify({pages,active,libraryView,pointerMode,particles}));}catch{}}
  const current=()=>pages[active];
  const citeText=(p,i)=>i===-1?p.summary[prefs.lang==="zh"?1:0]:p.evidence[i]?.[prefs.lang==="zh"?3:2]||"";
  const citeLabel=(p,i)=>i===-1?en("Summary","摘要"):p.evidence[i]?.[prefs.lang==="zh"?1:0]||"";
  function short(p){return p.id==="kestin"?en("AI Tutoring","AI 辅导"):en("AI & Learning","AI 与学习")}
  function renderLibrary(){
    $$("[data-library-view]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.libraryView===libraryView)));
    const room=$("#library-room"), list=$("#library-list"); room.hidden=libraryView!=="room";list.hidden=libraryView!=="grid";
    if(libraryView!=="room")return;
    const saved=papers.filter(p=>state.saved.has(p.id));
    room.innerHTML='<div class="reading-room"><div class="room-window" aria-hidden="true"><div></div></div><div class="room-shelves"><header><h2>'+en("My shelf","我的书架")+'</h2><span>'+saved.length+en(" papers"," 篇论文")+'</span></header><div class="wood-case"><div class="wood-shelf">'+(saved.length?saved.map(p=>'<button class="saved-book" data-paper="'+p.id+'" style="--bookcolor:'+p.color+'"><span>'+p.year+'</span><b>'+esc(short(p))+'</b><small>'+esc(p.author)+'</small><i style="font-style:normal">'+esc(p.source)+'</i></button>').join(""):'<div class="shelf-empty">'+en("Save a paper to place it here.","收藏论文后，它会出现在这里。")+'</div>')+'<button class="shelf-add" data-nav="research" aria-label="'+en("Find papers","寻找论文")+'">+<small>'+en("Find papers","寻找论文")+'</small></button></div><div class="wood-shelf lower-shelf"><button class="room-album" data-nav="home">'+icon("shelf")+'<b>'+en("Field collection","主题藏书")+'</b></button><span class="room-bookend" aria-hidden="true"></span></div></div></div><div class="room-desk"><div class="desk-light" aria-hidden="true"><i></i></div><button class="closed-journal" data-nav="notebook"><small> PAPER DEN </small><b>'+en("Research notebook","研究手账")+'</b><span>'+pages.length+en(" pages"," 页")+' · '+en("Open ↗","打开 ↗")+'</span></button><span class="desk-pencil" aria-hidden="true"></span></div></div>';
  }
  function citations(page){
    return page.citations.map((c,i)=>{
      const p=paperById(c.paper);if(!p)return "";
      return '<article class="journal-cite"><div><b>'+esc(citeLabel(p,c.index))+'</b><button data-remove-cite="'+i+'" aria-label="'+en("Remove citation","移除引用")+'">×</button></div><p>'+esc(citeText(p,c.index))+'</p><a href="'+p.url+'" target="_blank" rel="noopener noreferrer">'+esc(p.author)+' · '+p.year+' ↗</a></article>';
    }).join("");
  }
  function journal(page){
    return '<div class="journal-spread" id="journal-spread"><section class="journal-leaf left-leaf"><span class="leaf-date">'+en("Research notes","研究笔记")+'</span><input class="journal-title" id="journal-title" aria-label="'+en("Page title","笔记标题")+'" placeholder="'+en("Untitled thought","未命名的想法")+'" value="'+esc(page.title)+'"><textarea id="journal-body" aria-label="'+en("Your notes","你的笔记")+'" placeholder="'+en("What did you learn? What is still unclear?","你学到了什么？还有什么不明白？")+'">'+esc(page.body)+'</textarea><span class="leaf-number">'+String(active+1).padStart(2,"0")+'</span></section><section class="journal-leaf right-leaf" id="citation-target"><div class="leaf-date">'+en("Source notes","来源笔记")+'</div><h2>'+en("Evidence","研究证据")+'</h2><div class="journal-citations">'+(citations(page)||'<p class="citation-empty">'+en("Add evidence from a paper. Keep its original source with your notes.","从论文加入证据，并保留原始来源。")+'</p>')+'</div><button class="journal-link" data-notebook-mode="evidence">+ '+en("Collect evidence","收集证据")+'</button><span class="leaf-number">'+String(active+1).padStart(2,"0")+'</span></section></div>';
  }
  function evidence(){
    const p=paperById(source)||papers[0];
    return '<aside class="evidence-tray paper"><h2>'+en("Reading desk","论文阅读台")+'</h2><select id="evidence-paper" aria-label="'+en("Source paper","来源论文")+'">'+papers.map(x=>'<option value="'+x.id+'" '+(p===x?"selected":"")+'>'+esc(short(x))+' · '+x.year+'</option>').join("")+'</select><h3>'+esc(p.title)+'</h3><a href="'+p.url+'" target="_blank" rel="noopener noreferrer">'+en("Original paper","原始论文")+' ↗</a><p class="micro">'+en("Drag evidence onto the notebook, or click to add it.","将证据拖到手账，或点击添加。")+'</p><div class="evidence-pieces">'+[-1,...p.evidence.map((_,i)=>i)].map(i=>'<button draggable="true" data-cite-paper="'+p.id+'" data-cite-index="'+i+'"><b>'+esc(citeLabel(p,i))+'</b><span>'+esc(citeText(p,i))+'</span><i aria-hidden="true">+</i></button>').join("")+'</div></aside>';
  }
  function map(){
    const linked=papers.filter(p=>pages.some(pg=>pg.citations.some(c=>c.paper===p.id)));
    if(!linked.length)return '<div class="paper empty"><h2>'+en("Connect your first idea.","连接你的第一个想法。")+'</h2><p>'+en("Add evidence to a notebook page to create a link to the original paper.","向手账加入证据，将笔记与原论文连接起来。")+'</p><button class="glass primary" data-notebook-mode="evidence">'+en("Collect evidence","收集证据")+'</button></div>';
    return '<div class="knowledge-map paper"><h2>'+en("Notes and their sources","笔记与来源")+'</h2><div class="map-grid">'+linked.map(p=>'<div class="map-branch"><button class="map-paper" data-paper="'+p.id+'" style="--bookcolor:'+p.color+'">'+icon("open")+'<b>'+esc(short(p))+'</b><small>'+p.year+'</small></button><div class="map-links">'+pages.map((pg,i)=>pg.citations.some(c=>c.paper===p.id)?'<button data-map-page="'+i+'">'+icon("open")+'<b>'+esc(pg.title||en("Notebook page ","手账第 ")+(i+1))+'</b><small>'+pg.citations.filter(c=>c.paper===p.id).length+en(" citations"," 条引用")+'</small></button>':"").join("")+'</div></div>').join("")+'</div></div>';
  }
  function renderNotebook(flip=false){
    $$("[data-notebook-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.notebookMode===mode)));
    const c=$("#notebook-content");
    if(mode==="map"){c.innerHTML=map();return;}
    c.innerHTML='<div class="journal-toolbar"><button class="glass round" data-turn="-1" '+(active===0?"disabled":"")+' aria-label="'+en("Previous page","上一页")+'">'+icon("left")+'</button><span>'+String(active+1).padStart(2,"0")+" / "+String(pages.length).padStart(2,"0")+'</span><button class="glass round" data-turn="1" '+(active===pages.length-1?"disabled":"")+' aria-label="'+en("Next page","下一页")+'">'+icon("right")+'</button><button class="glass" data-new-page>+ '+en("New page","新建一页")+'</button></div><div class="notebook-layout '+(mode==="evidence"?"with-evidence":"")+'">'+(mode==="evidence"?evidence():"")+journal(current())+'</div>';
    if(flip&&!reduced.matches)$("#journal-spread")?.animate([{opacity:.45,transform:"perspective(1300px) rotateY(-11deg)"},{opacity:1,transform:"none"}],{duration:430,easing:"cubic-bezier(.2,.8,.2,1)"});
    $$("[data-notebook-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.notebookMode===mode)));
  }
  function addCitation(id,index){
    const p=paperById(id);if(!p||!Number.isInteger(index)||index< -1||index>=p.evidence.length)return;
    if(current().citations.some(c=>c.paper===id&&c.index===index)){D.toast(en("Evidence already on this page","此页已有这条证据"));return;}
    current().citations.push({paper:id,index});persist();renderNotebook();D.toast(en("Evidence added with source","已加入证据及来源"));
  }
  function newPage(){
    pages.push({id:Date.now().toString(36),title:"",body:"",citations:[]});active=pages.length-1;persist();renderNotebook(true);$("#journal-title")?.focus({preventScroll:true});
  }
  function mini(){
    const b=$("#mini-volume");const v=D.volumes[Math.floor(Math.random()*D.volumes.length)];
    b.style.cssText=D.coverVars(v);b.innerHTML='<span>'+D.cover(v)+'</span>';
  }
  $("#mini-volume").addEventListener("click",()=>{mini();$("#book-next").click();});
  function sync(){
    document.documentElement.dataset.pointer=pointerMode;
    $$("[data-pointer]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.pointer===pointerMode)));
    $("#pointer-particles").checked=particles;
    if(state.page==="library")renderLibrary();if(state.page==="notebook")renderNotebook();
  }
  document.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;const d=b.dataset;
    if(d.libraryView){libraryView=d.libraryView;persist();renderLibrary();}
    if(d.notebookMode){mode=d.notebookMode;renderNotebook();}
    if(d.notebookAdd){source=d.notebookAdd;mode="evidence";D.closeDialog();D.showPage("notebook");}
    if(d.turn){active=Math.max(0,Math.min(pages.length-1,active+Number(d.turn)));persist();renderNotebook(true);}
    if(d.newPage!==undefined)newPage();
    if(d.citePaper)addCitation(d.citePaper,Number(d.citeIndex));
    if(d.removeCite!==undefined){current().citations.splice(Number(d.removeCite),1);persist();renderNotebook();}
    if(d.mapPage!==undefined){active=Number(d.mapPage);mode="journal";persist();renderNotebook(true);}
    if(d.pointer){pointerMode=d.pointer;persist();sync();}
  });
  document.addEventListener("input",e=>{
    if(e.target.id==="journal-title"){current().title=e.target.value;persist();}
    if(e.target.id==="journal-body"){current().body=e.target.value;persist();}
  });
  document.addEventListener("change",e=>{
    if(e.target.id==="pointer-particles"){particles=e.target.checked;persist();}
    if(e.target.id==="evidence-paper"){source=e.target.value;renderNotebook();}
  });
  document.addEventListener("dragstart",e=>{
    const b=e.target.closest("[data-cite-paper]");if(!b||!e.dataTransfer)return;
    e.dataTransfer.setData("application/x-paper-den",JSON.stringify({paper:b.dataset.citePaper,index:Number(b.dataset.citeIndex)}));e.dataTransfer.effectAllowed="copy";
  });
  document.addEventListener("dragover",e=>{if(e.target.closest("#citation-target")&&e.dataTransfer?.types.includes("application/x-paper-den")){e.preventDefault();e.dataTransfer.dropEffect="copy";}});
  document.addEventListener("drop",e=>{if(!e.target.closest("#citation-target"))return;const raw=e.dataTransfer?.getData("application/x-paper-den");if(!raw)return;e.preventDefault();try{const c=JSON.parse(raw);addCitation(c.paper,c.index)}catch{}});
  function flyBook(id,rect){
    if(!rect||reduced.matches||!rect.width)return;
    const b=document.createElement("div"), p=paperById(id);b.className="flying-book";b.style.background=p.color;b.textContent=short(p);document.body.append(b);
    const target=document.querySelector(".shelf-toggle")?.getBoundingClientRect();if(!target){b.remove();return;}
    b.style.left=rect.left+rect.width/2+"px";b.style.top=rect.top+"px";
    b.animate([{transform:"translate(-50%,-25%) rotate(-12deg) scale(.8)",opacity:1},{transform:"translate("+(target.left-rect.left-rect.width/2+target.width/2)+"px,"+(target.top-rect.top)+"px) rotate(14deg) scale(.12)",opacity:0}],{duration:660,easing:"cubic-bezier(.2,.6,.25,1)"}).finished.then(()=>b.remove(),()=>b.remove());
  }
  // Native pointer stays available in modals, for text entry, reduced motion and touch.
  const pointer=document.createElement("div");pointer.id="folio-pointer";pointer.setAttribute("aria-hidden","true");document.body.append(pointer);
  let lastParticle=0, lastX=0,lastY=0;
  document.addEventListener("pointermove",e=>{
    if(e.pointerType!=="mouse"||pointerMode==="native"||reduced.matches||$("#dialog").open||e.target.closest("input,textarea,select,[contenteditable=true]")){pointer.classList.remove("visible");return;}
    const target=e.target.closest("button,a"), book=e.target.closest(".book,.saved-book,.closed-journal"), drag=$(".book-scene.dragging");
    let type="dot",label="",x=e.clientX,y=e.clientY;
    if(pointerMode==="adaptive"){
      if(drag){type="action";label=en("DRAG","拖动");}
      else if(book){type="action";label=en("OPEN","打开");}
      else if(target){type="magnet";const r=target.getBoundingClientRect();if(r.width<160&&r.height<100){x=x*.88+(r.left+r.width/2)*.12;y=y*.88+(r.top+r.height/2)*.12;}}
      else if(e.target.closest(".journal-leaf")){type="action";label=en("NOTE","笔记");}
    }
    pointer.dataset.kind=type;pointer.textContent=label;pointer.style.transform="translate3d("+x+"px,"+y+"px,0)";pointer.classList.add("visible");
    if(particles&&Math.hypot(x-lastX,y-lastY)>25&&performance.now()-lastParticle>70&&document.querySelectorAll(".ink-particle").length<12){
      const p=document.createElement("i");p.className="ink-particle";p.style.left=x+"px";p.style.top=y+"px";document.body.append(p);p.addEventListener("animationend",()=>p.remove(),{once:true});lastParticle=performance.now();lastX=x;lastY=y;
    }
  },{passive:true});
  document.documentElement.addEventListener("pointerleave",()=>pointer.classList.remove("visible"));window.addEventListener("blur",()=>pointer.classList.remove("visible"));
  window.DEN_experience={renderLibrary,flyBook};window.addEventListener("den:scenechange",()=>{pointer.classList.remove("visible");sync();});mini();sync();
})();
