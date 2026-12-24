/* Paper Den v2 app: hash routing, search orchestration, library state, sheet/compare glue. */
(function () {
  "use strict";
  const PD = window.PD;
  const { $, $$, esc, t } = PD;
  const V = PD.views;
  const APP = (PD.app = PD.app || {});
  const VIEWS = ["find", "compare", "library", "preferences"];
  let pendingSearch = false;

  Object.assign(PD.state, {
    paperCache: new Map(), quickCache: new Map(), termCache: new Map(),
    resultMap: new Map(), savedIds: new Set(), workspace: false,
    compare: { a: null, b: null, dimension: "object", note: "", id: null, details: {}, fetching: false },
    lastPayload: null, lastSearchForTerms: null, health: null,
  });

  function curView() {
    if (location.hash === "#/library/classic") history.replaceState(history.state, "", "#/library");
    if (location.hash === "#/library/list") return "library";
    const view = location.hash.replace(/^#\/?/, "");
    return VIEWS.includes(view) ? view : "find";
  }
  function setHash(view) {
    const target = "#/" + view;
    if (location.hash === target) { route(); return; }
    location.hash = target;
  }
  function setNav(view) {
    $$(".nav-link[data-nav]").forEach((b) => { const on = b.dataset.nav === view; b.dataset.active = String(on); b.setAttribute("aria-current", on ? "page" : "false"); });
  }
  function showOnly(view) {
    ["find", "compare", "library", "preferences"].forEach((v) => { const el = $("#view-" + v); if (el) el.hidden = v !== view; });
    document.body.dataset.view = view;
    PD.state.view = view;
    if (view !== "library") PD.studio.leave();
    setNav(view);
  }
  function closeHomeOverlays() {
    if (PD.home && PD.home.isOpen()) PD.home.closeFocus(true);
    if (V.isSheetOpen()) V.closeSheet(true);
  }

  function route() {
    const view = curView();
    closeHomeOverlays();
    if (view === "find") {
      showOnly("find");
      PD.state.workspace = false;
      V.showFindHome();
      updateRecent();
    } else {
      showOnly(view);
      document.body.classList.remove("at-home", "home-visible");
      PD.homeEngine.leave();
      window.scrollTo(0, 0);
      if (view === "compare") V.renderCompare();
      else if (view === "library") {
        V.renderLibrary();
        APP.refreshLibrary().then(() => {
          if (PD.state.view === "library" && !$("#den-list").hidden) V.renderLibrary();
        });
      }
      else if (view === "preferences") { V.renderPreferences(); refreshHealth(); }
    }
  }
  APP.navigate = function (view) {
    if (!VIEWS.includes(view)) view = "find";
    setHash(view);
  };
  APP.goHome = function () { APP.navigate("find"); };
  APP.isWorkspace = function () { return PD.state.view === "find" && Boolean(PD.state.workspace); };
  APP.showFindOnly = function () {
    showOnly("find"); document.body.classList.remove("at-home", "home-visible"); PD.homeEngine.leave();
    const home = $("#home"), ws = $("#find-workspace"); if (home) home.hidden = true; if (ws) ws.hidden = false;
    PD.state.workspace = true; PD.state.view = "find";
  };

  // ------------------------------------------------------------------
  // Library / health / recent
  // ------------------------------------------------------------------
  let refreshVersion = 0;
  APP.refreshLibrary = async function () {
    const version = ++refreshVersion;
    try {
      const data = await PD.api("/library");
      if (version !== refreshVersion) return PD.state.library;
      PD.state.library = data;
      if (PD.state.view === "library") PD.studio.refresh();
      PD.state.savedIds = new Set((data.papers || []).map((p) => p.paper_id));
      V.remember((data.papers || []).map((p) => p.paper));
      if (PD.homeEngine && PD.homeEngine.shelfCount) PD.homeEngine.shelfCount(PD.state.savedIds.size);
      V.syncResultButtons();
      updateRecent();
      return data;
    } catch (err) { return PD.state.library; }
  };
  async function refreshHealth() {
    try { PD.state.health = await PD.api("/health"); if (PD.state.view === "preferences") V.renderPreferences(); } catch { /* keep previous */ }
  }
  function updateRecent() {
    const wrap = $("#recent-searches"); if (!wrap) return;
    const searches = ((PD.state.library && PD.state.library.searches) || []).slice(0, 3);
    if (!searches.length) { wrap.hidden = true; wrap.innerHTML = ""; return; }
    wrap.hidden = false;
    wrap.innerHTML = `<span class="lbl">${esc(t("library.history"))}</span>` + searches.map((s) => `<button type="button" class="recent-chip" data-recent="${esc(s.id)}" title="${esc(s.query)}">${esc(PD.truncate(s.query, 26))}</button>`).join("");
    $$(".recent-chip", wrap).forEach((b) => b.addEventListener("click", () => APP.loadStoredSearch(b.dataset.recent)));
  }

  // ------------------------------------------------------------------
  // Search
  // ------------------------------------------------------------------
  let searchToken = 0;
  function cleanPayload(p) {
    const out = { query: p.query, sort: p.sort || "relevance" };
    if (p.choice && p.choice.id) out.choice = { id: p.choice.id, label: p.choice.label || "", query: p.choice.query || undefined };
    if (p.skip_clarification) out.skip_clarification = true;
    if (p.since !== undefined && p.since !== null && p.since !== "") out.since = Number(p.since);
    if (p.until !== undefined && p.until !== null && p.until !== "") out.until = Number(p.until);
    if (p.peer_reviewed_only) out.peer_reviewed_only = true;
    return out;
  }
  function termsQueryFor(resp) {
    if (!resp) return "";
    if ((resp.language || "en") === "zh") return resp.original_query || resp.resolved_query || "";
    return resp.search_query || resp.resolved_query || resp.original_query || "";
  }
  APP.fetchTermsFor = async function (resp) {
    if (!resp) return;
    const lang = resp.language || "en";
    const q = termsQueryFor(resp);
    PD.state.lastSearchForTerms = { query: q, lang };
    if (!q || !(resp.terms_seed || []).length) { V.renderTermsFor(resp, []); return; }
    const key = lang + "|" + q;
    let terms = PD.state.termCache.get(key);
    if (!terms) {
      try {
        const data = await PD.api("/terms", PD.jsonRequest("POST", { query: q, language: lang }));
        terms = data.terms || [];
      } catch { terms = []; }
      PD.state.termCache.set(key, terms);
    }
    if (PD.state.response && PD.state.response.search_id === resp.search_id && PD.state.view === "find") V.renderTermsFor(resp, terms);
  };

  function renderSearchError(message, query, payload) {
    V.showWorkspace(); V.finishBusy();
    const results = $("#results-area"), clarify = $("#clarify-panel"), empty = $("#find-empty");
    if (results) results.hidden = true; if (clarify) clarify.hidden = true; if (!empty) return;
    empty.hidden = false;
    empty.innerHTML = `<div class="big-glyph">!</div><h2>${esc(PD.state.lang === "zh" ? "这次检索没有完成" : "That search didn't finish")}</h2><p>${esc(message)}</p>
      <p>${esc(PD.state.lang === "zh" ? "你的问题还在输入框里，可以直接重试或修改。" : "Your question is still in the search box — retry, or edit it.")}</p>
      <div class="row"><button type="button" class="pill black" id="err-retry">${esc(PD.state.lang === "zh" ? "重试" : "Try again")}</button><button type="button" class="box" id="err-edit">${esc(t("results.edit"))}</button><button type="button" class="box" id="err-home">${esc(t("empty.home"))}</button></div>`;
    const qi = $("#query-input"); if (qi) qi.value = query;
    $("#err-retry", empty)?.addEventListener("click", () => APP.runSearch(query, payload));
    $("#err-edit", empty)?.addEventListener("click", () => APP.editQuestion(query));
    $("#err-home", empty)?.addEventListener("click", () => APP.goHome());
    const status = $("#find-status"); if (status) status.innerHTML = `<span>${esc(message)}</span>`;
  }

  APP.runSearch = async function (query, opts = {}) {
    query = String(query || "").trim(); if (!query) { APP.editQuestion(""); return; }
    if (pendingSearch) return;
    const payload = cleanPayload({
      query,
      sort: opts.sort !== undefined ? opts.sort : (PD.state.lastPayload && opts.keepContext !== false ? PD.state.lastPayload.sort : "relevance") || "relevance",
      choice: opts.choice !== undefined ? opts.choice : (opts.keepContext ? PD.state.lastPayload && PD.state.lastPayload.choice : undefined),
      skip_clarification: opts.skip !== undefined ? opts.skip : (opts.keepContext ? Boolean(PD.state.lastPayload && PD.state.lastPayload.skip_clarification) : false),
      since: opts.since !== undefined ? opts.since : (opts.keepContext && PD.state.lastPayload ? PD.state.lastPayload.since : undefined),
      until: opts.until !== undefined ? opts.until : (opts.keepContext && PD.state.lastPayload ? PD.state.lastPayload.until : undefined),
      peer_reviewed_only: opts.peer_reviewed_only !== undefined ? opts.peer_reviewed_only : (opts.keepContext && PD.state.lastPayload ? PD.state.lastPayload.peer_reviewed_only : false),
    });
    const token = ++searchToken;
    pendingSearch = true;
    const controller = new AbortController();
    PD.state.searchController = controller;
    const displayInput = opts.displayInput !== undefined ? opts.displayInput : query;
    APP.showFindOnly();
    V.beginSearch(query, displayInput);
    const qi = $("#query-input"); if (qi) qi.value = displayInput;
    if (PD.companion) PD.companion.wake();
    try {
      const resp = await PD.searchStream(payload, {
        signal: controller.signal,
        onEvent: (ev) => { if (token !== searchToken) return; if (ev.type === "done") return; V.liveEvent(ev); },
      });
      if (token !== searchToken) return;
      pendingSearch = false; PD.state.searchController = null;
      PD.state.questionLang = resp.language || PD.state.questionLang || PD.state.lang;
      PD.state.lastPayload = payload;
      if (resp.status === "clarify") {
        PD.state.response = resp;
        V.renderClarify(resp);
      } else if (resp.status === "error") {
        const msg = (resp.error && resp.error.message) || resp.message || t("error.generic");
        const isTransient = ["internal_error", "sources_unavailable", "service_unavailable", "tool_failure"].includes((resp.error || {}).code);
        if (resp.error && resp.error.code === "invalid_query") V.renderClarify({ ...resp, status: "clarify", message: msg, original_query: resp.original_query || query, options: [], skip_label: "", custom_label: t("results.edit") });
        else renderSearchError(msg, query, { ...opts, displayInput });
        if (PD.companion) PD.companion.setBookmarks([], null);
      } else {
        PD.state.response = resp;
        if (resp.status === "ok" && (resp.results || []).length) V.renderResults(resp);
        else { V.renderEmpty(resp); if (PD.companion) PD.companion.setBookmarks([], null); }
      }
      APP.refreshLibrary();
      const qi2 = $("#query-input"); if (qi2) qi2.value = displayInput;
    } catch (err) {
      if (token !== searchToken) return;
      pendingSearch = false; PD.state.searchController = null;
      V.finishBusy();
      if (err.name === "AbortError") {
        const status = $("#find-status"); if (status) status.innerHTML = `<span>${esc(t("stop.done"))}</span>`;
        PD.toast(PD.state.lang === "zh" ? "已停止本次实时查看" : "Live search stopped");
        const qi = $("#query-input"); if (qi && !qi.value.trim()) { qi.value = displayInput; }
        if (PD.companion) PD.companion.show(null, t("stop.done"), { duration: 3200, silent: true });
      } else {
        const fe = PD.friendlyError(err);
        renderSearchError(fe.message, query, { ...opts, displayInput });
      }
    }
  };
  APP.stopSearch = function () { if (PD.state.searchController) { try { PD.state.searchController.abort(); } catch { /* ignore */ } } };
  APP.chooseClarify = function (resp, optId, label) {
    const payloadOpts = {
      choice: { id: optId, label },
      skip: false,
      displayInput: resp.original_query || "",
      since: resp.since !== null && resp.since !== undefined ? resp.since : undefined,
      until: resp.until !== null && resp.until !== undefined ? resp.until : undefined,
      sort: (PD.state.lastPayload && PD.state.lastPayload.sort) || "relevance",
      peer_reviewed_only: Boolean(PD.state.lastPayload && PD.state.lastPayload.peer_reviewed_only),
      keepContext: false,
      language: resp.language,
    };
    APP.runSearch(resp.original_query, payloadOpts);
  };
  APP.skipClarify = function (resp) {
    APP.runSearch(resp.original_query, {
      skip: true, choice: undefined, displayInput: resp.original_query || "",
      since: resp.since !== null && resp.since !== undefined ? resp.since : undefined,
      until: resp.until !== null && resp.until !== undefined ? resp.until : undefined,
      sort: (PD.state.lastPayload && PD.state.lastPayload.sort) || "relevance",
      keepContext: false, language: resp.language,
    });
  };
  APP.retryBroader = function (resp) { APP.runSearch(resp.original_query, { skip: true, displayInput: resp.original_query, keepContext: false }); };
  APP.editQuestion = function (q) {
    const homeVisible = !$("#home").hidden;
    if (homeVisible) { const hi = $("#hero-input"); if (hi) { hi.value = q || ""; hi.focus(); hi.setSelectionRange(hi.value.length, hi.value.length); if (hi.value.trim()) hi.dispatchEvent(new Event("input")); } return; }
    const qi = $("#query-input"); if (qi) { qi.value = q || ""; qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }
  };
  APP.clearFiltersAndRetry = function () {
    const p = PD.state.lastPayload; if (!p) return;
    APP.runSearch(p.query, { sort: p.sort, choice: p.choice, skip: p.skip_clarification, since: undefined, until: undefined, peer_reviewed_only: false, displayInput: (PD.state.response && PD.state.response.original_query) || p.query, keepContext: false });
  };
  APP.applyControls = function (patch) {
    const p = PD.state.lastPayload; if (!p) return;
    const q = (PD.state.response && PD.state.response.original_query) || p.query;
    APP.runSearch(q, {
      sort: "sort" in patch ? patch.sort : p.sort, choice: p.choice, skip: p.skip_clarification,
      since: "since" in patch ? patch.since : p.since, until: "until" in patch ? patch.until : p.until,
      peer_reviewed_only: "peer_reviewed_only" in patch ? patch.peer_reviewed_only : p.peer_reviewed_only,
      displayInput: q, keepContext: false,
    });
  };
  APP.loadStoredSearch = async function (id) {
    try {
      const resp = await PD.api("/searches/" + encodeURIComponent(id));
      APP.showFindOnly();
      PD.state.lastPayload = cleanPayload({
        ...resp, query: resp.original_query, skip_clarification: resp.broad,
        choice: resp.choice_id ? { id: resp.choice_id, label: resp.choice_label } : undefined,
      });
      PD.state.response = resp; PD.state.questionLang = resp.language || PD.state.questionLang || PD.state.lang;
      if (location.hash !== "#/find") history.replaceState(null, "", "#/find");
      document.querySelectorAll("#view-find").forEach(() => {});
      $("#view-compare").hidden = true; $("#view-library").hidden = true; $("#view-preferences").hidden = true; $("#view-find").hidden = false;
      PD.state.view = "find"; setNav("find");
      if (resp.status === "clarify") V.renderClarify(resp);
      else if (resp.results && resp.results.length) V.renderResults(resp);
      else if (resp.status === "error") renderSearchError((resp.error && resp.error.message) || resp.message, resp.original_query || resp.query || "", {});
      else V.renderEmpty(resp);
      const qi = $("#query-input"); if (qi) qi.value = resp.original_query || "";
      APP.refreshLibrary();
    } catch (err) { PD.toast(PD.friendlyError(err).message); }
  };

  // ------------------------------------------------------------------
  // Sheet / save / notes / compare
  // ------------------------------------------------------------------
  APP.openPaper = function (paperId, opener, opts = {}) { if (!paperId) return; return V.openPaper(paperId, opener, opts); };

  APP.toggleSave = async function (paper, sourceEl) {
    if (!paper || !paper.id) return null;
    const id = paper.id; const saved = PD.state.savedIds.has(id);
    try {
      if (saved) {
        await PD.api("/library/" + encodeURIComponent(id), { method: "DELETE" });
        PD.state.savedIds.delete(id);
        PD.state.library = await APP.refreshLibrary();
        V.syncResultButtons();
        PD.toast(t("detail.unsaved"));
        return false;
      }
      await PD.api("/library", PD.jsonRequest("POST", { paper_id: id }));
      PD.state.savedIds.add(id); V.remember([paper]);
      PD.state.library = await APP.refreshLibrary();
      const el = (sourceEl && sourceEl.closest && sourceEl.closest(".result-item, .lib-card, .sheet-actions")) || sourceEl;
      if (PD.homeEngine && PD.homeEngine.flyToShelf) PD.homeEngine.flyToShelf(paper, el || null);
      if (PD.companion) PD.companion.show("saved", t("companion.saved"), { duration: 3000, silent: true });
      V.syncResultButtons();
      return true;
    } catch (err) { PD.toast(PD.friendlyError(err).message); return null; }
  };
  APP.saveNote = async function (paperId, note) {
    try {
      if (!PD.state.savedIds.has(paperId)) {
        await PD.api("/library", PD.jsonRequest("POST", { paper_id: paperId }));
        PD.state.savedIds.add(paperId);
      }
      await PD.api("/library/" + encodeURIComponent(paperId), PD.jsonRequest("PATCH", { note: String(note || "") }));
      PD.state.library = await APP.refreshLibrary();
      V.syncSheetButtons();
      return true;
    } catch (err) { PD.toast(PD.friendlyError(err).message); return false; }
  };
  APP.setCompareSlot = function (slot, paper, sourceEl, opts = {}) {
    if (!paper || !paper.id) return;
    const cmp = PD.state.compare; const other = slot === "a" ? "b" : "a"; const id = paper.id;
    if (cmp[slot] === id) { cmp[slot] = null; delete cmp.details[slot]; cmp.id = null; V.syncResultButtons(); V.syncSheetButtons(); if (PD.state.view === "compare") V.renderCompare(); return; }
    if (cmp[other] === id) { PD.toast(t("compare.needTwo")); return; }
    V.remember([paper]);
    cmp[slot] = id; delete cmp.details[slot]; cmp.id = null;
    if (cmp.a && cmp.b) {
      if (PD.state.view === "compare") { V.renderCompare(); }
      else if (opts.fromSheet) { V.closeSheet(true); APP.navigate("compare"); }
      else { APP.navigate("compare"); }
      setTimeout(() => { if (PD.companion) PD.companion.show("compare", t("companion.compare"), { duration: 3600, silent: true }); }, 120);
    } else {
      V.syncResultButtons(); V.syncSheetButtons();
      PD.toast(PD.state.lang === "zh" ? `已设为 ${slot.toUpperCase()}，再选另一篇论文。` : `Set as ${slot.toUpperCase()} — now pick a second paper.`);
      if (PD.state.view === "compare") V.renderCompare();
    }
  };
  APP.pickCompare = function (slot, id) {
    const cmp = PD.state.compare; const other = slot === "a" ? "b" : "a";
    if (!id) { cmp[slot] = null; delete cmp.details[slot]; cmp.id = null; V.renderCompare(); return; }
    if (cmp[other] === id) { PD.toast(t("compare.needTwo")); V.renderCompare(); return; }
    cmp[slot] = id; delete cmp.details[slot]; cmp.id = null;
    const p = V.paperOf(id); if (p) V.remember([p]);
    V.renderCompare();
  };
  APP.swapCompare = function () {
    const cmp = PD.state.compare; if (!cmp.a || !cmp.b) return;
    const d = cmp.details || {};
    [cmp.a, cmp.b] = [cmp.b, cmp.a];
    cmp.details = { a: d.b || null, b: d.a || null };
    V.renderCompare();
  };
  APP.searchFromFocus = function (prompt, rect, vol) {
    // Reference-A paper transition from the focused book cover into the search workspace.
    if (PD.home && PD.home.isOpen && PD.home.isOpen()) PD.home.closeFocus(true);
    const cover = $("#page-cover");
    if (cover && rect && !PD.reducedMotion.matches) {
      cover.hidden = false;
      const top = Math.max(0, rect.top), left = Math.max(0, rect.left), right = Math.max(0, window.innerWidth - rect.right), bottom = Math.max(0, window.innerHeight - rect.bottom);
      cover.getAnimations().forEach((a) => a.cancel());
      try {
        const anim = cover.animate([
          { clipPath: `inset(${top}px ${right}px ${bottom}px ${left}px round 3px)`, transform: "rotate(-2deg)" },
          { clipPath: "inset(0px 0px 0px 0px round 0px)", transform: "rotate(0deg)" },
        ], { duration: 820, easing: "cubic-bezier(.76,0,.18,1)", fill: "both" });
        setTimeout(() => { cover.hidden = true; try { anim.cancel(); } catch { /* ignore */ } }, 840);
      } catch { cover.hidden = true; }
    }
    // The search begins once the paper sheet has mostly unfolded.
    setTimeout(() => APP.runSearch(prompt, { sort: "relevance", keepContext: false }), PD.reducedMotion.matches ? 0 : 480);
  };
  V.closeSheetIfAny = function () {};

  // ------------------------------------------------------------------
  // Events & controls
  // ------------------------------------------------------------------
  function bindEvents() {
    window.addEventListener("hashchange", route);
    $("#lang-toggle")?.addEventListener("click", () => PD.setLang(PD.state.lang === "en" ? "zh" : "en"));
    $("#theme-toggle")?.addEventListener("click", () => {
      const order = ["system", "light", "dark"]; const next = order[(order.indexOf(PD.state.theme) + 1) % order.length];
      PD.applyTheme(next); PD.toast(t("prefs.theme") + ": " + t("theme." + (next === "system" ? "auto" : next)), 1800);
    });
    $$(".nav-link[data-nav]").forEach((b) => b.addEventListener("click", () => APP.navigate(b.dataset.nav)));
    // hero CTA handled in home.js; compact search
    $("#compact-search")?.addEventListener("submit", (e) => {
      e.preventDefault(); const qi = $("#query-input"); const q = qi ? qi.value.trim() : ""; if (!q) { if (qi) qi.focus(); return; }
      APP.runSearch(q, { keepContext: false, displayInput: q });
    });
    $("#back-home")?.addEventListener("click", () => APP.goHome());
    $("#search-stop")?.addEventListener("click", () => APP.stopSearch());
    $("#query-input")?.addEventListener("focus", () => { if (PD.companion) PD.companion.show("listen", t("companion.listening"), { duration: 3000, silent: true }); });
    // Result-side controls
    $("#sort-tabs")?.addEventListener("click", (e) => { const b = e.target.closest("[data-sort]"); if (b) APP.applyControls({ sort: b.dataset.sort }); });
    $("#year-filter")?.addEventListener("change", (e) => {
      const v = e.target.value; const now = new Date().getFullYear(); const cy = $("#custom-years");
      if (cy) cy.hidden = v !== "custom";
      if (v === "all") APP.applyControls({ since: undefined, until: undefined });
      else if (v === "5") APP.applyControls({ since: now - 4, until: now });
      else if (v === "10") APP.applyControls({ since: now - 9, until: now });
      else { const f = $("#year-from"); if (f) f.focus(); }
    });
    $("#apply-years")?.addEventListener("click", () => {
      const a = parseInt($("#year-from")?.value, 10), b = parseInt($("#year-to")?.value, 10);
      const okA = Number.isFinite(a), okB = Number.isFinite(b);
      if (!okA && !okB) { PD.toast(PD.state.lang === "zh" ? "请输入起始或结束年份" : "Enter a start or end year"); return; }
      if (okA && okB && a > b) { PD.toast(PD.state.lang === "zh" ? "起始年份不能晚于结束年份" : "Start year cannot be after end year"); return; }
      APP.applyControls({ since: okA ? a : undefined, until: okB ? b : undefined });
    });
    $("#peer-filter")?.addEventListener("click", (e) => { const on = e.currentTarget.getAttribute("aria-pressed") === "true"; APP.applyControls({ peer_reviewed_only: !on }); });
    $("#load-more")?.addEventListener("click", () => V.loadMore());
    $("#edit-query")?.addEventListener("click", (e) => { const q = e.currentTarget.dataset.q || (PD.state.response && PD.state.response.original_query) || ($("#query-input") && $("#query-input").value) || ""; APP.editQuestion(q); });
    // Quick read / filters global keydown
    document.addEventListener("keydown", (e) => {
      const tag = (e.target.tagName || "").toLowerCase(); if (["input", "textarea", "select"].includes(tag) || e.target.isContentEditable) return;
      if (PD.state.view === "find" && PD.state.workspace && e.key === "/" && !V.isSheetOpen()) {
        e.preventDefault(); const qi = $("#query-input"); if (qi) { qi.focus(); qi.select(); }
      }
    });
    // Language re-render
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
      if (PD.state.theme === "system") PD.applyTheme("system", { silent: true });
    });
    PD.on("langchange", () => {
      PD.applyTheme(PD.state.theme, { silent: true });
      const qi = $("#query-input"); if (qi) { qi.placeholder = t("home.searchPlaceholder"); qi.setAttribute("aria-label", t("home.searchLabel")); }
      const v = PD.state.view;
      if (v === "find" && PD.state.workspace) {
        const resp = PD.state.response;
        if (resp && resp.status === "clarify" && !$("#clarify-panel").hidden) V.renderClarify(resp);
        else if (resp && resp.status === "ok" && resp.results && resp.results.length) { V.renderResults(resp); }
        else if (resp && !$("#find-empty").hidden) V.renderEmpty(resp);
      } else if (v === "compare") V.renderCompare();
      else if (v === "library") V.renderLibrary();
      else if (v === "preferences") V.renderPreferences();
      updateRecent();
    });
  }

  // ------------------------------------------------------------------
  // Init
  // ------------------------------------------------------------------
  async function init() {
    PD.applyTheme(PD.state.theme, { silent: true });
    PD.applyStaticText();
    PD.home.init();
    PD.companion.bind();
    bindEvents();
    V.bindResultList();
    const qi = $("#query-input"); if (qi) { qi.placeholder = t("home.searchPlaceholder"); qi.setAttribute("aria-label", t("home.searchLabel")); }
    // initial hero line rise
    if (!PD.reducedMotion.matches) requestAnimationFrame(() => PD.maskIn(document, ".hero-title .line-inner", { delay: 120, step: 90, duration: 860 }));
    let view = curView();
    if (!location.hash) history.replaceState(null, "", "#/find");
    route();
    refreshHealth();
    if (view === "library") return; // route() already requested the current shelf.
    await APP.refreshLibrary();
    if (PD.state.view === "find" && !PD.state.workspace) updateRecent();
    // Deep-link to compare after library loaded
    if (PD.state.view === "compare") V.renderCompare();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
