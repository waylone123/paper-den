/* Paper Den Aero Library: native WebGL geometry and a perspective camera.
   Guided stations, bounded first-person exploration, and DOM-accessible actions.
   No external assets, network calls, or game-engine dependency. */
(() => {
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const TAU=Math.PI*2, rad=Math.PI/180;
  const rgb=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
  const boxMesh=()=>{
    const out=[];
    for(const [n,u,v] of [
      [[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]],[[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[1,0,0],[0,0,-1]],[[0,-1,0],[1,0,0],[0,0,1]]
    ]) for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])out.push(...n.map((c,i)=>(c+u[i]*a+v[i]*b)*.5),...n);
    return out;
  };
  const sphereMesh=()=>{
    const out=[],point=(a,b)=>[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];
    for(let r=0;r<18;r++)for(let c=0;c<32;c++){
      const p=(r,c)=>point(r*Math.PI/18,c*TAU/32);
      for(const n of [p(r,c),p(r+1,c),p(r+1,c+1),p(r,c),p(r+1,c+1),p(r,c+1)])out.push(...n.map(x=>x*.5),...n);
    }return out;
  };
  const cylinderMesh=()=>{
    const out=[],p=(a,y)=>[Math.cos(a)*.5,y,Math.sin(a)*.5],add=(a,y,n)=>out.push(...p(a,y),...n);
    for(let i=0;i<48;i++){
      const a=i*TAU/48,b=(i+1)*TAU/48,n=a=>[Math.cos(a),0,Math.sin(a)];
      for(const [q,y] of [[a,-.5],[b,-.5],[b,.5],[a,-.5],[b,.5],[a,.5]])add(q,y,n(q));
      for(const y of [-.5,.5]){const n=[0,Math.sign(y),0];out.push(0,y,0,...n);add(a,y,n);add(b,y,n);}
    }return out;
  };
  const vertex=`attribute vec3 aPosition,aNormal;
uniform vec3 uCenter,uScale,uEye,uRight,uUp,uForward;
uniform float uYaw,uFocal,uAspect;
varying vec3 vWorld,vNormal,vLocal;
vec3 spin(vec3 p){float s=sin(uYaw),c=cos(uYaw);return vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);}
void main(){
 vLocal=aPosition; vWorld=spin(aPosition*uScale)+uCenter;vNormal=normalize(spin(aNormal/max(uScale,vec3(.002))));
 vec3 q=vWorld-uEye;float d=dot(q,uForward);
 gl_Position=vec4(dot(q,uRight)*uFocal/uAspect,dot(q,uUp)*uFocal,1.001*d-.12,d);
}`;
  const fragment=`precision mediump float;
varying vec3 vWorld,vNormal,vLocal;
uniform vec3 uEye,uColor;
uniform float uAlpha,uKind,uTime;
void main(){
 vec3 n=normalize(vNormal),v=normalize(uEye-vWorld),l=normalize(vec3(-.25,.9,-.7));
 float diffuse=max(0.,dot(n,l)),spec=pow(max(0.,dot(reflect(-l,n),v)),36.);
 float fresnel=pow(1.-abs(dot(n,v)),3.);
 vec3 color=uColor*(.74+.28*diffuse)+vec3(.06,.085,.10)+spec*.19;
 if(uKind>0.5&&uKind<1.5){
   color=mix(color,vec3(.68,.90,.98),.15*fresnel)+vec3(spec*.40);
 }
 if(uKind>1.5&&uKind<2.5){
   float stripe=pow(max(0.,sin(vWorld.x*2.2+vWorld.y*2.+vWorld.z*1.2)),16.);
   color=mix(uColor,vec3(.95,1.,1.),.40*fresnel+.12*stripe)+vec3(spec*.35);
 }
 if(uKind>2.5&&uKind<3.5){
   float w=sin(vWorld.x*2.8+sin(vWorld.z*2.2+uTime*.6)*1.3)+cos(vWorld.z*3.5+uTime*.42+sin(vWorld.x*2.));
   float caustic=pow(max(0.,1.-abs(w)),10.);
   color=mix(uColor,vec3(.73,.96,1.),.21+.35*caustic)+vec3(.10)*fresnel;
 }
 if(uKind>3.5&&uKind<4.5){
   float seam=min(abs(fract(vWorld.x*.50)-.5),abs(fract(vWorld.z*.50)-.5));
   float soft=pow(max(0.,cos(vWorld.x*.75+vWorld.z*.15)),12.)*.10;
   color=mix(vec3(.79,.90,.93),color,smoothstep(.005,.017,seam))+vec3(soft)+spec*.1;
 }
 if(uKind>4.5){color=mix(uColor,vec3(.96,.99,1.),.08);}
 float fog=smoothstep(13.,100.,length(vWorld-uEye));color=mix(color,vec3(.71,.88,.96),fog*.58);
 gl_FragColor=vec4(clamp(color,0.,1.),uAlpha);
}`;
  const stops={
    entrance:{p:[0,1.72,7.5],yaw:0,pitch:-.045,anchor:null},
    shelf:{p:[-3.65,1.65,-.70],yaw:-.12,pitch:.015,anchor:[-4.2,2.72,-4.75]},
    desk:{p:[3.3,1.7,.85],yaw:.20,pitch:-.17,anchor:[3.9,1.75,-2.15]},
    window:{p:[1.58,1.68,-5.22],yaw:0,pitch:.015,anchor:[0,2.9,-7.85]}
  };
  const hitRects=[[-6.7,-1.8,-5.6,-3.95],[1.65,5.8,-3.9,-1.8],[-1.65,1.65,-6.7,-5.7],[-.93,.93,-4.98,-3.22],[-6.7,-5.95,-8.4,-7.4],[5.95,6.7,-8.4,-7.4]];
  function blocked(x,z){return hitRects.some(([ax,bx,az,bz])=>x>ax-.25&&x<bx+.25&&z>az-.25&&z<bz+.25);}
  function cameraBasis(c){
    const sy=Math.sin(c.yaw),cy=Math.cos(c.yaw),sp=Math.sin(c.pitch),cp=Math.cos(c.pitch);
    return {right:[cy,0,sy],forward:[sy*cp,sp,-cy*cp],up:[-sy*sp,cp,cy*sp]};
  }
  function meshRenderer(canvas){
    const gl=canvas.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:"high-performance"});
    if(!gl)throw Error("WebGL unavailable");
    function shader(type,code){const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
    const program=gl.createProgram(),vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fragment);
    gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.deleteShader(vs);gl.deleteShader(fs);gl.useProgram(program);
    const loc={}; for(const name of ["uCenter","uScale","uEye","uRight","uUp","uForward","uYaw","uFocal","uAspect","uColor","uAlpha","uKind","uTime"])loc[name]=gl.getUniformLocation(program,name);
    const ap=gl.getAttribLocation(program,"aPosition"),an=gl.getAttribLocation(program,"aNormal");
    const meshes={};
    for(const [name,vertices] of Object.entries({box:boxMesh(),ball:sphereMesh(),cylinder:cylinderMesh()})){
      const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);meshes[name]={buf,count:vertices.length/6};
    }
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
    return {draw(objects,camera,time){
      let w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
      const dpr=Math.min(window.devicePixelRatio||1,1.45);
      const aw=Math.round(w*dpr),ah=Math.round(h*dpr);
      if(canvas.width!==aw||canvas.height!==ah){canvas.width=aw;canvas.height=ah;gl.viewport(0,0,aw,ah);}
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);
      const b=cameraBasis(camera),f=1/Math.tan(35*rad);
      gl.uniform3fv(loc.uEye,camera.p);gl.uniform3fv(loc.uRight,b.right);gl.uniform3fv(loc.uUp,b.up);gl.uniform3fv(loc.uForward,b.forward);gl.uniform1f(loc.uAspect,w/h);gl.uniform1f(loc.uFocal,f);gl.uniform1f(loc.uTime,time);
      let last=null;
      function draw(o){
        if(last!==o.mesh){last=o.mesh;gl.bindBuffer(gl.ARRAY_BUFFER,meshes[last].buf);gl.enableVertexAttribArray(ap);gl.vertexAttribPointer(ap,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(an);gl.vertexAttribPointer(an,3,gl.FLOAT,false,24,12);}
        gl.uniform3fv(loc.uCenter,o.p);gl.uniform3fv(loc.uScale,o.s);gl.uniform3fv(loc.uColor,o.c);gl.uniform1f(loc.uYaw,o.yaw);gl.uniform1f(loc.uAlpha,o.a);gl.uniform1f(loc.uKind,o.kind);gl.drawArrays(gl.TRIANGLES,0,meshes[last].count);
      }
      gl.disable(gl.BLEND);gl.depthMask(true);for(const o of objects)if(o.a===1)draw(o);
      const dist=o=>o.p.reduce((s,c,i)=>s+(c-camera.p[i])**2,0);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
      objects.filter(o=>o.a<1).sort((a,b)=>dist(b)-dist(a)).forEach(draw);
      gl.depthMask(true);gl.disable(gl.BLEND);
    }};
  }
  function makeScene(saved){
    const list=[],obj=(mesh,p,s,color,kind=0,a=1,yaw=0)=>list.push({mesh,p,s,c:rgb(color),kind,a,yaw});
    const box=(p,s,c,k=0,a=1,y=0)=>obj("box",p,s,c,k,a,y);
    const ball=(p,s,c,k=0,a=1)=>obj("ball",p,s,c,k,a);
    const cyl=(p,s,c,k=0,a=1)=>obj("cylinder",p,s,c,k,a);
    // Open landscape beyond the glass. Hills and clouds have actual spatial depth.
    box([0,-.75,-5],[130,.5,150],"#83b94c",0);
    [[-20,-3,-29,43,12,24],[19,-3,-33,46,15,26],[-2,-4,-43,40,13,28],[-31,-3,12,26,8,42],[28,-4,15,29,10,40]].forEach(([x,y,z,w,h,d],i)=>ball([x,y,z],[w,h,d],i%2?"#83b950":"#94c85b",0));
    for(const [x,y,z] of [[-20,15,-30],[5,17,-39],[25,12,-40],[-35,13,-5],[32,17,0],[0,20,-62],[25,17,32]]){
      for(const [dx,dy,ds] of [[-3,0,5],[0,.6,8],[4,0,6]])ball([x+dx,y+dy,z],[ds,2.5,3.2],"#f7fdff",5);
    }
    // Porcelain floor, very soft daylight patterns and blue recessed glass ceiling.
    box([0,-.14,0],[14.6,.28,18.6],"#e8f5f7",4);
    box([0,4.62,0],[14.5,.34,18.5],"#f4fafa",1);
    box([0,4.40,-1.4],[7.8,.12,11.1],"#68c4ea",3);
    for(const side of [-1,1]){
      box([side*4.1,4.33,-1.4],[.08,.05,11.5],"#d8fbff",5);
      box([side*6.9,.17,0],[.26,.35,18.5],"#eef8fa",1);
      box([side*6.9,4.19,0],[.35,.35,18.5],"#f2fbfc",1);
      box([side*7.0,2.20,0],[.075,3.96,17.5],"#a8e4f4",2,.12);
      for(const z of [-8.25,-4.1,0,4.1,8.25]){
        cyl([side*6.62,2.24,z],[.47,4.48,.47],"#f4fbfc",1);cyl([side*6.62,.12,z],[.62,.24,.62],"#c3e8f1",1);
      }
      for(const z of [-6.2,-2.7,1.8,5.4])box([side*5.65,4.40,z],[.40,.035,.85],"#f5fdff",5);
    }
    for(const z of [-8.9,8.9]){
      box([0,.16,z],[14.6,.32,.25],"#f0f9fa",1);box([0,4.22,z],[14.6,.31,.28],"#f0f9fa",1);
      box([0,2.21,z],[13.7,3.99,.07],"#b4edfb",2,.13);
      for(const x of [-4.55,0,4.55])box([x,2.21,z],[.11,4.10,.18],"#e0f5fa",1);
    }
    // A pale sage runway, polished cyan inlay and rounded seating.
    box([0,.018,.2],[2.65,.038,13.9],"#a9d274",0);
    for(const x of [-1.39,1.39])box([x,.021,.2],[.06,.042,13.9],"#a8d9e8",1);
    // Glass-front book wall: negative space is intentional; actual saved papers fill it.
    const sx=-4.2,sz=-4.85;
    box([sx,1.5,sz-.52],[4.55,3.0,.16],"#f2f8fa",1);
    for(const x of [sx-2.25,sx+2.25,sx])box([x,1.5,sz],[.16,3,1.15],"#f2f9fb",1);
    for(const y of [.12,.96,1.82,2.70,3.0]){
      box([sx,y,sz],[4.65,.105,1.17],"#a4e2f1",2,.64);
      box([sx,y+.012,sz+.59],[4.65,.065,.042],"#a8e4ef",1);
    }
    saved.forEach((p,i)=>{
      const x=sx-1.86+i*.57,y=1.27,z=sz+.04;
      const tint=i%2?"#b2d387":"#70b8d1";
      box([x,y,z],[.37,.57,.31],tint,1);box([x,y+.005,z+.164],[.30,.51,.018],"#f6fbf6",0);
      box([x,y+.17,z+.18],[.19,.029,.01],tint,0);box([x,y+.095,z+.18],[.23,.019,.01],"#a1c4cf",0);box([x,y+.047,z+.18],[.18,.017,.01],"#a1c4cf",0);
    });
    // Computer / writing desk. A clear slab, two white legs, notebook and an original monitor.
    const dx=3.9,dz=-2.9;
    box([dx,.77,dz],[4.0,.13,1.72],"#a1deef",2,.68);
    box([dx,.82,dz+0.82],[4,.067,.08],"#7ccde6",1);
    for(const x of [dx-1.7,dx+1.7])cyl([x,.39,dz],[.30,.78,.68],"#e6f5f8",1);
    box([dx+1.0,.89,dz-.34],[.93,.08,.55],"#d4ecf3",1);cyl([dx+1.0,1.11,dz-.38],[.23,.38,.23],"#e5f5f8",1);
    box([dx+1.0,1.66,dz-.42],[1.62,1.0,.13],"#f3fcfd",1);
    box([dx+1.0,1.66,dz-.345],[1.49,.87,.015],"#65bde5",3);
    box([dx-.65,.87,dz+.31],[.78,.06,.51],"#5fa9c1",1,1,-.08);
    box([dx-.65,.911,dz+.31],[.73,.033,.47],"#fafcf1",0,1,-.08);
    box([dx-.65,.93,dz+.31],[.014,.008,.46],"#9ec2d0",0,1,-.08);
    box([dx-.2,.92,dz+.34],[.045,.045,.38],"#8fc568",1,1,-.25);
    ball([dx,.47,dz+1.65],[1.12,.25,1.06],"#a7d66e",1);
    ball([dx,.92,dz+2.0],[1.03,.9,.22],"#b4dc80",1);
    cyl([dx,.24,dz+1.65],[.18,.48,.18],"#d7f0f7",1);cyl([dx,.06,dz+1.65],[.83,.12,.83],"#dcf0f4",1);
    // Quiet window seat and a round, glass water table.
    ball([0,.38,-6.55],[3.45,.62,1.54],"#dceef2",1);
    ball([0,.64,-6.5],[3.18,.29,1.40],"#87cae4",1);
    ball([0,.86,-7.00],[3.17,.83,.38],"#a0d9ea",1);
    cyl([0,.31,-4.1],[1.62,.62,1.62],"#d9f3f8",2,.36);
    cyl([0,.66,-4.1],[1.86,.13,1.86],"#76c9e6",2,.72);
    cyl([0,.727,-4.1],[1.63,.018,1.63],"#72c9e7",3);
    // Restrained planting: white pots with two-toned green sculpted foliage.
    for(const [x,z] of [[-6.05,-7.9],[6.05,-7.9],[6.0,6.7],[-6.0,6.7]]){
      cyl([x,.32,z],[.76,.64,.76],"#f3fcfd",1);
      cyl([x,1.05,z],[.10,1.48,.10],"#799c69",0);
      ball([x-.19,1.45,z],[.78,.82,.73],"#9bd16b",1);
      ball([x+.21,1.74,z+.12],[.67,.86,.67],"#77c05a",1);
      ball([x,2.05,z-.16],[.63,.76,.59],"#a9d67c",1);
    }
    return list;
  }
  window.createAeroRoom=(D)=>{
    const {en,esc,icon,reduced}=D;
    const root=document.querySelector("#library-room");
    let wing=null,canvas=null,renderer=null,objects=[],saved=[],pageCount=1,mode="room",station="entrance",panel=null,frame=0,last=0,drag=null,failed=false,sig="",running=false;
    let camera={p:[...stops.entrance.p],yaw:stops.entrance.yaw,pitch:stops.entrance.pitch},transition=null;
    const keys=new Set(),motionMode=()=>mode==="free";
    const labels={entrance:["Entrance","入口"],shelf:["Bookshelf","书架"],desk:["Writing desk","书桌"],window:["Window seat","窗边"]},icons={entrance:"home",shelf:"shelf",desk:"open",window:"spark"};
    const label=k=>en(...labels[k]);
    function markup(){
      root.innerHTML='<div class="aero-room" data-mode="'+mode+'"><canvas id="aero-canvas" tabindex="0" aria-label="'+en("Three-dimensional reading room","三维阅读室")+'"></canvas><div class="aero-hud"><div class="aero-label"><span class="orb"></span><div><strong>'+en("Aero Library","Aero 图书馆")+'</strong><small>'+en("Private reading space","私人阅读空间")+'</small></div></div><div class="aero-toolbar"><button data-aero-reset>'+icon("home")+' '+en("Reset view","重置视角")+'</button><button data-nav="home">'+icon("left")+' '+en("Leave","离开")+'</button></div></div><div class="aero-markers">'+Object.keys(stops).filter(k=>stops[k].anchor).map(k=>'<button class="aero-spot" data-station="'+k+'">'+icon(icons[k])+label(k)+'</button>').join("")+'</div><nav class="aero-nav" aria-label="'+en("Room destinations","空间位置")+'">'+Object.keys(stops).map(k=>'<button data-station="'+k+'" aria-pressed="'+String(k===station)+'">'+label(k)+'</button>').join("")+'</nav><div class="aero-panel" hidden></div><div class="aero-instructions"></div><div class="aero-movement" hidden aria-label="'+en("Walk controls","移动控制")+'">'+[["w","↑"],["a","←"],["s","↓"],["d","→"]].map(([k,t])=>'<button data-walk="'+k+'" aria-label="'+({w:en("Forward","前进"),a:en("Left","左移"),s:en("Backward","后退"),d:en("Right","右移")}[k])+'">'+t+'</button>').join("")+'</div></div>';
      wing=root.querySelector(".aero-room");canvas=root.querySelector("canvas");panel=root.querySelector(".aero-panel");
      try{renderer=meshRenderer(canvas);failed=false;}catch(e){renderer=null;failed=true;wing.insertAdjacentHTML("beforeend",'<div class="aero-fallback"><b>'+en("3D graphics are unavailable on this device.","此设备无法使用 3D 图形。")+'</b><button data-library-view="grid">'+en("Open paper list","打开论文列表")+'</button></div>');}
      canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();failed=true;stop();wing.insertAdjacentHTML("beforeend",'<div class="aero-fallback"><b>'+en("3D graphics were interrupted.","3D 图形已中断。")+'</b><button data-library-view="grid">'+en("Open paper list","打开论文列表")+'</button></div>');});
      canvas.addEventListener("pointerdown",e=>{if(!motionMode()||e.button!==0)return;canvas.focus({preventScroll:true});drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
      canvas.addEventListener("pointermove",e=>{if(!drag||e.pointerId!==drag.id||!motionMode())return;camera.yaw+=(e.clientX-drag.x)*.0045;camera.pitch=clamp(camera.pitch-(e.clientY-drag.y)*.0035,-1.04,1.04);drag.x=e.clientX;drag.y=e.clientY;});
      for(const ev of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(ev,()=>drag=null);
      root.querySelectorAll("[data-walk]").forEach(b=>{
        b.addEventListener("pointerdown",e=>{e.preventDefault();keys.add(b.dataset.walk);b.setPointerCapture(e.pointerId)});
        for(const ev of ["pointerup","pointercancel","lostpointercapture"])b.addEventListener(ev,()=>keys.delete(b.dataset.walk));
      });
    }
    function refreshHUD(){
      wing.dataset.mode=mode;
      wing.querySelector(".aero-movement").hidden=!motionMode();
      wing.querySelector(".aero-instructions").textContent=motionMode()?en("WASD or arrows · drag to look","WASD 或方向键移动 · 拖动视角"):en("Select a destination to move","点击位置移动镜头");
      wing.querySelectorAll(".aero-nav [data-station]").forEach(b=>b.setAttribute("aria-pressed",String(!motionMode()&&b.dataset.station===station)));
    }
    function updatePanel(){
      if(!panel)return;panel.hidden=station==="entrance"||motionMode();
      if(panel.hidden)return;
      const close='<button class="aero-panel-close" data-aero-close aria-label="'+en("Close","关闭")+'">×</button>';
      if(station==="shelf")panel.innerHTML=close+'<h2>'+en("Saved papers","收藏论文")+'</h2>'+(saved.length?saved.map(p=>'<button class="saved-aero-book" data-paper="'+esc(p.id)+'"><b>'+esc(p.title)+'</b><small>'+esc(p.author)+' · '+p.year+'</small></button>').join(""):'<p>'+en("Your shelf is empty. Save papers to see them here.","书架还空着。收藏论文后，它们就会出现在这里。")+'</p>')+'<div class="aero-actions"><button data-nav="research">'+en("Find papers","寻找论文")+'</button><button data-library-view="grid">'+en("Open list","打开列表")+'</button></div>';
      if(station==="desk")panel.innerHTML=close+'<h2>'+en("Research desk","研究书桌")+'</h2><p>'+pageCount+en(" notebook pages"," 页研究手账")+'</p><div class="aero-actions"><button data-nav="notebook">'+en("Open notebook","打开手账")+'</button><button data-nav="research">'+en("Search papers","搜索论文")+'</button></div>';
      if(station==="window")panel.innerHTML=close+'<h2>'+en("Window seat","窗边阅读位")+'</h2><p>'+en("Take a quiet moment, or continue reading.","休息一下，或继续阅读。")+'</p><div class="aero-actions"><button data-nav="notebook">'+en("Open notebook","打开手账")+'</button><button data-library-view="grid">'+en("Open saved papers","打开收藏论文")+'</button></div>';
    }
    function goto(k){
      if(!stops[k])return;station=k;keys.clear();drag=null;const to=stops[k];
      let dy=to.yaw-camera.yaw;dy=((dy+Math.PI)%TAU+TAU)%TAU-Math.PI;
      if(reduced.matches){camera={p:[...to.p],yaw:to.yaw,pitch:to.pitch};transition=null;}
      else transition={start:performance.now(),from:{p:[...camera.p],yaw:camera.yaw,pitch:camera.pitch},to:{p:[...to.p],yaw:camera.yaw+dy,pitch:to.pitch}};
      refreshHUD();updatePanel();
    }
    function project(p){
      const {right,up,forward}=cameraBasis(camera),q=p.map((n,i)=>n-camera.p[i]),dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
      const z=dot(q,forward),f=1/Math.tan(35*rad),w=canvas.clientWidth,h=canvas.clientHeight;
      if(z<.15||!w||!h)return null;
      const x=w/2+dot(q,right)*f*h/(2*z),y=h/2-dot(q,up)*f*h/(2*z);
      return x<45||x>w-45||y<60||y>h-72?null:[x,y];
    }
    function tick(now){
      frame=0;if(!running||D.state.page!=="library"||document.hidden||failed||root.hidden)return;
      const dt=Math.min(.05,(now-(last||now-16))/1000);last=now;
      if(transition){
        const t=clamp((now-transition.start)/1100,0,1),s=t*t*(3-2*t),a=transition.from,b=transition.to;
        camera={p:a.p.map((x,i)=>x+(b.p[i]-x)*s),yaw:a.yaw+(b.yaw-a.yaw)*s,pitch:a.pitch+(b.pitch-a.pitch)*s};
        if(t===1)transition=null;
      }else if(motionMode()&&keys.size){
        const fw=(keys.has("w")||keys.has("arrowup")?1:0)-(keys.has("s")||keys.has("arrowdown")?1:0);
        const side=(keys.has("d")||keys.has("arrowright")?1:0)-(keys.has("a")||keys.has("arrowleft")?1:0);
        const norm=Math.max(1,Math.hypot(fw,side)),speed=3.1*dt/norm;
        const dx=(Math.sin(camera.yaw)*fw+Math.cos(camera.yaw)*side)*speed,dz=(-Math.cos(camera.yaw)*fw+Math.sin(camera.yaw)*side)*speed;
        const nx=clamp(camera.p[0]+dx,-6.35,6.35),nz=clamp(camera.p[2]+dz,-8.1,8.1);
        if(!blocked(nx,camera.p[2]))camera.p[0]=nx;
        if(!blocked(camera.p[0],nz))camera.p[2]=nz;
      }
      renderer.draw(objects,camera,reduced.matches?0:now/1000);
      wing.querySelectorAll(".aero-spot").forEach(b=>{
        const p=project(stops[b.dataset.station].anchor);b.hidden=!p||(!motionMode()&&station===b.dataset.station);
        if(p){b.style.left=p[0]+"px";b.style.top=p[1]+"px";}
      });
      frame=requestAnimationFrame(tick);
    }
    function stop(){running=false;if(frame)cancelAnimationFrame(frame);frame=0;last=0;keys.clear();drag=null;}
    function start(){if(!failed&&renderer&&!document.hidden&&D.state.page==="library"&&!root.hidden&&!frame){running=true;last=0;frame=requestAnimationFrame(tick);}}
    function mount(view,newSaved,nPages){
      const oldMode=mode;mode=view;saved=newSaved;pageCount=nPages;
      const newsig=D.prefs.lang||"en";
      if(!wing||sig!==newsig){stop();sig=newsig;markup();}
      objects=makeScene(saved);
      if(mode!==oldMode){
        transition=null;keys.clear();if(mode==="room")goto("entrance");
      }
      refreshHUD();updatePanel();start();
    }
    root.addEventListener("click",e=>{
      const b=e.target.closest("button");if(!b)return;
      if(b.dataset.station){if(motionMode()){
        // A station in exploration mode moves the camera smoothly, then retains exploration.
        goto(b.dataset.station);panel.hidden=false;const old=mode;mode="room";updatePanel();mode=old;refreshHUD();
      }else goto(b.dataset.station);}
      if(b.hasAttribute("data-aero-close"))panel.hidden=true;
      if(b.hasAttribute("data-aero-reset")){goto("entrance");canvas.focus({preventScroll:true})}
    });
    window.addEventListener("keydown",e=>{
      if(!running||!motionMode()||document.querySelector("dialog[open]")||e.target.matches("input,textarea,select,[contenteditable]")||e.ctrlKey||e.altKey||e.metaKey)return;
      const k=e.key.toLowerCase();if(["w","a","s","d","arrowup","arrowleft","arrowdown","arrowright"].includes(k)){e.preventDefault();keys.add(k);transition=null;if(panel)panel.hidden=true;}
    });
    window.addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur",()=>{keys.clear();drag=null;});
    document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();else start();});
    return {mount,stop};
  };
})();
