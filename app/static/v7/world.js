async function world(T, files, renderer) {
  const [cfg, bytes] = await Promise.all([
    files.layout || fetch("../v6/layout.json").then((r) => r.json()),
    files.mesh
      ? Uint8Array.from(atob(files.mesh), (c) => c.charCodeAt(0)).buffer
      : fetch("../v6/interior.bin").then((r) => r.arrayBuffer()),
  ]);
  const room = new T.Scene();
  const surface = new T.MeshBasicMaterial({ side: T.DoubleSide });
  let offset = 0;
  for (const [name, positionLength, indexLength] of cfg.groups) {
    const geo = new T.BufferGeometry();
    geo.setAttribute(
      "position",
      new T.BufferAttribute(new Float32Array(bytes, offset, positionLength), 3),
    );
    offset += positionLength * 4;
    geo.setIndex(
      new T.BufferAttribute(new Uint32Array(bytes, offset, indexLength), 1),
    );
    offset += indexLength * 4;
    const mesh = new T.Mesh(geo, surface);
    mesh.name = name;
    room.add(mesh);
  }
  if (offset !== bytes.byteLength) throw Error("Scene data incomplete");
  const load = (url) => new T.TextureLoader().loadAsync(url);
  const [raw, sky, display] = await Promise.all([
    files.surface
      ? Uint8Array.from(atob(files.surface), (c) => c.charCodeAt(0)).buffer
      : fetch("../v6/surface.bin").then((r) => r.arrayBuffer()),
    load(files.sky || "../v6/panorama.jpg"),
    load(files.display || "../v5/sky.jpg"),
  ]);
  const scene = new T.Scene();
  sky.colorSpace = display.colorSpace = T.SRGBColorSpace;
  sky.mapping = T.EquirectangularReflectionMapping;
  scene.environment = scene.background = sky;
  scene.backgroundIntensity = 1.37;
  scene.fog = new T.FogExp2(0xd6f5ff, 0.01);
  const sun = new T.DirectionalLight(0xfff4d4, 2.36);
  sun.position.set(38, 55, -21);
  sun.target.position.set(0, 0, -5);
  scene.add(sun, sun.target, new T.HemisphereLight(0xe8faff, 0x9bd5ff, 1.18));
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -34,
    right: 34,
    bottom: -34,
    top: 34,
    near: 0.1,
    far: 116,
  });
  const shadowSize = matchMedia("(pointer:coarse)").matches ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.normalBias = 0.023;
  sun.shadow.bias = -0.00055;
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const glass = {
    Aquamarine: 0.29,
    "Low iron": 0.035,
    Crystal: 0.19,
    "Apple glass": 0.46,
    "Soap film": 0.06,
  };

  const furniture = {
    Notes: new T.Group(),
    Reading: new T.Group(),
    Search: new T.Group(),
  };
  let attr = 0;
  for (const [zone] of cfg.groups) {
    const base = room.getObjectByName(zone).geometry;
    for (const [
      name,
      color,
      roughness,
      metalness,
      start,
      count,
      first,
      size,
    ] of cfg.surfaces[zone]) {
      const g = new T.BufferGeometry(),
        norm = new Int8Array(count * 3),
        ao = new Uint8Array(count * 3);
      const vertex = new Uint8Array(raw, attr, 4 * count);
      attr += 4 * count;
      if (!furniture[zone]) continue;
      for (let i = 0; i < count; i++) {
        norm.set(vertex.subarray(i * 4, i * 4 + 3), 3 * i);
        ao.fill(vertex[4 * i + 3], 3 * i, 3 * i + 3);
      }
      g.setAttribute("normal", new T.BufferAttribute(norm, 3, true));
      g.setAttribute("color", new T.BufferAttribute(ao, 3, true));
      const p = new T.BufferAttribute(
        base.attributes.position.array.subarray(start * 3, (start + count) * 3),
        3,
      );
      g.setAttribute("position", p);
      g.setIndex(
        new T.BufferAttribute(
          Uint16Array.from(
            base.index.array.subarray(first, first + size),
            (x) => x - start,
          ),
          1,
        ),
      );
      const tint = new T.Color(...color.map((c) => Math.pow(c / 255, 2.2)));
      const clear = name in glass;
      let m = new T.MeshStandardMaterial({
        color: tint,
        vertexColors: true,
        roughness,
        metalness,
        side: T.DoubleSide,
        envMapIntensity: 0.68,
      });
      if (clear) {
        m.transparent = true;
        m.depthWrite = false;
        m.opacity = glass[name];
        m.envMapIntensity = 1.4;
        m.forceSinglePass = true;
        m.onBeforeCompile = (s) => {
          s.fragmentShader = s.fragmentShader.replace(
            "#include <opaque_fragment>",
            `
         float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.4);
         diffuseColor.a+=rim*.46;
         outgoingLight+=vec3(.16,.36,.45)*rim;
         #include <opaque_fragment>`,
          );
        };
      }
      if (zone === "Reading" && name === "Crystal") {
        // Keep the flat faces of the coffee table from inheriting curved rim normals.
        for (let i = 0; i < count; i++) {
          const y = p.getY(i);
          if (
            [0.13, 0.176, 0.462, 0.508].some((h) => Math.abs(y - h) < 0.0002)
          ) {
            norm[3 * i] = norm[3 * i + 2] = 0;
            norm[3 * i + 1] = y < 0.16 || (y > 0.4 && y < 0.48) ? -127 : 127;
          }
        }
      }
      if (name === "Skylight") {
        const uv = [];
        for (let i = 0; i < count; i++)
          uv.push(
            zone === "Search"
              ? 0.5 - p.getZ(i) / 3.8 - 5.355 / 3.8
              : 0.5 + (p.getX(i) - 3.87) / 1.5,
            zone === "Search"
              ? 0.5 + (p.getY(i) - 2.41) / 2.2
              : 0.5 + (p.getY(i) - 1.54) / 0.835,
          );
        g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
        m = new T.MeshBasicMaterial({ map: display, side: T.DoubleSide });
      }
      if (name === "Cove" || name === "Lightguide")
        m.emissive.copy(tint).multiplyScalar(1.3);
      const o = new T.Mesh(g, m);

      furniture[zone].add(o);
      o.castShadow = !clear;
      o.receiveShadow = true;
    }
  }
  const pearl = new T.MeshStandardMaterial({
    color: 0xecffff,
    roughness: 0.21,
    metalness: 0.15,
  });
  const lit = new T.MeshBasicMaterial({ color: 0xeaffff });
  const teal = new T.MeshStandardMaterial({
    color: 0x32bdd0,
    metalness: 0.35,
    roughness: 0.14,
  });
  const lawn = new T.MeshStandardMaterial({ color: 0x7fba43 });
  function place(g, m, x, y, z) {
    const o = new T.Mesh(g, m);
    scene.add(o);
    o.position.set(x, y, z);
    return o;
  }
  function loop(m, x, y, z, r, t) {
    const o = place(new T.TorusGeometry(r, t, 8, 112), m, x, y, z);
    o.rotation.x = Math.PI / 2;
    return o;
  }
  // A distant, translucent day planet and its rings.
  const planet = place(
    new T.SphereGeometry(38, 64, 40),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 n;varying vec3 p;void main(){
      n=normalMatrix*normal; p=(modelViewMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 n;varying vec3 p;void main(){
      float f=clamp(dot(normalize(n),normalize(-p)),0.,1.);
      float light=smoothstep(-.85,.76,dot(normalize(n),normalize(vec3(-.8,.7,.35))));
      float glow=pow(1.-f,1.6);
      vec3 col=mix(vec3(.12,.47,.85),vec3(.95,1.,1.),light)+glow*.46;
      gl_FragColor=vec4(col,.37+.42*light+.19*glow);
      #include <colorspace_fragment>
    }`,
    }),
    55,
    50,
    -164,
  );
  const iceBand = new T.MeshBasicMaterial({
    color: 0xe6ffff,
    transparent: true,
    opacity: 0.64,
    side: T.DoubleSide,
    depthWrite: false,
    fog: false,
  });
  for (const [r, w] of [
    [17, 0.22],
    [17.55, 1.64],
    [19.61, 0.32],
    [20.55, 0.09],
  ]) {
    const band = place(
      new T.RingGeometry(r, r + w, 144),
      iceBand,
      ...planet.position.toArray(),
    );
    band.scale.setScalar(2.7);
    band.rotation.order = "ZXY";
    band.rotation.z = 0.245;
    band.rotation.x = 1.33;
  }
  let seed = 9842;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const V = (...p) => new T.Vector3(...p);
  const standard = (color, roughness = 0.32, metalness = 0.18, options = {}) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, ...options });
  const crystal = standard(0x74e1fa, 0.12, 0.41, {
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: T.DoubleSide,
    envMapIntensity: 2,
  });
  const silver = standard(0xcdebef, 0.16, 0.85),
    ink = standard(0x095a76),
    gold = standard(0xffcf78, 0.22, 0.64);
  const bead = new T.SphereGeometry(1, 8, 6),
    sphere = new T.SphereGeometry(1, 32, 20),
    cube = new T.BoxGeometry(),
    disc = new T.CylinderGeometry(1, 1, 1, 96);
  const groups = [scene];
  // Batch repeating architecture and books per wing. Local -Z points away from the tree.
  for (let i = 1; i <= 8; i++) {
    const g = new T.Group();
    g.rotation.y = -angle(i);
    scene.add(g);
    groups.push(g);
  }
  const batches = new Map();
  function piece(i, g, m, x, y, z, w, h, l, ry = 0, rx = 0, rz = 0) {
    const key = [i, g.id, m.id].join("/");
    if (!batches.has(key)) batches.set(key, { i, g, m, list: [] });
    const mat = new T.Matrix4().compose(
      V(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, "YXZ")),
      V(w, h, l),
    );
    batches.get(key).list.push(mat);
  }
  const box = (i, m, ...args) => piece(i, cube, m, ...args),
    ball = (i, m, ...args) =>
      piece(i, args[3] < 0.12 ? bead : sphere, m, ...args);
  const cyl = (i, m, x, y, z, r, h) => piece(i, disc, m, x, y, z, r, h, r);
  function ring(i, m, x, y, z, r, w) {
    const o = loop(m, x, y, z, r, w);
    groups[i].add(o);
    return o;
  }
  function tube(i, m, points, w) {
    const o = place(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => V(...p))),
        36,
        w,
        8,
      ),
      m,
      0,
      0,
      0,
    );
    groups[i].add(o);
    return o;
  }
  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c.getContext("2d");
  }
  function tex(c) {
    const t = new T.CanvasTexture(c.canvas);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  // Shelf faces use an atlas of individually painted bindings, with projecting trim and bookends.
  const bindings = [];
  for (let k = 0; k < 5; k++) {
    const c = canvas(1536, 1024);
    c.fillStyle = "#16384b";
    c.fillRect(0, 0, 1536, 1024);
    for (let row = 0; row < 8; row++) {
      const y = row * 128;
      for (let x = 0; x < 1536;) {
        const w = 10 + rand() * 26,
          h = 82 + rand() * 38;
        const hue = [186, 198, 211, 159, 39, 24, 98, 201, 210, 184][
          Math.floor(rand() * 10)
        ];
        const grad = c.createLinearGradient(x, 0, x + w, 0);
        const l = 22 + rand() * 49;
        for (const [at, diff] of [
          [0, -23],
          [0.16, 7],
          [0.35, 0],
          [0.84, -5],
          [1, -24],
        ])
          grad.addColorStop(
            at,
            "hsl(" +
              hue +
              ", " +
              (25 + rand() * 36) +
              "%, " +
              (l + diff) +
              "%)",
          );
        c.fillStyle = grad;
        c.fillRect(x, y + 122 - h, w, h);
        c.fillStyle = rand() < 0.5 ? "#fff5b9bb" : "#eaffffb0";
        c.fillRect(x + 2, y + 127 - h, w - 4, 2);
        if (rand() < 0.65) c.fillRect(x + 1, y + 109, w - 2, 3);
        for (let a = 0; a < 5; a++)
          c.fillRect(
            x + 4,
            y + 137 - h + a * 3,
            (w - 7) * (0.45 + rand() * 0.5),
            1.3,
          );
        x += w + 0.6;
      }
      const shadow = c.createLinearGradient(0, y, 0, y + 128);
      shadow.addColorStop(0, "#05172dba");
      shadow.addColorStop(0.48, "#07517700");
      shadow.addColorStop(1, "#001c3e55");
      c.fillStyle = shadow;
      c.fillRect(0, y, 1536, 124);
      c.fillStyle = "#b9e5e6";
      c.fillRect(0, y + 122, 1536, 6);
    }
    bindings.push(standard(0xffffff, 0.53, 0.02, { map: tex(c) }));
  }
  function shelf(i, x, y, z, w, a = 0, detail = false) {
    const part = (m, u, v, f, b, h, d) =>
      box(
        i,
        m,
        x + u * cos(a) + f * sin(a),
        y + v,
        z - u * sin(a) + f * cos(a),
        b,
        h,
        d,
        a,
      );
    part(bindings[Math.floor(rand() * 5)], 0, 1.8, 0, w, 3.52, 0.59);
    for (const sign of [-1, 1])
      part(pearl, sign * w * 0.5, 1.8, 0, 0.117, 3.64, 0.84);
    for (const v of [0.05, 3.59]) part(pearl, 0, v, 0, w + 0.14, 0.14, 0.87);
    part(lit, 0, 3.49, 0, w, 0.035, 0.77);
    if (detail)
      for (let n = 1; n < 8; n++)
        part(n === 4 ? teal : pearl, 0, 0.045 + n * 0.44, 0, w, 0.043, 0.76);
  }
  const floor = place(
    new T.CircleGeometry(29, 144),
    standard(0xe1f8ff, 0.18, 0.15),
    0,
    0,
    0,
  );
  floor.rotation.x = -pi / 2;
  floor.receiveShadow = true;
  ring(0, pearl, 0, -0.35, 0, 28.8, 0.42);
  for (const r of [7.35, 8, 8.14, 12.5, 18, 22, 24.8, 28.8])
    ring(0, r === 8 ? teal : silver, 0, 0.002, 0, r, r === 8 ? 0.065 : 0.019);
  const arcGeo = new T.CylinderGeometry(27, 27, 1, 144, 1, true);
  const atriumGlass = place(arcGeo, crystal, 0, 16.3, 0);
  atriumGlass.scale.y = 18;
  for (let n = 0; n < 32; n++) {
    const a = ((n + 0.5) * tau) / 32,
      x = sin(a),
      z = cos(a);
    if (n % 4 === 1 || n % 4 === 2) {
      for (let j = 0; j < 6; j++)
        shelf(0, x * 26, j * 4.6, z * 26, 5.08, a, true);
    }
    if (n % 2 === 0) {
      const b = ((n + 1) * tau) / 32,
        u = sin(b),
        v = cos(b);
      cyl(0, pearl, u * 25.27, 13, v * 25.27, 0.27, 26);
      cyl(0, silver, u * 24.97, 13, v * 24.97, 0.074, 26);
      tube(
        0,
        pearl,
        [
          [u * 25.27, 19, v * 25.27],
          [u * 24, 25, v * 24],
          [u * 17, 31, v * 17],
          [u * 9.5, 33, v * 9.5],
        ],
        0.21,
      );
    }
  }
  for (let j = 1; j <= 6; j++) {
    const y = j * 4.6 - 0.38;
    const deck = place(new T.RingGeometry(22.4, 28, 112), pearl, 0, y, 0);
    deck.rotation.x = pi / 2;
    deck.material.side = T.DoubleSide;
    ring(0, pearl, 0, y, 0, 22.45, 0.36);
    ring(0, teal, 0, y - 0.04, 0, 22.11, 0.115);
    ring(0, lit, 0, y + 0.075, 0, 22.08, 0.052);
    ring(0, silver, 0, y + 1.32, 0, 22.51, 0.065);
    const rail = place(arcGeo, crystal, 0, y + 0.82, 0);
    rail.scale.set(0.832, 1, 0.832);
  }
  for (const r of [9, 9.5, 10.1, 14])
    ring(0, r === 9.5 ? lit : pearl, 0, 33 - (r - 9) * 0.16, 0, r, 0.15);
  for (let j = 0; j < 3; j++) {
    const hoop = ring(
      0,
      j === 1 ? teal : lit,
      0,
      16.7 + j * 1.35,
      0,
      11.5 + j * 1.7,
      0.072,
    );
    hoop.rotation.z = 0.12;
    hoop.rotation.x += 0.13 * j;
  }
  // Walk between the bookcases lining the entrance.
  for (const i of [1, 2, 3, 4, 5, 6, 7, 8])
    for (const s of [-1, 1]) {
      const x = 5.45 * s;
      for (let k = 0; k < 2; k++)
        for (let j = 0; j < (i === 1 ? 1 : 2); j++)
          shelf(i, x, j * 3.64, -16.75 - 4.95 * k, 4.94, pi / 2, true);
    }
  // Reflecting pool, root island and fine concentric ripples.
  const water = standard(0x16c5d6, 0.085, 0.44, { envMapIntensity: 1.55 });
  cyl(0, water, 0, 0.12, 0, 6.96, 0.23);
  cyl(0, lawn, 0, 0.18, 0, 3.2, 0.56);
  ring(0, pearl, 0, 0.21, 0, 7, 0.245);
  ring(0, lit, 0, 0.34, 0, 6.8, 0.044);

  water.onBeforeCompile = (s) => {
    s.uniforms.uTime = seconds;
    s.fragmentShader =
      "uniform float uTime;\n" +
      s.fragmentShader.replace(
        "#include <normal_fragment_maps>",
        `
      #include <normal_fragment_maps>
      vec2 p=(vec4(-vViewPosition,1.)*viewMatrix).xz;
      float t=uTime*.95;
      vec2 ripple=sin(p*8.+t+sin(p.yx*3.-t))+.4*cos(p.yx*16.+2.*t);
      normal=normalize(normal+mat3(viewMatrix)*vec3(ripple.x,0.,ripple.y)*.099);
    `,
      );
  };
  const barkTex = canvas(128, 512);
  barkTex.fillStyle = "#685447";
  barkTex.fillRect(0, 0, 128, 512);
  for (let j = 0; j < 1500; j++) {
    barkTex.fillStyle = rand() < 0.5 ? "#33201242" : "#c1a78c37";
    barkTex.fillRect(rand() * 128, rand() * 512, rand() * 2, rand() * 96);
  }
  const bark = standard(0xffffff, 0.88, 0.01, { map: tex(barkTex) });
  const twig = new T.CylinderGeometry(0.59, 1, 1, 12, 9);
  const wood = twig.attributes.position;
  for (let n = 0; n < wood.count; n++) {
    const y = wood.getY(n) + 0.5,
      x = wood.getX(n),
      z = wood.getZ(n);
    const factor = 1 + 0.09 * sin(atan2(x, z) * 5 + 2 * y);
    wood.setXYZ(
      n,
      x * factor + 0.28 * sin(pi * y),
      y - 0.5,
      z * factor + 0.24 * sin(tau * y),
    );
  }
  twig.computeVertexNormals();
  function limb(a, b, r) {
    const d = b.clone().sub(a),
      p = a.clone().lerp(b, 0.5);
    const e = new T.Euler().setFromQuaternion(
      new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()),
      "YXZ",
    );
    piece(
      0,
      twig,
      bark,
      ...p.toArray(),
      r,
      d.length() + r * 0.36,
      r,
      e.y,
      e.x,
      e.z,
    );
  }
  const leaves = canvas(256, 256);
  for (let j = 0; j < 500; j++) {
    const a = rand() * tau,
      t = Math.sqrt(rand()),
      x = 128 + cos(a) * t * 113,
      y = 128 + sin(a) * t * 107;
    leaves.fillStyle =
      "hsl(" +
      (69 + rand() * 39) +
      ", " +
      (45 + rand() * 40) +
      "%, " +
      (24 + rand() * 38 + (128 - y) * 0.12) +
      "%)";
    leaves.beginPath();
    leaves.ellipse(x, y, 3 + rand() * 7, 1 + rand() * 4, a + rand(), 0, tau);
    leaves.fill();
  }
  const foliage = standard(0xffffff, 0.86, 0, {
    map: tex(leaves),
    alphaTest: 0.42,
    side: T.DoubleSide,
  });
  const spray = new T.PlaneGeometry();
  function branch(p, a, length, r, depth) {
    const end = p
      .clone()
      .add(
        V(sin(a) * length, length * (0.12 + rand() * 0.98), cos(a) * length),
      );
    limb(p, end, r);
    if (depth > 0)
      for (let i = -1; i <= 1; i++)
        branch(
          end,
          a + 0.87 * i + rand() * 0.48,
          length * (0.49 + rand() * 0.31),
          r * 0.59,
          depth - 1,
        );
    else
      for (let i = 0; i < 4; i++)
        piece(
          0,
          spray,
          foliage,
          end.x + rand() - 0.5,
          end.y + rand() - 0.5,
          end.z + rand() - 0.5,
          2.15 + rand(),
          1.6 + rand(),
          1,
          rand() * tau,
          rand() * 1.8 - 0.9,
          rand() - 0.5,
        );
  }
  for (let j = 0; j < 12; j++) {
    const a = j * 2.4,
      h = 3.25 + j * 0.46;
    limb(
      V(2.7 * sin(a), 0.35, 2.7 * cos(a)),
      V(0.55 * sin(a), 1.65, 0.55 * cos(a)),
      0.41,
    );
    const p = V(0.75 * sin(a), h, 0.75 * cos(a));
    limb(V(0.51 * sin(a), 0.12, 0.51 * cos(a)), p, 0.54);
    branch(p, a, 2.05 + rand() * 1.35, 0.46, 3);
  }
  for (let j = 0; j < 95; j++) {
    const a = j * 2.4,
      r = 2.38 + 0.67 * sin(j * 7);
    piece(
      0,
      spray,
      foliage,
      r * sin(a),
      0.66,
      r * cos(a),
      1.36,
      1.1 + 0.39 * cos(a * 7),
      1,
      a,
      0.18,
    );
  }
  const bubble = standard(0xa0ecff, 0.055, 0.63, {
    transparent: true,
    opacity: 0.33,
    depthWrite: false,
    envMapIntensity: 2.5,
  });
  for (let j = 0; j < 55; j++) {
    const a = rand() * tau,
      r = 7 + rand() * 12,
      t = 0.05 + rand() ** 4 * 1.1;
    ball(0, bubble, r * sin(a), 1.1 + rand() * 14, r * cos(a), t, t, t);
  }
  // A single clock drives the local motions. Nothing here advances navigation.
  const seconds = { value: 0 };
  function moving(material, body) {
    material.onBeforeCompile = (s) => {
      s.uniforms.uTime = seconds;
      s.vertexShader =
        "uniform float uTime;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n" + body,
        );
    };
    material.customProgramCacheKey = () => body;
    return material;
  }
  moving(
    foliage,
    `
    vec3 origin = instanceMatrix[3].xyz;
    transformed.x += .016 * sin(origin.x*.93+origin.y+uTime*.88)*uv.y;
    transformed.z += .024 * sin(origin.z+uTime*.61)*uv.y;
  `,
  );
  const drift = moving(
    bubble,
    `
    vec3 base = instanceMatrix[3].xyz;
    transformed.y += .36*sin(uTime*.55+base.z);
    transformed.x += .24*sin(uTime*.42+base.x);
  `,
  );
  // Transparent, backlit surfaces show an iridescent rim at grazing angles.
  const bubbleVertex = drift.onBeforeCompile;
  drift.onBeforeCompile = (s) => {
    bubbleVertex(s);
    s.fragmentShader = s.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      float rim=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.8);
      float glint=smoothstep(.88,.99,dot(normal,normalize(vec3(-.42,.54,.71))));
      outgoingLight += vec3(.28,.72,.95)*rim+vec3(1.7)*glint;
      diffuseColor.a=.08+rim*.79+.48*glint;
      #include <opaque_fragment>`,
    );
  };
  const blades = moving(
    pearl.clone(),
    `
    vec2 hub=vec2(7.*floor(instanceMatrix[3].x/7.+.5),17.);
    vec2 v=instanceMatrix[3].xy-hub;
    float a=uTime*(.32+hub.x*.006);
    mat2 spin=mat2(cos(a),sin(a),-sin(a),cos(a));
    vec2 local=transformed.xy*vec2(.27,4.);
    vec2 adjust=spin*v-v;
    mat2 basis=mat2(normalize(instanceMatrix[0].xy),normalize(instanceMatrix[1].xy));
    transformed.xy=(spin*local+adjust*basis)/vec2(.27,4.);
  `,
  );
  const fishMotion = `
    vec3 center=instanceMatrix[3].xyz;
    float heading=atan(center.x,center.z+76.)+uTime*.082;
    vec3 p=mat3(instanceMatrix)*transformed;
    float tail=sin(uTime*4.4+center.y+4.*p.x)*.06;
    vec3 offset=vec3((9.+p.z+tail)*sin(heading)+p.x*cos(heading),
        .22*sin(center.y+uTime*.72)+p.y,
        (9.+p.z+tail)*cos(heading)-p.x*sin(heading));
    transformed=inverse(mat3(instanceMatrix))*(offset-vec3(center.x,0.,center.z+76.));
  `;
  const shoal = [
    moving(gold.clone(), fishMotion),
    moving(teal.clone(), fishMotion),
  ];
  // Light on the bed of the lagoon and the pool is a blend of two travelling interference fields.
  const waterLight = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uTime: seconds },
    vertexShader: `varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;uniform float uTime;
      void main(){
        vec2 q=p*39.;float t=uTime*.55;
        q+=sin(q.yx*.72+t)+.6*cos(q*1.4-t);
        float a=sin(q.x*1.6+t)+cos(q.y*1.8-t)+.62*sin(dot(q,vec2(1.3,.8))-t);
        float beam=pow(max(0.,1.-abs(a)*.86),5.);
        float edge=1.-smoothstep(.38,.5,length(p-.5));
        gl_FragColor=vec4(.48,.95,1.,(.018+.39*beam)*edge);
      }`,
  });
  // Open-air galleries on rising causeways.
  const dark = standard(0x092f58, 0.25, 0.32),
    track = standard(0x1386ac, 0.25, 0.45);
  const domeGeo = new T.SphereGeometry(1, 48, 24, 0, tau, 0, pi / 2);
  const ocean = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: seconds },
    vertexShader: `varying vec3 n;void main(){n=position;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 n;uniform float uTime;
    void main(){
      float h=clamp(n.y,0.,1.);
      vec2 st=n.xz*6./(.5+h);
      float time=uTime*.44;
      float beam=sin(st.x*2.+sin(3.*st.y+time)+time)*cos(st.y*1.4+sin(time+.8*st.x));
      vec3 col=mix(vec3(.004,.16,.31),vec3(.008,.73,.8),sqrt(h));
      col+=vec3(.39,.61,.7)*(smoothstep(.46,.98,beam)*.5+.44)*h;
      gl_FragColor=vec4(col,.945);
      #include <colorspace_fragment>
    }`,
  });
  const arch = new T.TorusGeometry(1, 0.021, 7, 48, pi);
  for (let i = 1; i <= 8; i++) {
    const h = wings[i][1],
      slope = Math.atan(h / 35),
      length = hypot(h, 35);
    box(i, pearl, 0, -0.21, -28, 8, 0.4, 3);
    box(
      i,
      i === 2 ? teal : i === 3 ? silver : pearl,
      0,
      h / 2 - 0.17,
      -46.5,
      8,
      0.34,
      length + 0.25,
      0,
      slope,
    );
    for (const s of [-1, 1]) {
      box(
        i,
        crystal,
        s * 3.92,
        h / 2 + 0.6,
        -46.5,
        0.085,
        1.4,
        length + 0.2,
        0,
        slope,
      );
      box(
        i,
        silver,
        s * 3.92,
        h / 2 + 1.22,
        -46.5,
        0.12,
        0.09,
        length + 0.22,
        0,
        slope,
      );
      box(i, teal, s * 3.7, h / 2 + 0.018, -46.5, 0.24, 0.04, length, 0, slope);
      box(
        i,
        lit,
        s * 3.65,
        h / 2 + 0.046,
        -46.5,
        0.055,
        0.02,
        length,
        0,
        slope,
      );
    }
    for (let n = 0; n <= 8; n++) {
      const y = (n * h) / 8,
        z = -29 - (35 * n) / 8;
      if (i === 3 || i === 2 || n % 4 === 0) {
        piece(i, arch, i === 3 ? silver : pearl, 0, y, z, 4.16, 6.7, 5);
        if (i === 3) piece(i, arch, lit, 0, y + 0.04, z, 4.05, 6.55, 4);
      }
      if (i === 3)
        for (const s of [-1, 1]) {
          box(i, silver, s * 4.04, y + 2.4, z, 0.12, 4.9, 4.42, 0, slope);
          box(i, lit, s * 3.95, y + 2.36, z, 0.035, 4.8, 0.065);
        }
    }
    cyl(
      i,
      i === 6
        ? dark
        : i === 4
          ? lawn
          : i === 1
            ? standard(0x91b9c9, 0.36, 0.13)
            : pearl,
      0,
      h - 0.46,
      -76,
      14,
      0.9,
    );
    ring(i, teal, 0, h - 0.4, -76, 14, 0.19);
    ring(i, lit, 0, h - 0.18, -76, 13.98, 0.06);
    ring(i, silver, 0, h + 0.012, -76, 11, 0.066);
    if ([2, 3, 6, 7].includes(i)) {
      piece(i, domeGeo, i === 2 ? ocean : crystal, 0, h, -76, 14, 13, 14);
      for (let j = 0; j < 6; j++)
        piece(i, arch, pearl, 0, h, -76, 14, 13, 9, (j * pi) / 6);
      ring(i, lit, 0, h + 11.6, -76, 6.3, 0.09);
    }
  }
  for (const s of [-1, 1]) {
    for (let n = 0; n < 4; n++)
      for (let j = 0; j < 3; j++)
        shelf(1, s * 3.65, j * 3.64, -31.6 - n * 5.2, 5.18, pi / 2, true);

    for (let n = 0; n < 7; n++) {
      for (let k = 0; k < 2; k++)
        for (let j = 0; j < 3; j++)
          shelf(
            1,
            s * (5.4 + k * 4.9),
            j * 3.64,
            -rowDepth(n + 1),
            4.89,
            0,
            true,
          );
    }
    for (let n = 0; n < 28; n++)
      for (let j = 0; j < 3; j++)
        shelf(1, s * 6.8, j * 3.64, -rowDepth(n + 8), 8, 0);
  }
  const flightBooks = [];
  for (let n = 0; n < 24; n++) {
    const angle = rand() * tau;
    flightBooks.push([
      sin(angle) * 2,
      3 + rand() * 5,
      -67 - rand() * 17,
      angle,
    ]);
  }
  function furnishing(i, name, x, y, z) {
    const f = furniture[name].clone();
    f.position.set(x, y, z);
    groups[i].add(f);
  }
  furnishing(1, "Search", 2.95, 0, -49);

  furnishing(3, "Notes", -3.87, 14, -69.3);

  for (const i of [7, 2]) {
    const h = wings[i][1];
    furnishing(i, "Reading", 0.97, h, -72.7);

    for (const s of [-1, 1]) {
      shelf(i, s * 6, h, -78, 5, pi / 2, true);
    }
  }
  const fin = new T.ConeGeometry(0.22, 0.39, 4)
    .scale(1, 1, 0.22)
    .rotateZ(-pi / 2)
    .translate(-0.49, 0, 0);
  for (let n = 0; n < 24; n++) {
    const t = rand(),
      a = rand() * tau;
    ball(
      2,
      bubble,
      11 * sin(a),
      -10 + t * 8,
      -76 + 11 * cos(a),
      0.18,
      0.18,
      0.18,
    );
    const x = sin(a) * 9,
      y = -7 + t * 5,
      z = -76 + cos(a) * 9;
    ball(2, shoal[n % 2], x, y, z, 0.48, 0.2, 0.11);
    piece(2, fin, shoal[n % 2], x, y, z, 1, 1, 1);
  }
  for (let n = 0; n < 36; n++) {
    const a = n * 2.4;
    piece(
      4,
      spray,
      foliage,
      10 * sin(a),
      8.05,
      -76 + 10 * cos(a),
      4,
      2.5,
      1,
      a,
    );
  }
  for (const x of [-7, 0, 7]) {
    const z = -84 + (x ? 4 : 0);
    cyl(4, pearl, x, 12, z, 0.16, 10);
    ball(4, teal, x, 17, z, 0.45, 0.45, 0.45);
    for (let n = 0; n < 3; n++) {
      const a = (n * tau) / 3 + 0.28;
      box(
        4,
        blades,
        x - 2 * sin(a),
        17 + 2 * cos(a),
        z + 0.23,
        0.27,
        4,
        0.09,
        0,
        0,
        a,
      );
    }
  }
  for (let j = 0; j < 17; j++) {
    for (let n = 0; n < 16; n++) {
      if (j < 2 && (n === 0 || n === 1 || n === 15)) continue;
      const a = (n * tau) / 16;
      shelf(5, 12 * sin(a), j * 3.86, -76 + 12 * cos(a), 4.75, a, j < 3);
    }
    ring(5, j % 2 ? teal : pearl, 0, (j + 1) * 3.86, -76, 11.27, 0.15);
  }
  for (let n = 0; n < 110; n++) {
    const a = n * 0.107;
    box(
      5,
      pearl,
      9.4 * sin(a),
      0.18 * n,
      -76 - 9.4 * cos(a),
      2,
      0.135,
      1.08,
      -a,
    );
  }
  for (let n = 0; n < 4; n++) {
    const hoop = ring(6, n % 2 ? lit : gold, 0, 21, -78, 3.2 + n * 0.7, 0.038);
    hoop.rotation.x += n * 0.52;
  }
  ball(6, track, 0, 21, -78, 2.67, 2.67, 2.67);
  for (let n = 0; n < 160; n++) {
    const a = rand() * tau,
      t = (rand() * pi) / 2,
      r = 0.015 + rand() * 0.038;
    ball(
      6,
      lit,
      12 * sin(a) * cos(t),
      16 + 12 * sin(t),
      -76 + 12 * cos(a) * cos(t),
      r,
      r,
      r,
    );
  }
  for (const z of [-77, -79]) box(8, silver, 0, 3.12, z, 125, 0.18, 0.17);
  for (let n = -2; n <= 2; n++) {
    const x = 8.6 * n;
    box(8, pearl, x, 4.87, -78, 8.37, 3.05, 3.3);
    box(8, teal, x, 4, -78, 8.39, 0.5, 3.39);
    for (let k = -2; k <= 2; k++)
      box(8, ink, x + k * 1.6, 5.13, -76.34, 1.42, 1.45, 0.11);
  }
  ball(8, pearl, 21, 4.82, -78, 3.2, 1.5, 1.66);

  for (let n = 0; n < 25; n++) {
    const a = n * 2.4,
      r = 116 + rand() * 63,
      h = -14 + rand() * 40,
      x = r * sin(a),
      z = r * cos(a);
    if (z > 80 && abs(x) < 31) continue;
    ball(0, pearl, x, h, z, 14, 2.5, 14);
    ball(0, lawn, x, h + 0.78, z, 13, 2, 13);
    piece(0, domeGeo, crystal, x, h + 1.8, z, 9, 9, 9);
    ring(0, teal, x, h, z, 14, 0.28);
  }
  // Layered cloud banks, kept below the skyline.
  const cloud = canvas(256, 128);
  for (let n = 0; n < 54; n++) {
    const x = 42 + rand() * 172,
      y = 53 + rand() * 32,
      r = 12 + rand() * 30;
    const g = cloud.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "#ffffffdf");
    g.addColorStop(0.52, "#f2ffff80");
    g.addColorStop(1, "#e6ffff00");
    cloud.fillStyle = g;
    cloud.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const cloudMat = new T.MeshBasicMaterial({
    map: tex(cloud),
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  for (let n = 0; n < 56; n++) {
    const a = n * 2.4,
      r = (cos(a) > 0.9 ? 234 : 128) + rand() * 18;
    piece(
      0,
      spray,
      cloudMat,
      r * sin(a),
      -5 + rand() * 9,
      r * cos(a),
      76,
      28,
      1,
      a,
    );
  }
  const mist = place(
    new T.CylinderGeometry(267, 267, 54, 90, 1, true),
    new T.MeshBasicMaterial({ color: 0xb6edff, side: T.BackSide }),
    0,
    -22,
    0,
  );
  // Recessed individual volumes break up the flush bindings at eye level.
  function spine(color, index) {
    const cover = canvas(96, 384);
    cover.fillStyle = "#" + color.toString(16).padStart(6, "0");
    cover.fillRect(0, 0, 96, 384);
    const g = cover.createLinearGradient(0, 0, 96, 0);
    for (const [p, c] of [
      [0, "#03112bac"],
      [0.18, "#ffffff22"],
      [0.52, "#ffffff00"],
      [0.93, "#04092538"],
      [1, "#000000ab"],
    ])
      g.addColorStop(p, c);
    cover.fillStyle = g;
    cover.fillRect(0, 0, 96, 384);
    cover.fillStyle = index === 7 ? "#294460" : "#ffeac0";
    for (const y of [19, 25, 345, 352]) cover.fillRect(6, y, 84, 2);
    cover.textAlign = "center";
    cover.font = "bold 18px serif";
    cover.fillText("0" + (index + 1), 48, 328);
    cover.translate(42, 173);
    cover.rotate(-pi / 2);
    cover.font = "20px serif";
    cover.fillText(
      [
        "COSMOS",
        "BOTANICA",
        "ECOLOGY",
        "ARCHIVES",
        "GEOMETRY",
        "OPTICS",
        "OCEAN",
        "ATLAS",
      ][index],
      0,
      0,
    );
    return standard(0xffffff, 0.53, 0.045, { map: tex(cover) });
  }
  const covers = [
    0x145986, 0x147b80, 0x8ba645, 0x984921, 0xd9bd79, 0x153667, 0x428da8,
    0xdfe4cf,
  ].map(spine);
  for (const i of [0, 1]) {
    for (const s of [-1, 1])
      for (let k = 0; k < 2; k++)
        for (let row = 0; row < 7; row++) {
          let along = -2.38;
          while (along < 2.35) {
            const w = 0.06 + rand() * 0.088,
              h = 0.26 + rand() * 0.14;
            const x = s * (i ? 3.65 : 5.45),
              z = i ? 31.6 + k * 5.2 : 16.75 + k * 4.95;
            const y = 0.07 + row * 0.44;
            const out = rand() * 0.06;
            const volume = (m, v, height, width, extra) =>
              box(
                i,
                m,
                x - s * (0.315 + out + extra),
                y + v,
                i ? -z + along : z + along,
                0.08,
                height,
                width,
              );
            volume(
              covers[Math.floor(rand() * covers.length)],
              h / 2,
              h,
              w - 0.006,
              0,
            );
            volume(gold, 0.046, 0.009, w * 0.91, 0.004);
            if (rand() < 0.6) volume(gold, h * 0.9, 0.004, w * 0.91, 0.005);
            along += w;
          }
        }
  }
  // Soft contact shadows and pool light.
  const shade = canvas(128, 128),
    fall = shade.createRadialGradient(64, 64, 0, 64, 64, 64);
  fall.addColorStop(0, "#062733ab");
  fall.addColorStop(1, "#04264400");
  shade.fillStyle = fall;
  shade.fillRect(0, 0, 128, 128);
  const shadow = new T.MeshBasicMaterial({
    map: tex(shade),
    transparent: true,
    depthWrite: false,
  });
  for (const i of [2, 3, 7])
    piece(i, spray, shadow, 0, wings[i][1] + 0.005, -77, 10, 9, 1, 0, -pi / 2);
  for (const s of [-1, 1])
    piece(0, spray, shadow, s * 5.45, 0.014, 19, 4, 15, 1, 0, -pi / 2);
  piece(0, spray, shadow, 0, 0.018, 0, 20, 20, 1, 0, -pi / 2);
  piece(2, spray, waterLight, 0, -9.997, -76, 21, 21, 1, 0, -pi / 2);
  piece(0, spray, waterLight, 0, 0.245, 0, 13.8, 13.8, 1, 0, -pi / 2);
  for (const s of [-1, 1]) {
    for (let n = 0; n < 6; n++) {
      const z = -30 - 6 * n;
      box(1, pearl, s * 3.91, 5.45, z, 0.65, 11, 0.57);
      box(1, lit, s * 3.47, 5.45, z, 0.07, 11, 0.11);
    }
    for (let n = 0; n < 7; n++) {
      const z = -rowDepth(n + 1);
      box(1, teal, s * 2.93, 5.4, z, 0.08, 10.85, 0.82);
      box(1, lit, s * 2.874, 5.4, z, 0.045, 10.85, 0.085);
    }
    for (let n = 0; n < 5; n++) {
      const a = n * 0.6;
      ball(
        2,
        track,
        s * (8 + sin(a)),
        -7 + cos(a),
        -81 + n,
        0.23,
        2.5,
        0.13,
        0,
        0,
        s * 0.3,
      );
    }
  }
  for (let j = 0; j < 6; j++) {
    const r = 2.8 + rand() * 5,
      a = rand() * tau;
    ball(
      3,
      bubble,
      r * sin(a),
      16.3 + rand() * 4,
      -76 + r * cos(a),
      0.55,
      0.55,
      0.55,
    );
    shelf(3, 8 * sin(a), 19 + j * 0.75, -76 + 8 * cos(a), 4, a);
  }
  for (let n = -2; n <= 2; n++) {
    const x = n * 8.6;
    box(8, silver, x, 5.05, -76.22, 0.12, 2.56, 0.044);
    box(8, lit, x, 5.98, -76.2, 8.32, 0.05, 0.05);
    box(8, ink, x, 3.44, -76.1, 7.86, 0.22, 0.25);
  }
  for (let n = 0; n < 130; n++) {
    const a = rand() * tau,
      r = 3.5 + rand() * 8,
      t = 0.012 + rand() * 0.032;
    ball(0, lit, r * sin(a), 0.65 + rand() * 12, r * cos(a), t, t, t);
  }
  // Sky platform, glazed train windscreens and overhead canopy.
  for (const s of [-1, 1]) {
    box(8, teal, 0, 3.012, -74 + s * 0.09, 26, 0.03, 0.06);
    box(8, pearl, 0, 9.45, -74 + s * 2.25, 30, 0.26, 0.2);
    box(8, lit, 0, 9.28, -74 + s * 2.25, 30, 0.045, 0.04);
  }
  for (let n = -2; n <= 2; n++) {
    box(8, silver, n * 6, 8.98, -74, 0.18, 0.2, 5.4);
    box(8, crystal, n * 6, 9.34, -74, 5.95, 0.14, 4.48);
  }
  ball(8, ink, 21.58, 5.15, -77.72, 2.24, 0.77, 1.47);
  for (const x of [-11, 11]) cyl(8, silver, x, 6.14, -75.42, 0.18, 6.28);
  for (let n = 0; n < 32; n++)
    box(8, gold, -12.5 + n * 0.8, 3.025, -75.38, 0.48, 0.032, 0.17);
  for (let n = 0; n < 7; n++) {
    const a = n * 1.5;
    const x = 9 * sin(a),
      z = -76 + 9 * cos(a);
    piece(4, spray, shadow, x, 7.02, z, 6, 5, 1, 0, -pi / 2);
  }
  for (let n = 0; n < 600; n++) {
    const a = n * 2.4,
      r = 5 + rand() * 7;
    const x = sin(a) * r,
      z = -76 + cos(a) * r;
    if (z > -76 && abs(x) < 3) continue;
    box(4, lawn, x, 7.12, z, 0.036, 0.31, 0.04, 0, a * 0.01, rand() * 0.45);
    box(4, n % 3 ? lit : gold, x, 7.25, z, 0.092, 0.085, 0.104, a, a);
  }
  for (const i of [3, 4, 7]) {
    for (const s of [-1, 1]) {
      const x = 22 * s;
      ball(i, pearl, x, 2, -115, 12, 2.4, 12);
      ball(i, lawn, x, 3, -115, 11.6, 2, 11.6);
      piece(i, domeGeo, crystal, x, 4, -115, 8, 7, 8);
      ring(i, lit, x, 2, -115, 12, 0.14);
    }
  }
  // Continue the two-sided stacks to a viewing terrace, retaining a clear centre aisle.
  const aisle = standard(0xa5cdd7, 0.28, 0.27);
  const inlay = standard(0x3f97aa, 0.19, 0.46);
  box(1, aisle, 0, -0.19, -143, 24, 0.36, 122);
  box(1, aisle, 0, -0.065, -134, 5.2, 0.135, 140);
  for (const s of [-1, 1]) {
    box(1, inlay, s * 2.45, 0.008, -134, 0.22, 0.015, 140);
    box(1, lit, s * 2.45, 0.019, -134, 0.038, 0.008, 140);
    box(1, crystal, s * 11.86, 0.59, -143, 0.08, 1.2, 122);
    box(1, silver, s * 11.86, 1.2, -143, 0.09, 0.08, 122);
    for (let j = 0; j < 35; j++) {
      const d = rowDepth(j + 1);
      piece(1, spray, shadow, s * 6.5, 0.023, -d, 12, 3.2, 1, 0, -pi / 2);
      if (j >= 7) {
        box(1, teal, s * 2.78, 5.4, -d, 0.09, 10.86, 0.81);
        box(1, lit, s * 2.72, 5.4, -d, 0.04, 10.86, 0.08);
      }
    }
  }
  // The numbers share a single texture and one instanced draw call.
  const codes = canvas(1024, 1280);
  codes.textAlign = "center";
  for (let j = 0; j < 35; j++) {
    const x = (j % 8) * 128,
      y = Math.floor(j / 8) * 256;
    codes.fillStyle = "#064a66";
    codes.fillRect(x, y, 128, 256);
    codes.fillStyle = "#f4fcff";
    codes.font = "500 76px Georgia";
    codes.fillText(String(j + 1).padStart(2, "0"), x + 64, y + 146);
    codes.font = "16px sans-serif";
    codes.fillText("P A P E R", x + 64, y + 62);
    codes.fillStyle = "#ffe4a4";
    codes.fillRect(x + 30, y + 174, 68, 3);
    codes.beginPath();
    codes.arc(x + 64, y + 203, 5, 0, tau);
    codes.fill();
  }
  const plateGeo = new T.PlaneGeometry(0.74, 1.48);
  const plateMat = new T.MeshBasicMaterial({ map: tex(codes) });
  plateMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "attribute vec2 atlasTile;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        "#include <uv_vertex>\n vMapUv=(atlasTile+uv*.97+.015)/vec2(8.,5.);",
      );
  };
  const tiles = [];
  for (let j = 0; j < 35; j++) {
    const d = rowDepth(j + 1);
    for (const s of [-1, 1]) {
      const x = s * (j < 7 ? 2.82 : 2.67);
      piece(1, plateGeo, plateMat, x, 2.48, -d, 1, 1, 1, (-s * pi) / 2);
      tiles.push(j % 8, 4 - Math.floor(j / 8));
    }
    if (j % 2 === 0) {
      piece(1, arch, pearl, 0, 5.45, -d, 3.22, 3.9, 6);
      piece(1, arch, lit, 0, 5.45, -d + 0.04, 3.11, 3.79, 3);
    }
  }
  plateGeo.setAttribute(
    "atlasTile",
    new T.InstancedBufferAttribute(new Float32Array(tiles), 2),
  );
  const vault = new T.CylinderGeometry(
    3.25,
    3.25,
    132,
    40,
    1,
    true,
    pi * 1.5,
    pi,
  );
  piece(1, vault, crystal, 0, 5.5, -133, 1, 1, 1, 0, -pi / 2);
  for (const x of [-2, 0, 2])
    box(
      1,
      silver,
      x,
      5.5 + Math.sqrt(3.25 ** 2 - x * x),
      -133,
      0.062,
      0.062,
      132,
    );
  for (let n = 0; n < 35; n++)
    box(1, silver, 0, 0.014, -66 - n * 4, 4.6, 0.012, 0.025);
  box(1, crystal, 0, 0.58, -203.75, 23.8, 1.2, 0.11);
  box(1, silver, 0, 1.18, -203.75, 23.8, 0.1, 0.11);
  const orb = standard(0x69dffc, 0.13, 0.39, {
    transparent: true,
    opacity: 0.68,
    envMapIntensity: 1.8,
  });
  ball(1, orb, 0, 5, -209, 3.2, 3.2, 3.2);
  for (let n = 0; n < 3; n++) {
    const o = ring(1, n === 1 ? gold : lit, 0, 5, -209, 4 + n * 0.66, 0.049);
    o.rotation.x = n * 0.73 + 0.31;
    o.rotation.y = n * 0.63;
  }
  // The lanterns and the pale, curved pages descend around the tree in a loose spiral.
  const pageGeo = new T.PlaneGeometry(1, 1, 12, 4);
  const pagePos = pageGeo.attributes.position;
  for (let n = 0; n < pagePos.count; n++) {
    const x = pagePos.getX(n);
    pagePos.setZ(n, 0.16 * sin(abs(x) * 5) + 0.075 * abs(x));
  }
  pageGeo.computeVertexNormals();
  const paper = standard(0xfff6dc, 0.61, 0.02, {
    side: T.DoubleSide,
    emissive: 0x665330,
  });
  moving(
    paper,
    `
    float phase=instanceMatrix[3].y*2.4+uTime*.72;
    transformed.y+=.44*sin(phase);
    transformed.z+=.12*abs(position.x)*sin(phase*1.8);
  `,
  );
  for (let j = 0; j < 48; j++) {
    const a = j * 0.2 + 0.11 * rand(),
      r = 8.8 + rand() * 1.8,
      y = 3.5 + j * 0.28;
    piece(
      0,
      pageGeo,
      paper,
      r * sin(a),
      y,
      r * cos(a),
      0.43 + rand() * 0.34,
      0.42,
      1,
      a,
      0.82 + rand() * 0.53,
      rand() - 0.5,
    );
  }
  // Narrow sun streaks with feathered edges. Keep them out of the picking pass.
  const streak = canvas(256, 512);
  for (let j = 0; j < 120; j++) {
    const u = rand() * 256,
      w = 3 + rand() * 60;
    const g = streak.createLinearGradient(u - w, 0, u + w, 0);
    g.addColorStop(0, "#fffce000");
    g.addColorStop(0.5, "#fffce021");
    g.addColorStop(1, "#fffce000");
    streak.fillStyle = g;
    streak.fillRect(u - w, 0, 2 * w, 512);
  }
  for (const vertical of [false, true]) {
    streak.globalCompositeOperation = "destination-in";
    const g = streak.createLinearGradient(
      0,
      0,
      vertical ? 0 : 256,
      vertical ? 512 : 0,
    );
    g.addColorStop(0, "#ffffff00");
    g.addColorStop(0.31, "white");
    g.addColorStop(0.65, "white");
    g.addColorStop(1, "#ffffff00");
    streak.fillStyle = g;
    streak.fillRect(0, 0, 256, 512);
  }
  const sunveil = new T.MeshBasicMaterial({
    map: tex(streak),
    transparent: true,
    opacity: 0.13,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  });
  for (const [x, y, z, w] of [
    [-5, 12, 6, 5.2],
    [2, 12, 9, 2.8],
    [-11, 11, -6, 6.6],
    [8, 13, -4, 3.7],
  ])
    piece(0, spray, sunveil, x, y, z, w, 33, 1, 0, 0, -0.48);
  for (let j = 0; j < 6; j++)
    piece(1, spray, sunveil, 0, 5, -66 - j * 7, 3.7, 16, 1, 0, 0, -0.45);
  const bookDrift = `
    vec3 ctr=instanceMatrix[3].xyz;
    transformed.y+=.54*sin(uTime*.68+ctr.z);
    transformed.z+=.22*abs(position.x)*sin(ctr.z+uTime*1.5);
  `;
  const folio = moving(paper.clone(), bookDrift);
  const jacket = moving(
    standard(0x096993, 0.32, 0.38, { side: T.DoubleSide }),
    bookDrift,
  );
  for (const [x, y, z, a] of flightBooks) {
    piece(1, pageGeo, folio, x, y, z, 0.64, 0.43, 1, a, a * 0.39);
    piece(
      1,
      pageGeo,
      jacket,
      x,
      y - 0.016,
      z - 0.019,
      0.68,
      0.46,
      1,
      a,
      a * 0.39,
    );
  }
  // Cascading strips of greenery under the upper galleries.
  for (let j = 0; j < 110; j++) {
    const a = j * 2.4,
      r = 21.81,
      y = 8.96 + (j % 4) * 4.6;
    for (let k = 0; k < 4; k++)
      piece(
        0,
        spray,
        foliage,
        r * sin(a + k * 0.027),
        y - 0.28 * k,
        r * cos(a + k * 0.027),
        1.25 - k * 0.19,
        1.3 + rand() * 0.6,
        1,
        a,
        0,
        0.2,
      );
  }
  for (const { i, g, m, list } of batches.values()) {
    const o = new T.InstancedMesh(g, m, list.length);
    list.forEach((v, n) => o.setMatrixAt(n, v));
    o.castShadow = i === 0 && !m.transparent && m !== lit && g !== disc;
    o.receiveShadow = !m.transparent;
    groups[i].add(o);
  }
  // Project a low-resolution reflection from a camera below the glossy floor.
  const mirror = new T.PerspectiveCamera();
  const small = matchMedia("(pointer:coarse)").matches;
  const target = new T.WebGLRenderTarget(small ? 384 : 640, small ? 216 : 360, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  target.texture.generateMipmaps = true;
  const transform = new T.Matrix4();
  floor.material.onBeforeCompile = (s) => {
    s.uniforms.reflection = { value: target.texture };
    s.uniforms.mirrorVP = { value: transform };
    s.vertexShader =
      "uniform mat4 mirrorVP;varying vec4 reflected;\n" +
      s.vertexShader.replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nreflected=mirrorVP*modelMatrix*vec4(position,1.);",
      );
    s.fragmentShader =
      "uniform sampler2D reflection;varying vec4 reflected;\n" +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
    vec2 st=.5+.5*reflected.xy/reflected.w;
    float strength=.23+.34*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
    outgoingLight=mix(outgoingLight,texture2D(reflection,st,1.35).rgb,strength);
    #include <opaque_fragment>`,
      );
  };
  const direction = new T.Vector3();
  const camera = new T.PerspectiveCamera(66, 1, 0.08, 360);
  camera.rotation.order = "YXZ";
  function draw(refresh, time) {
    seconds.value = time;
    if (refresh) {
      camera.getWorldDirection(direction);
      direction.y *= -1;
      mirror.position.copy(camera.position);
      mirror.position.y *= -1;
      mirror.lookAt(direction.add(mirror.position));
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.updateMatrixWorld();
      transform.multiplyMatrices(
        mirror.projectionMatrix,
        mirror.matrixWorldInverse,
      );
      floor.visible = false;
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
      renderer.setRenderTarget(previous);
      floor.visible = true;
    }
    renderer.render(scene, camera);
  }
  return { camera, scene, draw, groups };
}
