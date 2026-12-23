(async () => {
  const $ = (s) => document.querySelector(s),
    T = THREE,
    canvas = $("canvas"),
    hint = $("#hint"),
    nav = $("nav"),
    menu = $("#menu"),
    pins = $("#pins"),
    dialog = $("dialog"),
    skip = $("#skip"),
    stick = $("#stick");
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: !matchMedia("(pointer:coarse)").matches,
    powerPreference: "high-performance",
  });
  const { camera, scene, draw, groups } = await world(
    T,
    window.roomFiles || {},
    renderer,
  );
  const route = navigatorGrid(),
    coarse = matchMedia("(pointer:coarse)").matches,
    quick = $("input");
  const reduced = matchMedia("(prefers-reduced-motion:reduce)");
  quick.checked = reduced.matches;
  const keys = new Set(),
    project = new T.Vector3(),
    ray = new T.Raycaster();
  let pos = stop(10),
    yaw = 0,
    pitch = 0.11,
    lift = 0,
    trip = null,
    drag = null,
    joy = null,
    sx = 0,
    sy = 0,
    raf = 0,
    last = 0,
    place = 0,
    refresh = 0;
  const buttons = [],
    label = $("#location span");
  const instructions = () =>
    pos[1] > 276
      ? coarse
        ? "点天空门进入大厅"
        : "WASD 移动　·　拖动转向　·　点击天空门进入大厅"
      : coarse
        ? "摇杆移动 · 滑动转向"
        : "WASD 移动　·　拖动转向　·　点击前往";
  function showMenu(state) {
    nav.hidden = !state;
    menu.setAttribute("aria-expanded", String(state));
    pins.hidden = state || !!trip;
  }
  $("#signs").onchange = (e) => {
    pins.classList.toggle("quiet", !e.target.checked);
    showMenu(false);
    animate();
  };
  function panel(i) {
    $("h2").textContent = wings[i][0];
    $("dialog p").textContent =
      [
        "全馆导览",
        "论文检索",
        "论文阅读",
        "研究笔记",
        "花园休憩",
        "论文收藏",
        "知识图谱",
        "专注阅读",
        "列车换乘",
        "镜面长廊",
      ][i] + " · 功能预留";
    dialog.showModal();
    release();
  }
  $("dialog button").onclick = () => dialog.close();
  menu.onclick = () => showMenu(nav.hidden);
  $("#home").onclick = () => go(0);
  wings.forEach(([name], i) => {
    const b = document.createElement("button");
    b.innerHTML = "<span>" + String(i + 1).padStart(2, "0") + "</span>" + name;
    b.onclick = () => go(i);
    $("nav div").append(b);
    const p = document.createElement("button");
    p.className = "glass";
    p.textContent = name;
    p.onclick = () => go(i);
    p.hidden = true;
    pins.append(p);
    buttons.push(p);
  });
  const rowList = $("select");
  const rowName = (n) => "书海 · 第 " + String(n).padStart(2, "0") + " 排";
  for (let n = 1; n <= 35; n++) rowList.add(new Option(rowName(n), n));
  $("#terrace").onclick = () => go(1, point(1, 0, 200), "星环露台");
  $("#row").onclick = () => {
    const n = Number(rowList.value);
    go(1, point(1, 0, rowDepth(n) - 2.8), rowName(n));
  };
  function update() {
    camera.position.set(pos[0], 1.68 + level(...pos) + lift, pos[1]);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    camera.updateMatrixWorld();
    const radius = hypot(...pos),
      section = wing(...pos);
    const previousPlace = place;
    place =
      pos[1] > 204
        ? 10
        : radius < 29
          ? 0
          : section === 3 && radius < 62
            ? 9
            : section;
    if (previousPlace !== place && !trip) hint.textContent = instructions();
    let name = wings[place][0];
    if (place === 1 && radius >= 63) {
      const n = clamp(
        pos[1] < 87
          ? Math.round((pos[1] + 2.8 - 67) / 3.1) + 1
          : Math.round((pos[1] + 2.8 - 90) / 4) + 8,
        1,
        35,
      );
      name = pos[1] > 199 ? "星环露台" : rowName(n);
    }
    if (label.textContent !== name) label.textContent = name;
    scene.fog.color.set(0xd6f5ff);
    scene.fog.density =
      0.01 +
      0.0065 * (1 - clamp((radius - 22) / 30, 0, 1)) +
      (section === 1 ? 0.009 * clamp((radius - 54) / 10, 0, 1) : 0);
    scene.backgroundIntensity = 1.37;
    const strength = clamp((radius - 48) / 24, 0, 1);
    if (section === 2 || section === 6) {
      scene.fog.color.lerp(
        new T.Color(section === 2 ? 0x28cce1 : 0x052159),
        strength,
      );
      scene.fog.density += strength * (section === 2 ? 0.043 : 0.023);
      scene.backgroundIntensity *=
        1 - strength * (section === 2 ? 0.58 : 0.985);
    }
    const shore = clamp((pos[1] - 180) / 65, 0, 1);
    scene.fog.color.lerp(new T.Color(0xe0f5f6), shore);
    scene.fog.density += shore * (0.0125 - scene.fog.density);
    for (let i = 1; i <= 8; i++)
      groups[i].visible =
        radius < 37 || i === section || dist(pos, stop(i)) < 74;
    const used = [];
    for (const [i, b] of buttons.entries()) {
      b.hidden = true;
      if (trip || !nav.hidden || pins.classList.contains("quiet")) continue;
      let target = stop(i);
      if (i === 10) continue;
      if (i === 0 && radius < 30) continue;
      if (i === 9 && (section !== 3 || radius < 28)) continue;
      if (radius < 29 && i !== 9) target = point(i, 0, 26);
      if (radius > 29 && i !== section && i !== 9 && i !== 0) continue;
      if (i === 9 && radius > 62) continue;
      if (i === 0) target = point(section, 0, 26);
      const d = dist(pos, target);
      if (d < 1 || (i === 9 && d < 5)) continue;
      project
        .set(
          target[0],
          level(...target) + Math.min(4, 1.35 + d * 0.09),
          target[1],
        )
        .project(camera);
      const x = ((project.x + 1) * innerWidth) / 2,
        y = ((1 - project.y) * innerHeight) / 2;
      if (
        abs(project.z) > 1 ||
        x < 65 ||
        x > innerWidth - 65 ||
        y < 112 ||
        y > innerHeight - 85 ||
        used.some(([u, v]) => abs(u - x) < 134 && abs(v - y) < 60)
      )
        continue;
      if (
        radius < 29 &&
        dist(pos, mix(pos, target, 0.5)) > 10 &&
        hypot(...mix(pos, target, 0.5)) < 7
      )
        continue;
      used.push([x, y]);
      b.hidden = false;
      b.style.left = x + "px";
      b.style.top = y + "px";
    }
  }
  function cancel() {
    trip = null;
    skip.hidden = true;
    hint.textContent = instructions();
    pins.hidden = !nav.hidden;
    animate();
  }
  function arrive() {
    const { i, path, endYaw, endPitch, waypoint } = trip;
    pos = path.at(path.length);
    if (trip.portal) pos = stop(0);
    lift = 0;
    yaw = endYaw;
    pitch = endPitch;
    cancel();
    if (i > 0 && i < 9 && !waypoint) panel(i);
  }
  skip.onclick = arrive;
  function go(i, target = stop(i), waypoint = "") {
    showMenu(false);
    if (i === 0 && pos[1] > 204) target = gate;
    if (
      i === 0 &&
      dist(pos, target) < 0.05 &&
      abs(delta(yaw - 0.22)) < 0.01 &&
      abs(pitch - 0.235) < 0.01
    ) {
      cancel();
      return;
    }
    if (!waypoint && i > 0 && i < 9 && dist(pos, target) < 0.25) {
      cancel();
      panel(i);
      return;
    }
    const raw = tour(route, pos, i, target);
    if (!raw.length) {
      hint.textContent = "请选择可通行的地面";
      return;
    }
    const path = smoothRoute(raw);
    const endYaw =
      i === 10
        ? 0
        : i === 1
          ? -pi - Math.atan((bend(target[1] + 5) - bend(target[1])) / 5)
          : i === 0
            ? 0.22
            : i < 0
              ? yaw
              : -angle(i) - (i === 8 ? 0.91 : 0);
    const endPitch =
      i < 0
        ? pitch
        : [0.235, 0.275, 0.05, -0.07, 0.18, 0.71, 0.48, -0.1, 0.02, 0.33, 0.11][
            i
          ];
    trip = {
      i,
      path,
      waypoint,
      portal: target === gate,
      elapsed: 0,
      startYaw: yaw,
      startPitch: pitch,
      startLift: lift,
      endYaw,
      endPitch,
      duration:
        i < 0
          ? Math.max(0.35, path.length / 5.8)
          : clamp(1.6 + path.length / 26, 2.85, 10),
    };
    skip.hidden = false;
    pins.hidden = true;
    hint.textContent = i < 0 ? "正在前往" : "前往 " + (waypoint || wings[i][0]);
    if (quick.checked) arrive();
    animate();
  }
  const delta = (a) => atan2(sin(a), cos(a));
  const ease = (t) => t * t * (3 - 2 * t);
  function glide(dt) {
    const f = trip;
    f.elapsed += dt;
    const t = Math.min(1, f.elapsed / f.duration);
    if (t >= 1) {
      arrive();
      return;
    }
    const k = ease(t),
      d = k * f.path.length;
    pos = f.path.at(d);
    if (f.path.length < 0.05) {
      yaw = f.startYaw + delta(f.endYaw - f.startYaw) * k;
      pitch = f.startPitch + (f.endPitch - f.startPitch) * k;
      lift = f.startLift * (1 - k);
      return;
    }
    if (f.i < 0) {
      lift = f.startLift * (1 - k);
      return;
    }
    const ahead = f.path.at(Math.min(f.path.length, d + 5)),
      behind = f.path.at(Math.max(0, d - 2.5));
    const direction = atan2(behind[0] - ahead[0], behind[1] - ahead[1]);
    const r = hypot(...pos),
      a = clamp((r - 31) / 34, 0, 1);
    const height = [
      0.35, 0.55, 0.22, 1.25, 1.6, 1.65, 1.7, 0.47, 0.38, 0.31, 0.55,
    ][f.i];
    lift =
      (f.i === 5
        ? 6.8 * Math.sin(pi * clamp((d - f.path.length + 22) / 22, 0, 1)) ** 2
        : 0) +
      f.startLift * (1 - k) +
      sin(pi * k) ** 2 * (0.24 + a * height);
    const bearing =
      f.i === 5 && d > f.path.length - 21
        ? atan2(pos[0], pos[1] + 76)
        : direction;
    // Lock the turn direction on the last approach, including a 180° return.
    const remaining = f.duration - f.elapsed;
    const settle = Math.min(f.duration * 0.49, 1.65);
    if (remaining < settle) {
      f.finish ??= { yaw, pitch, angle: delta(f.endYaw - yaw) };
      const k = ease(1 - remaining / settle);
      yaw = f.finish.yaw + f.finish.angle * k;
      pitch = f.finish.pitch + (f.endPitch - f.finish.pitch) * k;
      return;
    }
    const slope = Math.atan2(
      level(...ahead) - level(...behind),
      Math.max(0.01, dist(ahead, behind)),
    );
    const look =
      slope +
      0.06 +
      a * [0, 0.16, -0.08, 0.14, 0.05, 0.52, 0.39, -0.07, 0, 0.17, 0.04][f.i];

    // Limit angular velocity even when departing with the destination behind us.
    const enter = ease(clamp(f.elapsed / 0.52, 0, 1));
    const speed = 1 - Math.exp(-dt * 7);
    const maxTurn = dt * 3.6;
    f.bearing ??= f.startYaw;
    f.bearing += delta(bearing - f.bearing);
    const heading = f.startYaw + (f.bearing - f.startYaw) * enter;
    yaw += clamp(delta(heading - yaw) * speed, -maxTurn, maxTurn);
    pitch += (f.startPitch + (look - f.startPitch) * enter - pitch) * speed;
  }
  let idleTimer,
    worldTime = 0,
    clockAt = 0,
    previousMirror = null;
  function animate() {
    clearTimeout(idleTimer);
    if (!raf && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    if (document.hidden) return;
    if (!reduced.matches && clockAt)
      worldTime += Math.min(0.25, (now - clockAt) * 0.001);
    clockAt = now;
    const dt = clamp((now - last) / 1000, 0, 0.065);
    last = now;
    if (trip) glide(dt);
    else if (!dialog.open) {
      lift = lift > 0.005 ? lift * Math.exp(-dt * 5) : 0;
      yaw += (+keys.has("ArrowLeft") - +keys.has("ArrowRight")) * dt * 1.7;
      pitch = clamp(
        pitch + (+keys.has("ArrowUp") - +keys.has("ArrowDown")) * dt,
        -1.33,
        1.42,
      );
      const x = sx + keys.has("KeyD") - keys.has("KeyA"),
        f = sy + keys.has("KeyW") - keys.has("KeyS");
      const step = (dt * 5.6) / Math.max(1, hypot(x, f));
      const dx = (x * cos(yaw) - f * sin(yaw)) * step,
        dz = (-x * sin(yaw) - f * cos(yaw)) * step;
      if (dx && clear(pos, [pos[0] + dx, pos[1]])) pos[0] += dx;
      if (dz && clear(pos, [pos[0], pos[1] + dz])) pos[1] += dz;
    }
    if (
      !trip &&
      abs(pos[0] + 9) < 1.76 &&
      pos[1] >= 254.08 &&
      pos[1] < 255.25 &&
      cos(yaw) > 0.4
    )
      go(0);
    update();
    const busy =
      trip || keys.size || sx || sy || drag || (lift > 0.005 && !dialog.open);
    const changed =
      !previousMirror ||
      previousMirror.distanceToSquared(camera.position) > 0.001 ||
      lastYaw !== yaw ||
      lastPitch !== pitch;
    const mirror =
      (hypot(...pos) < 32 || pos[1] > 175) &&
      (!previousMirror ||
        (changed && (!busy || now - refresh > (coarse ? 80 : 40))) ||
        now - refresh > 650);
    draw(mirror, worldTime);
    if (mirror) {
      refresh = now;
      previousMirror = camera.position.clone();
      lastPitch = pitch;
      lastYaw = yaw;
    }
    if (trip || keys.size || sx || sy || (lift > 0.005 && !dialog.open))
      animate();
    else if (
      !reduced.matches &&
      !dialog.open &&
      [0, 1, 2, 4, 7, 10].includes(place)
    )
      idleTimer = setTimeout(animate, coarse ? 72 : 46);
  }
  let lastPitch, lastYaw;
  dialog.addEventListener("close", animate);
  reduced.addEventListener("change", animate);
  document.addEventListener("visibilitychange", () => {
    clockAt = 0;
    if (document.hidden) {
      release();
      clearTimeout(idleTimer);
      cancelAnimationFrame(raf);
      raf = 0;
    } else animate();
  });
  function resize() {
    previousMirror = null;
    const scale = Math.min(
      devicePixelRatio,
      Math.sqrt((coarse ? 680000 : 1250000) / (innerWidth * innerHeight)),
    );
    renderer.setSize(
      Math.round(innerWidth * scale),
      Math.round(innerHeight * scale),
      false,
    );
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 84 : 66;
    camera.updateProjectionMatrix();
    animate();
  }
  function release() {
    keys.clear();
    drag = joy = null;
    sx = sy = 0;
    stick.firstElementChild.style.transform = "";
  }
  onblur = release;
  onkeydown = (e) => {
    if (dialog.open || (e.target === rowList && e.code !== "Escape")) return;
    if (e.code === "Escape") {
      showMenu(false);
      cancel();
      return;
    }
    if (!/^(Key[WASD]|Arrow(Left|Right|Up|Down))$/.test(e.code)) return;
    e.preventDefault();
    if (trip) cancel();
    keys.add(e.code);
    animate();
  };
  onkeyup = (e) => keys.delete(e.code);
  // Keep camera swipes from suppressing the next tap on a navigation control.
  canvas.addEventListener("touchstart", (event) => event.preventDefault(), {
    passive: false,
  });
  canvas.onpointerdown = (e) => {
    if (!nav.hidden) {
      showMenu(false);
      animate();
      return;
    }
    if (drag) return;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      yaw,
      pitch,
      moved: !!trip,
    };
    if (trip) cancel();
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (hypot(dx, dy) < 4 && !drag.moved) return;
    drag.moved = true;
    yaw = drag.yaw - dx * 0.005;
    pitch = clamp(drag.pitch - dy * 0.004, -1.33, 1.42);
    animate();
  };
  canvas.onpointercancel = () => (drag = null);
  canvas.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return;
    const tap = !drag.moved;
    drag = null;
    if (!tap) {
      animate();
      return;
    }
    ray.setFromCamera(
      {
        x: (e.clientX * 2) / innerWidth - 1,
        y: 1 - (e.clientY * 2) / innerHeight,
      },
      camera,
    );
    const p = new T.Vector3();
    if (place === 10 && ray.ray.direction.z < 0 && pos[1] > 259) {
      const atDoor = (254 - pos[1]) / ray.ray.direction.z;
      ray.ray.at(atDoor, p);
      if (abs(p.x + 9) < 3.6 && p.y >= 5 && p.y < 16) {
        go(0);
        return;
      }
    }
    // A tap on an authored furnishing or shelf takes priority over the floor behind it.
    const hits = ray.intersectObjects(
      scene.children.filter((o) => o.visible),
      true,
    );
    const object = hits.find(
      (hit) =>
        hit.object.visible &&
        !hit.object.material.transparent &&
        hit.point.y > level(hit.point.x, hit.point.z) + 0.22,
    );
    if (object) {
      const { x, z } = object.point,
        r = hypot(x, z);
      if (place === 10 && abs(x + 9) < 4.1 && z > 252 && z < 275) {
        go(0);
        return;
      }
      if (place === 10 && object.distance < 160 && z > 199 && x < -30) {
        go(1);
        return;
      }
      if (place === 1 && pos[1] > 62 && z > 62 && object.distance < 12) {
        panel(1);
        return;
      }
      if (r > 28 && object.distance < 35) {
        go(wing(x, z));
        return;
      }
      if (
        r > 12 &&
        r < 25.2 &&
        object.distance < 16 &&
        object.object.isInstancedMesh
      ) {
        go(wing(x, z));
        return;
      }
    }
    for (let n = 0.2; n < 115; n += 0.17) {
      ray.ray.at(n, p);
      if (p.y <= level(p.x, p.z)) {
        if (walkable(p.x, p.z)) {
          go(-1, [p.x, p.z]);
          return;
        }
        if (p.y < level(p.x, p.z) - 0.25) break;
      }
    }
    if (place === 10) hint.textContent = "点击天空门进入大厅，或点水面行走";
    else if (place && hypot(...pos) > 63) go(place);
    else hint.textContent = "点击区域标记或可通行的地面";
  };
  stick.onpointerdown = (e) => {
    joy = e.pointerId;
    stick.setPointerCapture(joy);
    cancel();
    stick.onpointermove(e);
  };
  stick.onpointermove = (e) => {
    if (joy !== e.pointerId) return;
    const b = stick.getBoundingClientRect(),
      x = e.clientX - b.x - b.width / 2,
      y = e.clientY - b.y - b.height / 2,
      m = Math.max(34, hypot(x, y));
    sx = x / m;
    sy = -y / m;
    stick.firstElementChild.style.transform =
      "translate(" + sx * 34 + "px," + -sy * 34 + "px)";
    animate();
  };
  stick.onpointerup = stick.onpointercancel = () => {
    joy = null;
    sx = sy = 0;
    stick.firstElementChild.style.transform = "";
  };
  onresize = resize;
  resize();
  cancel();
  document.body.dataset.ready = "webgl";
})().catch((error) => {
  console.error(error);
  document.querySelector("#hint").textContent =
    "无法启动场景，请使用支持 WebGL 的浏览器";
});
