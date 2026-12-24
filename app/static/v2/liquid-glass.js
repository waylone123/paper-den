/* Paper Den — native liquid-glass enhancement. No dependencies or frame loop. */
(() => {
  "use strict";

  const CONTROL = "button:is(.pill,.box,.icon-btn,.circled-btn,.chip,.recent-chip,.shelf-arrow,.play-ring)";
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  // Pointer-following reflected highlight. Delegation means buttons rendered
  // after a search or translated with textContent work without re-binding.
  let hover = null;
  let pointerFrame = 0;
  let pointerX = 0;
  let pointerY = 0;
  function resetHighlight() {
    if (hover) {
      hover.style.removeProperty("--lg-x");
      hover.style.removeProperty("--lg-y");
    }
    hover = null;
  }
  function paintHighlight() {
    pointerFrame = 0;
    if (!hover || !hover.isConnected || reduced.matches) {
      resetHighlight();
      return;
    }
    const r = hover.getBoundingClientRect();
    if (!r.width || !r.height) return;
    hover.style.setProperty("--lg-x", clamp((pointerX - r.left) / r.width * 100, 0, 100) + "%");
    hover.style.setProperty("--lg-y", clamp((pointerY - r.top) / r.height * 100, 0, 100) + "%");
  }
  document.addEventListener("pointermove", (event) => {
    if (document.body.classList.contains("home-visible") || event.pointerType === "touch" || reduced.matches) return;
    const target = event.target instanceof Element ? event.target.closest(CONTROL) : null;
    if (target !== hover) {
      resetHighlight();
      if (!target || target.disabled) return;
      hover = target;
    }
    if (!hover) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!pointerFrame) pointerFrame = requestAnimationFrame(paintHighlight);
  }, { passive: true });
  document.addEventListener("pointerout", event => {
    if (!event.relatedTarget) resetHighlight();
  }, { passive: true });
  document.addEventListener("pointercancel", resetHighlight, { passive: true });
  document.addEventListener("visibilitychange", resetHighlight);
})();
