// Ornament and furniture use local coordinates in metres. Bake transformed
// primitives into two indexed meshes per room to bound draw calls on phones.
function retroLibrary({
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
}) {
  const { sin, cos } = Math,
    tau = 2 * PI;
  const mint = 0x09c99f,
    citrus = 0xa9db24,
    azure = 0x079ce6,
    marine = 0x165cc4,
    gold = 0xffac21,
    coral = 0xff6341,
    ivory = 0xfff7df,
    chrome = 0xb2c4cc,
    ink = 0x173954;
  const colors = [
    mint,
    azure,
    citrus,
    gold,
    coral,
    marine,
    citrus,
    mint,
    coral,
    gold,
    marine,
    azure,
    mint,
    coral,
    gold,
    citrus,
    marine,
    mint,
    gold,
    azure,
    coral,
    marine,
    citrus,
    azure,
  ];
  const enamel = new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    uniforms: { sky: { value: sky } },
    vertexShader: `varying vec3 c,n,p;
      void main(){
        n=mat3(modelMatrix)*normal;c=color;
        vec4 pt=modelMatrix*vec4(position,1.);p=pt.xyz;
        gl_Position=projectionMatrix*viewMatrix*pt;
      }`,
    fragmentShader: `varying vec3 c,n,p;uniform sampler2D sky;
      void main(){
        vec3 N=normalize(n),V=normalize(p-cameraPosition);
        vec3 R=reflect(V,N);
        float fres=pow(1.-clamp(abs(dot(V,N)),0.,1.),3.);
        float light=.78+.25*N.y+.105*N.x-.064*N.z;
        vec3 env=texture2D(sky,vec2(.43+.34*R.x,.5+.43*R.y)).rgb;
        float shine=.76*smoothstep(.79,.86,R.y)*(1.-smoothstep(.935,.96,R.y));
        shine+=.72*pow(max(0.,dot(R,normalize(vec3(.6,.54,-.8)))),55.);
        shine+=.23*pow(1.-abs(R.y-.06),36.);
        vec3 base=mix(c*light,env,.095+.43*fres);
        gl_FragColor=vec4(mix(base,vec3(1.),min(.91,shine)),1.);
      }`,
  });
  const parts = new Map();
  function add(g, x, y, z, col, clear = false) {
    const mat = clear ? glass : enamel;
    if (!parts.has(mat)) parts.set(mat, { p: [], n: [], rgb: [], indices: [] });
    const b = parts.get(mat),
      start = b.p.length / 3;
    const { position: p, normal: n } = g.attributes;
    const r = (col >> 16) / 255,
      green = ((col >> 8) & 255) / 255,
      blue = (col & 255) / 255;
    for (let i = 0; i < p.count; i++) {
      b.p.push(x + p.getX(i), y + p.getY(i), z + p.getZ(i));
      b.n.push(n.getX(i), n.getY(i), n.getZ(i));
      b.rgb.push(r, green, blue);
    }
    for (const i of g.index.array) b.indices.push(start + i);
  }
  function finish() {
    const group = flush();
    for (const [m, b] of parts) {
      const g = new T.BufferGeometry();
      for (const [key, values] of [
        ["position", b.p],
        ["normal", b.n],
        ["color", b.rgb],
      ])
        g.setAttribute(key, new T.Float32BufferAttribute(values, 3));
      g.setIndex(b.indices);
      group.add(new T.Mesh(g, m));
    }
    parts.clear();
    return group;
  }
  function pebble(x, y, z, w, h, d, color, clear = false) {
    const small = Math.max(w, h, d) < 0.28;
    add(
      new T.SphereGeometry(1, small ? 12 : 32, small ? 8 : 18).scale(w, h, d),
      x,
      y,
      z,
      color,
      clear,
    );
  }
  function lathe(x, y, z, profile, col, clear = false) {
    add(
      new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        40,
      ),
      x,
      y,
      z,
      col,
      clear,
    );
  }
  function disc(x, y, z, r, h, col, clear = false) {
    const e = Math.min(h * 0.34, r * 0.12);
    lathe(
      x,
      y,
      z,
      [
        [0, 0],
        [r - e, 0],
        [r, e],
        [r, h - e],
        [r - e, h],
        [0, h],
      ],
      col,
      clear,
    );
  }
  function hoop(x, y, z, r, t, col, tilt = PI / 2, roll = 0, clear = false) {
    add(
      new T.TorusGeometry(r, t, 8, 56).rotateX(tilt).rotateZ(roll),
      x,
      y,
      z,
      col,
      clear,
    );
  }
  function strand(pts, r, col, clear = false) {
    const curve = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)));
    add(
      new T.TubeGeometry(curve, Math.max(10, pts.length * 3), r, 8, false),
      0,
      0,
      0,
      col,
      clear,
    );
  }
  function mobile() {
    hoop(0, 4.76, 0, 2.28, 0.083, chrome, 1.22, 0.34);
    hoop(0, 4.76, 0, 2.46, 0.119, mint, 1.22, 0.34, true);
    hoop(0, 4.76, 0, 2.94, 0.035, gold, 1.93, -0.55);
    for (let i = 0; i < 8; i++) {
      const t = (i * PI) / 4,
        r = 0.095 + 0.04 * (i % 4);
      const x = 2.94 * cos(t),
        y = 2.94 * sin(t) * cos(1.93);
      pebble(
        x * cos(0.55) + y * sin(0.55),
        4.76 + y * cos(0.55) - x * sin(0.55),
        2.94 * sin(1.93) * sin(t),
        r,
        r,
        r,
        colors[i],
      );
    }
    return finish();
  }
  function hangingGarden(k) {
    // Leaves drape into the atrium, behind the guard, away from the walkable side.
    let seed = 1237 + k * 97;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const left = 0.115 + 0.13 * random(),
      right = bay - 0.117;
    arc(left, right, 7.105, 7.105, 2.936, 3.105, plain, chrome);
    for (let i = 0; i < 34; i++) {
      const t = left + ((right - left) * i) / 34;
      const size = 3 + Math.floor(random() * 10 * (0.7 + 0.36 * sin(t * 34)));
      const radius = 7.155 + random() * 0.143;
      let u = 0;
      for (let j = 0; j < size; j++) {
        const h = 2.993 - j * 0.075;
        const next = u + 0.04 * sin(i + j * 0.68);
        quad(
          plain,
          [
            coord(t, u, h, radius),
            coord(t, u + 0.006, h, radius),
            coord(t, next + 0.006, h - 0.08, radius),
            coord(t, next, h - 0.08, radius),
          ],
          0x457e25,
        );
        for (const s of [-1, 1]) {
          const scale = (0.68 + random() * 0.61) * (1 - (j / size) * 0.43);
          const reach = scale * (0.064 + 0.06 * random());
          const base = coord(t, u, h, radius),
            mid = coord(
              t,
              u + s * reach * 0.56,
              h - 0.043,
              radius + 0.057 * scale,
            );
          const tip = coord(
            t,
            u + s * reach,
            h - 0.122 * scale,
            radius + 0.067 * scale,
          );
          const a = coord(
            t,
            u + s * reach * 0.24,
            h - 0.081 * scale,
            radius + 0.032 * scale,
          );
          const b = coord(
            t,
            u + s * reach * 0.88,
            h - 0.024 * scale,
            radius + 0.023 * scale,
          );
          const tone = [0x72ad25, 0x39872e, 0x88c936, 0x91bb25, 0x56a635][
            Math.floor(random() * 5)
          ];
          quad(plain, [base, a, tip, mid], [0x3f7f34, tone, 0x97c250, tone]);
          quad(plain, [base, b, tip, mid], [tone, 0x4c9838, tone, 0xb7dc61]);
        }
        u = next;
      }
    }
  }
  function gallery(k, inside, outside, stacks) {
    const f = Math.floor(k / 8),
      c = colors[k],
      alt = [citrus, gold, azure][f];
    const a = 0.11,
      b = bay - a;
    // Keep views between floors open over a waist-high coloured guard.
    if (inside) {
      arc(a, b, 7.31, 7.31, 0, 1.03, glass, [c, alt, white, c]);
      arc(a, b, 7.33, 7.33, 0.0, 0.105, plain, chrome);
      arc(a, b, 7.33, 7.33, 1.02, 1.075, plain, white);
      arc(a, b, 7.28, 7.37, 1.075, 1.075, plain, chrome);
      for (let j = 0; j <= 4; j++) {
        const t = a + ((b - a) * j) / 4;
        box(t, 0, 0.54, 7.32, 0.026, 1.08, 0.045, metal);
      }
      if (f === 0) hangingGarden(k);
      else if (k % 3 !== 1) {
        // Opalescent fins form a scalloped transom.
        for (let j = 0; j < 9; j++) {
          const l = a + ((b - a) * j) / 9,
            h = l + (b - a) / 9 - 0.002;
          const low = 2.52 + 0.41 * sin(j * 0.71 + k);
          arc(l, h, 7.25, 7.25, low, 3.11, glass, [c, alt, azure, white]);
          arc(l, h, 7.25, 7.25, low - 0.022, low, plain, white);
        }
      }
    }
    if (outside) {
      arc(a, b, 9.96, 9.96, 0, 0.34, plain, white);
      arc(a, b, 9.96, 9.96, 0.34, 0.47, glass, c);
      for (let j = 0; j <= 6; j++) {
        const t = a + ((b - a) * j) / 6;
        box(t, 0, 1.76, 10, 0.03, 2.63, 0.06, chrome);
        if (j < 6)
          arc(
            t,
            t + (b - a) / 6,
            9.98,
            9.98,
            2.4 + 0.27 * cos(j * 1.4),
            3.12,
            glass,
            [c, alt, c, white],
          );
      }
    }
    if (!stacks && f === 1) {
      // The workshop has a ribbed canopy of honey and vermilion acrylic.
      for (let j = 0; j < 7; j++) {
        const t = ((j + 0.5) * bay) / 7;
        const pts = [];
        for (let i = 0; i <= 12; i++)
          pts.push(
            coord(
              t,
              0,
              2.39 + 0.62 * sin((i * PI) / 12),
              7.42 + (2.32 * i) / 12,
            ),
          );
        strand(pts, 0.044, j % 2 ? chrome : gold);
        if (j % 2 === 0)
          strand(
            pts.map(([x, y, z]) => [x, y - 0.087, z]),
            0.067,
            c,
            true,
          );
      }
    } else if (!stacks && f === 2) {
      for (const [t, w] of [
        [0.22, 0.85],
        [0.59, 0.61],
      ]) {
        const [x, , z] = coord(t, 0, 0, 8.57);
        hoop(x, 2.99, z, w, 0.052, chrome);
        disc(x, 2.96, z, w - 0.02, 0.046, c, true);
        hoop(x, 2.91, z, w - 0.08, 0.017, white);
      }
    }
    // Door surrounds are a continuous curved extrusion, clear of the central path.
    const vault = [
      [-1.008, 0.02, 9.92],
      [-1.008, 1.85, 9.92],
      [-0.965, 2.22, 9.92],
      [-0.77, 2.43, 9.92],
      [0, 2.48, 9.92],
      [0.77, 2.43, 9.92],
      [0.965, 2.22, 9.92],
      [1.008, 1.85, 9.92],
      [1.008, 0.02, 9.92],
    ];
    strand(vault, 0.099, c, true);
    strand(
      vault.map(([x, y, z]) => [x * 0.969, y * 0.986, z - 0.076]),
      0.018,
      white,
    );
    if (k % 3 === 1)
      strand(
        vault.map(([x, y, z]) => [x * 1.09, y * 1.05, z + 0.077]),
        0.048,
        alt,
      );
    return finish();
  }
  // A common print atlas for the research terminals and illuminated folios.
  const prints = paint(1536, 1024, (ctx) => {
    for (let j = 0; j < 6; j++) {
      ctx.save();
      ctx.translate((j % 3) * 512, Math.floor(j / 3) * 512);
      const bg = ctx.createLinearGradient(0, 0, 280, 512);
      bg.addColorStop(
        0,
        ["#083c69", "#007574", "#cb4522", "#ffe9c7", "#05336c", "#327dca"][j],
      );
      bg.addColorStop(
        1,
        ["#079bbb", "#5fdc9c", "#ffc055", "#fffdf1", "#218aba", "#9decdf"][j],
      );
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 512);
      const text = j === 3 ? "#82633b" : "#fff";
      ctx.fillStyle = ctx.strokeStyle = text;
      ctx.font = "bold 26px sans-serif";
      ctx.fillText(
        [
          "INDEX / 02",
          "BIOSPHERE",
          "FORMA",
          "FOLIO  VII",
          "CELESTIAL",
          "WAVELENGTH",
        ][j],
        34,
        59,
      );
      ctx.font = "15px monospace";
      ctx.fillText("PAPER DEN     /     RESEARCH ARCHIVE", 34, 476);
      ctx.beginPath();
      for (let t = 0; t < 48; t++) {
        ctx.moveTo(35, 90 + t * 7);
        ctx.lineTo(35 + ((t * 83) % 145) + 34, 90 + t * 7);
        ctx.moveTo(368, 90 + t * 7);
        ctx.lineTo(368 + ((t * 27) % 100), 90 + t * 7);
      }
      ctx.globalAlpha = 0.56;
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (let i = 0; i < 16; i++) {
        ctx.beginPath();
        ctx.ellipse(275, 256, 62 + i * 4, 132 - i * 4, i * j * 0.074, 0, tau);
        ctx.stroke();
      }
      ctx.restore();
    }
  });
  function plate(x, y, z, w, h, index) {
    const u = (index % 3) / 3,
      v = 1 - Math.floor(index / 3) / 2;
    quad(
      prints,
      [
        [x + w / 2, y - h / 2, z],
        [x - w / 2, y - h / 2, z],
        [x - w / 2, y + h / 2, z],
        [x + w / 2, y + h / 2, z],
      ],
      white,
      [u + 0.002, v - 0.498, u + 0.331, v - 0.002],
    );
  }
  function tulip(x, z, h, r, c) {
    lathe(
      x,
      0,
      z,
      [
        [0, 0],
        [r * 0.5, 0.018],
        [r * 0.5, 0.045],
        [r * 0.25, 0.09],
        [0.087, 0.17],
        [0.06, h * 0.56],
        [0.09, h - 0.13],
        [r * 0.39, h],
        [0, h],
      ],
      c,
    );
  }
  function seat(x, z, col, height = 0.43) {
    patch(0, x, 0.023, z, 1.09, 1.04, shade);
    tulip(x, z, height, 0.51, chrome);
    pebble(x, height, z, 0.348, 0.099, 0.315, col);
    strand(
      [
        [x - 0.31, height + 0.02, z],
        [x - 0.28, height + 0.19, z + 0.14],
        [x, height + 0.27, z + 0.255],
        [x + 0.28, height + 0.19, z + 0.14],
        [x + 0.31, height + 0.02, z],
      ],
      0.082,
      col,
    );
  }
  function canopy(x, y, z, r, c) {
    box(0, x, (3.12 + y) / 2, z, 0.012, 3.12 - y, 0.012, metal);
    lathe(
      x,
      y,
      z,
      [
        [r, 0],
        [r, 0.045],
        [r * 0.9, r * 0.37],
        [r * 0.6, r * 0.59],
        [r * 0.16, r * 0.76],
        [0, r * 0.76],
      ],
      c,
      true,
    );
    hoop(x, y, z, r, 0.015, chrome);
    pebble(x, y + 0.024, z, r * 0.76, r * 0.2, r * 0.76, white);
  }
  function folio(x, y, z, c) {
    for (let j = 0; j < 3; j++) {
      box(
        0,
        x + j * 0.023,
        y + 0.022 + j * 0.047,
        z,
        0.36,
        0.044,
        0.243,
        j === 1 ? ivory : c,
      );
      box(
        0,
        x + j * 0.023,
        y + 0.022 + j * 0.047,
        z - 0.122,
        0.339,
        0.027,
        0.006,
        0xf2e7d0,
      );
    }
  }
  // The CRT face is slightly convex with a rolled bezel and a recessed seam.
  function screen(x, y, z, w, h, index) {
    const u = (index % 3) / 3,
      v = 1 - Math.floor(index / 3) / 2;
    function point(i, j) {
      const a = i * 2 - 1,
        b = j * 2 - 1;
      return [
        x - a * w * 0.5 * (1 - 0.115 * b ** 6),
        y + b * h * 0.5 * (1 - 0.137 * a ** 6),
        z + w * 0.044 * (a * a + b * b),
      ];
    }
    const N = 12;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const a = i / N,
          b = j / N,
          l = (i + 1) / N,
          m = (j + 1) / N;
        const panel = [point(a, b), point(l, b), point(l, m), point(a, m)];
        quad(prints, panel, white, [
          u + 0.002 + a * 0.329,
          v - 0.498 + b * 0.496,
          u + 0.002 + l * 0.329,
          v - 0.498 + m * 0.496,
        ]);
        quad(
          glass,
          panel.map(([x, y, z]) => [x, y, z - 0.001]),
          white,
        );
      }
    const profile = [
      [1, 0, ink],
      [1.035, -0.012, 0x505c62],
      [1.062, -0.012, chrome],
      [1.12, 0.004, white],
      [1.149, 0.026, ivory],
      [1.111, 0.22, 0xcad4da],
      [0.79, 0.36, metal],
    ];
    for (let side = 0; side < 4; side++) {
      const border = (i, j) => {
        const [scale, d] = profile[j],
          t = i / N;
        const [X, Y, Z] =
          side % 2
            ? point(t, side === 1 ? 0 : 1)
            : point(side === 0 ? 0 : 1, t);
        return [x + (X - x) * scale, y + (Y - y) * scale, Z + d * w];
      };
      for (let i = 0; i < N; i++)
        for (let j = 0; j < profile.length - 1; j++)
          quad(
            plain,
            [
              border(i, j),
              border(i + 1, j),
              border(i + 1, j + 1),
              border(i, j + 1),
            ],
            [
              profile[j][2],
              profile[j][2],
              profile[j + 1][2],
              profile[j + 1][2],
            ],
          );
    }
  }
  function terminal(x, z, c, j) {
    disc(x, 0.755, z, 0.212, 0.055, chrome);
    pebble(x, 1.112, z, 0.465, 0.352, 0.321, c, true);
    pebble(x, 1.109, z - 0.123, 0.415, 0.303, 0.212, ivory);
    screen(x, 1.11, z - 0.35, 0.585, 0.403, j);
    box(0, x, 0.78, z - 0.515, 0.596, 0.029, 0.208, ivory);
    for (let i = -6; i <= 6; i++)
      box(0, x + i * 0.04, 0.798, z - 0.51, 0.035, 0.012, 0.136, chrome);
  }
  function nest(x, z, c, canopyColor) {
    patch(0, x, 0.025, z, 1.9, 1.84, shade);
    disc(x, 0.01, z, 0.54, 0.115, chrome);
    // A cutaway egg shell faces the door.
    add(
      new T.SphereGeometry(1, 32, 20, 0, PI).scale(0.77, 0.928, 0.746),
      x,
      1.005,
      z,
      canopyColor,
      true,
    );
    add(
      new T.TorusGeometry(1, 0.049, 10, 48).scale(0.77, 0.928, 0.73),
      x,
      1.005,
      z,
      white,
    );
    pebble(x, 0.463, z, 0.66, 0.19, 0.546, c);
    pebble(x, 0.879, z + 0.38, 0.55, 0.498, 0.218, c);
    pebble(x, 1.157, z + 0.18, 0.337, 0.143, 0.094, ivory);
  }
  function table(x, z, r, c) {
    tulip(x, z, 0.705, r, white);
    disc(x, 0.705, z, r, 0.048, c, true);
    hoop(x, 0.714, z, r, 0.016, chrome);
  }
  function consoleDesk(x, z, w, c) {
    for (const s of [-1, 1]) {
      tulip(x + s * w * 0.33, z, 0.71, 0.61, chrome);
      pebble(x + s * w * 0.33, 0.57, z, 0.152, 0.182, 0.152, c, true);
    }
    box(0, x, 0.718, z, w, 0.062, 1.14, ivory);
    box(0, x, 0.715, z - 0.576, w, 0.051, 0.016, c);
    for (const s of [-1, 1])
      disc(x + (s * w) / 2, 0.687, z, 0.57, 0.062, ivory);
  }
  function sofa(x, z, w, c) {
    disc(x, 0.02, z, 0.55, 0.165, metal);
    patch(0, x, 0.022, z, w * 2.84, 2.03, shade);
    pebble(x, 0.355, z, w, 0.267, 0.601, c);
    pebble(x, 0.695, z + 0.352, w * 0.96, 0.418, 0.285, c);
    for (let i = -1; i <= 1; i++)
      pebble(
        x + i * w * 0.52,
        0.791,
        z + 0.125,
        0.288,
        0.149,
        0.131,
        i === 0 ? ivory : marine,
      );
  }
  function herbarium(x, z, r, h, c) {
    disc(x, 0.02, z, r, 0.18, white);
    disc(x, 0.182, z, r * 0.923, 0.089, c);
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4;
      const leaf = new T.SphereGeometry(1, 8, 10).scale(
        0.056,
        h * (0.17 + (0.17 * (i % 7)) / 7),
        r * 0.165,
      );
      leaf.rotateZ(((i % 5) + 1) * 0.145).rotateY(-a);
      add(
        leaf,
        x - r * 0.36 * cos(a),
        h * 0.29 + 0.22,
        z - r * 0.36 * sin(a),
        [0x549830, 0x259469, 0xbde650][i % 3],
      );
    }
    lathe(
      x,
      0.2,
      z,
      [
        [r, 0],
        [r, h * 0.72],
        [r * 0.94, h * 0.83],
        [r * 0.72, h * 0.946],
        [r * 0.36, h * 0.988],
        [0, h],
      ],
      c,
      true,
    );
    hoop(x, 0.23, z, r, 0.025, chrome);
  }
  function orbit(x, y, z, r, c) {
    pebble(x, y, z, r * 0.38, r * 0.38, r * 0.38, c);
    for (let i = 0; i < 3; i++) {
      const radius = r * (0.64 + i * 0.174),
        tilt = 1 + i * 0.53,
        angle = i * 1.13;
      hoop(x, y, z, radius, 0.014, i === 1 ? gold : chrome, tilt, angle);
      pebble(
        x + radius * cos(angle),
        y + radius * sin(angle),
        z,
        r * 0.091,
        r * 0.091,
        r * 0.091,
        [gold, marine, coral][i],
      );
    }
  }
  function caseStand(x, z, h, c, j) {
    disc(x, 0, z, 0.437, h, white);
    disc(x, h, z, 0.44, 0.047, c);
    disc(x, h + 0.047, z, 0.426, 0.561, azure, true);
    box(0, x, h + 0.26, z, 0.29, 0.391, 0.067, ink);
    plate(x, h + 0.263, z - 0.035, 0.28, 0.38, j);
    hoop(x, h + 0.61, z, 0.412, 0.012, chrome);
  }
  function hangingBooks(x, z, height, c) {
    disc(x, 0, z, 0.484, 0.12, metal);
    for (let i = 0; i < height; i++) {
      const y = 0.12 + i * 0.32;
      disc(x, y, z, 0.531, 0.041, white);
      for (let j = 0; j < 43; j++) {
        const a = (j * tau) / 43,
          idx = (j * 13 + i * 21) % 256,
          u = (idx % 32) / 32,
          v = 1 - Math.floor(idx / 32) / 8;
        const p = (t, h) => [
          x + 0.485 * sin(t),
          y + 0.041 + h,
          z + 0.485 * cos(t),
        ];
        const h = 0.214 + 0.055 * sin(i * j * 1.21);
        quad(atlas, [p(a, 0), p(a + 0.14, 0), p(a + 0.14, h), p(a, h)], white, [
          u,
          v - 0.125,
          u + 0.03125,
          v,
        ]);
      }
    }
    disc(x, 0.12 + height * 0.32, z, 0.535, 0.062, c);
  }
  function room(k) {
    const c = colors[k],
      Z = 13.44;
    // All freestanding furniture stays on the island in plan.js.
    patch(0, 0, 0.026, Z, 6.16, 4.23, shade);
    if ([0, 4, 7, 9, 13, 16, 19, 22, 23].includes(k))
      add(
        new T.CylinderGeometry(1, 1, 0.008, 56).scale(2.42, 1, 1.39),
        0,
        0.008,
        Z,
        k === 7 ? 0xc5d887 : c,
      );
    switch (k) {
      case 0: // Periodicals, spiral display
        for (let j = -1; j <= 1; j++)
          hangingBooks(j * 1.29, Z + 0.22 * j, 4 + j, mint);
        break;
      case 1:
        consoleDesk(0, Z, 3.32, azure);
        for (let j = -1; j <= 1; j++) {
          terminal(j * 1.19, Z + 0.1, azure, j + 1);
          seat(j * 1.19, Z + 0.854, citrus);
        }
        break;
      case 2:
        herbarium(0, Z, 0.76, 2.11, mint);
        herbarium(-1.51, Z + 0.29, 0.456, 1.22, citrus);
        herbarium(1.51, Z - 0.35, 0.51, 1.49, azure);
        break;
      case 3: // Scale model of a skyport
        consoleDesk(0, Z, 3.2, chrome);
        for (let i = 0; i < 13; i++) {
          const x = 1.27 * cos(i * 2.4),
            z = Z + 0.34 * sin(i * 2.4),
            h = 0.21 + 0.074 * (i % 7);
          disc(x, 0.749, z, 0.133, h, ivory);
          disc(x, 0.749 + h, z, 0.155, 0.07, gold, true);
        }
        strand(
          [
            [-1.67, 0.751, Z],
            [0, 1.87, Z],
            [1.67, 0.751, Z],
          ],
          0.036,
          azure,
        );
        break;
      case 4:
        for (let j = 0; j < 3; j++) {
          const x = (j - 1) * 1.28,
            y = 1.43 + 0.23 * cos(j * 3),
            z = Z + 0.49 * sin(j * 2);
          box(0, x, y, z, 1.09, 1.319, 0.081, ivory);
          plate(x, y, z - 0.045, 0.955, 1.19, j + 1);
          for (const s of [-1, 1])
            box(
              0,
              x + s * 0.477,
              (3.12 + y) / 2,
              z,
              0.012,
              3.12 - y,
              0.012,
              chrome,
            );
        }
        break;
      case 5:
        table(0, Z, 0.836, marine);
        folio(0, 0.755, Z, mint);
        seat(-1.246, Z, coral);
        seat(1.246, Z, citrus);
        seat(0, Z + 1.096, azure);
        canopy(0, 1.975, Z, 0.677, marine);
        break;
      case 6:
        disc(0, 0, Z, 0.85, 0.278, white);
        orbit(0, 1.32, Z, 1.073, mint);
        caseStand(-1.72, Z, 0.667, gold, 3);
        caseStand(1.72, Z, 0.812, gold, 4);
        break;
      case 7:
        sofa(-0.408, Z + 0.535, 1.633, citrus);
        table(0.05, Z - 0.662, 0.51, azure);
        folio(0.05, 0.755, Z - 0.662, coral);
        for (let j = 0; j < 3; j++)
          canopy(
            1.42 + 0.35 * cos(j * 2),
            1.66 + j * 0.368,
            Z + 0.47 * sin(j * 2),
            0.293,
            [azure, mint, citrus][j],
          );
        break;
      case 8:
        consoleDesk(-0.28, Z, 2.58, c);
        terminal(-0.864, Z + 0.12, c, 0);
        folio(0.53, 0.756, Z, c);
        seat(-0.88, Z + 0.885, gold);
        canopy(0.59, 1.68, Z, 0.374, coral);
        break;
      case 9:
        for (const s of [-1, 1]) {
          table(s * 1.08, Z, 0.741, gold);
          folio(s * 1.08, 0.76, Z, marine);
          seat(s * 1.08, Z + 0.966, coral);
          canopy(s * 1.08, 1.91, Z, 0.385, ivory);
        }
        break;
      case 10:
        for (const s of [-1, 1]) hangingBooks(s * 1.59, Z, 7, c);
        consoleDesk(0, Z, 1.021, c);
        terminal(0, Z + 0.137, c, 3);
        break;
      case 11:
        for (let i = -2; i <= 2; i++)
          caseStand(
            i * 0.915,
            Z + 0.19 * i,
            0.96 - 0.074 * i * i,
            i % 2 ? chrome : c,
            i + 2,
          );
        break;
      case 12:
        for (let i = 0; i < 6; i++) {
          const x = ((i % 3) - 1) * 1.128,
            y = 0.97 + Math.floor(i / 3) * 0.902,
            z = Z + 0.255 * ((i % 3) - 1) ** 2;
          pebble(x, y, z, 0.551, 0.446, 0.491, i % 2 ? white : mint);
          screen(x, y, z - 0.512, 0.902, 0.645, i);
          if (i < 3) disc(x, 0, z, 0.25, 0.63, chrome);
        }
        break;
      case 13:
        table(-0.57, Z, 0.97, coral);
        seat(-1.805, Z, gold);
        seat(-0.61, Z + 0.985, mint);
        for (let j = 0; j < 4; j++)
          pebble(
            -0.95 + j * 0.225,
            0.93,
            Z,
            0.157,
            0.193,
            0.132,
            colors[j],
            true,
          );
        herbarium(1.43, Z, 0.56, 1.664, gold);
        break;
      case 14:
        hangingBooks(0, Z, 8, gold);
        for (const s of [-1, 1]) {
          caseStand(s * 1.27, Z - 0.69, 0.612, mint, 1);
          caseStand(s * 1.61, Z + 0.47, 1.19, gold, 3);
        }
        break;
      case 15:
        consoleDesk(0, Z, 2.89, c);
        for (let i = 0; i < 3; i++) {
          const x = i * 1.11 - 1.11;
          box(0, x, 0.913, Z, 0.79, 0.32, 0.712, white);
          box(0, x, 1.09, Z, 0.72, 0.036, 0.603, marine);
          pebble(x, 1.132, Z, 0.409, 0.202, 0.333, azure, true);
          folio(x, 0.754, Z - 0.46, c);
        }
        break;
      case 16:
        nest(-1.124, Z, citrus, marine);
        nest(1.124, Z, azure, mint);
        table(0, Z - 0.66, 0.341, marine);
        break;
      case 17:
        consoleDesk(0, Z, 1.59, mint);
        seat(0, Z + 0.86, mint);
        folio(0.51, 0.756, Z, gold);
        canopy(-0.61, 1.481, Z, 0.254, mint);
        hangingBooks(-1.625, Z, 5, chrome);
        break;
      case 18:
        disc(0, 0, Z, 1.07, 0.38, chrome);
        caseStand(0, Z, 1, gold, 3);
        pebble(0, 1.151, Z, 1.047, 1.267, 1.047, gold, true);
        hoop(0, 1.151, Z, 1.055, 0.018, gold);
        break;
      case 19:
        nest(-0.931, Z, marine, azure);
        table(0.346, Z - 0.26, 0.45, azure);
        folio(0.35, 0.76, Z, coral);
        hangingBooks(1.515, Z + 0.351, 6, mint);
        break;
      case 20:
        consoleDesk(0, Z, 3.1, coral);
        folio(-1.27, 0.76, Z, gold);
        folio(1.27, 0.76, Z, c);
        box(0, 0, 1.086, Z, 1.194, 0.66, 0.042, ink);
        plate(0, 1.086, Z - 0.024, 1.145, 0.627, 3);
        for (const s of [-1, 1]) canopy(0.982 * s, 1.81, Z, 0.26, gold);
        break;
      case 21:
        for (let i = 0; i < 10; i++) {
          const dot = (j) => [
            1.74 * cos(j * 1.977),
            1.52 + 0.934 * sin(j * 1.46),
            Z + 0.692 * cos(j * 3.55),
          ];
          if (i % 3 === 0) {
            const [x, y, z] = dot(i);
            box(0, x, (3.12 + y) / 2, z, 0.007, 3.12 - y, 0.007, chrome);
          }
          strand([dot(i), dot(i + 1)], 0.013, chrome);
          const r = 0.129 + 0.073 * (i % 3);
          pebble(...dot(i), r, r, r, colors[i]);
        }
        break;
      case 22:
        sofa(0, Z + 0.145, 1.241, ivory);
        for (let i = 0; i < 3; i++)
          hoop(
            0,
            1.393,
            Z + 0.8 - i * 0.14,
            1.31 - 0.098 * i,
            0.049,
            [citrus, mint, azure][i],
            0.36,
            0,
            true,
          );
        break;
      case 23:
        for (let i = 0; i < 4; i++)
          canopy(
            1.35 * cos(i * 1.51),
            1.68 + 0.265 * i,
            Z + 0.79 * sin(i * 1.51),
            0.38,
            colors[i],
          );
        sofa(0, Z + 0.555, 1.745, marine);
        table(-0.73, Z - 0.672, 0.424, citrus);
        table(0.64, Z - 0.71, 0.372, mint);
        break;
    }
    return finish();
  }
  // A low-detail face keeps stacks visible from across the light well.
  const shelfPrint = paint(1536, 1024, (ctx, w, h) => {
    ctx.fillStyle = "#b1c7cd";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      let x = 0,
        y = 128 * i;
      while (x < w) {
        const j = (x * 13 + i * 51) % 256,
          b = 8 + (j % 14),
          H = 76 + (j % 39);
        ctx.drawImage(
          atlas.map.image,
          64 * (j % 32),
          256 * Math.floor(j / 32),
          64,
          256,
          x,
          y + 120 - H,
          b,
          H,
        );
        x += b;
      }
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, y + 120, w, 8);
    }
    for (let x = 0; x < w; x += 256) {
      ctx.fillStyle = "#dae4ed";
      ctx.fillRect(x, 0, 4, h);
      ctx.fillStyle = "#8eafb7";
      ctx.fillRect(x + 4, 0, 2, h);
    }
  });
  function landscape(k) {
    const c = colors[k],
      B = bay / 2;
    const porthole = [3, 6, 10, 12, 15, 18, 20, 21].includes(k);
    if (porthole) {
      // A circular opening cut into the curving outer wall.
      const edge = (t, outer) => {
        const r = outer
          ? 1.615 / Math.max(Math.abs(cos(t)), Math.abs(sin(t)))
          : 1.126;
        return coord(
          (r * cos(t)) / 15.72,
          0,
          Math.min(3.12, 1.63 + r * sin(t)),
          15.72,
        );
      };
      for (let j = 0; j < 64; j++) {
        const t = (j * tau) / 64,
          u = t + tau / 64;
        quad(
          plain,
          [edge(t, 0), edge(u, 0), edge(u, 1), edge(t, 1)],
          k === 21 ? 0xb6d6e5 : 0xe9e6de,
        );
      }
      for (let s of [-1, 1]) {
        arc(s * 0.102, s * B, 15.72, 15.72, 0, 3.12, shelfPrint, white, 1.22);
        box(s * 0.103, 0, 1.56, 15.724, 0.064, 3.12, 0.193, chrome);
      }
      hoop(0, 1.63, 15.651, 1.19, 0.105, c, 0, 0, true);
      hoop(0, 1.63, 15.652, 1.094, 0.027, chrome, 0);
      hoop(0, 1.63, 15.65, 1.297, 0.019, white, 0);
    } else {
      const count = [2, 4, 3, 5, 6][k % 5];
      for (let i = -count; i <= count; i++)
        box((i * B) / count, 0, 1.57, 15.87, 0.055, 3.14, 0.156, 0xb3c8cf);
      if ([1, 5, 8, 11, 14, 17, 19].includes(k)) {
        for (let i = 0; i < 4 + (k % 6); i++) {
          const y = 2.715 - 0.085 * i;
          arc(-B, B, 15.61, 15.82, y, y + 0.048, plain, ivory);
          arc(-B, B, 15.61, 15.61, y - 0.022, y, plain, metal);
        }
      }
      if ([4, 9, 11, 13, 16, 17, 22, 23].includes(k)) {
        const edge = 0.122 + 0.02 * (k % 4);
        for (const s of [-1, 1]) {
          arc(s * edge, s * B, 15.72, 15.72, 0.48, 2.79, shelfPrint);
          box(s * edge, 0, 1.632, 15.711, 0.079, 2.343, 0.127, ivory);
        }
      }
      if ([2, 7, 13, 16, 23].includes(k)) {
        for (let j = -6; j < 6; j++) {
          const l = (j * B) / 6,
            h = ((j + 1) * B) / 6;
          arc(l, h, 15.646, 15.646, 2.32 + 0.215 * cos(j * 1.4), 2.795, glass, [
            c,
            white,
            colors[(j + 7) % 8],
            c,
          ]);
        }
      }
    }
    for (const s of [-1, 1]) {
      // Break up blank party walls with inset book stacks or a bank of print panels.
      const t = B * s;
      if ((k + (s === 1 ? 1 : 0)) % 3 !== 1) {
        const pt = (y, r) => coord(t, -0.147 * s, y, r);
        quad(shelfPrint, [
          pt(0.165, 10.927),
          pt(0.165, 15.46),
          pt(2.806, 15.46),
          pt(2.806, 10.927),
        ]);
        for (let j = 0; j <= 8; j++)
          box(
            t,
            -s * 0.147,
            0.151 + j * 0.33,
            13.193,
            0.168,
            0.023,
            4.54,
            white,
          );
      } else {
        for (let i = 0; i < 3; i++) {
          const z = 11.82 + i * 1.324,
            u = ((i + k) % 3) / 3,
            v = (k % 2) * 0.5;
          const p = (h, w) => coord(t, -0.084 * s, h, z + w);
          quad(
            prints,
            [p(0.792, -0.5), p(0.792, 0.5), p(2.309, 0.5), p(2.309, -0.5)],
            white,
            [u + 0.002, v + 0.002, u + 0.331, v + 0.498],
          );
        }
      }
    }
    return finish();
  }
  return { gallery, room, mobile, landscape, shelfPrint };
}
