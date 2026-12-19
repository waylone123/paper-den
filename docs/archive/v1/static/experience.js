"use strict";

/* ------------------------------------------------------------------ */
/* Liquid-glass tilt: only on the question composer, only on fine      */
/* pointers, and only after motion preferences allow it.               */
/* ------------------------------------------------------------------ */
function spring(element, targetX, targetY) {
  let x = 0, y = 0, vx = 0, vy = 0, frame;
  function step() {
    vx = (vx + (targetX - x) * 0.12) * 0.72;
    vy = (vy + (targetY - y) * 0.12) * 0.72;
    x += vx;
    y += vy;
    element.style.transform = `perspective(900px) rotateX(${-y}deg) rotateY(${x}deg)`;
    if (Math.abs(targetX - x) + Math.abs(targetY - y) + Math.abs(vx) + Math.abs(vy) > 0.02) {
      frame = requestAnimationFrame(step);
    }
  }
  return {
    move(tx, ty) {
      targetX = tx;
      targetY = ty;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(step);
    },
    reset() {
      cancelAnimationFrame(frame);
      x = y = vx = vy = 0;
      targetX = targetY = 0;
      element.style.transform = "";
    },
  };
}

const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
const glass = $("composer");
const glassSpring = spring(glass, 0, 0);
glass.addEventListener("pointermove", (event) => {
  if (!finePointer.matches || reducedMotion.matches) return;
  const rect = glass.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  glass.style.setProperty("--shine-x", (x * 100).toFixed(1) + "%");
  glassSpring.move((x - 0.5) * 2.6, (y - 0.5) * 1.8);
});
glass.addEventListener("pointerleave", () => glassSpring.reset());
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) glassSpring.reset();
});

/* ------------------------------------------------------------------ */
/* Contextual pointer lens. Text fields keep the system caret.         */
/* ------------------------------------------------------------------ */
const cursor = el("div", "cursor-lens");
cursor.setAttribute("aria-hidden", "true");
document.body.append(cursor);
let cursorFrame;
let pointerX = 0, pointerY = 0;
document.addEventListener("pointermove", (event) => {
  if (!finePointer.matches || reducedMotion.matches) {
    cursor.style.opacity = "0";
    return;
  }
  const interactive = event.target.closest("button,a,summary,[role=slider]");
  const overText = event.target.closest("textarea,input,[contenteditable=true]");
  if (!interactive || overText) {
    cursor.style.opacity = "0";
    return;
  }
  pointerX = event.clientX;
  pointerY = event.clientY;
  if (cursorFrame) return;
  cursorFrame = requestAnimationFrame(() => {
    cursorFrame = null;
    cursor.style.transform = `translate(${pointerX + 16}px,${pointerY + 16}px)`;
    cursor.textContent = event.target.closest(".citation") ? "READ"
      : event.target.closest(".pet-grip") ? "MOVE"
      : event.target.closest("#pet-touch") ? "HELLO" : "";
    cursor.classList.toggle("labeled", Boolean(cursor.textContent));
    cursor.style.opacity = "1";
  });
}, {passive: true});
document.addEventListener("pointerleave", () => { cursor.style.opacity = "0"; });

/* ------------------------------------------------------------------ */
/* Home video: loop while motion is welcome, poster when it is not.    */
/* ------------------------------------------------------------------ */
const homeVideo = $("home-video");
function syncHomeVideo() {
  if (!homeVideo) return;
  if (reducedMotion.matches || document.hidden || $("field").hidden) {
    homeVideo.pause();
    return;
  }
  if (homeVideo.ended) homeVideo.currentTime = 0;
  const playback = homeVideo.play();
  if (playback?.catch) playback.catch(() => {});
}
if (homeVideo) {
  homeVideo.muted = true;
  homeVideo.defaultMuted = true;
  homeVideo.addEventListener("canplay", syncHomeVideo, {once: true});
  reducedMotion.addEventListener("change", syncHomeVideo);
  document.addEventListener("visibilitychange", syncHomeVideo);
  new MutationObserver(syncHomeVideo).observe($("field"), {attributes: true, attributeFilter: ["hidden"]});
  syncHomeVideo();
}

/* ------------------------------------------------------------------ */
/* Dog listens when the question box is focused; quiet while typing.   */
/* ------------------------------------------------------------------ */
prompt.addEventListener("focus", () => setListening(true));
prompt.addEventListener("blur", () => setListening(false));

/* ------------------------------------------------------------------ */
/* Companion drag with a damped settle; arrow keys are an equivalent.  */
/* ------------------------------------------------------------------ */
const dock = $("companion-dock");
const dragState = {active: false, offsetX: 0, offsetY: 0, goalX: null, goalY: null, frame: null, currentX: 0, currentY: 0};

function clampPet(left, top) {
  const rect = dock.getBoundingClientRect();
  return [
    Math.max(8, Math.min(Math.max(8, window.innerWidth - rect.width - 8), left)),
    Math.max(8, Math.min(Math.max(8, window.innerHeight - rect.height - 8), top)),
  ];
}

function animatePet() {
  dragState.frame = null;
  if (dragState.goalX === null || dock.hidden) return;
  const dx = dragState.goalX - dragState.currentX;
  const dy = dragState.goalY - dragState.currentY;
  dragState.currentX += dx * 0.24;
  dragState.currentY += dy * 0.24;
  dock.style.left = Math.round(dragState.currentX) + "px";
  dock.style.top = Math.round(dragState.currentY) + "px";
  dock.style.right = "auto";
  dock.style.bottom = "auto";
  if (Math.abs(dx) + Math.abs(dy) > 0.6) {
    dragState.frame = requestAnimationFrame(animatePet);
  } else {
    dragState.currentX = dragState.goalX;
    dragState.currentY = dragState.goalY;
    dock.style.left = Math.round(dragState.currentX) + "px";
    dock.style.top = Math.round(dragState.currentY) + "px";
  }
}

function aimPet(left, top) {
  const [x, y] = clampPet(left, top);
  dragState.goalX = x;
  dragState.goalY = y;
  if (dragState.frame === null) dragState.frame = requestAnimationFrame(animatePet);
}

$("pet-drag").addEventListener("pointerdown", (event) => {
  const rect = dock.getBoundingClientRect();
  dragState.active = true;
  dragState.offsetX = event.clientX - rect.left;
  dragState.offsetY = event.clientY - rect.top;
  dragState.currentX = rect.left;
  dragState.currentY = rect.top;
  dragState.goalX = rect.left;
  dragState.goalY = rect.top;
  event.currentTarget.setPointerCapture(event.pointerId);
});
$("pet-drag").addEventListener("pointermove", (event) => {
  if (!dragState.active) return;
  aimPet(event.clientX - dragState.offsetX, event.clientY - dragState.offsetY);
});
for (const name of ["pointerup", "pointercancel"]) {
  $("pet-drag").addEventListener(name, () => { dragState.active = false; });
}
$("pet-drag").addEventListener("keydown", (event) => {
  const move = {ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24]}[event.key];
  if (!move) return;
  event.preventDefault();
  const rect = dock.getBoundingClientRect();
  dragState.currentX = rect.left;
  dragState.currentY = rect.top;
  aimPet(rect.left + move[0], rect.top + move[1]);
});
window.addEventListener("resize", () => {
  if (dock.style.left) {
    const rect = dock.getBoundingClientRect();
    aimPet(rect.left, rect.top);
  }
});

/* ------------------------------------------------------------------ */
/* Long reading: the primary companion settles instead of interrupting */
/* ------------------------------------------------------------------ */
const IDLE_READING_MS = 30000;
let idleTimer;
function wakeCompanion() {
  clearTimeout(idleTimer);
  if (dock) dock.classList.remove("resting");
  if (!workspace.hidden && petMode !== "Hidden" && !pending) {
    idleTimer = setTimeout(() => {
      if (!workspace.hidden && petMode !== "Hidden" && !pending) dock.classList.add("resting");
    }, IDLE_READING_MS);
  }
}
["pointerdown", "keydown", "wheel", "touchstart", "input"].forEach((name) => {
  document.addEventListener(name, wakeCompanion, {passive: true});
});
let lastMoveWake = 0;
document.addEventListener("pointermove", () => {
  const now = Date.now();
  if (now - lastMoveWake < 800) return;
  lastMoveWake = now;
  wakeCompanion();
}, {passive: true});
$("conversation").addEventListener("scroll", wakeCompanion, {passive: true});
const workspaceObserver = new MutationObserver(wakeCompanion);
workspaceObserver.observe(workspace, {attributes: true, attributeFilter: ["hidden"]});
wakeCompanion();
