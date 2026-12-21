/* A lightweight, arc-length sampled superellipse and damped physical book motion. */
window.DenBookMotion = ({state,reduced}) => {
  const scene=document.querySelector("#book-scene"), stage=document.querySelector("#book-stage");
  const pos=document.querySelector("#book-position"), wrap=(x,n)=>((x%n)+n)%n;
  let books=[], items=[], frame=0, last=0, phase=0, drag=null, blockUntil=0;
  let width=0,height=0, w=110,h=155, ring=[], pointer={x:0,y:0,inside:false}, hovered=null;
  const keys=["x","y","z","r","rx","t","s","o","open"];
  function circle(){
    const desktop=matchMedia("(min-width: 900px) and (min-height: 670px)").matches;
    const rx=Math.max(35,Math.min(width*.5-w*.65,desktop?680:460));
    const ry=desktop&&state.layout==="orbit"?Math.max(110,height*.47-h*.49):Math.max(25,height*.27-h*.24);
    let all=[], length=0;
    for(let i=0;i<=360;i++){
      const a=i/360*Math.PI*2, c=Math.cos(a),s=Math.sin(a);
      const x=rx*Math.sign(c)*Math.abs(c)**.58,y=ry*Math.sign(s)*Math.abs(s)**.58;
      if(i)length+=Math.hypot(x-all[i-1].x,y-all[i-1].y);
      all.push({x,y,length});
    }
    ring=Array.from({length:360},(_,i)=>{
      const aim=i/360*length;let j=all.findIndex(p=>p.length>=aim);if(j<1)return all[0];
      const a=all[j-1],b=all[j],k=(aim-a.length)/(b.length-a.length||1);return{x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k};
    });
  }
  function goal(i){
    const n=books.length, d=wrap(i-state.angle+n/2,n)-n/2, book=books[i];
    const target={x:0,y:0,z:0,r:0,rx:0,t:0,s:1,o:1,open:0};
    if(state.layout==="orbit"){
      const p=ring[Math.floor(wrap((i-state.angle+phase)/n+.25,1)*ring.length)]||{x:0,y:0};
      const norm=p.y/(Math.max(1,height*.4));
      Object.assign(target,{x:p.x,y:p.y-12,z:norm*35,r:-p.x/width*26,t:p.x/width*11,s:.91+Math.max(-.12,Math.min(.1,norm*.1)),o:1});
    }else if(state.layout==="shelf"){
      const gap=Math.min(w*.83,(width-w*.9)/6.7),x=d*gap;
      const wave=pointer.inside&&!reduced.matches?Math.exp(-((x-pointer.x)**2)/(2*(w*1.05)**2))*76:0;
      Object.assign(target,{x,y:20-d*8-wave,z:wave*.6+20-Math.abs(d)*8,r:-13+d*2,t:-12,s:1,o:Math.abs(x)>width/2+w*.1?0:1});
    }else if(state.layout==="room"){
      Object.assign(target,{x:(i%5-2)*Math.min(w*1.35,(width-w-28)/4),y:i<5?-h/2-12:height/2-h/2-23,r:-5,z:8});
    }
    if((hovered===book||book.matches(":focus-visible"))&&state.layout!=="grid"){
      target.y-=12;target.z+=25;target.r-=7;target.open=.37;
      if(pointer.inside){target.rx=Math.max(-10,Math.min(10,(pointer.y-target.y)*-.10));}
    }
    if(drag?.active&&drag.book===book){
      target.x=drag.origin.x+drag.dx;target.y=drag.origin.y+drag.dy;target.z=120;target.r=drag.dx*.045;target.t=drag.dx*.052;target.s=1.05;target.open=.05;
    }
    return target;
  }
  function write(i,v){
    const b=books[i];if(!b)return;
    const props={"--bx":v.x+"px","--by":v.y+"px","--bz":v.z+"px","--br":v.r+"deg","--bRx":v.rx+"deg","--bt":v.t+"deg","--bs":v.s,"--bo":Math.max(0,Math.min(1,v.o)),"--book-open":Math.max(0,Math.min(.7,v.open)),"--zi":Math.round(v.z+180)};
    for(const k in props)b.style.setProperty(k,props[k]);
  }
  function active(){return state.page==="home"&&!document.hidden&&state.layout!=="grid"&&width>0;}
  function tick(now){
    frame=0;if(!active())return;
    const dt=Math.min(.034,(now-(last||now-16))/1000); last=now;
    if(!drag&&!reduced.matches&&state.layout==="orbit"&&!pointer.inside)phase=wrap(phase+dt*.045,books.length||1);
    for(let i=0;i<books.length;i++){
      const g=goal(i), item=items[i];
      if(reduced.matches){Object.assign(item.p,g);keys.forEach(k=>item.v[k]=0);}
      else for(let sub=0;sub<4;sub++)for(const k of keys){
        const step=dt/4;item.v[k]+=((g[k]-item.p[k])*115-item.v[k]*20)*step;item.p[k]+=item.v[k]*step;
      }
      write(i,item.p);
    }
    if(!reduced.matches)frame=requestAnimationFrame(tick);
  }
  function refresh(){
    const next=[...stage.querySelectorAll(".book")];
    width=scene.clientWidth;height=scene.clientHeight;if(!width||!height||!next.length)return;
    const changed=books[0]!==next[0]; books=next;w=books[0].offsetWidth||110;h=books[0].offsetHeight||155;circle();
    if(changed){hovered=null;items=books.map((_,i)=>({p:goal(i),v:Object.fromEntries(keys.map(k=>[k,0]))}));}
    const sel=wrap(Math.round(state.angle),books.length);
    books.forEach((b,i)=>{b.setAttribute("aria-current",String(i===sel));if(state.layout==="grid")b.style.setProperty("--book-open",0);});
    pos.textContent=String(sel+1).padStart(2,"0")+" / "+String(books.length).padStart(2,"0");
    if(!frame&&active()){last=0;frame=requestAnimationFrame(tick);}
  }
  scene.addEventListener("pointermove",e=>{
    const r=scene.getBoundingClientRect();pointer={x:e.clientX-r.left-width/2,y:e.clientY-r.top-height/2,inside:true};
    hovered=e.target.closest(".book");
    if(!drag||drag.id!==e.pointerId)return;
    drag.dx=e.clientX-drag.x;drag.dy=e.clientY-drag.y;
    if(!drag.active&&Math.hypot(drag.dx,drag.dy)>8&&(e.pointerType!=="touch"||Math.abs(drag.dx)>Math.abs(drag.dy))){
      drag.active=true;scene.classList.add("dragging");try{scene.setPointerCapture(e.pointerId)}catch{}
    }
    if(!drag.active)return;
    const now=performance.now(), dt=Math.max(8,now-drag.time);drag.vx=(e.clientX-drag.lastX)*1000/dt;drag.vy=(e.clientY-drag.lastY)*1000/dt;
    drag.time=now;drag.lastX=e.clientX;drag.lastY=e.clientY;
    if(!drag.book){state.angle=drag.angle-drag.dx/105;refresh();}
  },{passive:true});
  scene.addEventListener("pointerleave",()=>{pointer.inside=false;hovered=null});
  scene.addEventListener("pointerdown",e=>{
    if(!["orbit","shelf"].includes(state.layout)||e.button!==0||e.target.closest(".orbit-controls"))return;
    const book=e.target.closest(".book"), index=books.indexOf(book);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,lastX:e.clientX,lastY:e.clientY,time:performance.now(),vx:0,vy:0,book,index,origin:index>=0?{...items[index].p}:null,angle:state.angle,active:false};
  });
  function end(e){
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.active){blockUntil=performance.now()+350;if(drag.index>=0&&items[drag.index]&&!reduced.matches){
      items[drag.index].v.x=Math.max(-1200,Math.min(1200,drag.vx));items[drag.index].v.y=Math.max(-1200,Math.min(1200,drag.vy));
      }else if(!drag.book)state.angle=Math.round(state.angle);
    }
    drag=null;scene.classList.remove("dragging");refresh();
  }
  for(const event of ["pointerup","pointercancel","lostpointercapture"])scene.addEventListener(event,end);
  document.addEventListener("pointerup",end);
  window.addEventListener("den:scenechange",refresh);
  document.addEventListener("visibilitychange",refresh);
  reduced.addEventListener?.("change",refresh);
  return {refresh,rotate(delta){state.angle+=delta;refresh()},suppressed(){return performance.now()<blockUntil}};
};
