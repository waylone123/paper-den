/* The Atrium. World units are metres. All assets are local. */
window.buildAtrium = function (T,canvas,onPick,quality,lightMode,reduce) {
  'use strict';
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(58,1,.045,180);
  camera.rotation.order='YXZ';
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const pi=Math.PI, tau=2*pi, V=(...xyz)=>new T.Vector3(...xyz), C=c=>new T.Color(c);
  let seed=847;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const materials=new Map(), targets=[], rotors=[];
  const group=(parent=scene,x=0,y=0,z=0)=>{const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g};
  function mat(color,rough=.36,metal=.04){
    if(typeof color!=='string')return color;
    const key=color+rough+'_'+metal;
    if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color,roughness:rough,metalness:metal}));
    return materials.get(key)
  }
  const pearl=mat('#f2fbff',.22,.18), chrome=mat('#9cc2d2',.18,.82), turquoise=mat('#138bb9',.24,.33);
  const glow=new T.MeshBasicMaterial({color:0xd5fbff,toneMapped:false});
  const clear=new T.MeshPhysicalMaterial({color:0xafedff,roughness:.105,metalness:0,transmission:.78,ior:1.43,thickness:.26,clearcoat:1,transparent:true,opacity:.82});
  const pane=new T.MeshPhysicalMaterial({color:0x7bd8f4,roughness:.13,metalness:.17,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide,clearcoat:1});
  const unit=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,32,20);
  function add(parent,geo,m,x,y,z){
    const o=new T.Mesh(geo,mat(m));o.position.set(x,y,z);parent.add(o);
    o.castShadow=!o.material.transparent&&!o.material.isMeshBasicMaterial;o.receiveShadow=true;
    return o
  }
  function box(p,x,y,z,w,h,d,m){const o=add(p,unit,m,x,y,z);o.scale.set(w,h,d);return o}
  function oval(p,x,y,z,w,h,d,m){const o=add(p,sphere,m,x,y,z);o.scale.set(w,h,d);return o}
  function cyl(p,x,y,z,r,h,m,r2=r){return add(p,new T.CylinderGeometry(r,r2,h,48),m,x,y,z)}
  function round(p,x,y,z,w,h,d,r,m,flat=false){
    const a=w/2,b=h/2,s=new T.Shape();r=Math.min(r,a*.98,b*.98);
    s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);
    s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);
    s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
    const bevel=Math.min(.035,d*.19,r*.25);
    const g=new T.ExtrudeGeometry(s,{depth:d,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,curveSegments:8});
    g.translate(0,0,-d/2);const o=add(p,g,m,x,y,z);if(flat)o.rotation.x=-pi/2;return o
  }
  function hit(o,id){o.userData.destination=id;targets.push(o);return o}
  function canvasMap(w,h,paint){
    const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
  }
  const basic=t=>new T.MeshBasicMaterial({map:t,toneMapped:false,transparent:true,depthWrite:false});
  function plane(p,x,y,z,w,h,m){let o=add(p,new T.PlaneGeometry(w,h),m,x,y,z);o.castShadow=false;return o}
  const shadowMap=canvasMap(128,128,(ctx,w,h)=>{
    const g=ctx.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#06425c66');g.addColorStop(.55,'#094c7025');g.addColorStop(1,'#0a456600');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  });
  const shadow=basic(shadowMap);
  function contact(p,x,y,z,w,d){plane(p,x,y,z,w,d,shadow).rotation.x=-pi/2}
  // Equirectangular high dynamic range light probe, generated once, with two broad softboxes.
  const data=new Float32Array(256*128*4);
  for(let j=0;j<128;j++)for(let i=0;i<256;i++){
    const t=j/128,u=i/256,k=(j*256+i)*4;
    const side=(Math.abs(u-.2)<.055||Math.abs(u-.68)<.08)&&t>.49&&t<.77?2.8:0;
    const sun=8*Math.exp(-((i-152)**2+(j-100)**2)/72);
    data.set([.35+t*.42+side+sun,.56+.31*t+side+sun,.69+.39*t+side+sun,1],k)
  }
  const env=new T.DataTexture(data,256,128,T.RGBAFormat,T.FloatType);
  env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true;scene.environment=env;
  const hemi=new T.HemisphereLight(0xe6f8ff,0xd5f3ff,1.13);scene.add(hemi);
  const sun=new T.DirectionalLight(0xfff5db,2.22);sun.castShadow=true;scene.add(sun);
  Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:.3,far:54});
  sun.shadow.bias=-.00024;sun.shadow.normalBias=.018;sun.shadow.mapSize.set(1536,1536);
  scene.fog=new T.FogExp2(0xc4ecff,.012);
  // The sky is a continuous procedural cloud field. No flat image planes on the horizon.
  const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{clock:{value:0},top:{value:C('#1b90e7')},horizon:{value:C('#e5fbff')}},
    vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 dir;uniform float clock;uniform vec3 top,horizon;
    float hash(vec2 p){return fract(sin(dot(p,vec2(129.1,319.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);}
    void main(){
      vec3 d=normalize(dir);float h=max(d.y,0.);
      vec3 a=mix(horizon,top,smoothstep(0.,.375,pow(h,.72)));
      vec2 p=d.xz/(h+.09)*1.45+vec2(clock*.009,0.);
      float f=.53*noise(p)+.27*noise(p*2.1)+.13*noise(p*4.6)+.07*noise(p*10.3);
      float cover=smoothstep(.50,.64,f)*smoothstep(.01,.12,h);
      a=mix(a,mix(vec3(.78,.9,1.),vec3(1.),smoothstep(.48,.72,f)),cover);
      a+=vec3(1.,.91,.7)*pow(max(0.,dot(d,normalize(vec3(-.58,.25,-1.)))),30.)*.48;
      gl_FragColor=vec4(a,1.);
      #include <colorspace_fragment>
    }`});
  const sky=add(scene,new T.SphereGeometry(125,42,24),skyMat,0,0,0);sky.castShadow=false;
  // Soft green ridges, scalloped silhouettes and three slowly turning turbines.
  const land=new T.PlaneGeometry(170,170,145,145);land.rotateX(-pi/2);
  const pos=land.attributes.position,colors=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),r=Math.hypot(x,z);
    const y=-1.4+Math.min(1,Math.max(0,(r-10)/13))*(2.7+1.75*Math.sin(x*.126+z*.11)+1.25*Math.cos(z*.24-x*.068)+.6*Math.cos(x*.22));
    pos.setY(i,y);const c=C('#56a742').lerp(C('#b8d950'),Math.min(1,.38+y*.091+random()*.09));colors.push(c.r,c.g,c.b)
  }
  land.setAttribute('color',new T.Float32BufferAttribute(colors,3));land.computeVertexNormals();
  const hills=add(scene,land,new T.MeshStandardMaterial({vertexColors:true,roughness:1}),0,0,0);hills.castShadow=false;
  for(const [x,z,h] of [[-10,-32,11],[5,-36,12],[18,-48,10],[-40,8,13],[35,15,11]]){
    cyl(scene,x,h/2-2,z,.105,h+4,pearl,.34);
    const hub=group(scene,x,h,z+.17);rotors.push(hub);hub.rotation.z=random()*pi;
    oval(hub,0,0,0,.35,.35,.46,pearl);
    for(let i=0;i<3;i++){const arm=group(hub);arm.rotation.z=tau*i/3;oval(arm,.07,2.36,0,.2,2.31,.086,pearl).rotation.z=-.065}
  }
  const floorMat=mat('#e3f3f5',.22,.2);
  round(scene,0,-.125,0,16.8,19,.23,1.35,floorMat,true);
  for(let i=-4;i<=4;i++){
    box(scene,i*2,.001,0,.009,.004,18.5,'#c7e0e8');
    box(scene,0,.001,i*2,16.2,.004,.009,'#c7e0e8')
  }
  // Two oval ceiling rings surround a moving pool of light.
  const water=new T.ShaderMaterial({uniforms:{clock:{value:0}},side:T.DoubleSide,
    vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 q;uniform float clock;void main(){vec2 p=q*16.;float t=clock*.46;
      for(int i=1;i<5;i++){float n=float(i);p+=vec2(.63*sin(p.y*n+t),.48*cos(p.x*n-t))/n;}
      float s=sin(p.x*2.1)+cos(p.y*2.7);float k=pow(1.-min(abs(s),1.),7.);
      gl_FragColor=vec4(mix(vec3(.04,.44,.84),vec3(.68,1.,1.),.23+.12*s+.43*k),1.);
      #include <colorspace_fragment>
    }`});
  round(scene,0,5.4,0,17.2,19.3,.45,1.15,pearl,true).castShadow=false;
  function ring(p,x,y,z,r,width,m,stretch=1){
    let o=add(p,new T.TorusGeometry(r,width,14,96),m,x,y,z);o.rotation.x=-pi/2;o.scale.y=stretch;return o
  }
  const well=add(scene,new T.CircleGeometry(3.52,96),water,0,5.04,-1.05);well.castShadow=false;well.rotation.x=pi/2;well.scale.y=1.43;
  ring(scene,0,5.04,-1.05,3.61,.14,pearl,1.43);ring(scene,0,4.99,-1.05,3.47,.044,glow,1.43);
  ring(scene,0,5.09,-1.05,3.99,.07,chrome,1.43);
  for(const side of [-1,1]){
    for(const z of [-8.65,-4.25,.1,4.45,8.8]){
      cyl(scene,side*7.72,2.58,z,.23,5.16,pearl,.32);
      cyl(scene,side*7.72,.22,z,.39,.42,chrome);
      cyl(scene,side*7.72,4.99,z,.5,.36,pearl,.25)
    }
    box(scene,side*7.9,2.6,0,.038,5.15,17.65,pane);
    box(scene,side*7.85,.14,0,.32,.28,18.1,pearl);
    for(let z=-7;z<9;z+=2.8)cyl(scene,side*5.8,5.13,z,.16,.07,glow);
    for(const x of [-6,-2,2,6])box(scene,x,2.60,side*9,3.98,5.2,.04,pane);
    for(const x of [-7.8,-4,4,7.8])box(scene,x,2.60,side*9,.13,5.2,.23,pearl);
    box(scene,0,.16,side*9,16,.32,.3,pearl);
    box(scene,0,4.97,side*9,16,.42,.38,pearl);
  }
  // The back wall is a row of light wells overlooking the landscape.
  for(const x of [-6.86,6.86]){
    cyl(scene,x,2.57,-7.78,.45,5.14,clear);cyl(scene,x,2.57,-7.78,.27,5.14,turquoise);
    for(const y of [.2,4.95])cyl(scene,x,y,-7.78,.56,.4,pearl);
  }
  function plant(x,z,size){
    const p=group(scene,x,0,z);p.scale.setScalar(size);
    contact(p,0,.012,0,1.95,1.7);cyl(p,0,.405,0,.45,.81,pearl,.33);ring(p,0,.81,0,.425,.035,pearl);
    cyl(p,0,.809,0,.405,.02,'#597f57');
    for(let i=0;i<14;i++){
      const stem=group(p,0,.81,0);stem.rotation.y=i*2.4;
      const h=.45+.68*random(),x=.1+random()*.35;
      const leaf=oval(stem,x,h*.75,0,.08,h,.19,i%2?'#6fae35':'#98c842');leaf.rotation.z=-x*1.48;leaf.rotation.x=random()*.36
    }
  }
  plant(-2.11,-6.8,1.04);plant(6.66,-4.98,1.12);plant(-6.7,5.53,1.3);plant(6.82,5.5,.89);
  // Custom reusable shaped shelf bays and fern-green accents.
  const cabinet=hit(group(scene,-4.47,0,-3.32),'shelf');cabinet.rotation.y=.37;
  contact(cabinet,0,.016,0,6.1,2.25);
  round(cabinet,0,1.91,-.48,4.32,3.79,.29,.42,pearl);
  round(cabinet,0,1.99,-.30,4.02,3.25,.08,.28,mat('#8acfdc',.32,.15));
  for(const x of [-2.01,2.01])round(cabinet,x,1.96,0,.24,3.67,1.08,.102,pearl);
  for(const y of [.29,1.12,1.95,2.78,3.61]){
    round(cabinet,0,y,0,4.21,1.05,.09,.22,clear,true);
    box(cabinet,0,y+.035,.531,3.92,.042,.035,glow)
  }
  round(cabinet,0,.15,0,4.26,1.07,.26,.21,pearl,true);
  const bookGroup=group(cabinet);
  // Decorative bindings fill unused rows without impersonating saved papers.
  const trim=[group(cabinet),group(cabinet),group(cabinet)];
  for(let row=0;row<3;row++){
    const holder=trim[row],y=2.02-row*.83,side=row%2===0?1:-1;
    for(let i=0;i<9;i++){
      const x=side*(.16+i*.19),h=.47+.19*random();
      box(holder,x,y+h/2,.10,.167,h,.405,['#f6f5e9','#79b9d0','#45a3bb','#9fce7d','#e2eff0'][i%5]);
      box(holder,x,y+h-.108,.307,.119,.024,.015,pearl);
    }
    for(let i=0;i<3;i++)box(holder,-side*.66,y+.05+i*.113,.1,.87-i*.054,.10,.42,i%2?pearl:turquoise);
    oval(holder,-side*1.47,y+.23,.1,.245,.245,.245,clear);
    oval(holder,-side*1.47,y+.23,.11,.133,.133,.133,row===1?turquoise:'#96cd53');
  }
  // White spines are the original ten field volumes in a permanent reference row.
  const palette=['#217fa6','#9ed4dd','#f4faf6','#87b755','#55bacc'];
  for(let i=0;i<10;i++){
    const h=.48+.15*random(),x=-1.66+.256*i;
    const o=box(cabinet,x,2.85+h/2,.16,.208,h,.43,palette[i%5]);
    o.rotation.z=i===9?-.115:0;
    box(cabinet,x,2.97,.382,.145,.022,.012,pearl);
    box(cabinet,x,2.91,.382,.145,.012,.012,pearl)
  }
  oval(cabinet,1.34,3.105,.05,.31,.26,.29,clear);oval(cabinet,1.2,3.05,.14,.19,.2,.18,'#aad644');

  // Soft contact shadows and curved furniture.
  const desk=hit(group(scene,4.22,0,-2.73),'desk');desk.rotation.y=-.40;
  contact(desk,0,.017,0,6.4,3.1);
  for(const x of [-1.56,1.56]){
    cyl(desk,x,.58,0,.26,1.16,pearl,.38);
    cyl(desk,x,.075,0,.5,.135,chrome);ring(desk,x,.20,0,.367,.018,glow)
  }
  round(desk,0,1.12,0,4.46,1.96,.146,.65,clear,true);
  round(desk,0,1.015,0,4.24,1.76,.085,.54,pearl,true);
  function monitor(x,z,angle,id){
    const m=group(desk,x,1.235,z);m.rotation.y=angle;
    round(m,0,.028,0,.75,.42,.05,.13,chrome,true);cyl(m,0,.23,0,.062,.46,chrome);
    round(m,0,.894,0,1.54,1.035,.11,.11,pearl);
    const tex=canvasMap(720,448,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#057dbd');g.addColorStop(.76,'#84dbf5');g.addColorStop(1,'#ddf7ff');c.fillStyle=g;c.fillRect(0,0,w,h);
      for(let j=0;j<6;j++){c.strokeStyle='#ffffff77';c.lineWidth=3;c.beginPath();c.ellipse(540,400,460+j*6,130+j*8,-.34,0,tau);c.stroke()}
      c.fillStyle='white';c.font='500 56px sans-serif';c.fillText(id==='ai'?'Paper Den':'A  ∕  B',48,188);
      c.fillRect(54,229,560,2);c.fillRect(54,260,315,2);
    });
    plane(m,0,.90,.067,1.38,.86,basic(tex));hit(m,id);
  }
  monitor(-.81,-.42,.17,'ai');monitor(.81,-.42,-.17,'compare');
  round(desk,.16,1.23,.34,1.29,.48,.038,.06,pearl,true);
  for(let j=0;j<4;j++)for(let i=0;i<13;i++)box(desk,-.39+i*.092,1.27,.18+j*.095,.078,.012,.079,'#bad1db');
  oval(desk,1.25,1.26,.35,.13,.067,.18,clear);
  const book=hit(group(desk,-1.24,1.26,.34),'notes');book.rotation.y=.11;
  for(let i of [-1,1]){const leaf=group(book,i*.246,0,0);leaf.rotation.z=i*.058;
    round(leaf,0,0,0,.48,.65,.055,.028,'#fbf8ee',true);for(let j=0;j<7;j++)box(leaf,0,.04,-.21+j*.069,.34,.005,.007,'#76afbc')}
  const seat=hit(group(scene,.05,0,-6.95),'window');
  contact(seat,0,.013,0,4.45,2.55);
  round(seat,0,.32,0,3.58,1.62,.51,.76,pearl,true);
  round(seat,0,.67,0,3.47,1.56,.19,.71,mat('#55b5da',.44),true);
  oval(seat,0,.98,-.54,1.67,.473,.34,pearl);
  oval(seat,-1,.97,-.34,.39,.32,.24,'#b0d949');
  oval(seat,.94,.94,-.32,.43,.27,.27,clear);
  // Centre island: refractive tide table and a tufted circular rug.
  const island=hit(group(scene,0,0,-1.1),'map');
  cyl(island,0,.017,0,2.28,.032,mat('#9ac852',.89));ring(island,0,.036,0,2.16,.013,'#e1edb8');
  contact(island,0,.045,0,3.84,3.22);
  cyl(island,0,.13,0,.77,.18,pearl,.98);cyl(island,0,.435,0,.61,.53,clear,.74);
  cyl(island,0,.76,0,1.13,.17,clear);ring(island,0,.779,0,1.127,.029,chrome);
  const ripple=add(island,new T.CircleGeometry(.92,72),water,0,.856,0);ripple.rotation.x=-pi/2;
  for(let i=0;i<4;i++){const x=(i-1.5)*.30;oval(island,x,.95+.055*(i%2),-.13+.08*i,.115,.115,.115,i===1?'#aedc4e':clear)}
  const chairPositions=[[-1.53,.02,.24,2.41],[1.49,.02,.31,-2.35],[4.03,0,-.94,-2.85],[-4.7,0,4.76,.55]];
  function installChairs(model){
    for(const [x,y,z,angle] of chairPositions){const chair=group(scene,x,y,z);chair.rotation.y=angle;
      contact(chair,0,.04,0,2,1.76);
      if(model){let inst=model.clone();chair.add(inst);inst.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true})}
      else{cyl(chair,0,.23,0,.09,.46,chrome);cyl(chair,0,.052,0,.44,.092,chrome);oval(chair,0,.51,0,.64,.18,.58,turquoise);oval(chair,0,.89,-.38,.65,.56,.23,pearl)}
    }
  }
  if(window.DenGLTF)new window.DenGLTF().load(window.DEN_CHAIR||'/static/v4/lagoon.glb',g=>installChairs(g.scene),undefined,()=>installChairs(null));else installChairs(null);
  // An airy archive behind the starting position rewards turning around.
  for(const side of [-1,1]){
    const rear=hit(group(scene,side*3.6,0,7.32),'list');rear.rotation.y=pi;
    round(rear,0,1.5,0,3.85,3,.37,.32,pearl);
    for(let i=0;i<4;i++){
      const y=.35+i*.64;
      round(rear,0,y,.37,3.66,.69,.065,.14,clear,true);
      for(let j=0;j<14;j++){const hh=.32+.2*random();box(rear,-1.55+.23*j,y+.055+hh/2,.37,.17,hh,.28,palette[(j+i)%5])}
    }
  }
  function books(entries){
    trim.forEach((row,i)=>row.visible=entries.length<=i*6);
    for(const child of [...bookGroup.children]){if(child.material?.map){child.material.map.dispose();child.material.dispose();child.geometry.dispose()}bookGroup.remove(child)}
    entries.slice(0,18).forEach((e,i)=>{
      const x=-1.58+(i%6)*.63,y=2.02-Math.floor(i/6)*.83;
      const cover=canvasMap(256,352,(c,w,h)=>{
        c.fillStyle=palette[(i+1)%5];c.fillRect(0,0,w,h);c.fillStyle=(i+1)%5===0?'white':'#113d51';c.font='600 23px sans-serif';
        let row='',line=0;
        for(const word of e.paper.title.split(/(?<=\s)|(?=[\u3400-\u9fff])/u)){
          if(c.measureText(row+word).width>218&&row){c.fillText(row,20,53+line++*29,218);row='';if(line===7)break}
          row+=word
        }
        c.fillText(row,20,53+line*29,218);c.fillRect(20,289,216,2);c.font='20px sans-serif';c.fillText(String(e.paper.year||'Paper Den'),20,328)
      });
      const o=box(bookGroup,x,y+.326,.142,.49,.652,.29,pearl);o.userData.destination='paper:'+i;
      plane(bookGroup,x,y+.326,.291,.488,.65,basic(cover)).userData.destination='paper:'+i;
    })
  }
  const motes=new T.BufferGeometry(),points=[];
  for(let i=0;i<170;i++)points.push(random()*14-7,.7+random()*3.9,random()*14-7);
  motes.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const dust=new T.Points(motes,new T.PointsMaterial({color:0xffffff,size:.018,transparent:true,opacity:.65,depthWrite:false}));scene.add(dust);
  let tier=2,auto=true;
  function lighting(mode){
    const hour=new Date().getHours();
    const warm=mode==='sunset'||(mode==='auto'&&(hour<7||hour>=17));
    skyMat.uniforms.top.value.set(warm?'#579bd9':'#117ee2');skyMat.uniforms.horizon.value.set(warm?'#ffe8cc':'#e4faff');
    sun.color.set(warm?'#ffd6ac':'#fff6df');sun.position.set(warm?-12:8,warm?7:14,-11);
    renderer.toneMappingExposure=warm?1.04:1.0;hemi.intensity=warm?.94:1.13
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    camera.aspect=w/h;camera.fov=camera.aspect<.88?76:58;camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,[.78,1,1.4,2][tier]));renderer.setSize(w,h,false);
  }
  function setQuality(q){
    // CPU core count alone is a poor proxy for GPU bandwidth on laptops.
    // Reserve the extra transmission pass for explicit High and Ultra.
    auto=q==='auto';tier=auto?(matchMedia('(pointer:coarse)').matches?0:1):Math.max(0,['low','medium','high','ultra'].indexOf(q));
    renderer.shadowMap.enabled=tier>=1;sun.castShadow=tier>=1;
    const size=[512,768,1536,2048][tier];sun.shadow.mapSize.set(size,size);
    if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
    clear.transmission=tier>=2?.78:0;clear.opacity=tier>=2?.88:.40;clear.needsUpdate=true;
    dust.visible=tier>0;resize()
  }
  lighting(lightMode);setQuality(quality);
  const destinations={
    entrance:[0,1.77,6.15,0,1.53,-3.25],
    shelf:[-2.83,1.82,.97,-4.47,1.72,-3.32],
    desk:[2.47,1.78,1.08,4.22,1.39,-2.73],
    window:[0,1.67,-5.58,-.52,2.28,-18],
    map:[0,2.06,2.36,0,.74,-1.1]
  };
  const collision=[[-4.47,-3.32,2.57,1.41],[4.22,-2.73,2.55,1.6],[0,-6.95,2.03,1.09],[0,-1.1,1.36,1.36],...chairPositions.map(([x,y,z])=>[x,z,.82,.83]),[-3.6,7.32,2.2,.83],[3.6,7.32,2.2,.83],[-2.11,-6.8,.73,.73],[6.66,-4.98,.72,.72],[-6.7,5.53,.72,.72],[6.82,5.5,.72,.72]];
  const safe=(x,z)=>Math.abs(x)<7.15&&Math.abs(z)<8.55&&!collision.some(([a,b,w,h])=>Math.abs(x-a)<w&&Math.abs(z-b)<h);
  const keys=new Set(),ray=new T.Raycaster();
  let flying=null,free=false,drag=null,playing=false,raf=0,last=0,budget=0,ticks=0,elapsed=0,slow=0;
  function travel(id,instant=false){
    const d=destinations[id];if(!d)return;
    const to=V(...d.slice(0,3));
    const target=V(...d.slice(3));
    const end=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(to,target,camera.up));
    const start=camera.position.clone(), q=camera.quaternion.clone();
    keys.clear();flying=null;
    if(instant||reduce){camera.position.copy(to);camera.quaternion.copy(end);return}
    const middle=start.clone().lerp(to,.50);middle.y+=.32;
    if((start.z+1.1)*(to.z+1.1)<0&&Math.abs(middle.x)<2.6){middle.x=to.x<0?-3.45:3.45;middle.y=2.34}
    flying={a:start,b:middle,c:to,q,end,t:0,duration:Math.min(2,.65+start.distanceTo(to)*.095)}
  }
  travel('entrance',true);
  function animate(time){
    if(!playing)return;raf=requestAnimationFrame(animate);
    const dt=last?Math.min(.1,(time-last)/1000):0;
    if(dt&&dt<1/([25,35,60,60][tier]+3))return;
    last=time;if(!reduce)elapsed+=dt;
    if(flying){
      const f=flying;f.t=Math.min(1,f.t+dt/f.duration);
      const u=f.t*f.t*(3-2*f.t);
      camera.position.copy(f.a).multiplyScalar((1-u)**2).addScaledVector(f.b,2*u*(1-u)).addScaledVector(f.c,u*u);
      camera.quaternion.slerpQuaternions(f.q,f.end,u);if(f.t===1)flying=null;
    }else if(free&&keys.size){
      const held=(a,b)=>Number(keys.has(a)||keys.has(b));
      const delta=V(held('d','arrowright')-held('a','arrowleft'),0,held('s','arrowdown')-held('w','arrowup')).normalize().multiplyScalar(3.1*dt);
      delta.applyAxisAngle(V(0,1,0),camera.rotation.y);
      const p=camera.position;if(safe(p.x+delta.x,p.z))p.x+=delta.x;if(safe(p.x,p.z+delta.z))p.z+=delta.z;
      p.y+=(1.66-p.y)*Math.min(1,dt*6)
    }
    skyMat.uniforms.clock.value=water.uniforms.clock.value=elapsed;
    if(!reduce){for(let r of rotors)r.rotation.z+=dt*.19;dust.rotation.y=elapsed*.015;dust.position.y=.07*Math.sin(elapsed*.48)}
    renderer.render(scene,camera);
    if(auto&&tier>0&&dt>0){budget+=dt;ticks++;if(budget>2.5){
      if(ticks/budget<20)slow++;else slow=0;budget=0;ticks=0;
      if(slow>=2){setQuality(tier===2?'medium':'low');auto=true;slow=0}
    }}
  }
  function pick(e){
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2),camera);
    for(const i of ray.intersectObjects(targets,true)){
      let id;
      for(let o=i.object;o;o=o.parent){
        if(!o.visible){id=null;break}
        id ||= o.userData.destination;
      }
      if(id)return id
    }
  }
  canvas.onpointerdown=e=>{if(e.button!==0)return;canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,id:e.pointerId,dist:0}};
  canvas.onpointermove=e=>{
    if(!drag){if(e.pointerType==='mouse')canvas.style.cursor=pick(e)?'pointer':free?'grab':'default';return}
    if(e.pointerId!==drag.id)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.dist+=Math.hypot(dx,dy);drag.x=e.clientX;drag.y=e.clientY;
    if(free&&drag.dist>4){flying=null;camera.rotation.y-=dx*.004;camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-dy*.004,-1.24,1.24)}
  };
  canvas.onpointerup=e=>{if(drag&&drag.id===e.pointerId&&drag.dist<7){const id=pick(e);if(id)onPick(id)}drag=null};
  canvas.onpointercancel=canvas.onlostpointercapture=()=>drag=null;
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  return {books,travel,lighting,setQuality,resize,
    explore(v){free=v;keys.clear();if(v){flying=null;if(!safe(camera.position.x,camera.position.z))travel('entrance',true)}},
    key(k,down){if(down){keys.add(k);flying=null}else keys.delete(k)},
    release(){keys.clear();drag=null},
    start(){if(!playing){resize();playing=true;last=0;raf=requestAnimationFrame(animate)}},
    stop(){playing=false;cancelAnimationFrame(raf);keys.clear();drag=null},
    get camera(){return camera}
  }
};
