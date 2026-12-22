// The guided and walking cameras use their original Cycles projections.
// At eye level render the same geometry with independent, viewable surfaces.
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
  scene.fog = new T.FogExp2(0xcbeaff, 0.019);
  const sun = new T.DirectionalLight(0xfff4d4, 1.94);
  sun.position.set(10, 7, -10);
  sun.target.position.set(0, 0, -5);
  scene.add(sun, sun.target, new T.HemisphereLight(0xe8faff, 0xc5e7ff, 1.57));
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -10,
    right: 10,
    bottom: -10,
    top: 10,
    near: 0.1,
    far: 34,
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
  for (const x of [-3.5, 0, 3.5]) {
    const pane = new T.Mesh(
      new T.CircleGeometry(1.33, 72),
      new T.MeshBasicMaterial({ map: display }),
    );
    pane.position.set(x, 2.21, 3.8);
    pane.rotation.y = Math.PI;
    scene.add(pane);
    const border = new T.Mesh(new T.TorusGeometry(1.35, 0.07, 12, 80), rim);
    border.position.copy(pane.position);
    scene.add(border);
  }
  // Project a low-resolution reflection from a camera below the glossy floor.
  const mirror = new T.PerspectiveCamera();
  const target = new T.WebGLRenderTarget(384, 216, {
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
    float strength=.14+.32*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
    outgoingLight=mix(outgoingLight,texture2D(reflection,st,1.35).rgb,strength);
    #include <opaque_fragment>`,
      );
  };
  const direction = new T.Vector3();
  const camera = new T.PerspectiveCamera(66, 1, 0.045, 180);
  camera.rotation.order = "YXZ";
  function draw(refresh) {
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
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
      renderer.setRenderTarget(null);
      for (const o of windows) o.visible = true;
      floor.visible = true;
    }
    renderer.render(scene, camera);
  }
  return { camera, scene, draw };
}
