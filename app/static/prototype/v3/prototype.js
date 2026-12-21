/* Paper Den v3 — interactive design prototype. No live API calls. */
(() => {
  "use strict";
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const root = document.documentElement;
  const volumes = window.DEN_VOLUMES;
  const art = window.DEN_ART;
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const mediaDark = matchMedia("(prefers-color-scheme: dark)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const key = "paper-den-v3-design-prototype";
  let cached = {};
  try { cached = JSON.parse(localStorage.getItem(key) || "{}"); } catch { /* storage optional */ }
  const allowed = (v, options, fallback) => options.includes(v) ? v : fallback;
  const prefs = {
    lang: allowed(cached.lang, ["en","zh"], "en"),
    theme: allowed(cached.theme, ["auto","light","dark"], "light"),
    ambient: allowed(cached.ambient, ["auto","morning","golden","night"], "auto"),
    interface: allowed(cached.interface, ["glass","classic"], "glass"),
    quality: allowed(cached.quality, ["auto","low","medium","high","ultra"], "auto")
  };
  const state = {
    page:"home", layout:"orbit", angle:0, mode:"find", query:"",
    followup:"", activeQuality:"low", saved:new Set(Array.isArray(cached.saved) ? cached.saved : []),
    notes: cached.notes && typeof cached.notes === "object" ? cached.notes : {}, compare:["kestin","lehmann"]
  };
  const en = (english, chinese) => prefs.lang === "zh" ? chinese : english;
  const name = v => v.title[prefs.lang];
  const navs = [
    ["home","home","Home","首页"],["research","search","Research","研究"],
    ["compare","compare","Compare","对比"],["library","shelf","Library","收藏"],["settings","settings","Settings","设置"]
  ];
  const papers = [
    {id:"kestin",color:"#3e6351",year:2025,kind:"Journal article",kindZH:"期刊论文",source:"Scientific Reports",author:"Greg Kestin et al.",
     title:"AI tutoring outperforms in-class active learning: an RCT introducing a novel research-based design in an authentic educational setting",
     url:"https://doi.org/10.1038/s41598-025-97652-6",
     summary:["A randomized study in undergraduate physics compared a carefully designed AI tutor with active learning in class. The tutor condition showed better learning outcomes and engagement in that setting.","一项本科物理随机对照研究比较了精心设计的 AI 导师与课堂主动学习；该研究场景中的 AI 导师组学习成果和投入度更好。"],
     evidence:[["Research object","研究对象","College students in a physics course.","本科物理课程学生。"],["Method","研究方法","Randomized controlled comparison of AI tutoring and classroom active learning.","AI 导师与课堂主动学习的随机对照比较。"],["Results","研究结果","Better learning outcomes in less time for the AI tutor condition in this experiment.","此实验中，AI 导师组在较短时间获得更好的学习结果。"],["Limitations","局限","A designed tutor in one particular educational setting; broader generalization needs additional evidence.","研究源于特定教学环境与导师设计，广泛推广仍需更多证据。"]]},
    {id:"lehmann",color:"#a06b40",year:2024,kind:"Preprint",kindZH:"预印本",source:"arXiv",author:"Matthias Lehmann et al.",
     title:"AI Meets the Classroom: When Does ChatGPT Harm Learning?",
     url:"https://arxiv.org/abs/2409.09047",
     summary:["Across programming learning studies, using an LLM to discuss and explain topics was helpful, while relying on it to complete exercises could impair learning.","在编程学习研究中，使用大语言模型讨论和解释主题有帮助；过度依赖它代做练习则可能损害学习。"],
     evidence:[["Research object","研究对象","Students learning programming.","学习编程的学生。"],["Method","研究方法","Course observations and follow-up experiments on how students use LLMs.","课程观察与后续实验，研究学生使用 LLM 的方式。"],["Results","研究结果","Explanation-seeking and answer-copying were associated with different learning outcomes.","寻求解释与直接依赖答案产生了不同的学习结果。"],["Limitations","局限","Preprint and programming-learning context; this is not evidence for all subjects.","预印本且聚焦编程学习，不能直接推广至所有学科。"]]}
  ];
  const paperById = id => papers.find(p => p.id === id);
  const saveState = () => {
    try { localStorage.setItem(key, JSON.stringify({...prefs, saved:[...state.saved], notes:state.notes})); } catch { /* file/iframe storage optional */ }
  };
  function dispatchScene(){ window.dispatchEvent(new CustomEvent("den:scenechange")); }
  function translate(){
    root.lang = prefs.lang;
    $$("[data-en][data-zh]").forEach(el => { el.textContent = prefs.lang === "zh" ? el.dataset.zh : el.dataset.en; });
    $("#home-query").placeholder = en("What are you curious about?","你对什么感到好奇？");
    $("#research-query").placeholder = en("Search the preview collection","搜索原型藏书");
    $("#language").textContent = en("中文","EN");
    renderNav();
    renderBooks();
    renderResults();
    renderComparison();
    renderLibrary();
    renderSettings();
    requestAnimationFrame(syncLens);
  }
  function renderNav(){
    const nav = navs.map(([id,glyph,eng,zh]) =>
      '<button type="button" data-nav="'+id+'" aria-current="'+(id===state.page?"page":"false")+'">'+icon(glyph)+'<span>'+en(eng,zh)+'</span></button>').join("");
    $("#dock").innerHTML = nav; $("#side-nav").innerHTML = nav;
    $("#shelf-count").textContent = state.saved.size;
  }
  function showPage(id, scroll=true){
    if (!navs.some(n=>n[0]===id)) id = "home";
    state.page=id; document.body.dataset.page=id;
    $$(".page").forEach(p=>p.hidden=p.id!==id);
    $("#sidebar").hidden=id==="home"; renderNav();
    if(id==="research") renderResults();
    if(id==="compare") renderComparison();
    if(id==="library") renderLibrary();
    if(id==="settings") renderSettings();
    if(id==="home") { requestAnimationFrame(()=>{ layoutBooks(); syncLens(); }); }
    if(scroll) window.scrollTo({top:0,behavior:"instant"});
    dispatchScene();
  }
  let toastTimer;
  function toast(msg){
    const el=$("#toast"); el.textContent=msg; el.hidden=false;
    clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.hidden=true,2700);
  }
  function coverVars(v){return "--cover:"+v.cover+";--spine:"+v.spine+";--cover-text:"+v.text+";--art-ink:"+v.ink+";--art-accent:"+v.accent}
  function cover(v){
    return '<span class="book-kicker">PAPER DEN · '+v.num+'</span><span class="book-title">'+esc(name(v))+'</span><span class="book-art"><svg viewBox="0 0 300 300" aria-hidden="true">'+art[v.id]+'</svg></span><span class="book-num"><span>FIELD NOTES</span><span>'+v.num+'</span></span>';
  }
  function renderBooks(){
    const stage=$("#book-stage");
    stage.innerHTML=volumes.map((v,i) =>
      '<button class="book" type="button" data-volume="'+i+'" aria-label="'+esc(name(v))+'" style="'+coverVars(v)+'"><span class="book-box"><span class="book-back"></span><span class="book-spine"></span><span class="book-pages"></span><span class="book-cover">'+cover(v)+'</span></span></button>').join("");
    layoutBooks();
  }
  const wrap = (v,n) => ((v%n)+n)%n;
  function layoutBooks(){
    const scene=$("#book-scene");
    if(!scene.clientWidth) return;
    const books=$$("#book-stage .book");
    const n=books.length, width=scene.clientWidth, height=scene.clientHeight;
    const selected=wrap(Math.round(state.angle),n);
    const w=books[0]?.offsetWidth || 140, h=books[0]?.offsetHeight || 190;
    books.forEach((book,i)=>{
      let x=0,y=0,z=0,r=0,t=0,s=1,opacity=1,zi=i+1;
      const d=wrap(i-state.angle+n/2,n)-n/2;
      const a=d*2*Math.PI/n;
      if(state.layout==="orbit"){
        const front=Math.cos(a);
        const rx=Math.max(58,Math.min(width/2-w*.60,440));
        x=Math.sin(a)*rx; y=-35+front*20;
        z=front*80; r=-Math.sin(a)*25; t=Math.sin(a)*8;
        s=.72+(front+1)*.15; opacity=.77+(front+1)*.115; zi=Math.round(80+(front+1)*35);
      } else if(state.layout==="shelf"){
        const gap=Math.min(w*.90,(width-w*.94)/6);
        x=d*gap; y=-29-Math.max(0,1-Math.abs(d))*13;
        z=Math.max(-95,65-Math.abs(d)*24); r=d*9; t=0; s=Math.max(.71,1-Math.abs(d)*.048); zi=100-Math.round(Math.abs(d)*10);
        opacity=Math.abs(x)>width/2+w*.2?0:1;
      }else if(state.layout==="room"){
        const col=i%5,row=Math.floor(i/5);
        x=(col-2)*Math.min(w*1.35,(width-w-28)/4);y=row===0?-h/2-12:height/2-h/2-23;
        z=8;r=-5;t=0;s=1;zi=row*5+col+1;
      }
      for(const [prop,val] of Object.entries({"--bx":x+"px","--by":y+"px","--bz":z+"px","--br":r+"deg","--bt":t+"deg","--bs":s,"--bo":opacity,"--zi":zi}))book.style.setProperty(prop,val);
      book.setAttribute("aria-current",String(i===selected));
    });
    $("#book-position").textContent=String(selected+1).padStart(2,"0")+" / "+String(n).padStart(2,"0");
  }
  function syncLens(){
    const active=$("#layout-switch [aria-pressed=true]");
    if(!active||!active.offsetWidth)return;
    const lens=$("#travel-lens");lens.style.width=active.offsetWidth+"px";lens.style.transform="translateX("+active.offsetLeft+"px)";
  }
  function setLayout(value){
    if(!["orbit","shelf","grid","room"].includes(value))return;
    state.layout=value;$("#book-scene").dataset.layout=value;
    $$("[data-layout]").filter(el=>el.tagName==="BUTTON").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.layout===value)));
    requestAnimationFrame(()=>{layoutBooks();syncLens();dispatchScene()});
  }
  function rotate(delta){state.angle+=delta;layoutBooks()}
  let drag=null, suppressClick=false;
  const scene=$("#book-scene");
  scene.addEventListener("pointerdown",e=>{
    if(!["orbit","shelf"].includes(state.layout)||e.button!==0||e.target.closest(".orbit-controls"))return;
    suppressClick=false;drag={x:e.clientX,y:e.clientY,angle:state.angle,id:e.pointerId,active:false};
  });
  scene.addEventListener("pointermove",e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.active&&Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)){drag.active=true;scene.classList.add("dragging");try{scene.setPointerCapture(e.pointerId)}catch{}}
    if(drag.active){state.angle=drag.angle-dx/85;layoutBooks()}
  });
  function stopDrag(e){
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.active){suppressClick=true;state.angle=Math.round(state.angle);scene.classList.remove("dragging");layoutBooks();setTimeout(()=>suppressClick=false,100)}
    drag=null;
  }
  scene.addEventListener("pointerup",stopDrag);scene.addEventListener("pointercancel",stopDrag);scene.addEventListener("lostpointercapture",stopDrag);
  $("#book-prev").addEventListener("click",()=>rotate(-1));$("#book-next").addEventListener("click",()=>rotate(1));
  window.addEventListener("resize",()=>{layoutBooks();syncLens()});if(document.fonts)document.fonts.ready.then(()=>{layoutBooks();syncLens()});
  const dialog=$("#dialog");
  let opener=null;
  const closeBtn=()=>'<button class="glass round" data-close aria-label="'+en("Close","关闭")+'">'+icon("close")+'</button>';
  function openDialog(html){
    opener=document.activeElement;$("#dialog-inner").innerHTML=html;
    if(!dialog.open)dialog.showModal();
  }
  function closeDialog(){if(dialog.open)dialog.close()}
  dialog.addEventListener("close",()=>{if(opener?.isConnected)opener.focus({preventScroll:true})});
  dialog.addEventListener("click",e=>{if(e.target===dialog)closeDialog()});
  function openVolume(index){
    const v=volumes[index];if(!v)return;
    openDialog('<div class="dialog-body"><div class="dialog-head"><div><p class="eyebrow">'+en("FIELD VOLUME","主题藏书")+' '+v.num+'</p><h2>'+esc(name(v))+'</h2></div>'+closeBtn()+'</div><div class="book-focus"><div class="focus-cover" style="'+coverVars(v)+'">'+cover(v)+'</div><div><p>'+esc(v.desc[prefs.lang])+'</p><h3>'+en("Start with a question","从一个问题开始")+'</h3><div class="prompt-list">'+v.prompts[prefs.lang].map((q,j)=>'<button data-volume-prompt="'+index+','+j+'">'+esc(q)+' '+icon("arrow")+'</button>').join("")+'</div></div></div></div>');
  }
  function paperSummary(p){return p.summary[prefs.lang==="zh"?1:0]}
  function evidenceHTML(p){
    return p.evidence.map(e=>'<div><b>'+esc(en(e[0],e[1]))+'</b><p>'+esc(en(e[2],e[3]))+'</p></div>').join("")
  }
  function openPaper(id){
    const p=paperById(id);if(!p)return;
    openDialog('<div class="dialog-body"><div class="dialog-head"><div><p class="eyebrow">'+esc(p.source)+' · '+p.year+'</p><h2>'+esc(p.title)+'</h2></div>'+closeBtn()+'</div><p>'+esc(p.author)+' · '+esc(en(p.kind,p.kindZH))+'</p><h3>'+en("Quick read","论文速读")+'</h3><p>'+esc(paperSummary(p))+'</p><div class="detail-grid">'+evidenceHTML(p)+'</div><div class="paper-actions"><button class="glass primary" data-save="'+p.id+'" aria-pressed="'+state.saved.has(p.id)+'">'+icon(state.saved.has(p.id)?"check":"bookmark")+'<span>'+en(state.saved.has(p.id)?"Saved":"Save to shelf",state.saved.has(p.id)?"已收藏":"收藏")+'</span></button><button class="glass" data-compare="'+p.id+'">'+icon("compare")+en("Compare","对比")+'</button><a class="glass source-link" href="'+p.url+'" target="_blank" rel="noopener noreferrer">'+en("Original paper","原论文")+' '+icon("external")+'</a></div><p class="micro">'+en("Design preview · paraphrased from the linked paper abstract.","设计预览 · 摘要由链接论文改述。")+'</p></div>');
  }
  function openSpotlight(){
    openDialog('<div class="dialog-body"><div class="dialog-head"><h2>'+en("What are you curious about?","你对什么感到好奇？")+'</h2>'+closeBtn()+'</div><form id="spotlight-form" class="spotlight-form"><input id="spotlight-query" type="search" placeholder="'+en("Search the paper collection","搜索论文")+'" aria-label="'+en("Global search","全局搜索")+'"><button class="glass primary" type="submit">'+icon("search")+en("Find","搜索")+'</button></form><p class="eyebrow">'+en("Quick directions","快速方向")+'</p><div class="prompt-list">'+volumes.slice(0,4).map((v,i)=>'<button data-volume-prompt="'+i+',0">'+esc(name(v))+' '+icon("arrow")+'</button>').join("")+'</div></div>');
    $("#spotlight-query").focus();
  }
  const sample=()=>en("How does AI tutoring affect student learning?","AI 辅导如何影响学生学习？");
  function search(value, mode=state.mode){
    state.query=String(value??"").trim();state.mode=mode;state.followup="";
    closeDialog();$("#research-query").value=state.query;showPage("research");
  }
  function matching(){
    const q=state.query.toLowerCase().trim();
    if(!q||/(ai|tutor|learn|student|classroom|chatgpt|programming|llm|education|人工智能|学习|学生|教育|编程|辅导|课堂)/i.test(q))return papers;
    return papers.filter(p=>(p.title+" "+p.author+" "+p.source).toLowerCase().includes(q));
  }
  function card(p,withNote=false){
    return '<article class="paper paper-card"><div class="paper-mini" style="--pc:'+p.color+'">'+icon("open")+'</div><div class="paper-content"><div class="paper-topline"><span class="tag">'+esc(en(p.kind,p.kindZH))+'</span><span>'+esc(p.source)+' · '+p.year+' · '+esc(p.author)+'</span></div><button class="paper-title" data-paper="'+p.id+'">'+esc(p.title)+'</button><p>'+esc(paperSummary(p))+'</p><div class="paper-actions"><button class="glass" data-save="'+p.id+'" aria-pressed="'+state.saved.has(p.id)+'">'+icon(state.saved.has(p.id)?"check":"bookmark")+en(state.saved.has(p.id)?"Saved":"Save",state.saved.has(p.id)?"已收藏":"收藏")+'</button><button class="glass" data-compare="'+p.id+'">'+icon("compare")+en("Compare","对比")+'</button><a href="'+p.url+'" target="_blank" rel="noopener noreferrer">'+en("Source","来源")+' '+icon("external")+'</a></div>'+(withNote?'<label class="note-label">'+en("Your note","我的笔记")+'<textarea rows="2" data-note="'+p.id+'" placeholder="'+en("Add a note…","添加笔记…")+'">'+esc(state.notes[p.id]||"")+'</textarea></label>':'')+'</div></article>';
  }
  function renderResults(){
    const items=matching();$("#result-count").textContent=items.length+en(" results"," 篇结果");
    $$("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===state.mode)));
    $("#results").innerHTML=items.length?items.map(p=>card(p)).join(""):'<div class="paper empty"><h2>'+en("No matching preview papers.","原型没有匹配论文。")+'</h2><p>'+en("This preview includes two real papers about AI and learning. Live search remains in Paper Den v2.","原型包含两篇真实的 AI 学习论文。实时搜索仍在 Paper Den v2。")+'</p><button class="glass primary" data-demo-search>'+en("Try a sample question","尝试示例问题")+'</button></div>';
    renderAI(items);
  }
  function renderAI(items){
    const panel=$("#ai-panel");panel.hidden=state.mode!=="ai";
    if(panel.hidden)return;
    const summary=items.length?en("The two studies suggest that how AI is used matters: structured tutoring and explanations can support learning, while substituting AI for independent effort can undermine it. These examples do not establish a universal effect.","两份研究说明，AI 的使用方式很重要：结构化辅导与解释可以支持学习，而用 AI 取代独立思考可能损害学习。这些示例不能证明普遍效果。"):en("No supporting papers in the demo collection for this question. Try the sample to explore evidence.","示例资料未包含支持当前问题的论文。请尝试示例问题。");
    panel.innerHTML='<div class="panel-heading"><h2>'+icon("spark")+' '+en("Research synthesis","研究综合")+'</h2><span class="tag">'+en("Static demo","静态示例")+'</span></div><p>'+en("An example of the evidence-grounded AI workflow. No model or provider is connected.","展示基于证据的 AI 研究工作流。目前未连接任何 AI 模型。")+'</p><div class="evidence">'+esc(summary)+'</div>'+(items.length?'<div class="source-row">'+items.map((p,i)=>'<a href="'+p.url+'" target="_blank" rel="noopener noreferrer">['+(i+1)+'] '+esc(p.author)+' ('+p.year+') '+icon("external")+'</a>').join("")+'</div>':'')+'<form class="follow-up" id="followup-form"><input aria-label="'+en("Follow-up question","追问")+'" placeholder="'+en("Ask a follow-up question","继续追问")+'"><button class="glass primary" type="submit">'+en("Ask","追问")+'</button></form>'+(state.followup?'<p class="micro" role="status">'+en("Follow-up captured: ","已记录追问：")+esc(state.followup)+en(". Live AI responses will require your own configured provider.", "。正式版需要连接自选 AI 模型。")+'</p>':'')+'<button class="text-button" data-nav="settings">'+en("Configure your AI provider ↗","设置 AI 供应商 ↗")+'</button>';
  }
  function renderComparison(){
    $("#comparison").innerHTML=state.compare.map((id,i)=>{
      const p=paperById(id);
      return '<article class="paper compare-card"><p class="eyebrow">'+en("PAPER","论文")+' '+(i===0?"A":"B")+'</p><select aria-label="'+en("Choose paper","选择论文")+' '+(i+1)+'" data-compare-select="'+i+'">'+papers.map(x=>'<option value="'+x.id+'"'+(x.id===id?" selected":"")+'>'+esc(x.author)+' · '+x.year+'</option>').join("")+'</select>'+(p?'<div class="tag">'+esc(p.source)+'</div><h2>'+esc(p.title)+'</h2><dl>'+p.evidence.map(e=>'<dt>'+esc(en(e[0],e[1]))+'</dt><dd>'+esc(en(e[2],e[3]))+'</dd>').join("")+'</dl><div class="paper-actions" style="margin-top:18px"><button class="glass" data-paper="'+p.id+'">'+en("Open paper","查看论文")+'</button><a href="'+p.url+'" target="_blank" rel="noopener noreferrer">'+en("Original source","原始来源")+'</a></div>':'')+'</article>'
    }).join("");
  }
  function renderLibrary(){
    const saved=papers.filter(p=>state.saved.has(p.id));
    $("#shelf-count").textContent=saved.length;
    $("#library-list").innerHTML=saved.length?saved.map(p=>card(p,true)).join(""):'<div class="paper empty"><h2>'+en("Your shelf is waiting.","书架等待你的第一篇论文。")+'</h2><p>'+en("Save a paper from the research desk and keep your own reading notes.","从研究工作台收藏论文，并保存自己的阅读笔记。")+'</p><button class="glass primary" data-nav="research">'+en("Explore papers","探索论文")+' '+icon("arrow")+'</button></div>';
  }
  function toggleSave(id){
    if(!paperById(id))return;
    const added=!state.saved.has(id);
    if(added)state.saved.add(id);else state.saved.delete(id);
    saveState();renderResults();renderLibrary();renderNav();
    if(dialog.open){
      const b=dialog.querySelector("[data-save]");
      if(b&&b.dataset.save===id){b.setAttribute("aria-pressed",String(added));b.innerHTML=icon(added?"check":"bookmark")+"<span>"+en(added?"Saved":"Save to shelf",added?"已收藏":"收藏")+"</span>"}
    }
    toast(en(added?"Saved to your shelf":"Removed from your shelf",added?"已加入书架":"已移出书架"));
  }
  const qualityLabels=[["auto","Auto","自动","Adaptive","自适应"],["low","Low","低","CSS","CSS"],["medium","Medium","中","SVG lens","SVG 透镜"],["high","High","高","WebGL2","WebGL2"],["ultra","Ultra","超高","WebGL2 + dispersion","WebGL2 + 色散"]];
  function renderSettings(){
    [["interface",prefs.interface],["theme",prefs.theme],["ambient",prefs.ambient],["lang",prefs.lang]].forEach(([attr,val])=>{
      $$("button[data-"+attr+"]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset[attr]===val)));
    });
    $("#quality-options").innerHTML=qualityLabels.map(q=>'<button data-quality="'+q[0]+'" aria-pressed="'+(prefs.quality===q[0])+'"><b>'+en(q[1],q[2])+'</b><small>'+en(q[3],q[4])+'</small></button>').join("");
    updateQualityStatus();
  }
  function applyPrefs(){
    root.dataset.interface=prefs.interface;
    const hour=new Date().getHours();
    root.dataset.theme=prefs.theme==="auto"?(mediaDark.matches?"dark":"light"):prefs.theme;
    root.dataset.ambient=prefs.ambient==="auto"?(hour<6||hour>=19?"night":hour>=16?"golden":"morning"):prefs.ambient;
    $("#theme-toggle").innerHTML=icon(root.dataset.theme==="dark"?"sun":"moon");
    saveState();renderSettings();dispatchScene();
  }
  function updateQualityStatus(){
    const label=qualityLabels.find(q=>q[0]===state.activeQuality);
    const name=label?en(label[1],label[2]):state.activeQuality;
    $("#renderer-status").textContent=(prefs.interface==="classic"?en("Classic · Paper","经典 · 纸张"):en("Glass · ","玻璃 · ")+name);
    $("#quality-detail").textContent=prefs.interface==="classic"?en("Classic mode uses paper surfaces.","经典模式使用纸张界面。"):en("Active renderer: ","当前渲染：")+name+en(". High uses the live home artwork; SVG can bend composited background where supported.", "。高画质折射首页背景；支持时 SVG 可扭曲实际合成背景。");
  }
  mediaDark.addEventListener?.("change",applyPrefs);
  const providerURLs={openai:"https://api.openai.com/v1",gemini:"https://generativelanguage.googleapis.com/v1beta",ollama:"http://localhost:11434",compatible:""};
  $("#provider").addEventListener("change",()=>{$("#provider-url").value=providerURLs[$("#provider").value];$("#provider-model").value=""});$("#provider-url").value=providerURLs.openai;
  $("#connect-preview").addEventListener("click",()=>{$("#connect-status").textContent=en("Configuration preview saved for this screen only. No network request was made.","配置仅用于此画面的预览。没有发出任何网络请求。");toast(en("Configuration preview only","仅预览配置"))});

  document.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    const d=b.dataset;
    if(d.close!==undefined){closeDialog();return}
    if(d.volume!==undefined){if(!suppressClick)openVolume(Number(d.volume));return}
    if(d.volumePrompt!==undefined){const [i,j]=d.volumePrompt.split(",").map(Number);search(volumes[i].prompts[prefs.lang][j],"find");return}
    if(d.nav){closeDialog();showPage(d.nav);return}
    if(d.layout){setLayout(d.layout);return}
    if(d.mode){state.mode=d.mode;renderResults();return}
    if(d.paper){openPaper(d.paper);return}
    if(d.save){toggleSave(d.save);return}
    if(d.compare){state.compare=[d.compare,papers.find(p=>p.id!==d.compare).id];closeDialog();showPage("compare");return}
    if(d.demoSearch!==undefined){search(sample(),state.mode);return}
    if(d.interface){prefs.interface=d.interface;applyPrefs();return}
    if(d.theme){prefs.theme=d.theme;applyPrefs();return}
    if(d.ambient){prefs.ambient=d.ambient;applyPrefs();return}
    if(d.lang){prefs.lang=d.lang;saveState();translate();dispatchScene();return}
    if(d.quality){prefs.quality=d.quality;applyPrefs();return}
  });
  document.addEventListener("change",e=>{
    const s=e.target;
    if(s.matches("[data-compare-select]")){
      const i=Number(s.dataset.compareSelect),other=1-i;
      if(s.value===state.compare[other])state.compare[other]=state.compare[i];
      state.compare[i]=s.value;renderComparison();
    }
    if(s.matches("[data-note]")){state.notes[s.dataset.note]=s.value;saveState();toast(en("Note saved","笔记已保存"))}
  });
  document.addEventListener("submit",e=>{
    const form=e.target;
    if(form.id==="home-search"){e.preventDefault();search($("#home-query").value,"find")}
    if(form.id==="research-search"){e.preventDefault();search($("#research-query").value,state.mode)}
    if(form.id==="spotlight-form"){e.preventDefault();search($("#spotlight-query").value,"find")}
    if(form.id==="followup-form"){e.preventDefault();state.followup=form.querySelector("input").value.trim();renderAI(matching())}
  });
  $("#hero-ai").addEventListener("click",()=>search($("#home-query").value||sample(),"ai"));
  $("#sample-query").addEventListener("click",()=>search(sample(),"find"));
  $("#global-search").addEventListener("click",openSpotlight);
  $("#language").addEventListener("click",()=>{prefs.lang=prefs.lang==="en"?"zh":"en";saveState();translate();dispatchScene()});
  $("#theme-toggle").addEventListener("click",()=>{prefs.theme=root.dataset.theme==="dark"?"light":"dark";applyPrefs()});
  document.addEventListener("keydown",e=>{
    if(((e.key==="/"&&!e.target.matches("input,textarea,select,[contenteditable=true]"))||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"))&&!dialog.open){e.preventDefault();openSpotlight()}
    if(state.page==="home"&&!dialog.open&&!e.target.matches("input,textarea,select")&&["ArrowLeft","ArrowRight"].includes(e.key)&&["orbit","shelf"].includes(state.layout))rotate(e.key==="ArrowLeft"?-1:1);
  });
  let lit=null, px=0, py=0, frame=0;
  function highlight(){
    frame=0;if(!lit)return;
    const r=lit.getBoundingClientRect();if(!r.width||!r.height)return;
    lit.style.setProperty("--light-x",Math.max(0,Math.min(100,(px-r.left)/r.width*100))+"%");
    lit.style.setProperty("--light-y",Math.max(0,Math.min(100,(py-r.top)/r.height*100))+"%");
  }
  document.addEventListener("pointermove",e=>{
    if(reduced.matches||e.pointerType==="touch")return;
    const next=e.target.closest?.(".glass");
    if(next!==lit){lit?.style.removeProperty("--light-x");lit?.style.removeProperty("--light-y");lit=next}
    if(lit){px=e.clientX;py=e.clientY;if(!frame)frame=requestAnimationFrame(highlight)}
  },{passive:true});
  window.DEN={prefs,state,updateQualityStatus,dispatchScene,reduced};
  translate();applyPrefs();showPage("home",false);
})();
