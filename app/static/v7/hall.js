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
      "efede9 f7f6f5 ece8dd dbd6d1 c8bfb5 f7f4ed bda584 a48667 7d7468 413e3b 545759 987762 cecccc d0bba0 afaea7 32373c e9dfce e7e3d9 ffffff ffffff b5bfbe c9beb0 a55344 889194".split(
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
  const view = material(
    new T.TextureLoader().load("../v6/light.jpg", () =>
      window.dispatchEvent(new Event("resize")),
    ),
  );
  view.map.wrapS = T.RepeatWrapping;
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
  sheer.opacity = 0.72;
  const glass = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    vertexShader: `varying vec3 p,n;void main(){
   p=(modelMatrix*vec4(position,1.)).xyz;n=mat3(modelMatrix)*normal;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 p,n;void main(){
   vec3 v=normalize(p-cameraPosition),r=reflect(v,normalize(n));
   float f=pow(1.-abs(dot(v,normalize(n))),3.);
   vec3 q=p+r*2.7;
   float strip=1.-smoothstep(.02,.13,abs(fract(q.x*.65+q.z*.47)-.5));
   float pane=1.-smoothstep(.32,.34,abs(fract(q.x*.65+q.z*.47)-.5));
   float light=smoothstep(.35,.65,r.y)+strip*.52+pane*.18;
   light+=smoothstep(.41,.42,r.y)*(1.-smoothstep(.66,.67,r.y))*pane*.65;
   gl_FragColor=vec4(mix(vec3(.7,.79,.85),vec3(1.),min(1.,f+light)),.07+.59*f+.32*light);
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
  const metal = 0x969794;
  function shelves(r, sign) {
    const a = 0.117,
      b = bay - a;
    const back = r - sign * 0.355;
    arc(a, b, back, back, 0, 3.12, sign === 1 ? plaster : glass);
    arc(a, b, r, r, 0, 0.095, plain, 0x625d59);
    arc(a, b, r, r, 2.85, 3.12, plaster);
    for (let j = 0; j <= 8; j++) {
      const y = 0.1 + j * 0.343;
      arc(a, b, back, r, y, y, plain, 0xf8f9fc);
      arc(a, b, back, r, y - 0.022, y - 0.022, plain, 0xcaced1);
      arc(a, b, r, r, y - 0.023, y, plain, [0xc5cad0, 0xc5cad0, white, white]);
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
  shelves(7.36, 1);
  shelves(9.82, -1);
  arc(0, bay, 7.24, 9.94, 0, 0, carpet);
  arc(0, bay, 7.01, 10.22, 3.12, 3.12, ceiling, white, 1.5);
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) * bay) / 4;
    box(a, 0, 3.109, 8.56, 0.605, 0.017, 1.22, 0xd6d7d7);
    patch(a, 0, 3.097, 8.56, 0.596, 1.209, plain);
    for (let s of [7.44, 9.71])
      box(a, 0, 3.105, s, 0.63, 0.016, 0.038, 0x979da1);
  }
  const passage = flush();
  books(7.36, 1);
  books(9.82, -1);
  const volumes = flush();
  // Radial reading rooms, full-height window reveals and the open gallery.
  const B = bay / 2;
  arc(-B, B, 9.94, 16, 0, 0, carpet, 0xf7f5f0, 2);
  arc(-B, B, 10.22, 16, 3.12, 3.12, ceiling, white, 2);
  arc(-B, B, 6.2, 7.24, 0, 0, plaster);
  arc(-B, B, 6.2, 7.01, 3.12, 3.12, plain, 0xd4d5d7);
  arc(-B, B, 6.2, 6.2, 3.12, rise, plain, 0xe4e3e0);
  for (let s of [-1, 1]) {
    arc(s * 0.101, s * B, 10.24, 10.24, 0, 3.12, glass);
    box(s * 0.102, 0, 1.57, 10.02, 0.045, 3.14, 0.46, metal);
    box(s * 0.103, 0, 1.56, 7.18, 0.04, 3.12, 0.42, metal);
    arc(s * 0.102, s * B, 6.985, 6.985, 0, 3.12, plaster);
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
  for (let i = -4; i <= 4; i++)
    box((i * B) / 4, 0, 1.57, 15.9, 0.064, 3.14, 0.17, 0xbdbec1);
  for (let j = 0; j < 7; j++) {
    for (const s of [-1, 1]) {
      const lo = 0.126 * s,
        hi = (B - 0.012) * s;
      const y = 0.24 + j * 0.36;
      arc(lo, hi, 6.86, 6.985, y, y, plain);
      arc(lo, hi, 6.86, 6.86, y - 0.032, y, plain, 0xedeeef);
      for (let t = 0.132; t < B - 0.022; t += 0.007) {
        const h = 0.19 + rand() * 0.137;
        const idx = Math.floor(rand() * 256),
          u = (idx % 32) / 32,
          v = 1 - Math.floor(idx / 32) / 8;
        quad(
          atlas,
          [
            coord(s * t, 0, y, 6.88),
            coord(s * (t + 0.0068), 0, y, 6.88),
            coord(s * (t + 0.0068), 0, y + h, 6.88),
            coord(s * t, 0, y + h, 6.88),
          ],
          0xd6d5d3,
          [u, v - 0.125, u + 0.03125, v],
        );
      }
    }
  }
  const shell = flush();
  function curvedBack(x, r, s, col) {
    for (let i = 0; i < 20; i++) {
      const strip = (j, h, d) => {
        const u = j / 10 - 1;
        return [
          x + u * 0.243,
          0.46 + h * (0.382 - 0.052 * u ** 6),
          r + s * (0.19 + 0.08 * h - 0.117 * u * u + d),
        ];
      };
      for (let d of [0, 0.028])
        quad(
          plain,
          [
            strip(i, 0, d),
            strip(i + 1, 0, d),
            strip(i + 1, 1, d),
            strip(i, 1, d),
          ],
          dim(col, 0.92 + 0.08 * Math.cos(i * 0.21)),
        );
      quad(
        plain,
        [
          strip(i, 1, 0),
          strip(i + 1, 1, 0),
          strip(i + 1, 1, 0.028),
          strip(i, 1, 0.028),
        ],
        col,
      );
    }
  }
  function furniture(type) {
    const w = [4, 3.85, 3.3, 3.95][type];
    patch(0, 0, 0.006, 13.45, 6.9, 4.55, shade);
    box(0, 0, 0.74, 13.45, w, 0.055, 1.18, white, type === 1 ? plain : wood);
    for (let s of [-1, 1]) {
      box(0, s * (w / 2 - 0.18), 0.36, 13.45, 0.075, 0.72, 1, metal);
      box(0, s * 1.22, 2.56, 13.45, 0.009, 1.12, 0.009, metal);
      for (let x of [-1.14, 0, 1.14]) {
        const r = 13.45 + s * 0.886;
        patch(0, x, 0.009, r, 1.05, 0.87, shade);
        for (let dx of [-0.2, 0.2])
          for (let dz of [-0.17, 0.17])
            box(0, x + dx, 0.21, r + dz, 0.026, 0.42, 0.026, 0x514c48);
        const fabric = [0x9a938b, 0x616b72, 0xb0987f, 0x65756e][type];
        box(0, x, 0.444, r, 0.48, 0.07, 0.45, fabric);
        curvedBack(x, r, s, fabric);
        if (type === 1) {
          box(0, x, 0.91, 13.45 + s * 0.17, 0.065, 0.29, 0.055, metal);
          box(0, x, 1.121, 13.45 + s * 0.18, 0.516, 0.31, 0.035, 0x393e42);
          box(0, x, 0.78, 13.45 + s * 0.435, 0.33, 0.02, 0.13, metal);
        } else
          for (let k = 0; k < type + 1; k++)
            box(
              0.002 * k,
              x,
              0.787 + 0.04 * k,
              13.45 + s * 0.32,
              0.253,
              0.039,
              0.18,
              pick([0xdbd3c8, 0x746760, white]),
            );
      }
    }
    for (const x of [-1.14, 0, 1.14]) {
      patch(0, x, 0.769, 13.45, 0.7, 0.41, shade);
      box(0, x, 0.78, 13.45, 0.215, 0.022, 0.095, metal);
      box(0, x, 0.931, 13.45, 0.019, 0.31, 0.019, 0x4f4a46);
      box(0, x, 1.09, 13.45, 0.453, 0.037, 0.085, 0x62605c);
      patch(0, x, 1.071, 13.45, 0.45, 0.083, plain);
    }
    box(0, 0, 1.96, 13.45, 3.25, 0.077, 0.121, 0x56524e);
    patch(0, 0, 1.917, 13.45, 3.21, 0.103, plain);
    for (let s of [-1, 1]) {
      const a = s * B;
      for (let k = 0; k < 7; k++) {
        box(a, -s * 0.24, 0.17 + k * 0.345, 13.35, 0.38, 0.033, 4.55);
        for (let j = 0; j < 85; j++) {
          let h = 0.18 + rand() * 0.12;
          box(
            a,
            -s * 0.24,
            0.19 + k * 0.345 + h / 2,
            11.18 + j * 0.051,
            0.27,
            h,
            0.046,
            pick([0xb9b3aa, 0x827567, 0xebebe9, 0xc7bfb6, 0x5b5753]),
          );
        }
      }
    }
    return flush();
  }
  const interiors = [0, 1, 2, 3].map(furniture),
    sections = [];
  const signs = paint(1024, 1536, (c, w, h) => {
    rooms.flat().forEach((name, i) => {
      const x = (i % 4) * 256,
        y = Math.floor(i / 4) * 256;
      c.fillStyle = "#f5f5f4";
      c.fillRect(x, y, 256, 256);
      c.fillStyle = "#37393a";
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
      mount(shell, a, y);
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
        structure: mount(passage, a, y),
        books: mount(volumes, a, y),
        room: mount(interiors[(i + f) % 4], a, y),
      });
    }
  // Two half-turn stair flights with solid treads and laminated glass balustrades.
  function rail(a, b, r, y) {
    arc(a, b, r, r, y, y + 1.04, glass);
    arc(a, b, r, r, y + 1.04, y + 1.08, plain, metal);
    arc(a, b, r, r, y, y + 0.062, plain, metal);
    for (let t = a; t < b; t += 0.19)
      box(t, 0, y + 0.51, r, 0.023, 1.02, 0.023, metal);
  }
  for (let f = 0; f < 3; f++) {
    const a = f * PI,
      y = f * rise;
    arc(a - start, a + start, 4.25, 6.22, y, y, plain, 0xe2dfda);
    arc(a - start, a + start, 4.25, 4.25, y - 0.22, y, plain, 0xbdbbb7);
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
      arc(l, h, 4.25, 6.18, H, H, plain, 0xe6e3de);
      box(l, 0, H - 0.114, 5.215, 0.012, 0.228, 1.93, 0xc7c5c2);
      arc(l, h, 4.25, 4.25, H - 0.225, H, plain, 0xc4c3bf);
      arc(l, h, 4.25, 4.25, H, H + 1, glass);
      arc(l, h, 4.25, 4.25, H + 1, H + 1.052, plain, metal);
      if (j % 2 === 0) box(l, 0, H + 0.5, 4.25, 0.024, 1, 0.024, metal);
      arc(l, h, 4.25, 6.18, H - 0.225, H - 0.225, plain, 0xc0c0bf);
    }
  }
  arc(0, 2 * PI, 0, 6.2, -0.24, -0.24, plaster);
  arc(0, 2 * PI, 0, 6.2, 10.4, 10.4, plain);
  for (let i = 0; i < 20; i++)
    box((i * PI) / 10, 0, 10.33, 3.1, 0.046, 0.12, 6.2, metal);
  scene.add(flush());
  return {
    scene,
    update(a, r, f) {
      for (const s of sections) {
        let d = Math.abs(wrap(s.a + bay / 2 - a));
        const close = Math.abs(s.f - f) < 0.65;
        s.structure.visible = close && d < 1.85;
        s.books.visible = close && d < 1.31;
        s.room.visible = close && Math.abs(wrap(s.a - a)) < 0.86;
      }
    },
  };
}
