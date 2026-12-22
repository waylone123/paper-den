(async () => {
  const T = window.THREE;
  const files = window.roomFiles || {};
  const frame = document.querySelector("main");
  const source = files.light || "daylight.jpg";
  try {
    const [cfg, bytes, map, elevated] = await Promise.all([
      files.layout || fetch("layout.json").then((r) => r.json()),
      files.mesh
        ? Uint8Array.from(atob(files.mesh), (c) => c.charCodeAt(0)).buffer
        : fetch("interior.bin").then((r) => r.arrayBuffer()),
      new T.TextureLoader().loadAsync(source),
      new T.TextureLoader().loadAsync(files.walk || "walk.jpg"),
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
    const $ = (s) => document.querySelector(s);
    const pan = $("#pan"),
      dialog = $("dialog"),
      hint = $("#hint"),
      pins = $("#pins");
    const renderer = new T.WebGLRenderer({
      powerPreference: "low-power",
      antialias: !matchMedia("(pointer:coarse)").matches,
    });
    const canvas = renderer.domElement;
    frame.prepend(canvas);
    const reduced = matchMedia("(prefers-reduced-motion:reduce)");
    const floor = createFloor();
    const { actors, student, pet, pose } = createVisitors(T);
    const visitors = new T.Scene();
    visitors.add(actors);
    const live = await liveRoom(T, room, cfg, files, renderer);
    const eye = live.camera,
      free = createFloor(true);
    let first = false,
      yaw = 0.105,
      pitch = -0.04,
      manualLook = false,
      refresh = true;
    const pressed = new Set(),
      stick = $("#stick"),
      thumb = stick.firstElementChild;
    let sx = 0,
      sy = 0,
      drag = null,
      stickId = null,
      skipTap = false;
    function orient() {
      eye.position.set(current[0], 1.58, -current[1]);
      eye.rotation.set(pitch, yaw, 0, "YXZ");
      eye.updateMatrixWorld();
    }
    function release() {
      pressed.clear();
      sx = sy = 0;
      stickId = null;
      drag = null;
      thumb.style.transform = "";
    }
    const moveCodes = [
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
    ];
    document.addEventListener("keydown", (e) => {
      if (
        !first ||
        dialog.open ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        !moveCodes.includes(e.code)
      )
        return;
      e.preventDefault();
      if (!pressed.size && !raf) last = performance.now();
      pressed.add(e.code);
      animate();
    });
    document.addEventListener("keyup", (e) => pressed.delete(e.code));
    window.addEventListener("blur", release);
    frame.onpointerdown = (e) => {
      if (!first || drag || e.button !== 0) return;
      skipTap = false;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      e.target.setPointerCapture(e.pointerId);
    };
    frame.addEventListener("pointermove", (e) => {
      if (!first || drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!skipTap && Math.hypot(dx, dy) < 4) return;
      skipTap = manualLook = refresh = true;
      const gain = 2.75 / Math.max(360, canvas.clientWidth);
      yaw -= dx * gain;
      pitch = clamp(pitch - dy * gain, -1.38, 1.38);
      drag.x = e.clientX;
      drag.y = e.clientY;
      orient();
      animate();
    });
    frame.onlostpointercapture = () => (drag = null);
    frame.addEventListener(
      "click",
      (e) => {
        if (first && skipTap && e.detail) {
          skipTap = false;
          e.stopPropagation();
        }
      },
      true,
    );
    function movePad(e) {
      if (e.pointerId !== stickId) return;
      const b = stick.getBoundingClientRect(),
        dx = e.clientX - b.left - b.width / 2,
        dy = e.clientY - b.top - b.height / 2;
      const d = Math.max(32, Math.hypot(dx, dy));
      sx = dx / d;
      sy = -dy / d;
      thumb.style.transform = "translate(" + sx * 30 + "px," + -sy * 30 + "px)";
      animate();
    }
    stick.onpointerdown = (e) => {
      stickId = e.pointerId;
      stick.setPointerCapture(stickId);
      movePad(e);
    };
    stick.onpointermove = movePad;
    stick.onlostpointercapture = () => {
      sx = sy = 0;
      stickId = null;
      thumb.style.transform = "";
    };
    let lastZone = null;
    function drive(dt) {
      const side =
        sx + Number(pressed.has("KeyD")) - Number(pressed.has("KeyA"));
      const ahead =
        sy + Number(pressed.has("KeyW")) - Number(pressed.has("KeyS"));
      const horizontal =
        Number(pressed.has("ArrowLeft")) - Number(pressed.has("ArrowRight"));
      const vertical =
        Number(pressed.has("ArrowUp")) - Number(pressed.has("ArrowDown"));
      if (horizontal || vertical) {
        yaw += horizontal * dt * 1.86;
        pitch = clamp(pitch + vertical * dt * 1.4, -1.38, 1.38);
        manualLook = refresh = true;
      }
      if (side || ahead) {
        if (route.length) {
          route = [];
          destination = null;
          marker.visible = false;
          resetUi();
        }
        const d = (dt * 2.06) / Math.max(1, Math.hypot(side, ahead));
        const dx = (side * Math.cos(yaw) - ahead * Math.sin(yaw)) * d;
        const dy = (ahead * Math.cos(yaw) + side * Math.sin(yaw)) * d;
        const prev = current.slice();
        if (free.clear(current, [current[0] + dx, current[1]]))
          current[0] += dx;
        if (free.clear(current, [current[0], current[1] + dy]))
          current[1] += dy;
        const step = free.distance(prev, current);
        if (step > 0.0001) {
          travelled += step;
          trail.push({ x: current[0], y: current[1], s: travelled });
          turn = Math.atan2(dx, -dy);
          pos(student, current, standingHeight());
          refresh = true;
          if (lastZone && free.distance(current, zones[lastZone].at) > 0.86)
            lastZone = null;
          const nearby = Object.keys(zones).find(
            (k) => free.distance(current, zones[k].at) < 0.5,
          );
          if (nearby && nearby !== lastZone) panel(nearby);
        }
      }
      if (route.length) {
        refresh = true;
        if (!manualLook) {
          const [x, y] = route[0];
          const angle = Math.atan2(current[0] - x, y - current[1]) - yaw;
          yaw +=
            Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, dt * 5);
          pitch += (-0.16 - pitch) * Math.min(1, dt * 5);
        }
      }
    }

    const high = new T.PerspectiveCamera(
      T.MathUtils.radToDeg(2 * Math.atan(18 / (aspect * 19))),
      aspect,
      0.08,
      210,
    );
    high.position.set(0, 4.25, 2.68);
    high.lookAt(0, 3.81, 1.68);
    high.updateMatrixWorld();
    elevated.colorSpace = T.SRGBColorSpace;
    const upperClip = new T.Matrix4().multiplyMatrices(
      high.projectionMatrix,
      high.matrixWorldInverse,
    );
    const zones = {
      Search: {
        label: "找论文",
        at: [-4.05, 8.3],
        focus: [-5.9, 2.05, -6.85],
        zoom: 1.93,
        tip: "论文检索与收藏书架",
      },
      Notes: {
        label: "写笔记",
        at: [3.05, 6.26],
        focus: [3.87, 1.36, -7.78],
        zoom: 2.32,
        tip: "研究笔记与摘录",
      },
      Reading: {
        label: "阅读区",
        at: [-0.8, 2.92],
        focus: [-1, 0.89, -4.67],
        zoom: 1.52,
        tip: "论文阅读与批注",
      },
    };
    const targets = room.children.filter((o) => zones[o.name]);
    const ray = new T.Raycaster(),
      mouse = new T.Vector2();
    const ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
    let walking = false,
      flight = null,
      route = [],
      destination = null,
      travelled = 0;
    let current = [0.16, -0.75],
      trail = [],
      turn = -2.35,
      pace = 0,
      clock = 0;
    let lens = [0.5, 0.5, 1],
      raf = 0,
      last = 0,
      follow = false;
    const pos = (o, p, h = 0) => o.position.set(p[0], h, -p[1]);
    pos(student, current, standingHeight());
    student.rotation.y = turn;
    function standingHeight() {
      const [x, y] = current;
      return ((x + 1.18) / 3.37) ** 2 + ((y - 4.95) / 2.18) ** 2 < 1 ||
        (x > 1.89 && x < 5.81 && y > 5.55 && y < 9.09)
        ? 0.031
        : 0.002;
    }
    pos(pet, [1.05, -1.28]);
    const marker = new T.Mesh(
      new T.RingGeometry(0.135, 0.176, 36),
      new T.MeshBasicMaterial({ color: 0x0079ce, side: T.DoubleSide }),
    );
    marker.rotation.x = -Math.PI / 2;
    marker.visible = false;
    visitors.add(marker);
    const rect = () => canvas.getBoundingClientRect();
    const clamp = (a, l, h) => Math.max(l, Math.min(h, a));
    const project = (point, camera) => {
      const v = new T.Vector3(...point).project(camera);
      return [0.5 + v.x / 2, 0.5 - v.y / 2];
    };
    function scrollToX(x) {
      pan.scrollLeft = x * frame.clientWidth - pan.clientWidth * 0.5;
    }
    function updatePins() {
      for (const z of Object.values(zones)) {
        const [x, y] = project(z.focus, first ? eye : walking ? high : view);
        z.pin.hidden =
          first &&
          (x < 0.06 ||
            x > 0.94 ||
            y < 0.12 ||
            y > 0.91 ||
            new T.Vector3(...z.focus).project(eye).z > 1);
        if (z.pin.hidden) continue;
        z.pin.style.left =
          clamp(x * frame.clientWidth, 51, frame.clientWidth - 51) + "px";
        z.pin.style.top =
          clamp(y * frame.clientHeight - 31, 46, frame.clientHeight - 32) +
          "px";
      }
    }
    for (const [key, z] of Object.entries(zones)) {
      const b = document.createElement("button");
      b.className = "glass";
      b.textContent = z.label;
      b.onclick = () => select(key);
      b.onfocus = () => {
        if (b.matches(":focus-visible"))
          b.scrollIntoView({ inline: "center", block: "nearest" });
      };
      pins.append(b);
      z.pin = b;
    }
    const homeHint = () =>
      (hint.textContent =
        (first
          ? matchMedia("(pointer:coarse)").matches
            ? "左侧摇杆移动 · 拖动画面转头"
            : "WASD 移动 · 拖动转头 · 点击前往"
          : walking
            ? "点地面行走，或选择目的地"
            : "点击书架、电脑或沙发") +
        (pan.scrollWidth > pan.clientWidth ? " · 左右滑动" : ""));
    function panel(key) {
      lastZone = key;
      release();
      if (first && !manualLook) {
        const [x, y, z] = zones[key].focus;
        yaw = Math.atan2(current[0] - x, -z - current[1]);
        pitch = Math.atan2(
          y - 1.58,
          Math.hypot(x - current[0], z + current[1]),
        );
        refresh = true;
        orient();
      }
      const z = zones[key];
      $("#title").textContent = z.label;
      $("dialog p").textContent = z.tip + " · 功能预留";
      pins.hidden = hint.hidden = true;
      dialog.showModal();
    }
    $("dialog button").onclick = () => dialog.close();
    dialog.onclick = (e) => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        dialog.close();
    };
    dialog.onclose = () => {
      if (!walking) fly(null);
      else resetUi();
    };
    function resetUi() {
      pins.hidden = hint.hidden = false;
      homeHint();
      updatePins();
      for (const z of Object.values(zones)) z.pin.classList.remove("active");
    }
    function fly(key) {
      const z = zones[key];
      let end = [0.5, 0.5, 1],
        center = 0.5;
      if (z) {
        const base = view.clone();
        base.clearViewOffset();
        base.updateMatrixWorld();
        const [x, y] = project(z.focus, base),
          r = 0.5 / z.zoom;
        end = [clamp(x, r, 1 - r), clamp(y, r, 1 - r), z.zoom];
        center = 0.5 + (x - end[0]) * z.zoom;
      }
      flight = {
        key,
        elapsed: 0,
        from: lens,
        end,
        center,
        scroll: pan.scrollLeft,
      };
      pins.hidden = hint.hidden = true;
      animate();
    }
    function setLens() {
      const [x, y, k] = lens;
      view.setViewOffset(
        1600,
        900,
        (x - 0.5 / k) * 1600,
        (y - 0.5 / k) * 900,
        1600 / k,
        900 / k,
      );
    }
    function select(key) {
      if (dialog.open || flight) return;
      if (!walking) return fly(key);
      travel(zones[key].at, key);
    }
    function travel(to, key) {
      destination = key;
      manualLook = false;
      route = (first ? free : floor).route(current, to);
      if (!route.length) {
        hint.textContent = "这里无法到达，请选择空地";
        return;
      }
      const end = route.at(-1);
      if (!key)
        destination = Object.keys(zones).find(
          (k) => floor.distance(zones[k].at, end) < 0.62,
        );
      pos(marker, end, 0.053);
      marker.visible = true;
      for (const [k, z] of Object.entries(zones))
        z.pin.classList.toggle("active", destination === k);
      hint.textContent = destination
        ? "前往" + zones[destination].label
        : "点其他位置更改路线";
      follow = true;
      animate();
    }
    function mode(value, immersive = false) {
      if ((value === walking && first === immersive) || dialog.open) return;
      release();
      first = immersive;
      refresh = true;
      manualLook = false;
      skipTap = false;
      document.body.classList.toggle("first", first);
      $("#eyes").setAttribute("aria-pressed", String(first));
      student.visible = !first;
      pet.visible = true;
      if (first) {
        live.scene.add(pet, marker);
        orient();
      } else {
        actors.add(pet);
        visitors.add(marker);
        if (value && !floor.open(...current)) {
          current = [1.62, 2.35];
          trail = [];
          travelled = 0;
          pos(student, current, standingHeight());
          pos(pet, [2.27, 2.04]);
        }
      }
      walking = value;
      flight = null;
      route = [];
      destination = null;
      follow = false;
      marker.visible = false;
      lens = [0.5, 0.5, 1];
      view.clearViewOffset();
      $("#walk").setAttribute("aria-pressed", String(value && !first));
      $("#guide").setAttribute("aria-pressed", String(!value));
      surface.uniforms.radiance.value = value ? elevated : map;
      surface.uniforms.projection.value = value ? upperClip : clip;
      scrollToX(value ? project(student.position.toArray(), high)[0] : 0.5);
      resetUi();
      resize();
    }
    $("#eyes").onclick = () => mode(true, true);
    $("#guide").onclick = () => mode(false);
    $("#walk").onclick = () => mode(true);
    function shoot(e) {
      const b = rect();
      mouse.set(
        ((e.clientX - b.left) / b.width) * 2 - 1,
        1 - ((e.clientY - b.top) / b.height) * 2,
      );
      ray.setFromCamera(mouse, first ? eye : walking ? high : view);
      const hit = ray
        .intersectObjects(targets, false)
        .find((h) => h.point.y < 2.25 || h.object.name === "Search");
      if (hit && (!walking || hit.point.y > 0.055)) return hit.object.name;
      return null;
    }
    canvas.onclick = (e) => {
      if (flight || dialog.open) return;
      const key = shoot(e);
      if (key) return select(key);
      if (!walking) return;
      const p = ray.ray.intersectPlane(ground, new T.Vector3());
      if (
        p &&
        (!first || -p.z >= -3.9) &&
        -p.z < 11.1 &&
        Math.abs(p.x) < 6.35
      ) {
        const rug = ray
          .intersectObjects(targets, false)
          .find((h) => h.point.y < 0.055);
        travel([p.x, -p.z], rug?.object.name);
      } else hint.textContent = "请点击室内地面";
    };
    let hoverAt = 0;
    canvas.onpointermove = (e) => {
      if (
        first ||
        e.pointerType !== "mouse" ||
        flight ||
        performance.now() - hoverAt < 80
      )
        return;
      hoverAt = performance.now();
      const key = shoot(e);
      canvas.style.cursor = key ? "pointer" : walking ? "crosshair" : "default";
      if (!route.length)
        for (const [k, z] of Object.entries(zones))
          z.pin.classList.toggle("active", key === k);
    };
    pan.addEventListener("touchstart", () => (follow = false), {
      passive: true,
    });
    document.addEventListener("keydown", (e) => {
      if (dialog.open) return;
      if (e.key === "Escape") {
        if (flight) fly(null);
        if (walking) {
          route = [];
          marker.visible = false;
          resetUi();
        }
      }
    });
    function advance(dt) {
      let left = dt * 1.85;
      while (route.length && left > 0) {
        const p = route[0],
          len = floor.distance(current, p);
        if (len < 0.001) {
          route.shift();
          continue;
        }
        const d = Math.min(left, len),
          dx = (p[0] - current[0]) / len,
          dy = (p[1] - current[1]) / len;
        current = [current[0] + d * dx, current[1] + d * dy];
        turn = Math.atan2(dx, -dy);
        left -= d;
        travelled += d;
        if (len <= d) route.shift();
        trail.push({ x: current[0], y: current[1], s: travelled });
      }
      if (route.length === 0) {
        marker.visible = false;
        follow = false;
        if (destination) panel(destination);
        else resetUi();
        destination = null;
      }
      pos(student, current, standingHeight());
      if (follow && !first)
        scrollToX(project(student.position.toArray(), high)[0]);
    }
    function face(o, angle, dt) {
      const d = angle - o.rotation.y;
      o.rotation.y +=
        Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 12);
    }
    function updateActors(dt) {
      if (route.length) advance(dt);
      face(student, turn, dt);
      while (trail.length > 1 && trail[1].s < travelled - 0.76) trail.shift();
      if (travelled > 0.76) {
        const p = trail[0],
          delta = new T.Vector3(p.x, 0, -p.y).sub(pet.position);
        if (delta.length() > 0.02) face(pet, Math.atan2(delta.x, delta.z), dt);
        pet.position.addScaledVector(delta, Math.min(1, dt * 10));
      } else face(pet, -1, dt);
      pace += (Number(route.length > 0) - pace) * Math.min(1, dt * 14);
      pose(reduced.matches ? 0 : clock, travelled * 5.32, pace);
    }
    // The elevated camera is stationary. Cache its depth once per resize so
    // moving visitors can pass behind furniture without redrawing the room.
    const canCache = renderer.capabilities.isWebGL2;
    const cache = new T.WebGLRenderTarget(1, 1);
    cache.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
    const backdrop = new T.Scene(),
      flat = new T.Camera();
    const screen = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: {
          image: { value: elevated },
          depthMap: { value: cache.depthTexture },
        },
        vertexShader:
          "varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}",
        fragmentShader: `varying vec2 st;
  uniform sampler2D image;
  uniform sampler2D depthMap;
  void main(){
  gl_FragColor=texture2D(image,st);
  gl_FragDepth=texture2D(depthMap,st).r;
  #include <colorspace_fragment>
  }`,
      }),
    );
    screen.frustumCulled = false;
    backdrop.add(screen);
    let dirty = true;
    function draw() {
      if (first) {
        orient();
        updatePins();
        pet.visible =
          pet.position.distanceToSquared(
            new T.Vector3(current[0], 0, -current[1]),
          ) > 0.24;
        live.draw(refresh);
        refresh = false;
        return;
      }
      if (!walking) {
        renderer.render(room, view);
        return;
      }
      if (canCache) {
        if (dirty) {
          renderer.setRenderTarget(cache);
          renderer.render(room, high);
          renderer.setRenderTarget(null);
          dirty = false;
        }
        renderer.render(backdrop, flat);
      } else renderer.render(room, high);
      renderer.autoClear = false;
      renderer.render(visitors, high);
      renderer.autoClear = true;
    }
    function tick(t) {
      raf = 0;
      if (document.hidden) return;
      if (!first && walking && !route.length && t - last < 50) {
        animate();
        return;
      }
      const dt = Math.min(0.12, Math.max(0, (t - last) * 0.001));
      last = t;
      clock += dt;
      if (flight) {
        flight.elapsed += dt;
        const k = reduced.matches ? 1 : Math.min(1, flight.elapsed / 0.79);
        const u = k * k * (3 - 2 * k);
        lens = flight.from.map((n, i) => n + (flight.end[i] - n) * u);
        setLens();
        pan.scrollLeft =
          flight.scroll * (1 - u) +
          (pan.scrollWidth * flight.center - pan.clientWidth * 0.5) * u;
        if (k === 1) {
          const key = flight.key;
          flight = null;
          if (key) panel(key);
          else resetUi();
        }
      }
      if (first && !dialog.open) drive(dt);
      if (walking) updateActors(dt);
      draw();
      if (
        flight ||
        (walking &&
          (pressed.size ||
            sx ||
            sy ||
            route.length ||
            pace > 0.02 ||
            (!first && !reduced.matches && !dialog.open)))
      )
        animate();
    }
    function animate() {
      if (!raf) raf = requestAnimationFrame(tick);
    }
    function resize() {
      if (first) {
        const w = frame.clientWidth,
          h = frame.clientHeight,
          ratio = w / h;
        const scale = Math.min(devicePixelRatio, Math.sqrt(1050000 / (w * h)));
        renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
        eye.aspect = ratio;
        eye.fov = ratio < 1 ? 82 : Math.min(78, Math.max(62, 102 / ratio));
        eye.updateProjectionMatrix();
        orient();
        refresh = true;
        pan.scrollLeft = 0;
        if (!dialog.open && !route.length) homeHint();
        animate();
        return;
      }
      const width = Math.min(
        1440,
        Math.round(frame.clientWidth * devicePixelRatio),
      );
      const height = Math.round(width / aspect);
      renderer.setSize(width, height, false);
      cache.setSize(width, height);
      dirty = true;
      updatePins();
      if (!dialog.open && !flight) homeHint();
      scrollToX(walking ? project(student.position.toArray(), high)[0] : 0.5);
      animate();
    }
    new ResizeObserver(resize).observe(frame);
    canvas.addEventListener("webglcontextrestored", resize);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) release();
      if (!document.hidden) {
        last = performance.now();
        animate();
      }
    });
    dialog.addEventListener("close", animate);
    $("nav").hidden = false;
    mode(true, true);
    document.body.dataset.ready = "webgl";
  } catch (error) {
    console.error(error);
    const still = new Image();
    still.alt = "琉璃阅览室静帧";
    still.src = source;
    frame.replaceChildren(still);
    document.querySelector("#hint").textContent =
      "暂时无法加载三维场景，已显示静态预览";
    document.body.dataset.ready = "still";
  }
})();
