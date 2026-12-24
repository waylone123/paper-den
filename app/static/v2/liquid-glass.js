/* Paper Den — native liquid-glass enhancement. No dependencies or frame loop. */
(() => {
  "use strict";

  const CONTROL = "button:is(.pill,.box,.icon-btn,.circled-btn,.chip,.recent-chip,.shelf-arrow,.play-ring)";
  const OPTICAL = ".main-nav .nav-link,#hero-search,#hero-cta,#layout-switch,#lang-toggle,#theme-toggle,#myshelf-pill,#shelf-prev,#shelf-next,#play-ring";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  const tabs = document.getElementById("layout-switch");
  const optical = Array.from(document.querySelectorAll(OPTICAL));
  const defs = document.querySelector(".svg-defs defs");
  // CSS.supports alone checks the syntax, not whether a browser actually
  // renders an SVG displacement filter as a backdrop. Use the known Chromium
  // implementation; elsewhere the CSS blur remains available.
  const supportsOptics = !!defs && !!window.CSS &&
    CSS.supports("backdrop-filter", 'url("#pd-glass-probe")') &&
    /(?:Chrome|Chromium|Edg|OPR)\//.test(navigator.userAgent) &&
    !/iP(?:hone|ad|od)/.test(navigator.userAgent);

  const maps = new Map();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  let serial = 0;
  let scheduled = 0;

  function svg(name, attrs) {
    const node = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    return node;
  }

  // A rounded rectangular lens. Red and green encode horizontal/vertical
  // displacement around its curved shoulder. The middle remains mostly
  // undistorted; near the rim, sampling towards the centre magnifies the
  // pixels underneath. This image contains offsets only, never page pixels.
  function lensMap(w, h, shift, corner) {
    canvas.width = w;
    canvas.height = h;
    const image = ctx.createImageData(w, h);
    const data = image.data;
    const radius = Math.min(w / 2, h / 2, corner);
    const segment = Math.max(0, w / 2 - radius);
    const vertical = h / 2 - radius;
    const rim = Math.min(4, radius);

    for (let y = 0; y < h; y++) {
      const cy = y + .5 - h / 2;
      for (let x = 0; x < w; x++) {
        const cx = x + .5 - w / 2;
        const dx = cx - clamp(cx, -segment, segment);
        const dy = cy - clamp(cy, -vertical, vertical);
        const length = Math.hypot(dx, dy);
        const depth = radius - length;
        const shoulder = Math.pow(clamp(1 - depth / rim, 0, 1), 1.3);
        const amount = shift * shoulder;
        const nx = length > .001 ? dx / length : 0;
        const ny = length > .001 ? dy / length : 0;
        const p = (y * w + x) * 4;
        // SVG samples x + scale * (R - 0.5), y + scale * (G - 0.5).
        // scale is 2 * shift, so the inward displacement peaks at shift.
        data[p] = Math.round(255 * (.5 - nx * amount / (2 * shift)));
        data[p + 1] = Math.round(255 * (.5 - ny * amount / (2 * shift)));
        data[p + 2] = 128;
        data[p + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL("image/png");
  }

  function clearOptic(el) {
    el.removeAttribute("data-lg-optic");
    el.style.removeProperty("--lg-optic-filter");
    const previous = maps.get(el);
    if (previous) {
      previous.filter.remove();
      maps.delete(el);
    }
  }

  function updateOptic(el) {
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (!w || !h || !el.getClientRects().length) {
      clearOptic(el);
      return;
    }
    if (w > 900 || h > 110) {
      clearOptic(el);
      return;
    }
    const current = maps.get(el);
    if (current && current.w === w && current.h === h) return;
    clearOptic(el);

    const id = "pd-glass-lens-" + (++serial);
    const shift = clamp(h * .09, 2, 5);
    const corner = el.matches(".shelf-arrow,.play-ring") ? h / 2 : 6;
    // Limit the lens to its own bounds. The displacement is inward so it
    // doesn't sample outside the source rectangle at the edge of the control.
    const filter = svg("filter", {
      id,
      x: "0%", y: "0%", width: "100%", height: "100%",
      filterUnits: "objectBoundingBox",
      primitiveUnits: "userSpaceOnUse",
      "color-interpolation-filters": "sRGB"
    });
    try {
      const map = svg("feImage", {
        x: 0, y: 0, width: w, height: h,
        preserveAspectRatio: "none", result: "pdOffsets",
        href: lensMap(w, h, shift, corner)
      });
      const displacement = svg("feDisplacementMap", {
        in: "SourceGraphic", in2: "pdOffsets", scale: 2 * shift,
        xChannelSelector: "R", yChannelSelector: "G",
        x: 0, y: 0, width: w, height: h
      });
      filter.append(map, displacement);
      defs.appendChild(filter);
      maps.set(el, { filter, w, h });
      map.addEventListener("error", () => {
        if (maps.get(el)?.filter === filter) clearOptic(el);
      }, { once: true });
      el.style.setProperty("--lg-optic-filter", 'url("#' + id + '") saturate(145%) blur(.35px)');
      el.setAttribute("data-lg-optic", "");
    } catch {
      // In constrained environments the regular CSS glass still works.
      filter.remove();
      clearOptic(el);
    }
  }

  function syncTabs() {
    if (!tabs) return;
    const active = tabs.querySelector('button[aria-selected="true"]');
    if (!active || !active.offsetWidth || !tabs.offsetWidth) return;
    // offsetLeft is relative to the newly positioned tab container, and
    // unlike getBoundingClientRect it doesn't include a hover transform.
    tabs.style.setProperty("--lg-lens-x", active.offsetLeft + "px");
    tabs.style.setProperty("--lg-lens-width", active.offsetWidth + "px");
    tabs.setAttribute("data-lg-lens", "");
  }

  function refresh() {
    scheduled = 0;
    syncTabs();
    if (!supportsOptics || !ctx) return;
    if (reduced.matches || !document.body.classList.contains("home-visible") || document.body.classList.contains("focus-open")) {
      optical.forEach(clearOptic);
      return;
    }
    optical.forEach(updateOptic);
  }

  function schedule() {
    if (!scheduled) scheduled = requestAnimationFrame(refresh);
  }

  // A resize, language change, hidden layout, or search-route change can alter
  // the lens dimensions. No per-frame measurements and no video duplication.
  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver(schedule);
    optical.forEach(el => ro.observe(el));
    if (tabs) Array.from(tabs.querySelectorAll("button")).forEach(el => ro.observe(el));
  }
  if ("MutationObserver" in window) {
    const stateObserver = new MutationObserver(schedule);
    stateObserver.observe(document.body, { attributes: true, attributeFilter: ["class", "data-layout"] });
    if (tabs) {
      const tabObserver = new MutationObserver(schedule);
      tabObserver.observe(tabs, { attributes: true, attributeFilter: ["aria-selected"], childList: true, subtree: true });
    }
  }
  reduced.addEventListener?.("change", schedule);
  window.addEventListener("resize", schedule, { passive: true });
  if (document.fonts) document.fonts.ready.then(schedule);
  schedule();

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
    if (event.pointerType === "touch" || reduced.matches) return;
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
