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
  const sun = new T.DirectionalLight(0xfff4d4, 2.08);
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
    -96,
    54,
    -145,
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
    // Split long slabs at metre intervals. Shared end coordinates prevent seams.
    if (i === 1 && g === cube && l > 100 && z < -100) {
      for (let j = 0; j < l; j++) {
        const d = -z - l * 0.5 + j,
          x0 = bend(d),
          x1 = bend(d + 1);
        piece(
          i,
          g,
          m,
          x + (x0 + x1) * 0.5 - bend(d + 0.5),
          y,
          -d - 0.5,
          w,
          h,
          1,
        );
        const segment = batches.get([i, g.id, m.id].join("/")).list.at(-1);
        segment.elements[8] = x0 - x1;
      }
      return;
    }
    if (i === 1) x += bend(-z);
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
              (18 + rand() * 29) +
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
  for (const r of [7.35, 8, 8.14, 28.8])
    ring(0, r === 8 ? teal : silver, 0, 0.002, 0, r, r === 8 ? 0.065 : 0.019);
  // Break the enclosing drum into offset terraces with open seams of sky.
  const ledges = [];
  function terrace(a0, span, y, r, rise, width, count) {
    const path = (t) => {
      const a = a0 + span * t,
        radius = r + 1.8 * sin(t * pi * 1.5 + a0);
      return [radius * sin(a), y + t * rise, radius * cos(a), a, radius];
    };
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count,
        [x, h, z, a, radius] = path(t),
        w = (span * radius) / count;
      box(0, pearl, x, h, z, w * 1.13, 0.46, width, a);
      const inset = width * 0.5;
      for (const [mat, offset, v, b] of [
        [teal, inset, -0.04, 0.17],
        [lit, inset + 0.05, 0.09, 0.034],
        [silver, inset, 1.24, 0.056],
      ]) {
        box(
          0,
          mat,
          x - offset * sin(a),
          h + v,
          z - offset * cos(a),
          w * 1.12,
          b,
          0.11,
          a,
        );
      }
      box(
        0,
        crystal,
        x - inset * sin(a),
        h + 0.68,
        z - inset * cos(a),
        w * 1.08,
        1.12,
        0.06,
        a,
      );
      ledges.push([x - inset * sin(a), h, z - inset * cos(a), a]);
      if (j % 3 === 0) shelf(0, x, h + 0.22, z, w * 0.95, a);
    }
  }
  terrace(0.15, 1.58, 5.8, 21, 4.8, 4.4, 18);
  terrace(1.08, 2.04, 14.6, 23, -4.2, 4, 26);
  terrace(2.12, 1.42, 20, 17, 6, 3.8, 17);
  terrace(3.32, 1.94, 14.4, 25, 4, 4.6, 22);
  terrace(4.36, 1.57, 5.3, 21, 4.5, 4.3, 19);
  terrace(5.12, 1.52, 22.5, 18, -7.7, 3.1, 16);
  for (let n = 0; n < 32; n++) {
    if (n % 4 !== 1 && n % 4 !== 2) continue;
    const a = ((n + 0.5) * tau) / 32;
    const floors = [3, 1, 2, 5, 2, 1, 4, 2][Math.floor(n / 4)];
    for (let j = 0; j < floors; j++)
      shelf(0, 26 * sin(a), j * 3.65, 26 * cos(a), 5.07, a, j === 0);
  }
  // A flight of stairs stops at a free-standing opening onto another sky.
  const portal = new T.MeshBasicMaterial({ map: display, side: T.DoubleSide });
  function threshold(i, x, y, z, r, turn) {
    const shape = new T.Shape();
    shape.moveTo(-r, 0);
    shape.lineTo(-r, 1.57 * r);
    shape.absarc(0, r * 1.57, r, pi, 0, true);
    shape.lineTo(r, 0);
    shape.closePath();
    const pane = new T.ShapeGeometry(shape, 48),
      uv = pane.attributes.uv;
    for (let j = 0; j < uv.count; j++)
      uv.setXY(j, 0.5 + uv.getX(j) / (r * 2.6), uv.getY(j) / (r * 2.57));
    piece(i, pane, portal, x, y, z, 1, 1, 1, turn);
    for (const [mat, f, thickness] of [
      [pearl, 1.1, 0.21],
      [lit, 1, 0.048],
      [teal, 1.22, 0.048],
    ]) {
      const arc = new T.TorusGeometry(r * f, thickness, 10, 48, pi);
      piece(i, arc, mat, x, y + 1.57 * r, z, 1, 1, 1, turn);
      for (const sign of [-1, 1])
        box(
          i,
          mat,
          x + sign * r * f * cos(turn),
          y + 0.785 * r,
          z - sign * r * f * sin(turn),
          2 * thickness,
          1.57 * r,
          2 * thickness,
          turn,
        );
    }
    box(i, pearl, x, y - 0.13, z, r * 2.6, 0.25, 1.8, turn);
  }
  threshold(0, -17, 9.6, -6, 3.25, 0.47);
  // Echoes of the doorway high above the broken stair.
  for (let n = 1; n <= 3; n++) {
    const r = 3.33 + n * 0.25;
    piece(
      0,
      new T.TorusGeometry(r, 0.076, 10, 48, pi),
      pearl,
      -17 - n * 0.8,
      14.7 + n * 0.52,
      -6 - n * 1.3,
      1,
      1,
      1,
      0.47,
    );
  }
  for (let n = 0; n < 32; n++) {
    const t = n / 31;
    const x = -9.5 - 7.5 * t - 2.85 * sin(pi * t),
      z = 10 - 16 * t;
    const a = Math.atan2(7.5 + 2.85 * pi * cos(pi * t), 16);
    const y = 3.25 + 6.35 * t;
    box(0, pearl, x, y, z, 3.95, 0.185, 0.71, a);
    box(0, teal, x, y - 0.11, z, 3.92, 0.073, 0.69, a);
  }
  // Suspended causeways loop back on themselves above the atrium.
  function ribbon(coords, w) {
    const path = new T.CatmullRomCurve3(coords.map((p) => V(...p)));
    for (let j = 0; j < 72; j++) {
      const p = path.getPointAt(j / 72),
        q = path.getPointAt((j + 1) / 72);
      const dir = q.clone().sub(p),
        center = p.lerp(q, 0.5);
      const a = atan2(dir.x, dir.z),
        pitch = -atan2(dir.y, hypot(dir.x, dir.z));
      box(
        0,
        crystal,
        ...center.toArray(),
        w,
        0.22,
        dir.length() * 1.18,
        a,
        pitch,
      );
      for (const s of [-1, 1]) {
        const x = center.x + s * w * 0.5 * cos(a),
          z = center.z - s * w * 0.5 * sin(a);
        box(
          0,
          pearl,
          x,
          center.y,
          z,
          0.25,
          0.32,
          dir.length() * 1.26,
          a,
          pitch,
        );
        box(
          0,
          lit,
          x,
          center.y - 0.18,
          z,
          0.1,
          0.06,
          dir.length() * 1.25,
          a,
          pitch,
        );
      }
    }
  }
  ribbon(
    [
      [-49, 5, -24],
      [-20, 7, -13],
      [-8, 5, -16],
      [9, 9, -12],
      [18, 14, 2],
      [8, 19, 13],
      [-19, 21, 7],
      [-35, 17, -5],
    ],
    2.7,
  );
  // Offset the open skylight from the root island.
  for (const r of [8.5, 8.9, 10.6]) {
    const halo = ring(
      0,
      r === 8.9 ? lit : pearl,
      3,
      24,
      -6,
      r,
      r === 8.5 ? 0.24 : 0.084,
    );
    halo.rotation.x += 0.48;
    halo.rotation.y = 0.28;
  }
  // Walk between the bookcases lining the entrance.
  for (const i of [1, 2, 3, 4, 5, 6, 7, 8])
    for (const s of [-1, 1]) {
      if ((i === 1 && s === 1) || (i === 2 && s === -1)) continue;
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
  function stackHeight(n, s) {
    return (
      1 +
      Math.round(1.9 + 1.45 * sin(n * 0.72 + s * 1.5) + 0.44 * cos(n * 1.83))
    );
  }
  for (const s of [-1, 1]) {
    for (let n = 0; n < 4; n++)
      for (let j = 0; j < 3; j++)
        shelf(1, s * 3.65, j * 3.64, -31.6 - n * 5.2, 5.18, pi / 2, true);

    for (let n = 0; n < 7; n++) {
      for (let k = 0; k < 2; k++)
        for (let j = 0; j < stackHeight(n, s); j++)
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
      for (let j = 0; j < stackHeight(n + 7, s); j++)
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
  // A low bank of mist drifts between the fragments, below eye level on the bridges.
  const veil = cloudMat.clone();
  veil.opacity = 0.65;
  for (const [x, y, z, w, h] of [
    [-18, 1, -12, 32, 6],
    [11, 1, -16, 26, 6],
    [20, 0, 11, 32, 4],
    [-11, 15, -19, 28, 7],
  ]) {
    piece(0, spray, veil, x, y, z, w, h, 1, atan2(-x, -z));
  }
  const bloom = canvas(128, 128),
    glowRamp = bloom.createRadialGradient(64, 64, 0, 64, 64, 62);
  glowRamp.addColorStop(0, "#fffef4f0");
  glowRamp.addColorStop(0.18, "#e6fbff81");
  glowRamp.addColorStop(0.47, "#ade7ff28");
  glowRamp.addColorStop(1, "#8cdeff00");
  bloom.fillStyle = glowRamp;
  bloom.fillRect(0, 0, 128, 128);
  const glow = new T.SpriteMaterial({
    map: tex(bloom),
    opacity: 0.62,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  for (const [x, y, z, w] of [
    [-14, 10, -4, 7],
    [-20, 10, -4, 8],
    [-5, 3, -11, 13],
    [7, 5, -12, 18],
    [-11, 16, 7, 15],
  ]) {
    const o = new T.Sprite(glow);
    o.position.set(x, y, z);
    o.scale.set(w, w, 1);
    scene.add(o);
  }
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
          if (i === 0 && s === -1) continue;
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
      const top = stackHeight(n, s) * 3.64;
      box(1, teal, s * 2.93, top / 2, z, 0.08, top, 0.82);
      box(1, lit, s * 2.874, top / 2, z, 0.045, top, 0.085);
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
        const top = stackHeight(j, s) * 3.64;
        box(1, teal, s * 2.78, top / 2, -d, 0.09, top, 0.81);
        box(1, lit, s * 2.72, top / 2, -d, 0.04, top, 0.08);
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
    // Distinct gaps in the roof frame glimpses of an inverted library.
    if (j % 7 === 2 || j % 7 === 3 || j % 7 === 6) {
      const tilt = 0.13 * sin(j * 2.3);
      piece(1, arch, pearl, 0, 5.7, -d, 3.6, 4.6 + sin(j), 6, 0, 0, tilt);
      piece(
        1,
        arch,
        lit,
        0,
        5.7,
        -d + 0.04,
        3.48,
        4.48 + sin(j),
        3,
        0,
        0,
        tilt,
      );
    }
    if (j % 6 === 2) {
      const side = sin(j) > 0 ? 1 : -1;
      for (let n = 0; n < 11; n++) {
        const x = (n - 5) * 0.64;
        box(1, pearl, x, 6.8 + side * x * 0.55, -d, 0.68, 0.15, 2.4);
        box(1, teal, x, 6.71 + side * x * 0.55, -d, 0.64, 0.055, 2.37);
      }
    }
    if (j % 6 === 4) {
      const anchor = V(0.7, 12.8, -d);
      const rotation = new T.Matrix4().makeRotationZ(pi + 0.25 * sin(j));
      const counts = new Map(
        [...batches].map(([key, b]) => [key, b.list.length]),
      );
      shelf(1, 0, 0, 0, 6, 0, true);
      anchor.x += bend(d);
      rotation.setPosition(anchor);
      for (const [key, b] of batches)
        for (let n = counts.get(key) || 0; n < b.list.length; n++)
          b.list[n].premultiply(rotation);
    }
  }
  plateGeo.setAttribute(
    "atlasTile",
    new T.InstancedBufferAttribute(new Float32Array(tiles), 2),
  );
  for (const [x, y, z] of [
    [-2, 7, -89],
    [3, 10, -124],
    [-2, 6, -175],
  ])
    threshold(1, x, y, z, 2.3, 0.25);
  for (let n = 0; n < 35; n++)
    box(1, silver, 0, 0.014, -66 - n * 4, 4.6, 0.012, 0.025);
  for (const side of [-1, 1]) {
    box(1, crystal, side * 7.45, 0.58, -203.75, 8.8, 1.2, 0.11);
    box(1, silver, side * 7.45, 1.18, -203.75, 8.8, 0.1, 0.11);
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
  for (let j = 0; j < 19; j++) {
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
  for (const [x, y, z, a] of ledges)
    if (rand() < 0.69) {
      for (let n = 0; n < 5; n++)
        piece(
          0,
          spray,
          foliage,
          x + 0.48 * n * cos(a),
          y - 0.25 * n,
          z - 0.48 * n * sin(a),
          1.7 - 0.23 * n,
          1.1 + rand(),
          1,
          a,
          0,
          0.2,
        );
    }
  for (const [x, y, z, w, h] of [
    [-23, 3, -14, 32, 6],
    [-9, 12, -19, 24, 5],
    [12, 5, -23, 25, 8],
    [22, 8, 2, 27, 9],
    [2, 16, 12, 25, 6],
    [-13, 17, 5, 28, 5],
  ]) {
    piece(0, spray, cloudMat, x, y, z, w, h, 1, atan2(-x, -z));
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
  // The tide court is grouped separately from the dense interior. Both use the same floor plane.
  const interior = new T.Group();
  for (const o of [...scene.children])
    if (!o.isLight && o !== sun.target && o !== groups[1]) interior.add(o);
  scene.add(interior);
  const tides = new T.Group();
  scene.add(tides);
  function sculpt(g, m, x, y, z) {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    tides.add(o);
    return o;
  }
  const horizon = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    transparent: true,
    uniforms: { clouds: { value: display }, weight: { value: 1 } },
    vertexShader: `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
    varying vec3 d;uniform sampler2D clouds;uniform float weight;
    void main(){
      vec3 v=normalize(d);
      float h=max(0.,v.y);
      vec2 uv=vec2(.52+atan(v.x,-v.z)*.15915, .07+.85*asin(h)*.63662);
      vec3 sky=texture2D(clouds,uv).rgb;
      vec3 blue=mix(vec3(.18,.66,.88),vec3(.038,.235,.59),smoothstep(.0,.75,h));
      float cloud=smoothstep(.18,.83,sky.r);
      vec3 col=mix(blue,vec3(1.,1.,.97),cloud*.88);
      vec3 axis=normalize(vec3(.41,.375,-1.));
      float r=length(v-axis)/.235;
      if(r<1.){
        vec3 n=normalize((v-axis)/.235-axis*sqrt(max(0.,1.-r*r)));
        float light=smoothstep(-.35,.9,dot(n,normalize(vec3(-.85,.56,.09))));
        float detail=texture2D(clouds,vec2(.53,.62)+n.xy*.19).r;
        vec3 moon=mix(col*.78+vec3(.03,.11,.19),vec3(1.,1.,.94),light);
        moon+=.12*(detail-.31);
        moon+=vec3(.36)*pow(r,8.)+sky*.052;
        col=mix(col,moon,(.77-cloud*.66)*smoothstep(.0,.02,1.-r));
      }
      col+=vec3(.18,.23,.25)*exp(-abs(r-1.)*29.);
      float glare=max(0.,dot(v,normalize(vec3(-.53,.36,-1.))));
      col+=vec3(1.,.9,.63)*(.26*pow(glare,8.)+.9*pow(glare,190.));
      col=mix(vec3(.82,.94,.94),col,smoothstep(0.,.23,h));
      gl_FragColor=vec4(col,weight);
      #include <colorspace_fragment>
    }`,
  });
  const dome = sculpt(new T.SphereGeometry(284, 48, 28), horizon, 0, 0, 0);
  dome.renderOrder = -10;
  dome.raycast = () => {};
  const stone = standard(0xdbe9df, 0.35, 0.06),
    lip = standard(0xc8ebec, 0.18, 0.27);
  const tideParts = new Map();
  function element(g, m, x, y, z, w, h, d, rot = 0) {
    const key = g.id + "_" + m.id;
    if (!tideParts.has(key)) tideParts.set(key, { g, m, items: [] });
    tideParts
      .get(key)
      .items.push(
        new T.Matrix4().compose(
          V(x, y, z),
          new T.Quaternion().setFromAxisAngle(V(0, 1, 0), rot),
          V(w, h, d),
        ),
      );
  }
  const slab = (m, ...args) => element(cube, m, ...args);
  // Monumental extruded arches with rounded reveals. Each reflection completes a circle.
  function opening(x, z, r, sill, width, depth, rot) {
    const shape = new T.Shape();
    shape.moveTo(-r - width, -0.06);
    shape.lineTo(-r - width, sill);
    shape.absarc(0, sill, r + width, pi, 0, true);
    shape.lineTo(r + width, -0.06);
    shape.lineTo(r, -0.06);
    shape.lineTo(r, sill);
    shape.absarc(0, sill, r, 0, pi, false);
    shape.lineTo(-r, -0.06);
    shape.closePath();
    const g = new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSegments: 4,
      bevelSize: 0.1,
      bevelThickness: 0.12,
      curveSegments: 60,
    });
    g.translate(0, 0, -depth / 2);
    const arch = sculpt(g, stone, x, 0, z);
    arch.rotation.y = rot;
    const edge = sculpt(
      new T.TorusGeometry(r + 0.15, 0.045, 8, 96, pi),
      lip,
      x + sin(rot) * (depth * 0.5 + 0.12),
      sill,
      z + cos(rot) * (depth * 0.5 + 0.12),
    );
    edge.rotation.y = rot;
  }
  opening(-10, 249, 22, 3.6, 2.4, 4.7, 0.21);
  for (let j = 0; j < 7; j++)
    opening(-44 - j * 5, 299 - j * 16, 7.5, 14 - j * 1.1, 1.25, 4, 1.26);
  for (let j = 0; j < 4; j++)
    opening(56 + j * 7, 257 - j * 24, 11, 4, 1.4, 3, -1.15);
  // A half-submerged stair ends at a doorway through which only sky is visible.
  for (let i = 0; i < 42; i++) {
    slab(stone, -9, 0.175 * i + 0.045, 274 - i * 0.44, 6, 0.165, 0.45);
    slab(teal, -9, 0.175 * i + 0.108, 274.227 - i * 0.44, 6.01, 0.041, 0.025);
  }
  slab(stone, -9, 7.2, 254.6, 6, 0.28, 3);
  const frame = new T.Shape();
  frame.moveTo(-2.15, 0);
  frame.lineTo(-2.15, 5.7);
  frame.absarc(0, 5.7, 2.15, pi, 0, true);
  frame.lineTo(2.15, 0);
  frame.closePath();
  const windowGeo = new T.ShapeGeometry(frame, 40);
  const coords = windowGeo.attributes.uv;
  for (let k = 0; k < coords.count; k++)
    coords.setXY(
      k,
      0.37 + coords.getX(k) * 0.034,
      0.22 + coords.getY(k) * 0.082,
    );
  const gateway = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      cloud: { value: display },
      interiorView: { value: null },
      opening: { value: 0 },
    },
    vertexShader: `varying vec2 st; varying vec4 clip; void main(){st=uv;clip=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=clip;}`,
    fragmentShader: `uniform sampler2D cloud,interiorView;uniform float opening;varying vec2 st; varying vec4 clip;
    void main(){
      vec3 daylight=texture2D(cloud,st).rgb;
      vec3 glimpse=texture2D(interiorView,.5+.5*clip.xy/clip.w).rgb;
      gl_FragColor=vec4(mix(daylight,glimpse,opening),1.);
      #include <colorspace_fragment>
    }`,
  });
  sculpt(windowGeo, gateway, -9, 7.33, 254);
  let glimpse, gateAspect;
  function captureGate(camera) {
    if (glimpse && camera.aspect === gateAspect) return;
    gateAspect = camera.aspect;
    if (glimpse) glimpse.dispose();
    const w = small ? 480 : 960;
    glimpse = new T.WebGLRenderTarget(
      w,
      Math.min(1200, Math.round(w / gateAspect)),
    );
    const inside = camera.clone();
    const home = stop(0);
    inside.position.set(home[0], 1.68, home[1]);
    inside.rotation.set(0.235, 0.22, 0, "YXZ");
    const active = renderer.getRenderTarget(),
      density = scene.fog.density;
    const visibility = groups.map((g) => g.visible);
    scene.fog.density = 0.0165;
    for (const g of groups) g.visible = true;
    tides.visible = false;
    interior.visible = true;
    sun.shadow.needsUpdate = true;
    reflect(inside);
    renderer.setRenderTarget(glimpse);
    renderer.render(scene, inside);
    renderer.setRenderTarget(active);
    groups.forEach((g, i) => (g.visible = visibility[i]));
    scene.fog.density = density;
    gateway.uniforms.interiorView.value = glimpse.texture;
  }
  for (const s of [-1, 1])
    slab(stone, -9 + s * 2.28, 10.18, 254, 0.38, 5.7, 1.25);
  sculpt(new T.TorusGeometry(2.28, 0.19, 12, 64, pi), stone, -9, 13.03, 254);
  // Unfinished causeway across the floodplain. Gaps expose the reflected sky.
  for (let j = 0; j < 49; j++) {
    const z = 326 - 2.54 * j,
      x = 3.2 * sin((320 - z) * 0.074);
    slab(lip, x, 0.005, z, 3.1, 0.06, 2.34, -0.23 * cos((320 - z) * 0.074));
  }
  for (let n = 0; n < 15; n++) {
    const z = 305 - 6.4 * n,
      x = -36 - 6 * sin(n * 0.52);
    const levels = 2 + Math.round(2.3 + 2.2 * cos(n * 0.65));
    for (let k = 0; k < levels; k++) {
      slab(bindings[(k + n) % 5], x, 1.78 + 3.6 * k, z, 6.34, 3.55, 1.1, 1.37);
      slab(stone, x, 3.57 + 3.6 * k, z, 6.39, 0.125, 1.54, 1.37);
    }
  }
  // One island gives the otherwise unbounded space a familiar scale.
  const green = standard(0x82ba42, 0.85, 0.03);
  element(sphere, green, 28, -0.42, 278, 8.3, 1.58, 7.9);
  for (let j = 0; j < 1200; j++) {
    const a = rand() * tau,
      r = Math.sqrt(rand()) * 7.8;
    const y = -0.42 + 1.58 * Math.sqrt(1 - (r / 8.2) ** 2);
    slab(
      green,
      28 + r * cos(a),
      y,
      278 + r * sin(a),
      0.032,
      0.22 + rand() * 0.38,
      0.026,
      a,
    );
  }
  for (const { i, g, m, list } of batches.values()) {
    if (i !== 0 || (m !== foliage && m !== bark)) continue;
    const tree = new T.Matrix4()
      .makeScale(0.67, 0.67, 0.67)
      .setPosition(28, 1.1, 278);
    for (const mat of list) {
      if (hypot(mat.elements[12], mat.elements[14]) > 12) continue;
      const key = "island" + m.id;
      if (!tideParts.has(key)) tideParts.set(key, { g, m, items: [] });
      tideParts.get(key).items.push(tree.clone().multiply(mat));
    }
  }
  for (const { g, m, items } of tideParts.values()) {
    const o = new T.InstancedMesh(g, m, items.length);
    items.forEach((item, n) => o.setMatrixAt(n, item));
    tides.add(o);
  }
  const waterPlane = sculpt(
    new T.PlaneGeometry(450, 310),
    new T.ShaderMaterial({
      uniforms: {
        uTime: seconds,
        reflection: { value: target.texture },
        projector: { value: transform },
      },
      vertexShader: `varying vec3 wp;varying vec4 reflected;uniform mat4 projector;
      void main(){vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;reflected=projector*p;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: `
    varying vec3 wp;varying vec4 reflected;uniform float uTime;uniform sampler2D reflection;
    void main(){
      vec2 p=wp.xz;float t=uTime*.53;
      vec3 eye=cameraPosition-wp;float dist=length(eye);
      float fr=pow(1.-max(0.,normalize(eye).y),3.);
      vec2 uv=reflected.xy/reflected.w*.5+.5;
      vec2 q=p+vec2(.34*sin(p.y*.77+t),.18*sin(p.x*1.71-t)+.1*sin(p.y*3.2+p.x*.64+t));
      float wave=.74*sin(8.4*q.y+q.x*.7+t)+.45*sin(15.*q.y+3.1*q.x-t)+.36*sin(31.*q.y+4.*sin(1.7*q.x-t));
      wave+=.48*cos(dot(q,vec2(8.3,17.4))+t)*sin(dot(q,vec2(-1.5,6.1))-t);
      wave*=1.-smoothstep(16.,105.,dist);
      uv.y+=wave*.0022/(1.+.018*dist);
      uv.x+=sin(p.y*3.8+sin(p.x+t))*.0014;
      vec3 mirror=texture2D(reflection,clamp(uv,.001,.999),.45).rgb;
      vec3 basin=mix(vec3(.08,.50,.54),vec3(.58,.93,.93),.55+.29*sin(p.x*.36+p.y*.25));
      vec3 col=mix(basin,mirror,.39+.51*fr);
      col+=.042*wave*(1.-fr)+.022*pow(max(0.,wave),3.);
      float glints=pow(max(0.,dot(normalize(eye),normalize(vec3(.53,.065,1.)))),100.);
      col+=glints*vec3(1.,.95,.8)*(.14+.94*smoothstep(.55,1.4,wave));
      col*=.57+.43*smoothstep(1.45,2.17,abs(p.x-3.2*sin((320.-p.y)*.074))+smoothstep(326.,328.,p.y)*3.+smoothstep(0.,1.,204.-p.y)*3.);
      col*=.67+.33*smoothstep(6.,12.,length(p-vec2(28.,278.)));
      col=mix(col,vec3(.8,.94,.94),smoothstep(90.,165.,dist));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    }),
    0,
    -0.025,
    354,
  );
  waterPlane.rotation.x = -pi / 2;
  const direction = new T.Vector3();
  const camera = new T.PerspectiveCamera(66, 1, 0.08, 360);
  camera.rotation.order = "YXZ";
  function reflect(camera) {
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
    waterPlane.visible = false;
    dome.position.copy(mirror.position);
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, mirror);
    renderer.setRenderTarget(previous);
    floor.visible = true;
    waterPlane.visible = true;
    dome.position.copy(camera.position);
  }
  function draw(refresh, time) {
    seconds.value = time;
    const z = camera.position.z;
    const approaching =
      z > 254 && z < 274 && Math.abs(camera.position.x + 9) < 3;
    if (approaching && !glimpse) refresh = true;
    if (approaching) captureGate(camera);
    gateway.uniforms.opening.value = approaching
      ? 1 - T.MathUtils.smoothstep(z, 255, 264)
      : 0;
    if (!interior.visible && z < 196) sun.shadow.needsUpdate = true;
    tides.visible = z > 170;
    interior.visible = z < 196;
    dome.visible = z > 175;
    horizon.uniforms.weight.value = T.MathUtils.smoothstep(z, 175, 211);
    dome.position.copy(camera.position);
    groups[1].visible = groups[1].visible && z < 358;

    if (refresh) reflect(camera);
    renderer.render(scene, camera);
  }
  return { camera, scene, draw, groups };
}
