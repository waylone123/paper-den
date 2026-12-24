function buildHall(T, renderer) {
  const scene = new T.Scene();
  T.ColorManagement.enabled = false;
  renderer.outputColorSpace = T.LinearSRGBColorSpace;
  scene.background = new T.Color(0xfafcff);
  scene.fog = new T.FogExp2(0xf8fbff, 0.041);
  let seed = 87;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const white = 0xffffff;
  function material(map, extra = {}) {
    return new T.MeshBasicMaterial({
      map,
      vertexColors: true,
      side: T.DoubleSide,
      ...extra,
    });
  }
  const plain = material(null);
  function paint(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const map = new T.CanvasTexture(c);
    map.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    return material(map);
  }
  function grain(c, w, h, n) {
    const img = c.getImageData(0, 0, w, h),
      d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      let v = (rand() + rand() - 1) * n;
      for (let k = 0; k < 3; k++) d[i + k] += v;
    }
    c.putImageData(img, 0, 0);
  }
  function gradient(c, x, y, w, h, stops, horizontal = false) {
    const g = c.createLinearGradient(
      x,
      y,
      horizontal ? x + w : x,
      horizontal ? y : y + h,
    );
    stops.forEach(([p, col]) => g.addColorStop(p, col));
    c.fillStyle = g;
    c.fillRect(x, y, w, h);
  }
  const carpet = paint(1024, 512, (c, w, h) => {
    gradient(c, 0, 0, w, h, [
      [0, "#b7b0a8"],
      [0.05, "#b7b0a8"],
      [0.23, "#d3cdc6"],
      [0.53, "#dfdcd6"],
      [0.82, "#d1cbc5"],
      [0.96, "#b5ada5"],
      [1, "#b7b0a8"],
    ]);
    for (let i = 0; i < w; i += 128) {
      c.fillStyle = "#ffffff0a";
      c.fillRect(i, 0, 64, h);
    }
    grain(c, w, h, 39);
  });
  const ceiling = paint(1024, 512, (c, w, h) => {
    gradient(c, 0, 0, w, h, [
      [0, "#c6c7ca"],
      [0.15, "#e3e4e7"],
      [0.55, "#fafafa"],
      [0.85, "#e7e8ea"],
      [1, "#c5c6ca"],
    ]);
    for (let x = 0; x < w; x += 4)
      for (let y = 0; y < h; y += 4) {
        c.fillStyle = "#373d443d";
        c.fillRect(x, y, 1.6, 1.6);
      }
    for (let i = 0; i < w; i += 256) {
      c.fillStyle = "#888d96";
      c.fillRect(i, 0, 1, h);
    }
    for (let i = 0; i < h; i += 128) {
      c.fillStyle = "#a4a7ac";
      c.fillRect(0, i, w, 1);
    }
    grain(c, w, h, 7);
  });
  const plaster = paint(512, 512, (c, w, h) => {
    gradient(c, 0, 0, w, h, [
      [0, "#b9bec6"],
      [0.062, "#e3e6eb"],
      [0.5, "#ffffff"],
      [0.93, "#f2f1ee"],
      [1, "#b4b1af"],
    ]);
    grain(c, w, h, 7);
  });
  const shade = paint(256, 256, (c, w, h) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 125);
    g.addColorStop(0, "#261e19aa");
    g.addColorStop(0.6, "#261e1955");
    g.addColorStop(1, "#261e1900");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  shade.transparent = true;
  shade.depthWrite = false;
  const wood = paint(512, 256, (c, w, h) => {
    c.fillStyle = "#c7a989";
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      c.fillStyle = pick(["#71533811", "#fff5dc2a"]);
      c.fillRect(rand() * w - 170, rand() * h, rand() * 400, rand() * 2);
    }
    grain(c, w, h, 12);
  });
  const atlas = paint(2048, 2048, (c, w, h) => {
    const colors =
      "efede9 f7f6f5 ece8dd dbd6d1 c8bfb5 f7f4ed 94bd57 4098b6 7d7468 413e3b 545759 987762 cecccc d0bba0 afaea7 32373c e9dfce e7e3d9 ffffff ffffff b5bfbe c9beb0 a55344 2b78ae".split(
        " ",
      );
    const titles =
      "Architecture|THE ART OF LIGHT|現代建築全集|Material Studies|ARCHIVES|Le Corbusier|DESIGN REVIEW|空間と構造|A History of Art|VISUAL CULTURE|自然科学|MODERNISM|Journal of Research|LANDSCAPE|Typographie|FORM & SPACE|都市研究|The Quiet City".split(
        "|",
      );
    for (let i = 0; i < 256; i++) {
      c.save();
      c.translate((i % 32) * 64, Math.floor(i / 32) * 256);
      const color = pick(colors),
        ink = parseInt(color.slice(0, 2), 16) < 165 ? "#faf2dd" : "#34312d";
      c.fillStyle = "#" + color;
      c.fillRect(0, 0, 64, 256);
      if (rand() < 0.46) {
        c.fillStyle = pick([
          "#9e4736",
          "#363637",
          "#bf9c60",
          "#efeadb",
          "#485461",
        ]);
        c.fillRect(0, 5 + rand() * 25, 64, rand() * 30);
      }
      c.fillStyle = ink;
      c.font = pick([
        "bold 15px serif",
        "13px sans-serif",
        "bold 12px serif",
        "10px sans-serif",
      ]);
      c.save();
      c.translate(26, 46);
      c.rotate(PI / 2);
      c.fillText(pick(titles), 0, 0, 142);
      c.font = "8px serif";
      c.fillText(pick(titles), 0, -12);
      c.restore();
      c.font = "bold 14px serif";
      c.fillText(String(i + 1), 16, 198);
      if (rand() < 0.85) {
        c.fillStyle = "#f5f3eb";
        c.fillRect(0, 207, 64, 31);
        c.fillStyle = pick(["#713f35", "#647888", "#4b443b"]);
        c.fillRect(0, 207, 64, 2);
        c.font = "12px monospace";
        c.fillText("A " + (100 + i), 11, 221);
        for (let j = 10; j < 54; j += 2) c.fillRect(j, 225, rand() * 2, 9);
      }
      gradient(
        c,
        0,
        0,
        64,
        256,
        [
          [0, "#130f0cb5"],
          [0.04, "#2c1a1140"],
          [0.14, "#ffffff42"],
          [0.62, "#ffffff02"],
          [0.89, "#24201b22"],
          [1, "#261e16ac"],
        ],
        true,
      );
      gradient(c, 0, 0, 64, 256, [
        [0, "#433c332e"],
        [0.2, "#ffffff08"],
        [0.87, "#ffffff00"],
        [1, "#201b1777"],
      ]);
      c.restore();
    }
    grain(c, w, h, 14);
  });
  // Use the same two photographic panoramas in the light well, windows and reflections.
  const loader = new T.TextureLoader();
  const refresh = () => window.dispatchEvent(new Event("resize"));
  const sky = loader.load("../v5/sky.jpg", refresh);
  const field = loader.load("../v5/field.jpg", refresh);
  for (const map of [sky, field]) {
    map.wrapS = T.MirroredRepeatWrapping;
    map.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  }
  const worldVertex = `varying vec3 p;
    void main(){
      #ifdef USE_INSTANCING
        p=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      #else
        p=(modelMatrix*vec4(position,1.)).xyz;
      #endif
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`;
  const skyColor = `
    uniform sampler2D clouds;
    varying vec3 p;
    vec2 roofUV(vec3 v) {
      return vec2(.46,.61)+v.xz*vec2(-.057,.146)/max(.18,abs(v.y));
    }
    vec3 daylight(vec2 uv){
      vec3 c=texture2D(clouds,uv).rgb;
      return mix(c*vec3(.67,1.18,1.37),vec3(1.),smoothstep(.59,.92,c.r));
    }`;
  function daylightSurface(fragmentShader) {
    return new T.ShaderMaterial({
      side: T.DoubleSide,
      vertexShader: worldVertex,
      uniforms: { clouds: { value: sky }, meadow: { value: field } },
      fragmentShader: skyColor + fragmentShader,
    });
  }
  const view = daylightSurface(`
    uniform sampler2D meadow;
    void main(){
      vec3 v=normalize(p-cameraPosition);
      float x=.46+.4*dot(normalize(p.xz),vec2(v.z,-v.x))+.12*sin(2.*atan(p.x,p.z));
      float horizon=v.y+.017+p.y*.009;
      vec3 blue=daylight(vec2(x,.135+horizon*1.53));
      vec3 grass=texture2D(meadow,vec2(x,.53+horizon*1.54)).rgb;
      grass=mix(grass*vec3(.95,1.09,.98),vec3(.84,.97,1.),.24*smoothstep(-.12,0.,horizon));
      vec3 color=mix(grass,blue,smoothstep(-.02,.035,horizon));
      if(p.y>3.3){
        // Upper galleries look out above the cloud bank.
        vec3 cloud=daylight(vec2(x,.12+abs(horizon)*1.35));
        color=mix(mix(vec3(1.,.91,.76),cloud,.68),blue,smoothstep(-.07,.09,horizon));
        if(p.y>6.8){
          vec3 dusk=mix(vec3(.99,.65,.39),vec3(.25,.59,.84),smoothstep(-.3,.8,v.z));
          color=mix(color,dusk,.44);
          vec2 q=vec2(v.x*.9,v.y-.16);
          float d=length(q);
          float disk=1.-smoothstep(.175,.178,d);
          vec3 orb=mix(vec3(.99,.94,.79),vec3(.71,.83,.91),smoothstep(-.18,.12,q.x+.5*q.y));
          float ring=length(vec2(q.x,(q.y+.33*q.x)*5.));
          float band=smoothstep(.214,.219,ring)*(1.-smoothstep(.335,.34,ring));
          color=mix(color,orb,disk*.89);
          color=mix(color,vec3(1.,.95,.8),band*.78*(1.-step(0.,q.y+.33*q.x)*disk));
        }
      }
      gl_FragColor=vec4(color,1.);
    }`);
  // Flat glazing lets the camera see a distant sky rather than a texture stuck to the ceiling.
  const skylight = daylightSurface(`
    void main(){
      vec3 v=normalize(p-cameraPosition);
      vec2 uv=roofUV(v);
      vec3 color=daylight(uv);
      float rim=smoothstep(.56,.85,abs(length(p.xz)-8.57));
      gl_FragColor=vec4(mix(color,vec3(.88,1.,1.),.09+.23*rim),1.);
    }`);
  // Intersect the reflected sight line with the ribbon skylight above this storey.
  const porcelain = daylightSurface(`
    void main(){
      vec3 v=normalize(p-cameraPosition);
      vec2 at=p.xz+v.xz*(3.12/max(.1,-v.y));
      float dist=abs(length(at)-8.57);
      float edge=abs(length(p.xz)-8.59);
      float sun=1.-smoothstep(.29,1.35,dist);
      vec3 blue=daylight(roofUV(v));
      vec3 base=mix(vec3(.84,.895,.915),vec3(.47,.74,.82),smoothstep(.68,1.39,edge));
      base+=vec3(.09,.125,.12)*exp(-pow(abs(edge-1.065)*12.,2.));
      base=mix(base,vec3(.5,.74,.81),.18*(1.-sun));
      gl_FragColor=vec4(mix(base,blue,.32*sun),1.);
    }`);
  const sheer = paint(128, 256, (c, w, h) => {
    gradient(c, 0, 0, w, h, [
      [0, "#ffffff"],
      [0.36, "#ffffffe8"],
      [0.69, "#fffffff7"],
      [1, "#fcfeffdf"],
    ]);
    for (let i = 0; i < w; i += 4) {
      c.fillStyle = "#d3d5d81c";
      c.fillRect(i, 0, 1, h);
    }
  });
  sheer.transparent = true;
  sheer.opacity = 0.125;
  const glass = new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    vertexShader: `varying vec3 p,n,dye;void main(){dye=color;
   p=(modelMatrix*vec4(position,1.)).xyz;n=mat3(modelMatrix)*normal;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    uniforms: { clouds: { value: sky } },
    fragmentShader: `varying vec3 p,n,dye;uniform sampler2D clouds;void main(){
   vec3 v=normalize(p-cameraPosition),r=reflect(v,normalize(n));
   float f=pow(max(0.,1.-abs(dot(v,normalize(n)))),3.);
   vec3 q=p+r*2.7;
   float strip=1.-smoothstep(.02,.13,abs(fract(q.x*.65+q.z*.47)-.5));
   float pane=1.-smoothstep(.32,.34,abs(fract(q.x*.65+q.z*.47)-.5));
   float light=smoothstep(.35,.65,r.y)+strip*.52+pane*.18;
   light+=smoothstep(.41,.42,r.y)*(1.-smoothstep(.66,.67,r.y))*pane*.65;
   vec3 env=texture2D(clouds,vec2(.43+.32*r.x,.28+.6*r.y)).rgb;
   vec3 tint=mix(vec3(.17,.84,.98),env,.56*smoothstep(-.4,.5,r.y));
   float strength=1.-min(dye.r,min(dye.g,dye.b));
   tint=mix(tint,dye,strength);
   vec3 reflection=mix(env,vec3(1.),.76);
   gl_FragColor=vec4(mix(tint,reflection,min(.96,.54*f+.66*light)),.095+.38*strength+.55*f+.21*light);
  }`,
  });
  // Batch architectural faces by finish. Coordinates are tangent, height, radius.
  let batches = new Map();
  const coord = (a, x, y, r) => [
    Math.sin(a) * r + Math.cos(a) * x,
    y,
    Math.cos(a) * r - Math.sin(a) * x,
  ];
  function quad(mat, v, col = white, uv = [0, 0, 1, 1]) {
    if (!batches.has(mat)) batches.set(mat, { p: [], c: [], u: [], ix: [] });
    const { p, c, u, ix } = batches.get(mat),
      k = p.length / 3;
    for (let i = 0; i < 4; i++) {
      p.push(...v[i]);
      let color = Array.isArray(col) ? col[i] : col;
      c.push(
        (color >> 16) / 255,
        ((color >> 8) & 255) / 255,
        (color & 255) / 255,
      );
    }
    const [x, y, s, t] = uv;
    u.push(x, y, s, y, s, t, x, t);
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  function flush() {
    const group = new T.Group();
    for (const [m, b] of batches) {
      const g = new T.BufferGeometry();
      for (const [name, array, n] of [
        ["position", b.p, 3],
        ["color", b.c, 3],
        ["uv", b.u, 2],
      ])
        g.setAttribute(name, new T.Float32BufferAttribute(array, n));
      g.setIndex(b.ix);
      if (m === glass) g.computeVertexNormals();
      group.add(new T.Mesh(g, m));
    }
    batches.clear();
    return group;
  }
  function dim(c, s) {
    return (
      (((c >> 16) * s) << 16) |
      ((((c >> 8) & 255) * s) << 8) |
      (((c & 255) * s) | 0)
    );
  }
  function box(a, x, y, r, w, h, d, col = white, mat = plain) {
    const p = (i, j, k) =>
      coord(a, x + (i * w) / 2, y + (j * h) / 2, r + (k * d) / 2);
    for (const sign of [-1, 1]) {
      quad(
        mat,
        [p(-1, -1, sign), p(1, -1, sign), p(1, 1, sign), p(-1, 1, sign)],
        dim(col, 0.93),
      );
      quad(
        mat,
        [p(sign, -1, -1), p(sign, -1, 1), p(sign, 1, 1), p(sign, 1, -1)],
        dim(col, 0.81),
      );
      quad(
        mat,
        [p(-1, sign, -1), p(1, sign, -1), p(1, sign, 1), p(-1, sign, 1)],
        dim(col, sign === 1 ? 1 : 0.75),
      );
    }
  }
  function arc(a, b, r, R, y, Y, mat, col = white, tiles = 1) {
    const count = Math.ceil(Math.abs(b - a) * 30);
    for (let i = 0; i < count; i++) {
      const l = a + ((b - a) * i) / count,
        h = a + ((b - a) * (i + 1)) / count;
      quad(
        mat,
        [
          coord(l, 0, y, r),
          coord(h, 0, y, r),
          coord(h, 0, Y, R),
          coord(l, 0, Y, R),
        ],
        col,
        [(tiles * i) / count, 0, (tiles * (i + 1)) / count, 1],
      );
    }
  }
  function patch(a, x, y, r, w, d, mat, col = white) {
    quad(
      mat,
      [-1, 1, 1, -1].map((s, i) =>
        coord(a, x + (s * w) / 2, y, r + ((i < 2 ? -1 : 1) * d) / 2),
      ),
      col,
    );
  }
  function mount(obj, a, y) {
    const copy = obj.clone();
    copy.rotation.y = a;
    copy.position.y = y;
    scene.add(copy);
    return copy;
  }
  const metal = 0x88aeba;
  function shelves(r, sign) {
    const a = 0.117,
      b = bay - a;
    const back = r - sign * 0.355;
    arc(a, b, back, back, 0, 3.12, sign === 1 ? plaster : glass);
    arc(a, b, r, r, 0, 0.042, plain, 0x438aa4);
    arc(a, b, r, r, 0.065, 0.095, plain, 0x438aa4);
    arc(a, b, r, r, 2.89, 3.12, plaster, 0xe0faff);
    for (let j = 0; j <= 8; j++) {
      const y = 0.1 + j * 0.343;
      arc(a, b, back, r, y, y, plain, 0xf8f9fc);
      arc(a, b, back, r, y - 0.022, y - 0.022, plain, 0xb0d8ec);
      arc(a, b, r, r, y - 0.023, y, plain, [0x81c8df, 0x81c8df, white, white]);
      arc(a, b, r, r, y - 0.026, y - 0.023, plain, metal);
    }
    const n = sign === 1 ? 5 : 6;
    for (let j = 0; j <= n; j++) {
      const t = a + ((b - a) * j) / n;
      box(t, 0, 1.48, r - sign * 0.173, 0.012, 2.76, 0.365, white, glass);
      box(t, 0, 1.48, r + sign * 0.012, 0.009, 2.76, 0.009, metal);
      box(t, 0.007, 1.48, r + sign * 0.013, 0.004, 2.76, 0.01);
      box(t, 0, 1.48, back + sign * 0.012, 0.029, 2.76, 0.025, metal);
      for (let k = 1; k < 8; k++)
        box(t, 0, 0.06 + k * 0.343, r - sign * 0.04, 0.042, 0.024, 0.03, metal);
    }
    arc(a, b, r + sign * 0.026, r + sign * 0.026, 0.08, 2.85, glass);
  }
  function books(r, sign) {
    for (let j = 0; j < 8; j++) {
      const y = 0.101 + j * 0.343;
      let t = 0.12,
        serial = 0,
        index = 0,
        height = 0.26;
      while (t < bay - 0.125) {
        if (rand() < 0.055) {
          t += rand() * 0.024;
          continue;
        }
        const w = 0.017 + rand() * 0.035;
        if (serial <= 0) {
          index = Math.floor(rand() * 256);
          height = 0.189 + rand() * 0.124;
          serial = rand() < 0.14 ? Math.floor(rand() * 9) : 0;
        }
        serial--;
        const h = height + rand() * 0.006,
          R = r - sign * (0.034 + rand() * 0.055),
          a = t + w / (2 * R);
        const lean = rand() < 0.06 ? rand() * 0.052 : 0;
        const p = (x, u, d) =>
          coord(a, (w * x) / 2 + lean * u, y + h * u, R - sign * d);
        const left = p(-1, 0, 0),
          right = p(1, 0, 0),
          top = p(1, 1, 0),
          tip = p(-1, 1, 0);
        const x = (index % 32) / 32,
          v = 1 - Math.floor(index / 32) / 8;
        quad(atlas, [left, right, top, tip], white, [
          x + 0.00025,
          v - 0.1247,
          x + 0.031,
          v - 0.0002,
        ]);
        quad(
          plain,
          [p(-1, 0, 0.216), p(1, 0, 0.216), p(1, 1, 0.216), p(-1, 1, 0.216)],
          0xe4ddd1,
        );
        quad(plain, [tip, top, p(1, 1, 0.216), p(-1, 1, 0.216)], 0xe2dccf);
        for (const s of [-1, 1])
          quad(
            plain,
            [p(s, 0, 0), p(s, 0, 0.217), p(s, 1, 0.217), p(s, 1, 0)],
            pick([0x807972, 0x514e4c, 0xb4aaa2, 0x67625f]),
          );
        t += (w + 0.001 + lean) / R;
      }
    }
  }
  // Side modules can be omitted independently to reveal a room or the full atrium.
  function stacks(r, sign) {
    shelves(r, sign);
    arc(0.117, bay - 0.117, r, r, 0.042, 0.065, plain, 0xbffbff);
    arc(0.117, bay - 0.117, r, r, 2.86, 2.89, plain, 0xb1d949);
    const casing = flush();
    books(r, sign);
    return { casing, rows: flush() };
  }
  const inner = stacks(7.36, 1),
    outer = stacks(9.82, -1);
  const retro = retroLibrary({
    T,
    sky,
    quad,
    box,
    arc,
    coord,
    patch,
    plain,
    white,
    shade,
    glass,
    metal,
    flush,
    paint,
    atlas,
  });

  arc(0, bay, 7.24, 9.94, 0, 0, porcelain);
  arc(0, bay, 7.01, 10.22, 3.12, 3.12, ceiling, white, 1.5);
  const passage = flush();
  arc(0, bay, 7.78, 9.36, 3.097, 3.097, skylight);
  for (const r of [7.78, 9.36]) {
    arc(
      0,
      bay,
      r,
      r,
      3.045,
      3.12,
      plain,
      [0xeaffff, 0xeaffff, 0x67abcd, 0x67abcd],
    );
    arc(0, bay, r - 0.035, r + 0.035, 3.045, 3.045, plain);
  }
  for (let i = 0; i < 3; i++)
    box((i * bay) / 3, 0, 3.069, 8.57, 0.033, 0.043, 1.58, 0xe3f4fa);
  const ribbon = flush();
  // Radial reading rooms, full-height window reveals and the open gallery.
  const B = bay / 2;
  arc(-B, B, 9.94, 16, 0, 0, carpet, 0xf7f5f0, 2);
  arc(-B, B, 10.22, 16, 3.12, 3.12, ceiling, white, 2);
  arc(-B, B, 6.2, 7.24, 0, 0, plaster);
  arc(-B, B, 6.2, 7.01, 3.12, 3.12, plain, 0xd4d5d7);
  arc(-B, B, 6.2, 6.2, 3.12, rise, plain, 0xc8ecf8);
  for (let s of [-1, 1]) {
    arc(s * 0.101, s * B, 10.24, 10.24, 0, 3.12, glass);
    box(s * 0.102, 0, 1.57, 10.02, 0.045, 3.14, 0.46, 0xd3f5ff);
    box(s * 0.103, 0, 1.56, 7.18, 0.04, 3.12, 0.42, 0xd3f5ff);
  }
  arc(-0.102, 0.102, 10, 10, 2.48, 3.12, plaster);
  box(B, 0, 1.56, 13.12, 0.1, 3.12, 5.82, white, plaster);
  for (let i = 0; i < 32; i++) {
    const l = -B + (bay * i) / 32,
      h = l + bay / 32;
    quad(
      view,
      [
        coord(l, 0, 0, 15.985),
        coord(h, 0, 0, 15.985),
        coord(h, 0, 3.12, 15.985),
        coord(l, 0, 3.12, 15.985),
      ],
      white,
      [0.08 + i * 0.01, 0.447, 0.09 + i * 0.01, 0.621],
    );
  }
  arc(-B, B, 15.96, 15.96, 0, 3.12, sheer, white, 28);
  arc(-B, B, 15.68, 15.97, 0.474, 0.474, plain);
  arc(-B, B, 15.79, 15.79, 2.81, 3.11, plaster);
  arc(-B, B, 15.74, 15.74, 2.78, 2.81, plain, metal);
  for (let i = -4; i < 4; i++) {
    const a = ((i + 0.5) * B) / 4;
    box(a, 0, 3.11, 12.05, 1.09, 0.012, 0.52, metal);
    patch(a, 0, 3.099, 12.05, 1.085, 0.51, plain);
  }
  arc(-B, B, 15.83, 15.83, 0, 0.47, plaster);

  const shell = flush();
  // Keep the planting beds in the recessed window sill, outside the walking area.
  for (const side of [-1, 1]) {
    const axis = side * 0.153;
    box(axis, 0, 0.325, 15.7, 1.18, 0.65, 0.285, 0xe5f4fc);
    box(axis, 0, 0.651, 15.7, 1.112, 0.012, 0.241, 0x66482c);
    box(axis, 0, 0.575, 15.55, 1.18, 0.013, 0.008, 0x669aab);
    for (let i = 0; i < 85; i++) {
      const x = rand() - 0.5,
        z = 15.64 + rand() * 0.12;
      const height = 0.28 + 0.8 * rand(),
        bend = (rand() - 0.5) * 0.55;
      const breadth = 0.018 + 0.028 * rand();
      const color = pick([0xaddc42, 0x60992c, 0x569f37, 0x91ca34, 0x68b743]);
      const leaf = (t, s) =>
        coord(
          axis,
          x + bend * t * t + s * breadth * Math.sin(PI * t),
          0.66 + height * (1.32 * t - 0.54 * t * t),
          z +
            0.05 * Math.sin(i) * t -
            0.018 * (1 - Math.abs(s)) * Math.sin(PI * t),
        );
      for (let j = 0; j < 5; j++)
        for (const k of [-1, 1]) {
          const a = j / 5,
            b = (j + 1) / 5;
          const c = dim(color, 0.85 + k * 0.15);
          quad(
            plain,
            [leaf(a, 0), leaf(a, k), leaf(b, k), leaf(b, 0)],
            [
              dim(c, 0.48 + 0.52 * a),
              dim(c, 0.39 + 0.6 * a),
              dim(c, 0.39 + 0.6 * b),
              dim(c, 0.48 + 0.52 * b),
            ],
          );
        }
    }
  }
  const greenery = flush();
  // Batch opaque repeats only. Leave the glass and sheer curtains separate
  // so Three can still depth-sort the individual panes.
  const batchesByMesh = new Map();
  function repeat(template, a, y) {
    const matrix = new T.Matrix4().makeRotationY(a).setPosition(0, y, 0);
    for (const part of template.children) {
      if (part.material.transparent) {
        mount(part, a, y);
        continue;
      }
      if (!batchesByMesh.has(part)) {
        const mesh = new T.InstancedMesh(
          part.geometry,
          part.material,
          rooms.flat().length,
        );
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        scene.add(mesh);
        part.geometry.computeBoundingSphere();
        batchesByMesh.set(part, { mesh, copies: [] });
      }
      const bounds = part.geometry.boundingSphere.clone().applyMatrix4(matrix);
      batchesByMesh.get(part).copies.push({ matrix, bounds });
    }
  }
  const frustum = new T.Frustum(),
    clip = new T.Matrix4();
  function cull(camera) {
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const { mesh, copies } of batchesByMesh.values()) {
      let count = 0;
      for (const { matrix, bounds } of copies) {
        if (frustum.intersectsSphere(bounds)) mesh.setMatrixAt(count++, matrix);
      }
      mesh.count = count;
      mesh.visible = count > 0;
      if (count) mesh.instanceMatrix.needsUpdate = true;
    }
  }
  const sections = [];
  // + double stacks, < atrium opening, > room opening, o cross-gallery.
  const layouts = ["+<o>+<o<", ">+<o><+o", "o<+><o>+"];
  const signs = paint(1024, 1536, (c, w, h) => {
    rooms.flat().forEach((name, i) => {
      const x = (i % 4) * 256,
        y = Math.floor(i / 4) * 256;
      gradient(c, x, y, 256, 256, [
        [0, "#e4ffff"],
        [0.065, "#8ee5fe"],
        [0.47, "#45b8e8"],
        [0.48, "#0083c4"],
        [0.92, "#006eab"],
        [1, "#33ceeb"],
      ]);
      c.fillStyle = ["#c3f05c", "#ffb550", "#00e5ff"][Math.floor(i / 8)];
      c.fillRect(x, y + 222, 256, 7);
      c.fillStyle = "#fff";
      c.font = "62px sans-serif";
      c.fillText(
        String(101 + Math.floor(i / 8) * 100 + (i % 8)),
        x + 26,
        y + 102,
      );
      c.font = "34px sans-serif";
      c.fillText(name, x + 26, y + 171, 202);
    });
  });
  for (let f = 0; f < 3; f++)
    for (let i = 0; i < 8; i++) {
      const a = i * bay,
        y = f * rise,
        k = i + f * 8;
      repeat(shell, a, y);
      const layout = layouts[f][i];
      const structure = new T.Group(),
        booksGroup = new T.Group();
      repeat(passage, a, y);
      if (f === 0 || layout === "+") repeat(ribbon, a, y);
      const openInside = layout === "<" || layout === "o",
        openOutside = layout === ">" || layout === "o";
      if (!openInside) {
        structure.add(inner.casing.clone());
        booksGroup.add(inner.rows.clone());
      }
      if (!openOutside) {
        structure.add(outer.casing.clone());
        booksGroup.add(outer.rows.clone());
      }
      if (!openInside)
        arc(0.117, bay - 0.117, 7.18, 7.18, 0.1, 2.844, retro.shelfPrint);
      if (!openOutside)
        arc(0.117, bay - 0.117, 9.99, 9.99, 0.1, 2.844, retro.shelfPrint);
      const far = mount(flush(), a, y);
      const details = retro.gallery(k, openInside, openOutside, layout === "+");
      mount(details, a, y);
      const windows = mount(retro.landscape(k), a, y);
      const u = (i % 4) / 4,
        v = 1 - Math.floor(k / 4) / 6;
      quad(
        signs,
        [
          coord(a, 0.4, 2.495, 9.984),
          coord(a, -0.4, 2.495, 9.984),
          coord(a, -0.4, 3.1, 9.984),
          coord(a, 0.4, 3.1, 9.984),
        ],
        white,
        [u, v - 1 / 6, u + 0.25, v],
      );
      mount(flush(), 0, y);
      sections.push({
        a,
        f,
        windows,
        far,
        structure: mount(structure, a, y),
        books: mount(booksGroup, a, y),
        k,
        room: null,
      });
    }
  // Two half-turn stair flights with solid treads and laminated glass balustrades.
  function rail(a, b, r, y) {
    arc(
      a,
      b,
      r,
      r,
      y,
      y + 1.04,
      glass,
      [0x00b6a1, 0xffa730, 0x2571f5][Math.round(y / rise)],
    );
    arc(a, b, r, r, y + 1.04, y + 1.08, plain, metal);
    arc(a, b, r, r, y, y + 0.062, plain, metal);
    for (let t = a; t < b; t += 0.19)
      box(t, 0, y + 0.51, r, 0.023, 1.02, 0.023, metal);
  }
  for (let f = 0; f < 3; f++) {
    const a = f * PI,
      y = f * rise;
    arc(a - start, a + start, 4.25, 6.22, y, y, plain, 0xe6f7fc);
    arc(a - start, a + start, 4.25, 4.25, y - 0.22, y, plain, 0x8ebacf);
    rail(a - start, a + start, 4.25, y);
    rail(a + start, a + 2 * PI - start, 6.22, y);
    if (!f || f === 2)
      box(
        a + (!f ? -start : start),
        0,
        y + 0.52,
        5.23,
        0.032,
        1.04,
        1.97,
        metal,
      );
    if (f === 2) break;
    for (let j = 0; j < 36; j++) {
      const l = a + start + ((end - start) * j) / 36,
        h = l + (end - start) / 36,
        H = y + ((j + 1) * rise) / 36;
      arc(l, h, 4.25, 6.18, H, H, plain, 0xe5f6fb);
      box(l, 0, H - 0.114, 5.215, 0.012, 0.228, 1.93, 0xc7c5c2);
      arc(l, h, 4.25, 4.25, H - 0.225, H, plain, 0x93cbdc);
      arc(
        l,
        h,
        4.25,
        4.25,
        H,
        H + 1,
        glass,
        [0x37d4e0, 0x94dc38, 0xffbc30, 0xff6e52, 0x32dfb7, 0x2568da][
          Math.floor(j / 12) + f * 3
        ],
      );
      arc(l, h, 4.25, 4.25, H + 1, H + 1.052, plain, metal);
      if (j % 2 === 0) box(l, 0, H + 0.5, 4.25, 0.024, 1, 0.024, metal);
      arc(l, h, 4.25, 6.18, H - 0.225, H - 0.225, plain, 0xc0c0bf);
    }
  }
  arc(0, 2 * PI, 0, 6.2, -0.24, -0.24, plaster);
  arc(0, 2 * PI, 0, 6.2, 10.4, 10.4, skylight);
  for (let i = 0; i < 20; i++)
    box((i * PI) / 10, 0, 10.33, 3.1, 0.046, 0.12, 6.2, metal);
  // Suspended blown-glass lamps occupy only the open core, clear of the stairs.
  const globe = new T.ShaderMaterial({
    uniforms: { clouds: { value: sky } },
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec3 pos,n;
      void main(){
        pos=(modelMatrix*vec4(position,1.)).xyz;
        n=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `uniform sampler2D clouds;varying vec3 pos,n;
      void main(){
        vec3 v=normalize(pos-cameraPosition),N=normalize(n);
        vec3 r=reflect(v,N);
        float rim=pow(max(0.,1.+dot(v,N)),1.8);
        vec3 env=texture2D(clouds,vec2(.46+.31*r.x,.56+.37*r.z)).rgb;
        float window=smoothstep(.78,.84,r.y);
        float band=pow(max(0.,1.-abs(r.y+.41)),22.);
        float spec=pow(max(0.,dot(r,normalize(vec3(.65,.66,.3)))),46.);
        vec3 tint=mix(vec3(.07,.68,.88),vec3(.57,.92,.89),smoothstep(-.8,.9,r.x));
        vec3 color=mix(tint,env,.39)+vec3(.49,.38,.27)*(rim+window+.72*band)+spec;
        gl_FragColor=vec4(color,clamp(.21+.69*rim+.61*window+.46*band+spec,0.,1.));
      }`,
  });
  const ball = new T.SphereGeometry(1, 40, 28);
  for (const [x, y, z, r] of [
    [-0.65, 4.18, 0, 0.78],
    [0.55, 3.62, -0.55, 0.4],
    [0.61, 5.4, 0.52, 0.62],
    [-1.42, 5.94, -0.5, 0.31],
    [1.42, 4.32, -0.24, 0.23],
    [-0.36, 6.68, 0.54, 0.42],
    [0.42, 7.57, -0.56, 0.74],
  ]) {
    const mesh = new T.Mesh(ball, globe);
    mesh.scale.setScalar(r);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    box(0, x, (10.4 + y + r) / 2, z, 0.007, 10.4 - y - r, 0.007, 0x507784);
    box(0, x, y + r, z, 0.056, 0.043, 0.056, metal);
  }
  scene.add(flush());
  scene.add(retro.mobile());
  // The curved display at the entrance carries the six latest saves. Its
  // index plates are drawn from bibliographic data, not publisher artwork.
  let featured = [],
    signature = "[]",
    plates;
  function setPapers(papers) {
    const entries = papers.slice(0, 6);
    const next = JSON.stringify(
      entries.map(({ paper_id, paper: p }) => [
        paper_id,
        p.title,
        p.year,
        p.authors[0],
      ]),
    );
    if (next === signature) return false;
    signature = next;
    featured = entries.map((e) => e.paper_id);
    if (plates) {
      scene.remove(plates);
      for (const part of plates.children) {
        part.geometry.dispose();
        if (part.material !== plain) {
          part.material.map.dispose();
          part.material.dispose();
        }
      }
      plates = null;
    }
    if (!entries.length) return true;
    const cover = paint(1536, 384, (c, w, h) => {
      entries.forEach(({ paper: p }, i) => {
        c.save();
        c.translate(i * 256, 0);
        const ink = [
          "#006cbc",
          "#01796f",
          "#243f92",
          "#0984a8",
          "#477027",
          "#1668a1",
        ][i];
        const g = c.createLinearGradient(0, 0, 150, 390);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.7, "#ecf9ff");
        g.addColorStop(1, "#b6dded");
        c.fillStyle = g;
        c.fillRect(0, 0, 256, h);
        c.fillStyle = ink;
        c.fillRect(0, 0, 256, 49);
        c.fillStyle = "white";
        c.font = "bold 16px sans-serif";
        c.fillText("PAPER DEN    /    0" + (i + 1), 22, 32);
        c.fillStyle = "#10324a";
        c.font = "bold 23px sans-serif";
        // Wrap long CJK titles and Latin words within the same plate.
        const lines = [];
        let line = "";
        for (const token of p.title.match(/[a-zA-Z0-9'-]+|./gu) || []) {
          if (line && c.measureText(line + token).width > 207) {
            lines.push(line);
            line = "";
          }
          line += line ? token : token.trimStart();
        }
        if (line) lines.push(line);
        lines
          .slice(0, 6)
          .forEach((text, k) =>
            c.fillText(
              text + (k === 5 && lines.length > 6 ? "…" : ""),
              22,
              89 + k * 29,
              211,
            ),
          );
        c.fillStyle = ink;
        c.font = "17px sans-serif";
        c.fillText(
          [p.authors[0], p.year].filter(Boolean).join("  ·  "),
          22,
          275,
          207,
        );
        c.beginPath();
        c.moveTo(0, 305);
        c.bezierCurveTo(85, 412, 173, 239, 256, 310);
        c.lineTo(256, 384);
        c.lineTo(0, 384);
        c.fill();
        c.fillStyle = "#6affee77";
        c.beginPath();
        c.moveTo(0, 357);
        c.bezierCurveTo(91, 260, 200, 425, 256, 315);
        c.lineTo(256, 384);
        c.lineTo(0, 384);
        c.fill();
        c.fillStyle = "#10283840";
        c.fillRect(0, 0, 9, h);
        c.restore();
      });
    });
    entries.forEach((_, i) => {
      const a = -0.382 - i * 0.046,
        y = 1.493;
      const edge = (s, t) => coord(a, s * 0.201, y + t * 0.303, 9.727);
      quad(cover, [edge(1, -1), edge(-1, -1), edge(-1, 1), edge(1, 1)], white, [
        (i + 0.006) / 6,
        0,
        (i + 0.994) / 6,
        1,
      ]);
      box(a, 0, y, 9.76, 0.41, 0.62, 0.06, 0xe7f8ff);
      box(a, 0, y - 0.32, 9.743, 0.435, 0.028, 0.135, 0x70c5d6);
    });
    plates = flush();
    scene.add(plates);
    return true;
  }
  function paperAt(ray) {
    if (!plates || !plates.visible) return;
    ray.far = 5.2;
    const hit = ray.intersectObject(plates.children[0])[0];
    if (hit) return featured[Math.floor(hit.faceIndex / 2)];
  }
  return {
    scene,
    setPapers,
    paperAt,
    hitsBooks(ray) {
      // Only the near faces of the stacks are selectable, never the shelves across the atrium.
      ray.far = 5.2;
      return sections.some(
        (s) =>
          s.structure.visible &&
          ray.intersectObject(s.structure, true).length > 0,
      );
    },
    update(a, r, f, camera, eco) {
      cull(camera);
      if (plates)
        plates.visible = f < 0.5 && r > 7 && Math.abs(wrap(a + 0.49)) < 1.13;
      for (const s of sections) {
        let d = Math.abs(wrap(s.a + bay / 2 - a));
        const close = Math.abs(s.f - f) < 0.65;
        s.structure.visible = close && d < 1.85;
        s.books.visible = close && d < (r < 6.3 ? 0.61 : eco ? 1.05 : 1.31);
        s.far.visible = !s.books.visible;
        // Outer walls and prints are hidden by the slabs when viewed from another floor.
        s.windows.visible = Math.abs(s.f - f) < 1.1;
        const nearby = close && Math.abs(wrap(s.a - a)) < 1.31;
        if (nearby && !s.room) {
          const suite = retro.room(s.k);
          if ([0, 2, 5, 7, 9, 13, 16, 22].includes(s.k))
            suite.add(greenery.clone());
          s.room = mount(suite, s.a, s.f * rise);
        }
        if (s.room) s.room.visible = nearby;
      }
    },
  };
}
