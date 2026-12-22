(() => {
  const T = THREE,
    pi = Math.PI,
    tau = 2 * pi,
    V = T.Vector3;
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-10, 10, 8, -8, 0.1, 80);
  camera.position.set(14, 15, 18);
  camera.lookAt(0, 1.99, 0);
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
  const env = texture(1024, 512, (c) => {
    c.fillStyle = gradient(
      c,
      512,
      "#76bbff",
      "#e1f8ff",
      "#83c8ed",
      "#3d7290",
      "#f7fcff",
    );
    c.fillRect(0, 0, 1024, 512);
    for (let x of [40, 330, 570, 820]) {
      c.fillStyle = "white";
      c.fillRect(x, 105, 100, 134);
      c.fillRect(x + 108, 105, 14, 134);
    }
  });
  env.mapping = T.EquirectangularReflectionMapping;
  scene.environment = env;
  const mat = (color, opts = {}) =>
    new T.MeshPhysicalMaterial({
      color,
      roughness: 0.24,
      envMapIntensity: 0.55,
      clearcoat: 0.44,
      clearcoatRoughness: 0.14,
      ...opts,
    });
  const white = mat(0xf7fcff),
    blue = mat(0x1565d8),
    lime = mat(0x9acd32),
    aqua = mat(0x4fb3f6),
    silver = mat(0xdaedff, { metalness: 0.93, roughness: 0.12 });
  const glass = (color, opacity) =>
    mat(color, {
      transparent: true,
      opacity,
      depthWrite: false,
      roughness: 0.06,
      metalness: 0.18,
      side: T.DoubleSide,
    });
  const ice = glass(0x42dbff, 0.27),
    mint = glass(0x81ec39, 0.48);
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
  scene.add(new T.HemisphereLight(0xfffaff, 0xbadfff, 0.87));
  const light = place(scene, new T.DirectionalLight(0xfff7df, 1.24), 5, 12, -4);
  light.shadow.radius = 4;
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
      c.fillStyle = gradient(c, h, "#0578e1", "#4fb3f6", "#75cbff", "#ffffff");
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 18; i++) {
        let x = rand() * w,
          y = 110 + rand() * 380;
        for (let j = 0; j < 65; j++) {
          let a = rand() - 0.5,
            r = 12 + rand() * 80 * (1 - Math.abs(a));
          let u = x + a * 355,
            v = y - r * 0.55 + rand() * 37;
          let g = c.createRadialGradient(u, v, 0, u, v, r);
          g.addColorStop(0, "#ffffff49");
          g.addColorStop(0.66, "#ffffff1b");
          g.addColorStop(1, "#ffffff00");
          c.fillStyle = g;
          c.fillRect(u - r, v - r, r * 2, r * 2);
        }
      }
      if (meadow) {
        for (let i = 0; i < 3; i++) {
          c.fillStyle = ["#92ce45", "#b4df29", "#81bd16"][i];
          for (let x = 0; x < w; x++) {
            let y = 474 + i * 68 + Math.sin(x / 290 + i * 2) * 39;
            c.fillRect(x, y, 1, h);
            for (let j = 0; j < 60; j++) {
              c.fillStyle = rand() < 0.5 ? "#fffcbc55" : "#55971655";
              c.fillRect(x, y + rand() * 185, 1, rand() * 7);
            }
            c.fillStyle = ["#92ce45", "#b4df29", "#81bd16"][i];
          }
        }
        for (let [x, y, s] of [
          [490, 305, 1.14],
          [786, 377, 0.78],
          [1010, 406, 0.55],
        ]) {
          c.save();
          c.translate(x, y);
          c.scale(s, s);
          c.shadowBlur = 11;
          c.shadowColor = "#125989";
          c.fillStyle = "white";
          c.fillRect(-6, 0, 12, 233);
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
    panel(wall, white, 0, 2.31, -0.14, w + 0.4, 5.42, 0.44, 0.49);
    panel(wall, aqua, 0, 0.18, 0.04, w, 0.18, 0.09, 0.09);
    panel(wall, glow, 0, 0.29, 0.08, w, 0.043, 0.055, 0.02);
  }
  panel(north, silver, -1.43, 2.65, 0.06, 8.56, 4.39, 0.26, 0.87);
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
  const halo = group(room, -2.6, 5.83, -3.7);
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
  const books = [blue, aqua, lime, white, mat(0xffad38), mat(0x00ada7)];
  for (const side of [-1, 1]) {
    const x = side * 3.81;
    panel(west, white, x, 2.41, 0.49, 1.87, 4.57, 1.04, 0.63);
    panel(west, aqua, x, 2.4, 0.965, 1.6, 4.24, 0.15, 0.54);
    for (let i = 0; i < 5; i++) {
      let y = 0.45 + i * 0.815;
      slab(west, white, x, y, 1.14, 1.77, 0.126, 0.83, 0.4);
      for (let j = 0; j < 7; j++) {
        const h = 0.39 + rand() * 0.26;
        box(
          west,
          books[Math.floor(rand() * 6)],
          x - 0.567 + j * 0.187,
          y + 0.065 + h / 2,
          1.23,
          0.163,
          h,
          0.37,
          0.03,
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
  slab(west, aqua, 0, 0.03, 2.25, 6.31, 0.058, 2.66, 1.31);
  shadow(west, 0, 1, 9, 2.5, 0.066);
  // Writing station
  const desk = group(room, 3.33, 0, -2.96);
  slab(desk, mat(0x7ae2e3), 0, 0.025, 0.59, 4.69, 0.05, 3.73, 1.7);
  shadow(desk, 0, 0, 5, 2.9, 0.06);
  for (let x of [-1.56, 1.56]) {
    disk(desk, silver, x, 0.1, 0, 0.52, 0.09);
    disk(desk, white, x, 0.74, 0, 0.245, 1.29);
    disk(desk, silver, x, 1.34, 0, 0.34, 0.1);
  }
  slab(desk, ice, 0, 1.48, 0, 4.74, 0.19, 1.96, 0.9);
  disk(desk, silver, 0, 1.62, -0.28, 0.43, 0.08);
  box(desk, silver, 0, 1.96, -0.32, 0.26, 0.77, 0.15);
  panel(desk, white, 0, 2.52, -0.3, 2.14, 1.35, 0.19, 0.16);
  picture(desk, land, 0, 2.57, -0.19, 1.97, 1.09, 0.1);
  slab(desk, white, 0, 1.62, 0.5, 1.33, 0.081, 0.45, 0.1);
  for (let i = 0; i < 4; i++)
    box(desk, silver, 0, 1.662, 0.35 + i * 0.09, 1.19, 0.012, 0.025, 0.005, 1);
  ball(desk, white, 0.99, 1.65, 0.5, 0.13, 0.084, 0.19);
  for (let x of [-1.35, 1.35]) {
    panel(desk, white, x, 1.91, -0.19, 0.38, 0.68, 0.33, 0.17);
    ball(desk, silver, x, 1.95, -0.01, 0.132, 0.132, 0.045);
  }
  desk.rotation.y = 0.17;
  const chair = group(desk, 0.18, 0, 1.69);
  chair.rotation.y = -0.46;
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
  const rug = mat(0xb4df36, { roughness: 0.8, clearcoat: 0 });
  slab(lounge, rug, 0, 0.042, 0, 8.85, 0.08, 4.96, 2.47);
  for (let i = -2; i <= 2; i++) {
    const section = group(lounge, -0.74, 0, 0.76);
    section.rotation.y = 0.39 * i + 0.41;
    shadow(section, 0, -2.19, 2.98, 2.65, 0.09);
    const seat = slab(section, lime, 0, 0.5, -2.12, 1.15, 0.81, 1.56, 0.43);
    const back = panel(section, lime, 0, 1.12, -2.73, 1.25, 1.76, 0.56, 0.39);
    // Bend each upholstered section along the same arc.
    for (const o of [seat, back]) {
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
    panel(section, blue, 0, 1.47, -2.41, 1, 0.68, 0.37, 0.325).rotation.x =
      -0.12;
  }
  const table = group(lounge, -0.24, 0, 1.23);
  shadow(table, 0, 0, 3.82, 1.79, 0.09);
  slab(table, ice, 0, 0.57, 0, 2.97, 0.94, 1.47, 0.7);
  slab(table, ice, 0, 1.04, 0, 3.04, 0.106, 1.53, 0.72);
  slab(table, ice, 0, 0.16, 0, 2.81, 0.12, 1.23, 0.58);
  for (let i of [-1, 1]) ball(table, blue, i, 0.55, 0, 0.32);
  for (let i = 0; i < 3; i++)
    ball(table, [lime, aqua, white][i], i * 0.36 - 0.34, 1.27, 0, 0.18);
  const egg = group(lounge, 3, 0.0, 0.04);
  egg.rotation.y = -1.1;
  shadow(egg, 0, 0, 2.21, 1.97, 0.09);
  disk(egg, silver, 0, 0.17, 0, 0.64, 0.13);
  disk(egg, silver, 0, 0.52, 0, 0.14, 0.7);
  const shell = group(egg, 0, 1.43, 0);
  shell.rotation.x = -0.99;
  for (let [m, r] of [
    [white, 1],
    [blue, 0.944],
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
    m.side = T.DoubleSide;
  }
  ball(egg, blue, 0, 1, 0.25, 0.87, 0.27, 0.84);
  function plant(p, x, z, s) {
    const pot = group(p, x, 0.01, z);
    pot.scale.setScalar(s);
    shadow(pot, 0, 0, 1.72, 1.72);
    mesh(pot, new T.CylinderGeometry(0.46, 0.31, 0.76, 40), white, 0, 0.39, 0);
    ring(pot, white, 0, 0.78, 0, 0.44, 0.052);
    disk(pot, lime, 0, 0.77, 0, 0.412, 0.04);
    for (let i = 0; i < 23; i++) {
      let branch = group(pot, 0, 0.75, 0);
      branch.rotation.y = i * 2.4;
      const h = 0.47 + rand() * 0.6;
      const leaf = mesh(branch, blade, greens[i % 3], 0, h * 0.87, 0.13);
      leaf.scale.set(0.139, h, 0.039);
      leaf.rotation.x = 0.04 + rand() * 0.56;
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
  const greens = [mat(0x39a21c), mat(0x88cb16), mat(0x218445)];
  plant(room, -4.34, 4.26, 0.84);
  plant(room, -3.72, -3.49, 0.95);
  plant(room, 5.56, 2.59, 0.72);
  plant(room, 5.12, -4.27, 0.76);
  const bubble = glass(0x90eaff, 0.075);
  fresnel(bubble);
  for (let [x, y, z, r] of [
    [-4, 3.5, 4, 0.33],
    [-3.6, 4, 4, 0.14],
    [-3.35, 2.86, 4, 0.21],
    [5, 3.22, 2, 0.41],
    [5.25, 4, 2, 0.16],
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
  const floor = slab(scene, white, 0, -0.29, 0, 12.53, 0.58, 10.53, 0.88);
  slab(scene, aqua, 0, -0.58, 0, 12.27, 0.22, 10.27, 0.81);
  slab(scene, glow, 0, -0.71, 0, 12.06, 0.1, 10.06, 0.77);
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
 reflected+=texture2D(reflection,gl_FragCoord.xy/resolution+vec2(float(i),float(j))*.003)*.04;
 }
 outgoingLight=mix(outgoingLight,reflected.rgb,0.19*reflected.a);
 #include <opaque_fragment>`.replace("vec2(RENDER_SIZE)", "resolution"),
      );
    s.uniforms.resolution = { value: resolution };
    s.fragmentShader = "uniform vec2 resolution;\n" + s.fragmentShader;
  };
  const resolution = new T.Vector2();
  const output = document.querySelector("canvas"),
    ctx = output.getContext("2d");
  function draw() {
    const scale = Math.min(
      devicePixelRatio,
      2,
      Math.sqrt(2500000 / (innerWidth * innerHeight)),
    );
    const w = (output.width = Math.round(innerWidth * scale)),
      h = (output.height = Math.round(innerHeight * scale));
    resolution.set(w, h);
    const a = w / h,
      b = Math.max(7.96, 8.24 / a);
    Object.assign(camera, { left: -b * a, right: b * a, top: b, bottom: -b });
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
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, 0, 0);
    ctx.globalCompositeOperation = "screen";
    ctx.filter = "blur(" + w / 120 + "px) brightness(0.68)";
    ctx.globalAlpha = 0.13;
    ctx.drawImage(renderer.domElement, 0, 0);
  }
  let timer;
  addEventListener("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(draw, 130);
  });
  draw();
})();
