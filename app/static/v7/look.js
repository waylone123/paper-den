// Native pointer lock gives unlimited yaw. Some embedded previews prohibit
// locking, so allow relative movement and continued turning at either edge.
function mouseLook(canvas, turn, interact, change) {
  const toggle = document.querySelector("#look");
  const sight = document.querySelector("#sight");
  let mode = "off",
    edge = 0,
    previous = null;
  const active = () => mode === "locked" || mode === "free";

  function set(next) {
    if (next === mode) return;
    mode = next;
    previous = null;
    edge = 0;
    toggle.setAttribute("aria-pressed", String(mode !== "off"));
    toggle.querySelector("span").textContent = active()
      ? "退出环顾"
      : "自由视角";
    sight.hidden = !active();
    change(active());
  }
  function stop() {
    set("off");
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }
  function fallback() {
    if (mode === "pending") set("free");
  }
  function start() {
    if (mode !== "off") return stop();
    set("pending");
    try {
      if (!canvas.requestPointerLock) return fallback();
      canvas.requestPointerLock()?.catch(fallback);
    } catch {
      fallback();
    }
  }
  document.addEventListener("pointerlockerror", fallback);
  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) {
      if (mode === "pending") set("locked");
      else if (mode !== "locked") stop();
    } else if (mode === "locked") set("off");
  });
  document.addEventListener("mousemove", (e) => {
    if (mode === "locked") {
      turn(e.movementX, e.movementY);
    } else if (mode === "free") {
      if (e.target !== canvas) {
        previous = null;
        edge = 0;
        return;
      }
      const { clientX: x, clientY: y } = e;
      edge = x <= 12 ? -1 : x >= innerWidth - 13 ? 1 : 0;
      if (previous) turn(x - previous.x, y - previous.y);
      else if (edge) turn(0, 0);
      previous = { x, y };
    }
  });
  canvas.addEventListener("mouseleave", () => {
    previous = null;
    edge = 0;
  });
  canvas.addEventListener("click", (e) => {
    if (active() && e.button === 0 && e.pointerType !== "touch") interact(0, 0);
  });
  toggle.onclick = start;
  toggle.hidden = false;
  return { active, toggle: start, stop, edge: () => edge };
}
