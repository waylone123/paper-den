// All cameras share the same expanded atrium and horizon.
async function liveRoom(T, room, cfg, files, renderer) {
  const load = (url) => new T.TextureLoader().loadAsync(url);
  const [raw, sky, display] = await Promise.all([
    files.surface
      ? Uint8Array.from(atob(files.surface), (c) => c.charCodeAt(0)).buffer
      : fetch("surface.bin").then((r) => r.arrayBuffer()),
    load(files.sky || "panorama.jpg"),
    load(files.display || "../v5/sky.jpg"),
  ]);
  const scene = new T.Scene();
  sky.colorSpace = display.colorSpace = T.SRGBColorSpace;
  sky.mapping = T.EquirectangularReflectionMapping;
  scene.environment = scene.background = sky;
  scene.backgroundIntensity = 1.37;
  scene.fog = new T.FogExp2(0xd6f5ff, 0.013);
  const sun = new T.DirectionalLight(0xfff4d4, 1.94);
  sun.position.set(18, 15, -17);
  sun.target.position.set(0, 0, -5);
  scene.add(sun, sun.target, new T.HemisphereLight(0xe8faff, 0xc5e7ff, 1.57));
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -19,
    right: 19,
    bottom: -19,
    top: 19,
    near: 0.1,
    far: 60,
  });
  sun.shadow.mapSize.set(1024, 1024);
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
  let attr = 0,
    floor,
    windows = [];
  for (const [zone] of cfg.groups) {
    const batch = room.getObjectByName(zone);
    const base = batch.geometry;
    // Transform the picking mesh as well as each matching material batch.
    if (zone === "Search") batch.position.set(-6.15, 0, -3.25);
    if (zone === "Notes") batch.position.set(3.65, 0, -4.65);
    if (zone === "Reading") batch.position.set(-1.15, 0, -1.45);
    batch.updateMatrixWorld();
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
      o.position.copy(batch.position);
      if (zone === "Architecture") {
        o.scale.set(2, 2.28, 2);
        o.position.z = 3.5;
        if (name === "Pool light") continue;
      }
      if (zone === "Meadow") {
        o.scale.set(1.65, 1.36, 1.68);
        o.position.z = -6;
      }
      if (zone === "Botanical") {
        for (let j = 0; j < p.count; j++) {
          const x = p.getX(j),
            z = p.getZ(j);
          p.setXYZ(
            j,
            x + (x < 0 ? -5.8 : 3.65),
            p.getY(j),
            z - (x < 0 ? 3.25 : 4.65),
          );
        }
      }
      scene.add(o);
      o.name = name;
      o.castShadow = !clear && zone !== "Meadow" && name !== "Pool light";
      o.receiveShadow = !clear;
      if (name === "Water glints") floor = o;
      if (zone === "Meadow" && name === "Grass") windows.push(o);
    }
  }
  if (attr !== raw.byteLength) throw Error("Invalid vertex data");
  // Back wall skylights visible after turning away from the meadow.
  const rim = new T.MeshStandardMaterial({
    color: 0x95dce3,
    metalness: 0.59,
    roughness: 0.16,
  });
  for (const x of [-9, -4.5, 0, 4.5, 9]) {
    const pane = new T.Mesh(
      new T.CircleGeometry(1.93, 72),
      new T.MeshBasicMaterial({ map: display }),
    );
    pane.position.set(x, 3.21, 11.04);
    pane.rotation.y = Math.PI;
    scene.add(pane);
    const border = new T.Mesh(new T.TorusGeometry(1.97, 0.07, 12, 80), rim);
    border.position.copy(pane.position);
    scene.add(border);
  }
  // Suspended galleries beyond the glass. One visual unit is one metre.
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
  const lawn = new T.MeshStandardMaterial({ color: 0x9bda51 });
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
  // Open the roof to the sky; keep the existing glass oculus suspended.
  const canopy = place(
    new T.RingGeometry(6.31, 8.8, 112),
    pearl,
    0,
    10.64,
    -9.2,
  );
  canopy.rotation.x = Math.PI / 2;
  canopy.scale.y = 1.18;
  for (const [r, h, w, m] of [
    [6.32, 10.6, 0.135, pearl],
    [6.61, 10.52, 0.045, lit],
    [8.42, 10.53, 0.08, teal],
    [8.6, 10.51, 0.035, lit],
  ]) {
    loop(m, 0, h, -9.2, r, w).scale.y = 1.18;
  }
  for (const [x, z] of [
    [-11.91, 0],
    [-11.91, -14.9],
    [11.92, 0],
    [11.92, -14.9],
  ]) {
    place(new T.CylinderGeometry(0.26, 0.22, 10.6, 32), pearl, x, 5.3, z);
    for (const y of [0.19, 10.23]) loop(teal, x, y, z, 0.27, 0.045);
  }
  for (const r of [3.72, 3.84, 5.04]) {
    loop(r === 3.72 ? teal : lit, -2.33, 0.012, -6.4, r, 0.014).scale.y = 0.82;
  }
  // A distant, translucent day planet and its rings.
  const planet = place(
    new T.SphereGeometry(14.2, 64, 40),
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
    3.8,
    15.5,
    -73,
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
    band.rotation.order = "ZXY";
    band.rotation.z = 0.245;
    band.rotation.x = 1.33;
  }
  for (const [x, y, z, r] of [
    [-19, 9, -39, 5.6],
    [27, 8, -44, 5.2],
    [43, 15, -15, 7],
    [-8, 16, -57, 2.7],
    [34, 6, 1, 3.4],
  ]) {
    const island = place(new T.SphereGeometry(r, 48, 18), pearl, x, y, z);
    island.scale.y = 0.23;
    loop(teal, x, y, z, r, 0.12);
    loop(lit, x, y - 0.78, z, r * 0.95, 0.08);
    place(
      new T.SphereGeometry(r * 0.89, 36, 16),
      lawn,
      x,
      y + 0.42,
      z,
    ).scale.y = 0.21;
    const dome = place(
      new T.SphereGeometry(r * 0.46, 36, 18),
      new T.MeshStandardMaterial({
        color: 0x3aaab1,
        roughness: 0.14,
        metalness: 0.39,
      }),
      x,
      y + r * 0.24,
      z,
    );
    dome.scale.y = 0.83;
    for (let i = 0; i < 6; i++) {
      const rib = place(
        new T.TorusGeometry(r * 0.47, 0.07, 8, 48, Math.PI),
        pearl,
        x,
        y + r * 0.24,
        z,
      );
      rib.rotation.y = (i * Math.PI) / 6;
      rib.scale.y = 0.86;
    }
    loop(lit, x, y + r * 0.81, z, r * 0.39, 0.048);
  }
  // Tapered ribbons that arc between distant cloud gardens.
  for (const [a, b, c] of [
    [
      [-55, 3, -15],
      [-31, 3, -36],
      [-19, 9, -39],
    ],
    [
      [27, 8, -44],
      [42, 4, -36],
      [43, 15, -15],
    ],
    [
      [34, 6, 1],
      [40, 9, -7],
      [43, 15, -15],
    ],
  ]) {
    const arc = new T.CatmullRomCurve3(
      [a, b, c].map((v) => new T.Vector3(...v)),
    );
    place(new T.TubeGeometry(arc, 48, 0.36, 10), pearl, 0, 0, 0);
    place(new T.TubeGeometry(arc, 48, 0.068, 8), teal, 0, -0.42, 0);
  }
  // The subtle haze keeps the outer gardens distinct from the furniture.
  for (let i = 0; i < 26; i++) {
    const u = i * 2.4,
      r = 0.08 + 0.36 * (0.5 + 0.5 * Math.sin(i * 11));
    const orb = place(
      new T.SphereGeometry(r, 22, 12),
      scene.getObjectByName("Soap film").material,
      Math.sin(u) * 8,
      3.7 + Math.sin(1.3 * i) * 2.35,
      -8 + Math.cos(u) * 7,
    );
    orb.renderOrder = 2;
  }

  // Project a low-resolution reflection from a camera below the glossy floor.
  const mirror = new T.PerspectiveCamera();
  const target = new T.WebGLRenderTarget(640, 360, {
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
  const camera = new T.PerspectiveCamera(66, 1, 0.045, 180);
  camera.rotation.order = "YXZ";
  function draw(refresh, active = camera) {
    const camera = active;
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
      for (const o of windows) o.visible = false;
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
      renderer.setRenderTarget(previous);
      for (const o of windows) o.visible = true;
      floor.visible = true;
    }
    renderer.render(scene, camera);
  }
  return { camera, scene, draw };
}
