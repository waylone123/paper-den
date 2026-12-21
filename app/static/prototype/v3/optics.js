/* Paper Den v3 prototype optics. CSS → SVG backdrop → WebGL2 artwork lens. */
(() => {
  "use strict";
  const den=window.DEN;
  const root=document.documentElement;
  const video=document.getElementById("scene-video");
  const defs=document.getElementById("optic-defs");
  const poster=new Image();
  poster.src=video.poster;
  const svgNS="http://www.w3.org/2000/svg";
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const canSvg=!!window.CSS&&CSS.supports("backdrop-filter",'url("#prototype-optic-probe")')&&/(?:Chrome|Chromium|Edg|OPR)\//.test(navigator.userAgent)&&!/iP(?:hone|ad|od)/.test(navigator.userAgent);
  const mapCanvas=document.createElement("canvas"),mapCtx=mapCanvas.getContext("2d");
  const svgMaps=new Map();
  const canvases=new Map();
  let serial=0,renderer=null,glFailed=false,autoDownshift=false,frame=0,scheduled=0,last=0,slow=0;
  const optics=()=>Array.from(document.querySelectorAll(".glass.optic")).filter(el=>el.offsetWidth&&el.offsetHeight&&el.getClientRects().length);
  // Only these controls sample the actual background video in WebGL.
  // The dock and layout selection use SVG to preserve other painted DOM
  // content underneath. Settings uses the SVG preview lens where supported.
  const webTargets=()=>[...document.querySelectorAll("#home-search,#global-search,#language,.shelf-toggle")].filter(el=>!el.hidden&&el.offsetWidth&&el.offsetHeight&&el.getClientRects().length);
  const elSVG=(tag,attributes)=>{const el=document.createElementNS(svgNS,tag);Object.entries(attributes).forEach(([k,v])=>el.setAttribute(k,v));return el};
  function clearMap(el){
    const item=svgMaps.get(el);if(item){item.node.remove();svgMaps.delete(el)}
    el.removeAttribute("data-optic-ready");el.style.removeProperty("--optic-filter");
  }
  function addMap(el){
    if(!canSvg||!mapCtx)return;
    const w=el.offsetWidth,h=el.offsetHeight;
    if(w>1000||h>130||!w||!h)return;
    const old=svgMaps.get(el);if(old&&old.w===w&&old.h===h)return;
    clearMap(el);
    const id="prototype-lens-"+(++serial),shift=clamp(h*.20,4,12),radius=Math.min(6,h/2);
    mapCanvas.width=w;mapCanvas.height=h;
    try{
      const img=mapCtx.createImageData(w,h);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const cx=x+.5-w/2,cy=y+.5-h/2,ex=w/2-Math.abs(cx),ey=h/2-Math.abs(cy),dx=ex<ey?Math.sign(cx):0,dy=ey<=ex?Math.sign(cy):0,len=1;
        const shoulder=Math.pow(clamp(1-Math.min(ex,ey)/Math.max(5,radius*1.4),0,1),1.5);
        const i=(y*w+x)*4,nx=len>0?dx/len:0,ny=len>0?dy/len:0;
        img.data[i]=Math.round(255*(.5-nx*shoulder*.5));img.data[i+1]=Math.round(255*(.5-ny*shoulder*.5));img.data[i+2]=128;img.data[i+3]=255;
      }
      mapCtx.putImageData(img,0,0);
      const node=elSVG("filter",{id,x:"0%",y:"0%",width:"100%",height:"100%",filterUnits:"objectBoundingBox",primitiveUnits:"userSpaceOnUse","color-interpolation-filters":"sRGB"});
      const image=elSVG("feImage",{href:mapCanvas.toDataURL("image/png"),x:0,y:0,width:w,height:h,preserveAspectRatio:"none",result:"offset"});
      node.append(image,elSVG("feDisplacementMap",{in:"SourceGraphic",in2:"offset",scale:shift*2,xChannelSelector:"R",yChannelSelector:"G",x:0,y:0,width:w,height:h}));
      defs.appendChild(node);svgMaps.set(el,{node,w,h});
      image.addEventListener("error",()=>{if(svgMaps.get(el)?.node===node)clearMap(el)},{once:true});
      el.style.setProperty("--optic-filter",'url("#'+id+'") saturate(145%) blur(.5px)');el.setAttribute("data-optic-ready","");
    }catch{clearMap(el)}
  }

  const vertex=[
    "#version 300 es",
    "out vec2 v_uv;",
    "void main(){",
    "  vec2 p=vec2(float((gl_VertexID>>1)&1),float(gl_VertexID&1));",
    "  v_uv=p; gl_Position=vec4(p*2.0-1.0,0.0,1.0);",
    "}"
  ].join("\n");
  const fragment=[
    "#version 300 es",
    "precision highp float;",
    "in vec2 v_uv; out vec4 frag;",
    "uniform sampler2D scene;",
    "uniform vec2 screenSize,sourceSize;",
    "uniform vec4 rect;",
    "uniform float strength,dispersion;",
    "uniform vec3 tint;",
    "vec2 sampleUV(vec2 p){",
    "  float cover=max(screenSize.x/sourceSize.x,screenSize.y/sourceSize.y);",
    "  vec2 displayed=sourceSize*cover;",
    "  return clamp((p+(displayed-screenSize)*0.5)/displayed,vec2(0.001),vec2(0.999));",
    "}",
    "void main(){",
    "  vec2 p=vec2(v_uv.x,1.0-v_uv.y)*rect.zw;",
    "  float r=min(6.0,min(rect.z,rect.w)*0.5);",
    "  vec2 c=p-rect.zw*0.5;",
    "  vec2 edgeDist=rect.zw*0.5-abs(c);",
    "  vec2 normalC=edgeDist.x<edgeDist.y?vec2(sign(c.x),0.0):vec2(0.0,sign(c.y));",
    "  float len=length(normalC);",
    "  vec2 n=normalC/max(len,0.0001);",
    "  float edge=pow(clamp(1.0-min(edgeDist.x,edgeDist.y)/max(r*1.5,1.0),0.0,1.0),1.5);",
    "  vec2 offset=-n*strength*edge;",
    "  vec2 base=rect.xy+p+offset;",
    "  vec3 col=texture(scene,sampleUV(base)).rgb;",
    "  col.r=texture(scene,sampleUV(base+n*dispersion*edge)).r;",
    "  col.b=texture(scene,sampleUV(base-n*dispersion*edge)).b;",
    "  col=mix(col,tint,0.19);",
    "  float rim=exp(-min(edgeDist.x,edgeDist.y)*0.85)*0.16;",
    "  col=mix(col,vec3(1.0),rim);",
    "  frag=vec4(col,1.0);",
    "}"
  ].join("\n");
  function initGL(){
    if(renderer)return renderer;if(glFailed)return null;
    const canvas=document.createElement("canvas");
    const gl=canvas.getContext("webgl2",{alpha:false,antialias:false,depth:false,preserveDrawingBuffer:true,powerPreference:"low-power"});
    if(!gl){glFailed=true;return null}
    function shader(type,source){
      const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error("Unable to compile lens shader");return s;
    }
    try{
      const v=shader(gl.VERTEX_SHADER,vertex),f=shader(gl.FRAGMENT_SHADER,fragment),program=gl.createProgram();
      gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error("Unable to link lens shader");
      gl.deleteShader(v);gl.deleteShader(f);
      const uniforms={};
      ["scene","screenSize","sourceSize","rect","strength","dispersion","tint"].forEach(n=>uniforms[n]=gl.getUniformLocation(program,n));
      const tex=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();glFailed=true;renderer=null;sync()});
      renderer={canvas,gl,program,tex,uniforms};return renderer;
    }catch{glFailed=true;return null}
  }
  function getLens(el){
    let canvas=canvases.get(el);
    if(canvas&&!canvas.isConnected){canvases.delete(el);canvas=null}
    if(!canvas){canvas=document.createElement("canvas");canvas.className="optical-canvas";canvas.setAttribute("aria-hidden","true");el.prepend(canvas);canvases.set(el,canvas)}
    const ctx=canvas.getContext("2d");return ctx?{canvas,ctx}:null;
  }
  function removeLens(el){canvases.get(el)?.remove();canvases.delete(el);el.removeAttribute("data-gl-active")}
  function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;slow=0}
  function run(now){
    frame=0;const mode=den.state.activeQuality;
    if(!["high","ultra"].includes(mode)||den.state.page!=="home"||document.hidden||den.reduced.matches||den.prefs.interface==="classic"){stop();return}
    if(last&&now-last<31){frame=requestAnimationFrame(run);return}
    if(den.prefs.quality==="auto"&&last&&now-last>75)slow++;else slow=Math.max(0,slow-1);
    last=now;
    if(slow>9){autoDownshift=true;sync();return}
    const source=video.readyState>=2&&video.videoWidth?video:(poster.complete&&poster.naturalWidth?poster:null);
    if(!source){frame=requestAnimationFrame(run);return}
    const r=renderer||initGL();
    if(!r){sync();return}
    const {gl,canvas,program,tex,uniforms:u}=r;
    try{
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      gl.useProgram(program);gl.uniform1i(u.scene,0);
      gl.uniform2f(u.screenSize,innerWidth,innerHeight);
      gl.uniform2f(u.sourceSize,source.videoWidth||source.naturalWidth,source.videoHeight||source.naturalHeight);
      const dark=root.dataset.theme==="dark";
      gl.uniform3f(u.tint,dark ? .14 : .96,dark ? .20 : .95,dark ? .19 : .87);
      for(const el of webTargets()){
        const rect=el.getBoundingClientRect();
        const lens=getLens(el);if(!lens)continue;
        const density=mode==="ultra"?Math.min(devicePixelRatio||1,2):1;
        const w=Math.max(1,Math.round(rect.width*density)),h=Math.max(1,Math.round(rect.height*density));
        if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
        gl.viewport(0,0,w,h);gl.uniform4f(u.rect,rect.left,rect.top,rect.width,rect.height);
        gl.uniform1f(u.strength,Math.min(22,rect.height*(mode==="ultra" ? .38 : .25)));gl.uniform1f(u.dispersion,mode==="ultra"?2.8:.65);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
        if(lens.canvas.width!==w||lens.canvas.height!==h){lens.canvas.width=w;lens.canvas.height=h}
        lens.ctx.clearRect(0,0,w,h);lens.ctx.drawImage(canvas,0,0,w,h);
        el.setAttribute("data-gl-active","");
      }
    }catch{glFailed=true;renderer=null;sync();return}
    frame=requestAnimationFrame(run);
  }
  function selectMode(){
    if(den.prefs.interface==="classic"||den.reduced.matches)return "low";
    let chosen=den.prefs.quality;
    if(chosen==="auto")chosen=(!autoDownshift&&(navigator.hardwareConcurrency||4)>=6)?"high":"medium";
    if(["high","ultra"].includes(chosen)&&!initGL())chosen="medium";
    if(chosen==="medium"&&!canSvg)chosen="low";
    return chosen;
  }
  function sync(){
    scheduled=0;
    const mode=selectMode(),high=["high","ultra"].includes(mode);
    den.state.activeQuality=mode;root.dataset.quality=mode;den.updateQualityStatus();
    const visible=optics(),gpu=high&&den.state.page==="home"?webTargets():[];
    for(const el of Array.from(svgMaps.keys()))if(!visible.includes(el)||mode==="low"||gpu.includes(el))clearMap(el);
    if(mode!=="low"&&canSvg)visible.filter(el=>!gpu.includes(el)).forEach(addMap);
    for(const el of Array.from(canvases.keys()))if(!gpu.includes(el))removeLens(el);
    const play=den.state.page==="home"&&!den.reduced.matches&&!document.hidden&&mode!=="low";
    if(play){const p=video.play();p?.catch(()=>{})}
    else video.pause();
    if(gpu.length&&renderer&&!document.hidden){if(!frame)frame=requestAnimationFrame(run)}else stop();
  }
  function schedule(){if(!scheduled)scheduled=requestAnimationFrame(sync)}
  window.addEventListener("den:scenechange",schedule);window.addEventListener("resize",schedule);
  document.addEventListener("visibilitychange",schedule);den.reduced.addEventListener?.("change",schedule);
  video.addEventListener("loadedmetadata",schedule);poster.addEventListener("load",schedule);
  if("ResizeObserver" in window){const ro=new ResizeObserver(schedule);document.querySelectorAll(".glass.optic").forEach(el=>ro.observe(el))}
  sync();
})();
