// Original student and bottlenose companion. Local +Z faces forward.
function createVisitors(T) {
  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const actors = new T.Group();
  const sphere = new T.SphereGeometry(1, 20, 14);
  const colors = new Map();
  function shape(parent, color, geo, x, y, z) {
    if (!colors.has(color))
      colors.set(color, new T.MeshStandardMaterial({ color, roughness: 0.42 }));
    const o = new T.Mesh(geo, colors.get(color));
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  function ell(p, c, x, y, z, w, h = w, d = w) {
    const o = shape(p, c, sphere, x, y, z);
    o.scale.set(w, h, d);
    return o;
  }
  const sky = 0x14b4ce,
    white = 0xf5ffff,
    navy = 0x143554,
    skin = 0xffc19f,
    hair = 0x392831,
    green = 0xb9e54a;
  const student = group(actors),
    torso = group(student, 0, 0.73),
    head = group(torso, 0, 0.689);
  ell(torso, navy, 0, 0.01, 0, 0.199, 0.129, 0.147);
  ell(torso, sky, 0, 0.26, 0, 0.228, 0.332, 0.166);
  ell(torso, sky, 0, 0.463, -0.07, 0.224, 0.119, 0.204);
  ell(torso, white, 0, 0.23, -0.162, 0.186, 0.239, 0.109);
  ell(torso, navy, 0, 0.205, -0.224, 0.158, 0.17, 0.075);
  ell(torso, green, 0, 0.168, -0.286, 0.12, 0.078, 0.021);
  ell(head, skin, 0, 0, 0, 0.199, 0.222, 0.197);
  ell(head, hair, 0, 0.043, -0.051, 0.22, 0.225, 0.194);
  ell(head, hair, -0.047, 0.144, 0.108, 0.177, 0.085, 0.093).rotation.z = 0.22;
  ell(head, hair, 0.135, 0.105, 0.106, 0.082, 0.103, 0.075).rotation.z = 0.44;
  ell(head, hair, 0.003, 0.233, -0.098, 0.119, 0.109, 0.117);
  const band = shape(
    head,
    white,
    new T.TorusGeometry(0.222, 0.017, 8, 32, Math.PI),
    0,
    0.004,
    0,
  );
  band.scale.y = 1.23;
  const limbs = [];
  for (const side of [-1, 1]) {
    const x = side * 0.099;
    ell(head, navy, x * 0.78, 0.002, 0.182, 0.014, 0.022, 0.011);
    ell(head, white, x * 2.08, -0.006, 0.002, 0.052, 0.085, 0.083);
    ell(head, sky, x * 2.5, -0.006, 0.002, 0.013, 0.054, 0.052);
    const arm = group(torso, side * 0.212, 0.399);
    ell(arm, sky, 0.026 * side, -0.19, 0, 0.081, 0.258, 0.086);
    ell(arm, white, 0.032 * side, -0.398, 0, 0.072, 0.047, 0.071);
    ell(arm, skin, 0.034 * side, -0.47, 0.014, 0.057, 0.087, 0.058);
    const thigh = group(student, x, 0.726);
    ell(thigh, navy, 0, -0.143, 0, 0.096, 0.216, 0.108);
    const shin = group(thigh, 0, -0.31);
    ell(shin, navy, 0, -0.133, 0, 0.076, 0.196, 0.077);
    ell(shin, white, 0, -0.335, 0.047, 0.093, 0.078, 0.157);
    ell(shin, sky, 0, -0.368, 0.05, 0.096, 0.035, 0.16);
    limbs.push({ side, arm, thigh, shin });
  }
  function shadow(parent, r) {
    for (let i = 1; i <= 5; i++) {
      const g = new T.Mesh(
        new T.CircleGeometry((r * i) / 5, 28),
        new T.MeshBasicMaterial({
          color: 0x10435e,
          transparent: true,
          opacity: 0.079,
          depthWrite: false,
        }),
      );
      g.position.y = 0.005 + i * 0.0003;
      g.rotation.x = -Math.PI / 2;
      parent.add(g);
    }
  }
  shadow(student, 0.39);
  const pet = group(actors),
    fish = group(pet, 0, 1),
    blue = 0x1387ca;
  shadow(pet, 0.205);
  // Smooth tapered profile, white ventral patch and horizontally split flukes.
  const positions = [],
    rgb = [],
    idx = [];
  const profile = [
    [-0.405, 0.022],
    [-0.26, 0.05],
    [-0.11, 0.096],
    [0.08, 0.128],
    [0.18, 0.117],
    [0.24, 0.083],
    [0.257, 0.041],
  ];
  profile.forEach(([z, r], i) => {
    for (let j = 0; j < 24; j++) {
      const a = (j * Math.PI) / 12,
        k = i * 24 + j,
        l = i * 24 + ((j + 1) % 24);
      positions.push(r * Math.cos(a) * 0.86, r * Math.sin(a) - z * z * 0.42, z);
      rgb.push(...new T.Color(Math.sin(a) < -0.38 ? white : blue).toArray());
      if (i) idx.push(k - 24, l - 24, k, l - 24, l, k);
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  fish.add(
    new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.22 }),
    ),
  );
  ell(fish, blue, 0, -0.046, 0.27, 0.056, 0.034, 0.117);
  ell(fish, white, 0, -0.068, 0.274, 0.049, 0.022, 0.109);
  ell(fish, blue, 0, 0.115, -0.042, 0.024, 0.111, 0.061).rotation.x = -0.59;
  const tail = group(fish, 0, -0.064, -0.376);
  for (let side of [-1, 1]) {
    ell(fish, navy, side * 0.093, 0.001, 0.158, 0.018);
    ell(fish, white, side * 0.104, 0.008, 0.166, 0.005);
    ell(
      fish,
      blue,
      side * 0.124,
      -0.061,
      -0.034,
      0.047,
      0.022,
      0.143,
    ).rotation.y = -side * 0.55;
    ell(tail, blue, side * 0.08, 0, -0.039, 0.118, 0.02, 0.052).rotation.y =
      side * 0.48;
  }
  function pose(t, stride, motion) {
    torso.position.y = 0.73 + motion * 0.022 * Math.abs(Math.cos(stride));
    for (const { side, arm, thigh, shin } of limbs) {
      const step = side * Math.sin(stride);
      thigh.rotation.x = motion * step * 0.5;
      shin.rotation.x = motion * Math.max(0, -side * Math.cos(stride)) * 0.59;
      arm.rotation.x = -motion * step * 0.43;
    }
    fish.position.y = 0.96 + 0.074 * Math.sin(t * 2.5);
    fish.rotation.x = 0.085 * Math.cos(t * 2.5);
    tail.rotation.x = 0.34 * Math.sin(t * 5.3);
  }
  actors.add(new T.HemisphereLight(0xfaffff, 0xaad6ff, 1.95));
  const sun = new T.DirectionalLight(0xfff9e5, 1.86);
  sun.position.set(4, 7, -2);
  actors.add(sun);
  return { actors, student, pet, pose };
}
