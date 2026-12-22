(async () => {
  const [skyPhoto, grass, studio] = await Promise.all(
    ["sky", "field", "studio"].map(async (name) => {
      const img = new Image();
      img.src = name + ".jpg";
      await img.decode();
      return img;
    }),
  );
  const T = THREE,
    pi = Math.PI,
    tau = 2 * pi,
    V = T.Vector3;
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(35, 1, 0.5, 60);
  camera.position.set(8.9, 8.75, 13.8);
  camera.lookAt(-0.22, 1.78, -0.53);
  let seed = 726;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function texture(w, h, paint) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    paint(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  function gradient(c, h, ...colors) {
    const g = c.createLinearGradient(0, 0, 0, h);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  const env = new T.Texture(studio);
  env.colorSpace = T.SRGBColorSpace;
  env.needsUpdate = true;
  env.mapping = T.EquirectangularReflectionMapping;
  scene.environment = env;
  const mat = (color, opts = {}) =>
    new T.MeshPhysicalMaterial({
      color,
      roughness: 0.24,
      envMapIntensity: 0.78,
      clearcoat: 0.44,
      clearcoatRoughness: 0.14,
      ...opts,
    });
  function textile(color, roughness, repeat) {
    const weave = texture(256, 256, (c) => {
      const im = c.createImageData(256, 256);
      for (let i = 0; i < 65536; i++) {
        const v = 185 + rand() * 65 + ((i + Math.floor(i / 256)) % 2) * 5;
        im.data.set([v, v, v, 255], i * 4);
      }
      c.putImageData(im, 0, 0);
    });
    weave.wrapS = weave.wrapT = T.RepeatWrapping;
    weave.repeat.set(repeat, repeat);
    return mat(color, {
      map: weave,
      bumpMap: weave,
      bumpScale: 0.006,
      roughness,
      clearcoat: 0.05,
      sheen: 0.26,
    });
  }
  const white = mat(0xf7fcff),
    blue = mat(0x0752b8),
    lime = textile(0xb6db2d, 0.5, 3),
    aqua = mat(0x4fb3f6),
    silver = mat(0xe5f6ff, {
      metalness: 0.99,
      envMapIntensity: 1.48,
      roughness: 0.07,
    });
  const glass = (color, opacity) =>
    mat(color, {
      transparent: true,
      opacity,
      depthWrite: false,
      roughness: 0.06,
      metalness: 0.18,
      side: T.DoubleSide,
    });
  const ice = glass(0x92eeff, 0.085),
    mint = glass(0x79d91f, 0.29);
  // Stronger grazing highlights on thin acrylic and soap film.
  function fresnel(m) {
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
 float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
 diffuseColor.a+=rim*.85;
 outgoingLight+=vec3(.6,.97,1.)*rim;
 #include <opaque_fragment>`,
      );
    };
  }
  fresnel(ice);
  fresnel(mint);
  function place(p, o, x, y, z) {
    p.add(o);
    o.position.set(x, y, z);
    return o;
  }
  const group = (p, ...pos) => place(p, new T.Group(), ...pos);
  const room = group(scene, 0, 0, 0);
  function mesh(p, g, m, ...pos) {
    const o = place(p, new T.Mesh(g, m), ...pos);
    o.castShadow = !m.transparent && !m.isMeshBasicMaterial;
    o.receiveShadow = !m.transparent;
    return o;
  }
  const shapes = new Map();
  const sphere = new T.SphereGeometry(1, 40, 24);
  function ball(p, m, x, y, z, a, b = a, d = a) {
    const o = mesh(p, sphere, m, x, y, z);
    o.scale.set(a, b, d);
    return o;
  }
  function box(p, m, x, y, z, w, h, d, r = 0.08, n = 6) {
    r = Math.min(r, w / 2, h / 2, d / 2);
    const key = [w, h, d, r, n].join(",");
    if (shapes.has(key)) return mesh(p, shapes.get(key), m, x, y, z);
    const g = new T.BoxGeometry(w, h, d, n * 2 + 1, n * 2 + 1, n * 2 + 1);
    const a = g.attributes.position,
      b = g.attributes.normal,
      v = new V(),
      q = new V(),
      limit = new V(w / 2 - r, h / 2 - r, d / 2 - r);
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i);
      for (let k of ["x", "y", "z"])
        v[k] =
          Math.sign(v[k]) * (limit[k] + (Math.abs(v[k]) / (limit[k] + r)) * r);
      q.copy(v).clamp(limit.clone().negate(), limit);
      v.sub(q).normalize();
      b.setXYZ(i, v.x, v.y, v.z);
      q.addScaledVector(v, r);
      a.setXYZ(i, q.x, q.y, q.z);
    }
    const uv = g.attributes.uv;
    for (let i = 0; i < a.count; i++) {
      const face = Math.floor(i / (2 * n + 2) ** 2);
      uv.setXY(
        i,
        face < 2 ? a.getZ(i) : a.getX(i),
        face === 2 || face === 3 ? a.getZ(i) : a.getY(i),
      );
    }
    shapes.set(key, g);
    return mesh(p, g, m, x, y, z);
  }
  function disk(p, m, x, y, z, r, h) {
    return mesh(p, new T.CylinderGeometry(r, r, h, 80), m, x, y, z);
  }
  function ring(p, m, x, y, z, r, t) {
    const o = mesh(p, new T.TorusGeometry(r, t, 16, 100), m, x, y, z);
    o.rotation.x = pi / 2;
    return o;
  }
  function panel(p, m, x, y, z, w, h, d, r) {
    const o = box(p, m, x, y, z, w, h, 2 * r, r, 10);
    o.scale.z = d / (2 * r);
    return o;
  }
  function slab(p, m, x, y, z, w, h, d, r) {
    const o = panel(p, m, x, y, z, w, d, h, r);
    o.rotation.x = -pi / 2;
    return o;
  }
  const glow = new T.MeshBasicMaterial({ color: 0xeaffff });
  scene.add(new T.HemisphereLight(0xfffaff, 0xe3f3ff, 1.03));
  const light = place(
    scene,
    new T.DirectionalLight(0xfff8e9, 1.45),
    -1,
    12,
    -6,
  );
  light.shadow.radius = 4;
  place(scene, new T.DirectionalLight(0xe0f5ff, 0.4), 7, 5, 7);
  place(scene, new T.PointLight(0x99dfff, 4.2, 6, 2), -1, 3.4, -4);
  place(scene, new T.PointLight(0xb5e8ff, 2.8, 5, 2), -4, 3.3, 0.36);
  light.castShadow = true;
  Object.assign(light.shadow.camera, {
    left: -9,
    right: 9,
    top: 9,
    bottom: -9,
    near: 0.1,
    far: 35,
  });
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.normalBias = 0.025;
  const shade = texture(128, 128, (c) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#104579aa");
    g.addColorStop(0.65, "#10457944");
    g.addColorStop(1, "#10457900");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  function shadow(p, x, z, w, d, y = 0.012) {
    const o = mesh(
      p,
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({
        map: shade,
        transparent: true,
        depthWrite: false,
      }),
      x,
      y,
      z,
    );
    o.rotation.x = -pi / 2;
  }
  function sky(meadow, screen = false) {
    return texture(1536, 768, (c, w, h) => {
      c.drawImage(skyPhoto, 0, 0, w, meadow ? 501 : h);
      if (meadow) {
        c.save();
        c.translate(0, 303);
        c.fillStyle = gradient(c, 131, "#c6e3ff00", "#c6e3ff");
        c.fillRect(0, 0, w, 131);
        c.restore();
      }
      if (meadow) {
        c.save();
        c.beginPath();
        c.rect(0, 422, w, 346);
        c.clip();
        c.drawImage(grass, 0, 421, w, 347);
        c.fillStyle = gradient(c, 105, "#bfe6ff", "#e3f5ff00");
        c.translate(0, 421);
        c.fillRect(0, 0, w, 105);
        c.restore();
        for (let [x, y, s] of [
          [530, 259, 1.13],
          [865, 340, 0.76],
          [1010, 380, 0.55],
        ]) {
          c.save();
          c.translate(x, y);
          c.scale(s, s);
          c.shadowBlur = 4;
          c.shadowColor = "#125989";
          c.fillStyle = "white";
          c.fillRect(-4, 0, 8, 226);
          c.rotate(0.2 + x);
          for (let i = 0; i < 3; i++) {
            c.rotate(tau / 3);
            c.beginPath();
            c.moveTo(0, 0);
            c.quadraticCurveTo(-25, -45, 0, -151);
            c.lineTo(5, 0);
            c.fill();
          }
          c.restore();
        }
      }
      if (screen) {
        c.fillStyle = gradient(c, h, "#0052ba66", "#0066cddf", "#58caff55");
        c.fillRect(0, 0, w, h);
        c.fillStyle = "#ffffffcc";
        c.beginPath();
        c.roundRect(365, 395, 806, 85, 43);
        c.fill();
        c.strokeStyle = "#1375b8";
        c.lineWidth = 8;
        c.beginPath();
        c.arc(423, 432, 19, 0, tau);
        c.stroke();
        c.fillStyle = "#1375b8";
        c.fillRect(438, 447, 20, 7);
        c.fillStyle = "white";
        c.textAlign = "center";
        c.font = "500 103px sans-serif";
        c.shadowColor = "#1877c9";
        c.shadowBlur = 14;
        c.fillText("Paper Den", 768, 335);
      }
    });
  }
  const skyMap = sky(false),
    land = sky(true),
    search = sky(false, true);
  function picture(p, map, x, y, z, w, h, r) {
    const o = panel(
      p,
      new T.MeshBasicMaterial({ map }),
      x,
      y,
      z,
      w,
      h,
      0.045,
      r,
    );
    const { uv, position: a } = o.geometry.attributes;
    for (let i = 0; i < a.count; i++)
      uv.setXY(i, a.getX(i) / w + 0.5, a.getY(i) / h + 0.5);
    return o;
  }
  const west = group(room, -6, 0, 0);
  west.rotation.y = pi / 2;
  const north = group(room, 0, 0, -5);
  for (const [wall, w] of [
    [west, 10],
    [north, 12],
  ]) {
    panel(wall, white, 0, 3.8, -0.14, w + 14, 8.5, 0.44, 0.18).castShadow =
      false;
    panel(wall, aqua, 0, 0.18, 0.04, w + 14, 0.18, 0.09, 0.09);
    panel(wall, glow, 0, 0.29, 0.08, w + 14, 0.043, 0.055, 0.02);
  }
  panel(north, silver, -1.43, 2.65, 0.06, 8.56, 4.39, 0.26, 0.87).castShadow =
    false;
  panel(north, glow, -1.43, 2.65, 0.2, 8.34, 4.21, 0.12, 0.79);
  picture(north, land, -1.43, 2.65, 0.28, 8.14, 4.04, 0.75);
  for (let i = 0; i < 4; i++)
    box(
      north,
      white,
      -1.43,
      4.54 - i * 0.105,
      0.37,
      6.99,
      0.046,
      0.17,
      0.022,
      2,
    );
  picture(north, skyMap, 4.34, 2.65, 0.1, 2.58, 4.2, 0.51);
  const halo = group(room, -2.2, 5.63, -3.17);
  for (let x of [-3.28, -1.1]) disk(room, silver, x, 7, -3.19, 0.014, 2.73);
  halo.rotation.x = 0.15;
  halo.scale.setScalar(0.89);
  for (const wall of [west, north]) {
    box(wall, silver, 0, 5.22, 0.11, 23, 0.12, 0.13, 0.04, 2);
    box(wall, glow, 0, 5.33, 0.16, 23, 0.07, 0.2, 0.03, 2);
  }
  disk(halo, white, 0, 0, 0, 2.08, 0.17);
  ring(halo, aqua, 0, 0.06, 0, 1.95, 0.115);
  ring(halo, glow, 0, 0.13, 0, 1.83, 0.05);
  mesh(
    halo,
    new T.CircleGeometry(1.81, 96),
    new T.MeshBasicMaterial({ map: skyMap }),
    0,
    0.13,
    0,
  ).rotation.x = -pi / 2;
  // Search wall
  panel(west, silver, 0, 3.23, 0.13, 5.52, 2.86, 0.28, 0.4);
  picture(west, search, 0, 3.23, 0.31, 5.32, 2.69, 0.34);
  halo.traverse((o) => (o.castShadow = false));
  const bookLabel = mat(0xfff7d8, { roughness: 0.6 });
  const books = [
    blue,
    aqua,
    lime,
    white,
    mat(0xffb75e),
    mat(0x16516d),
    mat(0x648590),
    white,
    white,
    mat(0x358a8e),
  ];
  for (const side of [-1, 1]) {
    const x = side * 3.81;
    panel(west, white, x, 2.41, 0.49, 1.87, 4.57, 1.04, 0.63);
    panel(west, aqua, x, 2.4, 0.965, 1.6, 4.24, 0.15, 0.54);
    for (let i = 0; i < 5; i++) {
      let y = 0.45 + i * 0.815;
      slab(west, white, x, y, 1.14, 1.77, 0.126, 0.83, 0.4);
      for (let j = 0; j < 11; j++) {
        const h = 0.4 + rand() * 0.24;
        if (j % 3 !== 0)
          box(
            west,
            bookLabel,
            x - 0.63 + j * 0.124,
            y + 0.158,
            1.417,
            0.077,
            0.053,
            0.006,
            0.002,
            1,
          );
        box(
          west,
          books[Math.floor(rand() * books.length)],
          x - 0.63 + j * 0.124,
          y + 0.065 + h / 2,
          1.23,
          0.108,
          h,
          0.37,
          0.012,
          1,
        );
      }
    }
  }
  panel(west, white, 0, 0.84, 0.55, 5.83, 1.56, 1.24, 0.69);
  panel(west, ice, 0, 0.84, 1.17, 5.48, 1.22, 0.13, 0.58);
  box(west, white, 0, 0.84, 1.26, 5.39, 0.09, 0.24);
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 3; j++)
      box(
        west,
        books[(i + j) % 6],
        i - 2,
        1.68 + j * 0.115,
        0.76,
        0.74,
        0.106,
        0.49,
        0.04,
        2,
      );
  slab(
    west,
    textile(0x75c3ec, 0.93, 2),
    0,
    0.03,
    2.25,
    6.31,
    0.058,
    2.66,
    1.31,
  );
  shadow(west, 0, 1, 9, 2.5, 0.066);
  // Writing station
  const grout = mat(0xc7d6da, { roughness: 0.55 });
  for (let i = -4; i <= 4; i++) {
    box(room, grout, i * 2.15, 0.001, 0, 0.009, 0.002, 22, 0.001, 1);
    box(room, grout, 0, 0.001, i * 2.15, 22, 0.002, 0.009, 0.001, 1);
  }
  const desk = group(room, 3.33, 0, -2.96);
  slab(desk, textile(0xa3d8dd, 0.91, 2), 0, 0.025, 0.59, 4.69, 0.05, 3.73, 1.7);
  shadow(desk, 0, 0, 5, 2.9, 0.06);
  for (let x of [-1.56, 1.56]) {
    shadow(desk, x, 0, 1.85, 1.85, 0.076);
    disk(desk, silver, x, 0.1, 0, 0.52, 0.09);
    disk(desk, white, x, 0.74, 0, 0.084, 1.29);
    disk(desk, silver, x, 1.34, 0, 0.34, 0.1);
  }
  slab(desk, ice, 0, 1.53, 0, 4.74, 0.105, 1.96, 0.9);
  disk(desk, silver, 0, 1.62, -0.28, 0.43, 0.08);
  box(desk, silver, 0, 1.96, -0.32, 0.26, 0.77, 0.15);
  panel(desk, white, 0, 2.52, -0.3, 2.14, 1.35, 0.15, 0.105);
  picture(desk, land, 0, 2.57, -0.19, 1.97, 1.09, 0.1);
  slab(desk, white, 0, 1.62, 0.5, 1.33, 0.081, 0.45, 0.1);
  for (let i = 0; i < 4; i++)
    for (let k = 0; k < 13; k++)
      box(
        desk,
        silver,
        (k - 6) * 0.093,
        1.665,
        0.35 + i * 0.09,
        0.081,
        0.014,
        0.075,
        0.005,
        1,
      );
  ball(desk, white, 0.99, 1.65, 0.5, 0.13, 0.084, 0.19);
  for (let x of [-1.35, 1.35]) {
    panel(desk, white, x, 1.91, -0.19, 0.38, 0.68, 0.33, 0.17);
    ball(desk, silver, x, 1.95, -0.01, 0.132, 0.132, 0.045);
  }
  desk.rotation.y = 0.17;
  const chair = group(desk, 0.04, 0, 1.69);
  chair.rotation.y = 0.33;
  shadow(chair, 0, 0, 1.92, 1.72, 0.063);
  disk(chair, silver, 0, 0.48, 0, 0.091, 0.75);
  for (let i = 0; i < 5; i++) {
    const leg = group(chair, 0, 0, 0);
    leg.rotation.y = (i * tau) / 5;
    box(leg, silver, 0, 0.21, 0.31, 0.099, 0.091, 0.66);
    ball(leg, silver, 0, 0.132, 0.6, 0.088);
  }
  slab(chair, mint, 0, 0.86, 0, 1.32, 0.23, 1.16, 0.55);
  panel(chair, mint, 0, 1.38, 0.48, 1.35, 1.32, 0.21, 0.48).rotation.x = 0.16;
  // Lounge
  const lounge = group(room, 0.25, 0, 2.15);
  const rug = textile(0xbad954, 0.94, 2);
  slab(lounge, rug, 0, 0.042, 0, 8.85, 0.08, 4.96, 2.47);
  for (let i = -2; i <= 2; i++) {
    const section = group(lounge, -0.74, 0, 0.76);
    section.rotation.y = 0.39 * i + 0.41;
    shadow(section, 0, -2.19, 2.38, 2.93, 0.1);
    const seat = slab(section, lime, 0, 0.63, -2.12, 1.125, 0.48, 1.56, 0.18);
    const back = panel(section, lime, 0, 1.01, -2.73, 1.13, 1.67, 0.46, 0.18);
    // Bend each upholstered section along the same arc.
    const base = slab(section, lime, 0, 0.265, -2.12, 1.135, 0.36, 1.54, 0.1);
    for (const o of [seat, back, base]) {
      o.geometry = o.geometry.clone();
      const a = o.geometry.attributes.position;
      for (let j = 0; j < a.count; j++) {
        let v = new V()
          .fromBufferAttribute(a, j)
          .multiply(o.scale)
          .applyEuler(o.rotation)
          .add(o.position);
        const t = v.x / 2.89;
        v.set(-v.z * Math.sin(t), v.y, v.z * Math.cos(t))
          .sub(o.position)
          .applyQuaternion(o.quaternion.clone().invert())
          .divide(o.scale);
        a.setXYZ(j, v.x, v.y, v.z);
      }
      o.geometry.computeVertexNormals();
    }
    panel(section, blue, 0, 1.35, -2.4, 0.876, 0.57, 0.34, 0.27).rotation.x =
      -0.12;
  }
  const table = group(lounge, -0.24, 0, 1.23);
  shadow(table, 0, 0, 3.82, 1.79, 0.09);
  // Only tint the bevel of the glass.
  const edge = mat(0x448694, { metalness: 0.66, roughness: 0.105 });
  function trim(p, y, w, d, r) {
    const path = new T.Shape();
    path.moveTo(-w / 2 + r, -d / 2);
    path.lineTo(w / 2 - r, -d / 2);
    path.absarc(w / 2 - r, -d / 2 + r, r, -pi / 2, 0);
    path.lineTo(w / 2, d / 2 - r);
    path.absarc(w / 2 - r, d / 2 - r, r, 0, pi / 2);
    path.lineTo(-w / 2 + r, d / 2);
    path.absarc(-w / 2 + r, d / 2 - r, r, pi / 2, pi);
    path.lineTo(-w / 2, -d / 2 + r);
    path.absarc(-w / 2 + r, -d / 2 + r, r, pi, 1.5 * pi);
    const line = new T.CatmullRomCurve3(
      path
        .getSpacedPoints(120)
        .slice(0, -1)
        .map((q) => new V(q.x, 0, q.y)),
      true,
    );
    mesh(p, new T.TubeGeometry(line, 144, 0.013, 8, true), edge, 0, y, 0);
  }
  for (const y of [0.19, 0.91]) {
    slab(table, ice, 0, y, 0, 3.04, 0.082, 1.53, 0.68);
    trim(table, y, 3.03, 1.52, 0.68);
  }
  for (const x of [-1, 1]) {
    ball(table, ice, x, 0.55, 0, 0.47, 0.37, 0.47);
    disk(table, silver, x, 0.85, 0, 0.19, 0.049);
    disk(table, silver, x, 0.24, 0, 0.19, 0.049);
    ball(table, blue, x, 0.55, 0, 0.213);
  }
  for (let j = 0; j < 2; j++) {
    const book = group(table, -0.41, 0.977 + j * 0.086, 0);
    book.rotation.y = 0.17 * j;
    box(book, white, 0, 0.012, 0, 0.82, 0.06, 0.57, 0.01, 2);
    box(book, j ? blue : silver, 0, 0.046, 0, 0.84, 0.014, 0.59, 0.005, 2);
  }
  disk(table, ice, 0.66, 1.16, 0, 0.17, 0.43);
  ring(table, silver, 0.66, 1.38, 0, 0.17, 0.009);
  disk(table, glass(0x63cdf2, 0.32), 0.66, 1.08, 0, 0.16, 0.27);
  const egg = group(lounge, 3, 0.0, 0.04);
  egg.rotation.y = -0.87;
  shadow(egg, 0, 0, 2.45, 2.42, 0.11);
  disk(egg, silver, 0, 0.17, 0, 0.64, 0.13);
  disk(egg, silver, 0, 0.47, 0, 0.088, 0.63);
  const shell = group(egg, 0, 1.43, 0);
  shell.rotation.x = 0.89;
  for (let [m, r] of [
    [white, 1],
    [blue, 0.975],
  ]) {
    const o = mesh(
      shell,
      new T.SphereGeometry(r, 64, 36, 0, tau, 1.32, pi - 1.32),
      m,
      0,
      0,
      0,
    );
    o.scale.set(1.01, 1.02, 1.22);
    o.material = m.clone();
    o.material.side = T.DoubleSide;
  }
  const lip = ring(shell, white, 0, 0.246, 0, 0.959, 0.035);
  lip.scale.set(1.01, 1.22, 1);
  ball(egg, blue, 0, 1.01, 0.27, 0.83, 0.222, 0.76);
  ring(egg, silver, 0, 0.216, 0, 0.609, 0.031);
  ring(egg, white, 0, 0.144, 0, 0.625, 0.012);
  function plant(p, x, z, s) {
    const pot = group(p, x, 0.01, z);
    pot.scale.setScalar(s);
    shadow(pot, 0, 0, 1.62, 1.62);
    shadow(pot, 0, 0, 1.08, 1.08, 0.021);
    mesh(pot, new T.CylinderGeometry(0.46, 0.31, 0.76, 40), white, 0, 0.39, 0);
    ring(pot, white, 0, 0.78, 0, 0.44, 0.052);
    disk(pot, lime, 0, 0.77, 0, 0.412, 0.04);
    for (let i = 0; i < 37; i++) {
      let branch = group(pot, 0, 0.75, 0);
      branch.rotation.y = i * 2.4;
      const h = 0.39 + rand() * 0.85;
      const leaf = mesh(branch, blade, greens[i % 3], 0, h * 0.87, 0.11);
      leaf.scale.set(0.093, h, 0.036);
      leaf.rotation.x = 0.04 + rand() * 0.82;
    }
  }
  const blade = new T.SphereGeometry(1, 14, 15);
  const points = blade.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i);
    points.setXYZ(
      i,
      points.getX(i) * (1 - y * 0.62),
      y,
      points.getZ(i) + 10 * (y + 0.4) ** 2,
    );
  }
  blade.computeVertexNormals();
  const greens = [mat(0x378c11), mat(0x88cb16), mat(0x218445)];
  plant(room, -4.34, 4.26, 0.84);
  plant(room, -3.72, -3.49, 0.95);
  plant(room, 5.56, 2.59, 0.72);
  plant(room, 5.12, -4.27, 0.76);
  // Under-cabinet light and edge-polished writing surface.
  trim(desk, 1.528, 4.74, 1.96, 0.9);
  for (const x of [-3.81, 3.81])
    for (let i = 0; i < 5; i++) {
      box(west, glow, x, 0.396 + i * 0.815, 1.444, 1.27, 0.028, 0.04, 0.01, 1);
    }
  const bubble = glass(0x90eaff, 0.075);
  fresnel(bubble);
  for (let [x, y, z, r] of [
    [-4, 3.5, 4, 0.33],
    [-3.6, 4, 4, 0.14],
    [-3.35, 2.86, 4, 0.21],
    [5.4, 3.22, 0.8, 0.22],
    [5.25, 4, 1, 0.11],
    [4.44, 2.91, 2, 0.12],
    [1, 0.26, 4.47, 0.17],
    [1.36, 0.2, 4.42, 0.11],
  ]) {
    ball(room, bubble, x, y, z, r);
    ball(
      room,
      glow,
      x + 0.15 * r,
      y + 0.8 * r,
      z + 0.56 * r,
      r * 0.19,
      r * 0.077,
      r * 0.107,
    );
  }
  // Bake a mirrored pass once for the fixed camera.
  const floor = slab(scene, white, 0, -0.29, 0, 30, 0.58, 30, 0.2);
  const mirror = new T.WebGLRenderTarget(640, 512);
  floor.material = white.clone();
  floor.material.onBeforeCompile = (s) => {
    s.uniforms.reflection = { value: mirror.texture };
    s.fragmentShader =
      "uniform sampler2D reflection;\n" +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `vec4 reflected=vec4(0.);
 for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
 reflected+=texture2D(reflection,gl_FragCoord.xy/resolution+vec2(float(i),float(j))*.0014)*.04;
 }
 outgoingLight=mix(outgoingLight,reflected.rgb,0.31*reflected.a);
 #include <opaque_fragment>`,
      );
    s.uniforms.resolution = { value: resolution };
    s.fragmentShader = "uniform vec2 resolution;\n" + s.fragmentShader;
  };
  const resolution = new T.Vector2();
  // Screen-space contact shading. Reconstruct view-space normals from the
  // nearest depth samples on each axis to avoid dark silhouettes.
  const composite = new T.Scene(),
    quadCamera = new T.Camera();
  const beauty = new T.WebGLRenderTarget(1, 1, { samples: 4 });
  beauty.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
  const fx = new T.ShaderMaterial({
    uniforms: {
      image: { value: beauty.texture },
      depth: { value: beauty.depthTexture },
      resolution: { value: resolution },
      invProjection: { value: camera.projectionMatrixInverse },
    },
    vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `
    uniform sampler2D image,depth;
    uniform vec2 resolution;
    uniform mat4 invProjection;
    vec3 viewAt(vec2 st){
      vec4 v=invProjection*vec4(st*2.-1.,texture2D(depth,st).r*2.-1.,1.);
      return v.xyz/v.w;
    }
    void main(){
      vec2 st=gl_FragCoord.xy/resolution;
      vec3 p=viewAt(st);
      vec2 dx=vec2(1.,0.)/resolution,dy=vec2(0.,1.)/resolution;
      vec3 a=viewAt(st+dx)-p,b=p-viewAt(st-dx),c=viewAt(st+dy)-p,d=p-viewAt(st-dy);
      vec3 normal=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
      float ang=6.283*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
      float occ=0.;
      for(int i=0;i<32;i++){
        float r=(float(i)+1.)/32.;
        ang+=2.39996;
        vec2 delta=vec2(cos(ang),sin(ang))*(.028+r*r*.82);
        vec3 diff=viewAt(st+delta/(-2.*p.z*vec2(invProjection[0][0],invProjection[1][1])))-p;
        float len=length(diff);
        occ+=max(0.,dot(normal,diff)/max(.0001,len)-.063)*(1.-smoothstep(.16,.98,len));
      }
      vec3 rgb=texture2D(image,st).rgb;
      rgb*=exp(-occ*.089);
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }`,
  });
  composite.add(new T.Mesh(new T.PlaneGeometry(2, 2), fx));

  const output = document.querySelector("canvas"),
    ctx = output.getContext("2d");
  function draw() {
    const scale = Math.min(
      devicePixelRatio,
      2,
      Math.sqrt(2500000 / (innerWidth * output.clientHeight)),
    );
    const w = (output.width = Math.round(innerWidth * scale)),
      h = (output.height = Math.round(output.clientHeight * scale));
    resolution.set(w, h);
    camera.aspect = w / h;
    camera.fov =
      (2 * Math.atan(Math.max(0.286, 0.427 / camera.aspect)) * 180) / pi;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    const hidden = scene.children.filter((o) => o.isMesh);
    hidden.forEach((o) => (o.visible = false));
    room.scale.y = -1;
    renderer.shadowMap.enabled = false;
    mirror.setSize(Math.ceil(w / 3), Math.ceil(h / 3));
    renderer.setRenderTarget(mirror);
    renderer.render(scene, camera);
    room.scale.y = 1;
    hidden.forEach((o) => (o.visible = true));
    renderer.shadowMap.enabled = true;
    if (renderer.capabilities.isWebGL2 && w >= 720) {
      beauty.setSize(w, h);
      renderer.setRenderTarget(beauty);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(composite, quadCamera);
    } else {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    }
    ctx.drawImage(renderer.domElement, 0, 0);
    ctx.globalCompositeOperation = "screen";
    ctx.filter = "blur(" + w / 120 + "px) brightness(0.68)";
    ctx.globalAlpha = 0.078;
    ctx.drawImage(renderer.domElement, 0, 0);
  }
  let timer;
  addEventListener("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(draw, 130);
  });
  draw();
  document.body.dataset.ready = "1";
})();
