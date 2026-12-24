(() => {
  const T = window.THREE,
    $ = (s) => document.querySelector(s),
    canvas = $("canvas");
  let visible = true;
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: false });
  } catch {
    location.replace("?read");
    return;
  }
  const camera = new T.PerspectiveCamera(62, 1, 0.025, 54),
    hall = buildHall(T, renderer);
  let pos = origin,
    yaw = pos[0] + 1.35,
    pitch = -0.04;
  const quality = $("#quality");
  const mobile = matchMedia("(pointer:coarse)").matches;
  try {
    const saved = localStorage.getItem("paper-den:quality");
    if (["auto", "eco", "high"].includes(saved)) quality.value = saved;
  } catch {} // Storage can be unavailable in embedded previews.
  let level = 0,
    samples = 0,
    elapsed = 0,
    previousMotion = 0;
  // In camera space a few centimetres of occlusion ground thin spines and shelves.
  // Keep the radius in metres so it does not scale with the viewport.
  const rt = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
    samples: mobile ? 0 : 2,
  });
  const post = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const finish = new T.ShaderMaterial({
    uniforms: {
      frame: { value: rt.texture },
      taps: { value: 14 },
      depth: { value: rt.depthTexture },
      pixel: { value: new T.Vector2() },
      proj: { value: camera.projectionMatrixInverse },
    },
    vertexShader: `varying vec2 q;
 void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 q;uniform sampler2D frame,depth;uniform int taps;uniform vec2 pixel;uniform mat4 proj;
 vec3 positionAt(vec2 p){
  vec4 v=proj*vec4(p*2.-1.,texture2D(depth,p).x*2.-1.,1.);
  return v.xyz/v.w;
 }
 void main(){
  vec3 p=positionAt(q);
  vec3 n=normalize(cross(dFdx(p),dFdy(p)));
  float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  vec2 dir=vec2(cos(noise*6.28),sin(noise*6.28));
  float occ=0.;
  vec3 light=vec3(0.);
  for(int i=0;i<14;i++){
   if(i>=taps) break;
   float u=(float(i)+.5)/float(taps);
   vec2 offset=dir*pixel;
   vec3 v=positionAt(q+offset*(1.5+u*u*.16/(-p.z*pixel.y)))-p;
   occ+=max(0.,dot(n,v)/(.002+length(v))-.075)*max(0.,1.-length(v)*3.);
   light+=smoothstep(.81,1.,texture2D(frame,q+offset*(2.+u*21.)).rgb);
   dir=mat2(-.737,.676,-.676,-.737)*dir;
  }
  vec3 c=texture2D(frame,q).rgb;
  c*=1.-min(.46,occ*.109*14./float(taps));
  c+=light*.004*14./float(taps);
  c=(c-.55)*1.055+.55;
  c*=vec3(.982,.995,1.)*(1.-.143*dot(q-.5,q-.5));
  gl_FragColor=vec4(c+(noise-.5)*.023,1.);
 }`,
  });
  post.add(new T.Mesh(new T.PlaneGeometry(2, 2), finish));
  const motion = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
  });
  // The depth derivatives in finish need one fragment per depth texel.
  // Upscaling before that pass duplicates depth samples in regular bands.
  const resolved = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const upscale = new T.Scene();
  upscale.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.MeshBasicMaterial({
        map: resolved.texture,
        depthTest: false,
        depthWrite: false,
      }),
    ),
  );
  function resizeMotion() {
    const scale = [0.82, 0.68, 0.54][level];
    motion.setSize(
      Math.max(1, Math.round(rt.width * scale)),
      Math.max(1, Math.round(rt.height * scale)),
    );
    resolved.setSize(motion.width, motion.height);
  }
  // Measure consecutive moving frames only. Recover slowly so quality does
  // not oscillate while the user walks from a room to the atrium.
  function adapt(now, moving) {
    if (quality.value !== "auto") return;
    const delta = now - previousMotion;
    if (moving && previousMotion && delta > 0 && delta < 350) {
      elapsed += delta;
      samples++;
      if (
        samples >= 16 &&
        elapsed / samples > (mobile ? 41 : 28) &&
        level < 2
      ) {
        level++;
        resizeMotion();
        samples = elapsed = 0;
      } else if (samples >= 90) {
        if (level > 0 && elapsed / samples < (mobile ? 25 : 19)) {
          level--;
          resizeMotion();
        }
        samples = elapsed = 0;
      }
    }
    previousMotion = moving ? now : 0;
  }
  function render(moving = false) {
    finish.uniforms.taps.value = moving
      ? [8, 6, 4][level]
      : quality.value === "eco"
        ? 8
        : 14;
    const target = moving ? motion : rt;
    finish.uniforms.pixel.value.set(1 / target.width, 1 / target.height);
    finish.uniforms.frame.value = target.texture;
    finish.uniforms.depth.value = target.depthTexture;
    const [a, r, f] = pos;
    camera.position.set(Math.sin(a) * r, 1.57 + f * rise, Math.cos(a) * r);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    camera.updateMatrixWorld();
    hall.update(...pos, camera, quality.value === "eco");
    renderer.setRenderTarget(target);
    renderer.render(hall.scene, camera);
    renderer.setRenderTarget(moving ? resolved : null);
    renderer.render(post, ortho);
    if (moving) {
      renderer.setRenderTarget(null);
      renderer.render(upscale, ortho);
    }
  }
  function resize() {
    if (!visible || !innerWidth || !innerHeight) return;
    const scale = Math.min(
      devicePixelRatio,
      Math.sqrt(
        {
          auto: mobile ? 620000 : 1550000,
          eco: mobile ? 410000 : 870000,
          high: mobile ? 970000 : 2304000,
        }[quality.value] /
          (innerWidth * innerHeight),
      ),
    );
    const w = Math.round(innerWidth * scale),
      h = Math.round(innerHeight * scale);
    renderer.setSize(w, h, false);
    rt.setSize(w, h);
    resizeMotion();
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 79 : 60;
    camera.updateProjectionMatrix();
    render();
  }
  function setQuality() {
    samples = elapsed = previousMotion = 0;
    level = quality.value === "eco" ? 1 : 0;
    const aa = mobile || quality.value === "eco" ? 0 : 2;
    if (rt.samples !== aa) {
      rt.dispose();
      rt.samples = aa;
    }
  }
  quality.onchange = () => {
    try {
      localStorage.setItem("paper-den:quality", quality.value);
    } catch {}
    setQuality();
    resize();
    quality.blur();
  };
  setQuality();
  let resizeRequest;
  onresize = () => {
    if (!resizeRequest)
      resizeRequest = requestAnimationFrame(() => {
        resizeRequest = 0;
        resize();
      });
  };
  resize();
  document.body.dataset.ready = "1";
  const nav = $("nav"),
    menu = $("#menu"),
    hint = $("#hint"),
    dialog = $("dialog"),
    skip = $("#skip"),
    stick = $("#stick"),
    quick = $('.settings input[type="checkbox"]'),
    label = $("#location span");
  quick.checked = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const help = () =>
    look.active()
      ? "鼠标环顾 · 点击准星处 · M 导览 · R 研究台 · Esc 退出"
      : matchMedia("(pointer:coarse)").matches
        ? "摇杆移动 · 滑动转向"
        : "WASD 移动　·　点击行走　·　按 F 用鼠标环顾";
  let trip = null,
    drag = null,
    joy = null,
    sx = 0,
    sy = 0,
    last = 0,
    raf = 0;
  const keys = new Set();
  let turningUntil = 0,
    settle;
  function turn(dx, dy) {
    if (trip && trip.id !== -3) cancel();
    yaw -= dx * 0.003;
    pitch = clamp(pitch - dy * 0.003, -1.36, 1.36);
    if (trip) {
      trip.target = yaw;
      trip.tilt = pitch;
    }
    turningUntil = performance.now() + 125;
    animate();
  }
  const look = mouseLook(canvas, turn, interact, (enabled) => {
    drag = null;
    if (enabled) {
      menuOpen(false);
      cancel();
    } else keys.clear();
    if (!trip) hint.textContent = help();
  });
  hint.textContent = help();
  function menuOpen(v) {
    if (v) {
      look.stop();
      release();
      keys.clear();
      drag = null;
    }
    nav.hidden = !v;
    menu.setAttribute("aria-expanded", v);
  }
  menu.onclick = () => menuOpen(nav.hidden);
  function cancel() {
    if (trip) animate();
    trip = null;
    skip.hidden = true;
    hint.textContent = help();
  }
  function animate() {
    if (visible && !raf) raf = requestAnimationFrame(frame);
  }
  const shelfButton = $("#shelf");
  shelfButton.hidden = false;
  if (hostFrame) {
    shelfButton.querySelector("span").textContent = "资料库";
    shelfButton
      .querySelector("path")
      .setAttribute("d", "M3 6h18M3 12h18M3 18h18");
    shelfButton.querySelector("b").hidden = true;
    shelfButton.setAttribute("aria-label", "管理资料库");
    shelfButton.removeAttribute("aria-haspopup");
  }
  const desk = researchDesk(dialog, (papers) => {
    shelfButton.querySelector("b").textContent = papers.length;
    if (hall.setPapers(papers)) animate();
  });
  shelfButton.onclick = () =>
    hostFrame ? sendHost("mode", "list") : panel(Math.round(pos[2]), -2);
  function panel(f, id, next) {
    look.stop();
    keys.clear();
    release();
    drag = null;
    menuOpen(false);
    cancel();
    desk(f, id, next);
  }
  window.paperDenHall = {
    sync: desk.sync,
    open(next) {
      panel(Math.round(pos[2]), next.paper || next.shelf ? -2 : -1, next);
    },
    visible(active) {
      if (visible === active) return;
      visible = active;
      if (!active) libraryMusic.pause();
      if (active) {
        resize();
        if (trip) animate();
        return;
      }
      look.stop();
      menuOpen(false);
      keys.clear();
      release();
      drag = null;
      clearTimeout(settle);
      cancelAnimationFrame(raf);
      raf = last = 0;
    },
  };
  if (!hostFrame) desk.refresh();
  if (hostFrame) {
    $("#display a").onclick = (e) => {
      e.preventDefault();
      document.body.classList.add("reading");
      panel(Math.round(pos[2]), -1);
    };
    dialog.addEventListener("close", () =>
      document.body.classList.remove("reading"),
    );
  }
  $("#research").hidden = false;
  $("#research").onclick = () =>
    panel(Math.round(pos[2]), pos[1] > 10.24 ? room(pos[0]) : -1);
  function updateLocation() {
    const [a, r, f] = pos;
    const nextLabel =
      Math.round(f) +
      1 +
      "F · " +
      (r > 10.24
        ? rooms[Math.round(f)][room(a)]
        : r < 7.3
          ? "中庭楼梯"
          : ["温室书廊", "云上工坊", "星环阁"][Math.round(f)]);
    if (label.textContent !== nextLabel) label.textContent = nextLabel;
  }
  function arrive() {
    const { f, id, path, target } = trip;
    pos = path.at(-1);
    yaw = target;
    pitch = id >= 0 ? -0.095 : id === -2 ? 0.27 : id === -3 ? pitch : -0.04;
    cancel();
    updateLocation();
    animate();
    if (id >= 0) panel(f, id);
  }
  skip.onclick = arrive;
  function travel(path, f, id, target) {
    if (id !== -3) look.stop();
    keys.clear();
    release();
    menuOpen(false);
    const distances = [0];
    for (let i = 1; i < path.length; i++) {
      const [a, r, h] = path[i],
        b = path[i - 1];
      distances.push(
        distances.at(-1) +
          Math.hypot((a - b[0]) * r, r - b[1], rise * (h - b[2])),
      );
    }
    const length = distances.at(-1);
    trip = {
      f,
      id,
      path,
      target,
      distances,
      length,
      time: 0,
      duration: Math.min(10, 1.05 + length * 0.18),
      tilt: pitch,
    };
    skip.hidden = false;
    hint.textContent = id >= 0 ? "前往 " + rooms[f][id] : "前往目的地";
    if (quick.checked) arrive();
    animate();
  }
  function go(f, id) {
    if (id >= 0 && pos[1] > 10.24 && room(pos[0]) === id && pos[2] === f) {
      menuOpen(false);
      cancel();
      panel(f, id);
      return;
    }
    const path = [pos, ...routeTo(pos, f, id)];
    travel(
      path,
      f,
      id,
      id === -1 ? origin[0] + 1.35 : id === -2 ? f * PI : id * bay + PI,
    );
  }
  $("#home").onclick = () => go(0, -1);
  const list = $("nav div");
  list.style.display = "block";
  rooms.forEach((floor, f) => {
    const heading = document.createElement("h3");
    heading.textContent =
      f +
      1 +
      "F　" +
      ["温室书廊 · 综合藏书", "云上工坊 · 研究与资料", "星环阁 · 安静阅览"][f];
    const group = document.createElement("div");
    list.append(heading, group);
    [...floor, "中庭楼梯"].forEach((name, i) => {
      const b = document.createElement("button");
      b.innerHTML =
        "<span>" + (i === 8 ? "↕" : 101 + f * 100 + i) + "</span>" + name;
      b.onclick = () => go(f, i === 8 ? -2 : i);
      if (i === 8) b.style.gridColumn = "1/-1";
      group.append(b);
    });
  });
  list.prepend($("#display"), $(".settings"), $(".music-level"));
  $("#display").hidden = false;
  function sample(tr, d) {
    const { path, distances } = tr;
    let i = 1;
    while (i < path.length - 1 && distances[i] < d) i++;
    if (i >= path.length) return path[0];
    const [a, r, f] = path[i - 1],
      [b, s, h] = path[i];
    const u = clamp(
      (d - distances[i - 1]) / (distances[i] - distances[i - 1] || 1),
      0,
      1,
    );
    const t = a + (b - a) * u;
    let level = f;
    if (h !== f) {
      const base = Math.floor(Math.min(h, f));
      level = base + stairHeight(wrap(t - base * PI - PI / 2) + PI / 2);
    }
    return [t, r + (s - r) * u, level];
  }
  function move(dx, dz) {
    const [a, r] = pos;
    const da = (dx * Math.cos(a) - dz * Math.sin(a)) / r,
      dr = dx * Math.sin(a) + dz * Math.cos(a);
    pos = step(pos, da, 0);
    pos = step(pos, 0, dr);
  }
  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(0.08, (now - last) / 1000) : 1 / 60;
    if (look.edge()) turn(look.edge() * dt * 490, 0);
    if (trip) {
      const t = trip,
        u = Math.min(1, (t.time += dt) / t.duration);
      const d = t.length * u * u * (3 - 2 * u);
      pos = sample(t, d);
      const [a, r] = pos,
        [b, s] = sample(t, d + 1.6);
      const look = Math.atan2(
        r * Math.sin(a) - s * Math.sin(b),
        r * Math.cos(a) - s * Math.cos(b),
      );
      const blend = clamp((t.length - d) / 2, 0, 1) * clamp((1 - u) * 5, 0, 1);
      const wanted =
        t.id === -3 ? t.target : t.target + wrap(look - t.target) * blend;
      yaw += wrap(wanted - yaw) * Math.min(1, dt * 7 + u ** 25);
      const tilt =
        t.id >= 0 ? -0.095 : t.id === -2 ? 0.27 : t.id === -3 ? t.tilt : -0.04;
      pitch = t.tilt + (tilt - t.tilt) * u;
      if (u === 1) arrive();
    } else if (!dialog.open) {
      yaw += (keys.has("ArrowLeft") - keys.has("ArrowRight")) * dt * 1.8;
      pitch = clamp(
        pitch + (keys.has("ArrowUp") - keys.has("ArrowDown")) * dt,
        -1.36,
        1.36,
      );
      const x = sx + keys.has("KeyD") - keys.has("KeyA"),
        z = sy + keys.has("KeyW") - keys.has("KeyS");
      const speed = (dt * 2.35) / Math.max(1, Math.hypot(x, z));
      move(
        (x * Math.cos(yaw) - z * Math.sin(yaw)) * speed,
        (-x * Math.sin(yaw) - z * Math.cos(yaw)) * speed,
      );
    }
    updateLocation();
    const moving = !!(trip || keys.size || sx || sy || look.edge());
    const turning = !dialog.open && now < turningUntil;
    adapt(now, moving || turning);
    render(moving || turning);
    last = moving ? now : 0;
    if (moving) animate();
    else if (turning) {
      clearTimeout(settle);
      settle = setTimeout(animate, Math.ceil(turningUntil - now) + 10);
    }
  }
  onkeydown = (e) => {
    if (dialog.open || e.ctrlKey || e.metaKey || e.altKey || e.isComposing)
      return;
    if (e.code === "Escape") {
      look.stop();
      menuOpen(false);
      cancel();
    }
    if (e.target.matches("select, input")) return;
    if (!e.repeat && e.code === "KeyF") look.toggle();
    if (!e.repeat && e.code === "KeyM") menuOpen(nav.hidden);
    if (!e.repeat && e.code === "KeyR") $("#research").click();
    if (
      !dialog.open &&
      /^(Key[ASDW]|Arrow(Left|Right|Up|Down))$/.test(e.code)
    ) {
      e.preventDefault();
      keys.add(e.code);
      cancel();
      animate();
    }
  };
  onkeyup = (e) => keys.delete(e.code);
  function release() {
    joy = null;
    sx = sy = 0;
    stick.firstElementChild.style.transform = "";
  }
  onblur = () => {
    look.stop();
    keys.clear();
    drag = null;
    release();
  };
  stick.onpointerdown = (e) => {
    cancel();
    joy = e.pointerId;
    stick.setPointerCapture(joy);
    stick.onpointermove(e);
  };
  stick.onpointermove = (e) => {
    if (joy !== e.pointerId) return;
    const b = stick.getBoundingClientRect(),
      x = e.clientX - b.left - b.width / 2,
      y = e.clientY - b.top - b.height / 2,
      m = Math.max(34, Math.hypot(x, y));
    sx = x / m;
    sy = -y / m;
    stick.firstElementChild.style.transform =
      "translate(" + sx * 34 + "px," + -sy * 34 + "px)";
    animate();
  };
  stick.onpointerup = stick.onpointercancel = release;
  canvas.addEventListener("touchstart", (e) => e.preventDefault(), {
    passive: false,
  });
  canvas.onpointerdown = (e) => {
    if (look.active()) {
      if (e.pointerType !== "touch") return;
      look.stop();
    }
    if (!nav.hidden) {
      menuOpen(false);
      return;
    }
    cancel();
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, yaw, pitch };
  };
  canvas.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    yaw = drag.yaw - (e.clientX - drag.x) * 0.004;
    pitch = clamp(drag.pitch - (e.clientY - drag.y) * 0.004, -1.36, 1.36);
    turningUntil = performance.now() + 125;
    animate();
  };
  canvas.onpointercancel = () => (drag = null);
  canvas.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return;
    const tap = Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7;
    drag = null;
    if (!tap) return;
    interact(
      (e.clientX / innerWidth) * 2 - 1,
      1 - (e.clientY / innerHeight) * 2,
    );
  };
  function interact(x, y) {
    cancel();
    // A fast click may precede the next animation frame.
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    camera.updateMatrixWorld();
    const ray = new T.Raycaster();
    ray.setFromCamera({ x, y }, camera);
    const [a, r, h] = pos,
      f = Math.round(h);
    const { direction: v, origin: o } = ray.ray;
    if (r >= 7.57 && r <= 9.59 && f === 0) {
      const paper = hall.paperAt(ray);
      if (paper) return panel(f, -2, { paper });
    }
    if (r >= 7.57 && r <= 9.59 && hall.hitsBooks(ray)) {
      panel(f, -2);
      return;
    }
    const path = [pos];
    let p = pos;
    for (let d = 0.04; d < 20; d += 0.04) {
      const x = o.x + d * v.x,
        z = o.z + d * v.z,
        b = Math.atan2(x, z),
        s = Math.hypot(x, z);
      if (
        s > 9.57 &&
        s < 10.75 &&
        Math.abs(offset(b)) < 0.104 &&
        r < 10.25 &&
        o.y + d * v.y > f * rise + 0.1
      ) {
        go(f, room(b));
        return;
      }
      if (o.y + d * v.y <= p[2] * rise + 0.02) break;
      const q = step(p, wrap(b - p[0]), s - p[1]);
      if (Math.abs(q[1] - s) > 0.001 || Math.abs(wrap(q[0] - b)) > 0.001) break;
      p = q;
      path.push(p);
    }
    if (r > 10.25 && v.y > -0.2) {
      panel(f, room(a));
      return;
    }
    if (path.length > 5) travel(path, f, -3, yaw);
  }
})();
