// Cycles camera projection for the approved-view workflow. The camera is fixed.
// The spatial mesh batches keep distances and zone boundaries in world units.
(async () => {
  const T = window.THREE;
  const files = window.roomFiles || {};
  const frame = document.querySelector("main");
  const source = files.light || "daylight.jpg";
  try {
    const [cfg, bytes, map] = await Promise.all([
      files.layout || fetch("layout.json").then((r) => r.json()),
      files.mesh
        ? Uint8Array.from(atob(files.mesh), (c) => c.charCodeAt(0)).buffer
        : fetch("interior.bin").then((r) => r.arrayBuffer()),
      new T.TextureLoader().loadAsync(source),
    ]);
    const aspect = 16 / 9;
    const view = new T.PerspectiveCamera(
      T.MathUtils.radToDeg(2 * Math.atan(18 / (aspect * cfg.focal))),
      aspect,
      0.08,
      210,
    );
    view.position.fromArray(cfg.eye);
    view.lookAt(
      view.position.clone().add(new T.Vector3().fromArray(cfg.direction)),
    );
    view.updateMatrixWorld();
    const clip = new T.Matrix4().multiplyMatrices(
      view.projectionMatrix,
      view.matrixWorldInverse,
    );
    const room = new T.Scene();
    map.colorSpace = T.SRGBColorSpace;
    const surface = new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { projection: { value: clip }, radiance: { value: map } },
      vertexShader: `
    varying vec4 coord;
    uniform mat4 projection;
    void main(){
      vec4 point=modelMatrix*vec4(position,1.);
      coord=projection*point;
      gl_Position=projectionMatrix*viewMatrix*point;
    }`,
      fragmentShader: `
    varying vec4 coord;
    uniform sampler2D radiance;
    void main(){
      gl_FragColor=texture2D(radiance,coord.xy/coord.w*.5+.5);
      #include <colorspace_fragment>
    }`,
    });
    let offset = 0;
    for (const [name, positionLength, indexLength] of cfg.groups) {
      const geo = new T.BufferGeometry();
      geo.setAttribute(
        "position",
        new T.BufferAttribute(
          new Float32Array(bytes, offset, positionLength),
          3,
        ),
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
    // The world sky is visible only through the roof aperture and glazing.
    const sky = new T.Mesh(new T.SphereGeometry(150, 24, 16), surface);
    sky.position.copy(view.position);
    sky.name = "Sky";
    sky.renderOrder = 1;
    room.add(sky);
    const renderer = new T.WebGLRenderer({ powerPreference: "low-power" });
    frame.append(renderer.domElement);
    function render() {
      const width = Math.min(
        map.image.width,
        Math.round(frame.clientWidth * devicePixelRatio),
      );
      renderer.setSize(width, Math.round(width / aspect), false);
      renderer.render(room, view);
    }
    const observer = new ResizeObserver(render);
    observer.observe(frame);
    renderer.domElement.addEventListener("webglcontextrestored", render);
    render();
    document.body.dataset.ready = "webgl";
  } catch (error) {
    console.warn(error);
    const still = new Image();
    still.alt = "日光阅览室静帧";
    still.src = source;
    frame.replaceChildren(still);
    document.body.dataset.ready = "still";
  }
})();
