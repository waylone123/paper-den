/* Paper Den v2 companions: five original hand-drawn ink creatures + quiet event-driven dock. */
(function () {
  "use strict";
  const PD = window.PD;
  const INK = "#141414";

  const ART = {
    Dog: `
      <svg viewBox="0 0 120 120" role="img" aria-label="Paper dog">
        <path d="M35 49C24 30 14 33 18 51c2 9 8 15 15 18" fill="#b66a3c" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M85 48c11-19 22-15 18 3-2 9-8 15-15 18" fill="#b66a3c" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M31 64c-2 26 14 41 29 41s32-14 30-41c-1-19-14-29-30-29S32 46 31 64Z" fill="#e8ac69" stroke="${INK}" stroke-width="2.7"/>
        <path d="M39 56c8-9 35-10 43-1" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="2 7"/>
        <ellipse cx="46" cy="67" rx="4.2" ry="5.6" fill="${INK}"/><ellipse cx="74" cy="66" rx="4.2" ry="5.6" fill="${INK}"/>
        <circle cx="47.4" cy="64.8" r="1.5" fill="#fff"/><circle cx="75.4" cy="63.8" r="1.5" fill="#fff"/>
        <path d="M39 55c2-2 6-2 8 0M71 53c2-2 6-2 8 0" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <ellipse cx="60" cy="80" rx="13" ry="10" fill="#fff2dd" stroke="${INK}" stroke-width="2"/>
        <path d="M55 77c2 2 8 2 10 0" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <path d="M60 79v5m0 0c-2 5-7 5-8 1m8-1c2 5 7 5 8 1" stroke="${INK}" stroke-width="2.1" fill="none" stroke-linecap="round"/>
        <path d="M60 89c1 5 2 7 5 8" stroke="#d24a2e" stroke-width="3.4" fill="none" stroke-linecap="round"/>
        <ellipse cx="35" cy="79" rx="6" ry="3.6" fill="#e27f70" opacity=".55"/><ellipse cx="85" cy="78" rx="6" ry="3.6" fill="#e27f70" opacity=".55"/>
        <path d="M42 101c5 3 11 4 18 4s13-1 18-4" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="1 5"/>
      </svg>`,
    Gecko: `
      <svg viewBox="0 0 120 120" role="img" aria-label="Gecko">
        <path d="M81 86c18 4 31 13 23 21-8 7-21-5-18-15" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
        <path d="M81 86c18 4 31 13 23 21-8 7-21-5-18-15" fill="none" stroke="#8fca7e" stroke-width="8" stroke-linecap="round"/>
        <path d="M47 74c-11 5-18 14-24 22m8 3-8-2 3-8m18-8-7 9m55-13 8 11-11 2" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
        <path d="M47 74c-11 5-18 14-24 22m8 3-8-2 3-8m18-8-7 9m55-13 8 11-11 2" fill="none" stroke="#8fca7e" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M41 63c-1-18 8-29 21-29s22 12 21 30c-1 17-8 29-21 28-12-1-20-12-21-29Z" fill="#9fd18d" stroke="${INK}" stroke-width="2.7"/>
        <circle cx="48" cy="47" r="12" fill="#b6e0a5" stroke="${INK}" stroke-width="2.5"/><circle cx="74" cy="46" r="12" fill="#b6e0a5" stroke="${INK}" stroke-width="2.5"/>
        <ellipse cx="48" cy="48" rx="5" ry="6.6" fill="#fff"/><ellipse cx="74" cy="47" rx="5" ry="6.6" fill="#fff"/>
        <ellipse cx="49" cy="49" rx="2.7" ry="4" fill="${INK}"/><ellipse cx="73" cy="48" rx="2.7" ry="4" fill="${INK}"/>
        <circle cx="50" cy="47" r="1" fill="#fff"/><circle cx="74" cy="46" r="1" fill="#fff"/>
        <path d="M53 66c4 5 10 5 14 0" fill="none" stroke="${INK}" stroke-width="2.3" stroke-linecap="round"/>
        <path d="M43 63c1 4 3 7 6 9m28-9c-1 4-3 7-6 9" fill="none" stroke="${INK}" stroke-width="1.7" stroke-linecap="round" opacity=".75"/>
        <path d="M52 77c2 2 6 2 8 0m1 8c3 1 6 1 9-1" stroke="#5f8f58" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        <circle cx="36" cy="58" r="3" fill="#d24a2e" opacity=".7"/><circle cx="86" cy="58" r="3" fill="#d24a2e" opacity=".7"/>
      </svg>`,
    Ray: `
      <svg viewBox="0 0 120 120" role="img" aria-label="Ray">
        <path d="M60 95c4 10-4 16-1 20" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M60 37c-12 16-37 12-43 23 8 11 26 22 43 23 17-1 35-12 43-23-6-11-31-7-43-23Z" fill="#8fbbe6" stroke="${INK}" stroke-width="2.7" stroke-linejoin="round"/>
        <path d="M31 64c3 9 13 13 29 13s26-4 29-13" fill="#c7def2" stroke="${INK}" stroke-width="2"/>
        <ellipse cx="51" cy="60" rx="4" ry="5.3" fill="${INK}"/><ellipse cx="70" cy="60" rx="4" ry="5.3" fill="${INK}"/>
        <circle cx="52.3" cy="58" r="1.4" fill="#fff"/><circle cx="71.3" cy="58" r="1.4" fill="#fff"/>
        <path d="M54 72c3 4 9 4 12 0" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M29 49c-4-3-8-4-12-3m72 3c4-3 8-4 12-3" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-dasharray="2 5"/>
        <ellipse cx="42" cy="68" rx="5" ry="3" fill="#e27f70" opacity=".5"/><ellipse cx="80" cy="68" rx="5" ry="3" fill="#e27f70" opacity=".5"/>
        <path d="M18 60c-5 4-7 8-6 12m90-12c5 4 7 8 6 12" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" opacity=".6"/>
      </svg>`,
    Silkworm: `
      <svg viewBox="0 0 120 120" role="img" aria-label="Silkworm">
        <path d="M20 94c7-8 18-8 25-3 8-7 20-7 28-2 9-8 22-7 29-1" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="2 5" opacity=".7"/>
        <circle cx="33" cy="83" r="11" fill="#d9e4b0" stroke="${INK}" stroke-width="2.4"/><circle cx="50" cy="80" r="14" fill="#d2e0a4" stroke="${INK}" stroke-width="2.4"/>
        <circle cx="70" cy="74" r="17" fill="#c9d99a" stroke="${INK}" stroke-width="2.5"/>
        <path d="M83 55c12-1 26-4 35 2-8 8-20 12-33 10" fill="#c9d99a" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M89 50c3-9 5-13 10-17m-9 17c8-7 13-8 19-8" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
        <circle cx="86" cy="45" r="3" fill="#d24a2e" stroke="${INK}" stroke-width="1.5"/><circle cx="99" cy="42" r="3" fill="#d24a2e" stroke="${INK}" stroke-width="1.5"/>
        <path d="M88 62c8 4 16 3 22-2" fill="#f5e8c8" stroke="${INK}" stroke-width="2"/>
        <ellipse cx="101" cy="64" rx="3.6" ry="4.8" fill="${INK}"/><circle cx="102" cy="62.6" r="1.2" fill="#fff"/>
        <path d="M103 73c3 2 7 2 9-1" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
        <ellipse cx="93" cy="75" rx="5" ry="3" fill="#e27f70" opacity=".55"/>
        <path d="M40 75c2 3 6 4 9 2m8-5c2 3 6 4 9 2m8-5c2 3 6 4 9 2" fill="none" stroke="#7f925c" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M97 80c6 6 4 13-4 15-6 1-10-3-9-8" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M97 80c6 6 4 13-4 15-6 1-10-3-9-8" fill="none" stroke="#f0e4c8" stroke-width="1.4" stroke-linecap="round" stroke-dasharray="3 3"/>
      </svg>`,
    Magpie: `
      <svg viewBox="0 0 120 120" role="img" aria-label="Magpie">
        <path d="M72 86 41 99l9-23" fill="#24364d" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M54 50c4-16 16-27 31-24 16 4 21 21 16 38-5 19-19 30-37 28-14-2-22-12-22-24 0-7 4-13 12-18Z" fill="#f8f5ec" stroke="${INK}" stroke-width="2.7"/>
        <path d="M63 44c10-12 27-15 38-6-1 9-8 15-19 18-8 2-16 0-19-4-2-3-2-5 0-8Z" fill="#24364d" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M86 35c7 1 12 5 14 11-7 3-14 3-21 1" fill="#33507a" stroke="${INK}" stroke-width="2.2"/>
        <path d="M49 63c10 4 22 5 35 2" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="2 6"/>
        <circle cx="86" cy="45" r="5.2" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="87" cy="45.6" r="2.6" fill="${INK}"/><circle cx="88" cy="44.6" r=".9" fill="#fff"/>
        <path d="M95 50c10 0 16 3 19 7-8 3-15 2-21-2" fill="#e8ab4d" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M96 61c4 3 9 3 12 0" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
        <path d="M49 78c-4 10-10 17-18 22" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M28 102c2-9 8-15 17-18l7 11c-7 5-15 8-24 7Z" fill="#d24a2e" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M38 92c0 5 2 9 5 13" fill="none" stroke="#141414" stroke-width="2" stroke-linecap="round"/>
        <circle cx="36" cy="95" r="2.2" fill="#fbf6e9" stroke="${INK}" stroke-width="1.4"/>
        <ellipse cx="76" cy="68" rx="5" ry="3" fill="#e27f70" opacity=".45"/>
      </svg>`
  };
  PD.petArt = (name) => ART[name] || ART.Dog;
  PD.petNames = ["Dog", "Gecko", "Ray", "Silkworm", "Magpie"];
  PD.petLabel = (name) => PD.t("prefs.pet." + name);

  const ROLE = { listen: "Dog", sources: "Magpie", locate: "Gecko", compare: "Silkworm" };
  const comp = {
    timer: null, restTimer: null, currentRole: null, bookmarks: [], onBookmark: null, onAsk: null,
  };
  PD.companion = comp;

  function el() { return PD.$("#companion"); }
  comp.actor = function (role) {
    const c = PD.state.companion;
    if (c.mode === "hidden") return null;
    const helper = ROLE[role] || c.pet;
    return (c.mode === "team" && c.pet !== helper) ? helper : c.pet;
  };
  comp.paint = function () {
    const root = el();
    if (!root) return;
    const c = PD.state.companion;
    if (c.mode === "hidden") { root.classList.remove("show"); return; }
    let btn = root.querySelector(".pet-btn");
    if (!btn) {
      root.innerHTML = `<div class="pet-msg" role="status"></div><div class="pet-bm" aria-label="Sources from this search"></div><button type="button" class="pet-btn" aria-label="Your research companion"></button>`;
      btn = root.querySelector(".pet-btn");
      btn.addEventListener("click", () => {
        if (PD.mobile()) { root.classList.toggle("open"); return; }
        if (comp.onAsk) comp.onAsk(); else PD.toast(PD.t("companion.listening"));
      });
    }
    const actor = comp.currentRole ? comp.actor(comp.currentRole) : c.pet;
    btn.innerHTML = PD.petArt(c.pet) + (actor && actor !== c.pet ? `<span class="pet-helper">${PD.petArt(actor)}</span>` : "");
    btn.setAttribute("aria-label", PD.petLabel(c.pet) + (c.name ? " (" + c.name + ")" : ""));
    const msg = root.querySelector(".pet-msg");
    if (!msg.textContent) msg.textContent = c.mode === "hidden" ? "" : PD.t("companion.rest");
    comp.renderBookmarks();
  };
  comp.renderBookmarks = function () {
    const root = el();
    if (!root) return;
    const wrap = root.querySelector(".pet-bm");
    if (!wrap) return;
    wrap.innerHTML = "";
    if (PD.state.companion.mode === "hidden" || !comp.bookmarks.length) { wrap.hidden = true; return; }
    wrap.hidden = false;
    comp.bookmarks.slice(0, 4).forEach((paper, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "pet-bookmark"; b.textContent = String(i + 1);
      b.setAttribute("aria-label", PD.state.lang === "zh" ? `打开第 ${i + 1} 个来源：${paper.title}` : `Open source ${i + 1}: ${paper.title}`);
      b.title = paper.title;
      b.addEventListener("click", () => { if (comp.onBookmark) comp.onBookmark(paper, i); });
      wrap.appendChild(b);
    });
  };
  comp.setBookmarks = function (papers, onOpen) {
    comp.bookmarks = Array.isArray(papers) ? papers.slice(0, 4) : [];
    if (onOpen) comp.onBookmark = onOpen;
    comp.renderBookmarks();
    const root = el();
    if (root && PD.state.companion.mode !== "hidden") {
      if (comp.bookmarks.length) {
        root.classList.add("show");
        comp.show("sources", PD.t("companion.found", { n: comp.bookmarks.length }), { duration: 5200, keepBookmarks: true, silent: true });
      }
    }
  };
  comp.show = function (role, message, opts = {}) {
    const root = el();
    if (!root) return;
    const c = PD.state.companion;
    comp.currentRole = role || null;
    if (c.mode === "hidden") return;
    if (opts.bookmarks !== undefined) comp.setBookmarks(opts.bookmarks, opts.onBookmark);
    root.classList.add("show");
    root.classList.remove("resting");
    if (PD.mobile()) root.classList.remove("open");
    comp.paint();
    const msg = root.querySelector(".pet-msg");
    if (msg) msg.textContent = message || PD.t("companion.rest");
    if (message) PD.announce(message);
    clearTimeout(comp.timer);
    if (!opts.persistent) {
      comp.timer = setTimeout(() => {
        comp.currentRole = null;
        if (comp.bookmarks.length && c.mode !== "hidden") comp.paint();
        else if (root) { const m = root.querySelector(".pet-msg"); if (m) m.textContent = PD.t("companion.rest"); root.classList.remove("show"); }
      }, opts.duration || 4200);
    }
    comp.scheduleRest();
  };
  comp.wake = function () {
    const root = el();
    if (root) root.classList.remove("resting");
    comp.scheduleRest();
  };
  comp.scheduleRest = function () {
    clearTimeout(comp.restTimer);
    comp.restTimer = setTimeout(() => {
      const root = el();
      if (!root || !root.classList.contains("show")) return;
      if (PD.state.companion.mode === "hidden") return;
      if (document.body.classList.contains("at-home")) return;
      root.classList.add("resting");
    }, 30000);
  };
  comp.bind = function () {
    const root = el();
    if (!root) return;
    ["pointerdown", "keydown", "wheel", "touchstart", "input"].forEach((name) => {
      document.addEventListener(name, () => comp.wake(), { passive: true });
    });
    window.addEventListener("scroll", () => comp.wake(), { passive: true });
    document.addEventListener("pointerdown", (e) => { if (PD.mobile() && root.classList.contains("open") && !e.target.closest("#companion")) root.classList.remove("open"); }, { passive: true });
    PD.on("langchange", () => { comp.paint(); if (comp.bookmarks.length) comp.setBookmarks(comp.bookmarks, comp.onBookmark); });
  };
})();
