/* Paper Den v2 views: find workspace, terms, paper sheet, compare, library, preferences. */
(function () {
  "use strict";
  const PD = window.PD;
  const { $, $$, esc, t } = PD;
  const SOURCE_ORDER = ["openalex", "crossref", "arxiv", "pubmed"];
  const SOURCE_LABEL = { openalex: "OpenAlex", crossref: "Crossref", arxiv: "arXiv", pubmed: "PubMed" };
  const DIMS = ["object", "methods", "results", "limitations"];
  const V = (PD.views = PD.views || {});
  let qrToken = 0, sheetToken = 0, sheetAbort = null, sheetOpen = false, sheetOpener = null, sheetPaperId = null, sheetDetail = null;
  let compareToken = 0;

  function cache() { return PD.state.paperCache || (PD.state.paperCache = new Map()); }
  function remember(papers) {
    (papers || []).forEach((p) => { if (p && p.id) cache().set(p.id, p); });
  }
  V.remember = remember;
  function paperOf(id) { return cache().get(id) || ((PD.state.library.papers || []).find((it) => it.paper_id === id || (it.paper && it.paper.id === id)) || {}).paper || null; }
  V.paperOf = paperOf;
  function typeLabel(p) { return t("type." + (p.type || "other")); }
  function qLang() { return PD.state.questionLang || PD.state.lang; }

  function tagsHTML(p, opts = {}) {
    let html = `<span class="tag">${esc(typeLabel(p))}</span>`;
    if (p.is_offline) html += `<span class="tag offline">${esc(PD.state.lang === "zh" ? "离线样例" : "Offline sample")}</span>`;
    if (p.peer_reviewed === true) html += `<span class="tag green">${esc(t("badge.peer"))}</span>`;
    else if (p.peer_reviewed === false) html += `<span class="tag">${esc(p.type === "preprint" ? t("badge.preprint") : (PD.state.lang === "zh" ? "非同行评审" : "Not peer-reviewed"))}</span>`;
    if (p.is_oa) html += `<span class="tag blue">${esc(t("badge.oa"))}</span>`;
    if (opts.titleOnly && !p.abstract) html += `<span class="tag">${esc(t("badge.titleOnly"))}</span>`;
    return html;
  }
  function metaText(p) {
    const bits = [];
    if (p.year) bits.push(String(p.year));
    if (p.venue) bits.push(p.venue);
    if (p.cited_by_count !== null && p.cited_by_count !== undefined) bits.push((PD.state.lang === "zh" ? "被引 " : "Cited by ") + p.cited_by_count);
    return bits;
  }
  function whyHTML(p) {
    const why = Array.isArray(p.why_matched) ? p.why_matched.slice(0, 5) : [];
    if (!why.length) return "";
    return `<div class="result-why"><b>${esc(t("why.label"))}</b>${why.map((w) => `<span class="why-term">${esc(w)}</span>`).join("")}</div>`;
  }
  function dateText(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
    const months = t("months").split(",");
    return PD.state.lang === "zh" ? `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日` : `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  }

  // ------------------------------------------------------------------
  // Find: home / workspace visibility
  // ------------------------------------------------------------------
  V.showFindHome = function () {
    const ws = $("#find-workspace"), home = $("#home");
    if (ws) ws.hidden = true; if (home) home.hidden = false;
    document.body.classList.add("at-home", "home-visible");
    document.body.classList.remove("modal-open");
    document.body.dataset.view = "find";
    PD.state.searches = false;
    PD.state.workspace = false;
    PD.homeEngine.enter();
  };
  V.showWorkspace = function () {
    const home = $("#home"), ws = $("#find-workspace");
    if (home) home.hidden = true; if (ws) ws.hidden = false;
    document.body.classList.remove("at-home", "home-visible");
    PD.state.workspace = true;
    PD.homeEngine.leave();
    window.scrollTo(0, 0);
  };

  // ------------------------------------------------------------------
  // Find: live status
  // ------------------------------------------------------------------
  V.beginSearch = function (q, displayQuery) {
    V.showWorkspace();
    const clarify = $("#clarify-panel"), results = $("#results-area"), empty = $("#find-empty"), status = $("#find-status");
    if (clarify) clarify.hidden = true;
    if (results) results.hidden = true;
    if (empty) empty.hidden = true;
    const qi = $("#query-input"); if (qi && q !== undefined && !qi.matches(":focus")) qi.value = displayQuery !== undefined ? displayQuery : q;
    const stop = $("#search-stop"), submit = $("#query-submit");
    if (stop) stop.hidden = false; if (submit) submit.hidden = true;
    PD.state.liveSources = {};
    if (status) {
      status.innerHTML = `<span class="loader"><i></i>${esc(t("search.working"))}</span><span class="sources">${SOURCE_ORDER.map((s) => `<span class="src-pill" data-src="${s}">${SOURCE_LABEL[s]}</span>`).join("")}</span>`;
    }
    if (PD.companion) PD.companion.setBookmarks([], null);
  };
  V.liveEvent = function (ev) {
    if (!ev) return;
    if (ev.type === "tool_call") {
      const pill = $(`#find-status .src-pill[data-src="${ev.tool}"]`);
      PD.state.liveSources = PD.state.liveSources || {};
      PD.state.liveSources[ev.tool] = ev;
      if (pill) {
        pill.classList.toggle("done", ev.status === "completed");
        pill.classList.toggle("fail", ev.status === "failed");
        pill.textContent = ev.status === "running" ? SOURCE_LABEL[ev.tool] + "…" : ev.status === "failed" ? SOURCE_LABEL[ev.tool] + " ×" : `${SOURCE_LABEL[ev.tool]} ${ev.hits}`;
      }
    } else if (ev.type === "node_start") {
      const loader = $("#find-status .loader");
      if (loader) { const map = { planner: "planner", researcher: "researcher", evaluator: "evaluator", responder: "responder", error_handler: "error_handler" }; loader.lastChild.textContent = t("node." + (map[ev.node] || "planner")) + " · " + t("node." + (map[ev.node] || "planner") + ".desc"); }
    }
  };
  V.finishBusy = function () {
    const stop = $("#search-stop"), submit = $("#query-submit");
    if (stop) stop.hidden = true; if (submit) submit.hidden = false;
  };
  function renderSourcePills(resp) {
    const counts = resp.source_counts || {};
    const pills = SOURCE_ORDER.map((s) => {
      const n = counts[s];
      if (n === undefined) {
        const failed = Object.keys(resp.stats || {}).length && (resp.status === "error");
        return `<span class="src-pill ${failed ? "fail" : ""}">${SOURCE_LABEL[s]}${failed ? " ×" : ""}</span>`;
      }
      return `<span class="src-pill done">${SOURCE_LABEL[s]} ${n}</span>`;
    }).join("");
    const bits = [];
    if (resp.search_query && resp.search_query.toLowerCase() !== String(resp.original_query || "").toLowerCase()) bits.push((PD.state.lang === "zh" ? "实际查询：" : "Searched as: ") + resp.search_query);
    if (resp.offline_fallback) bits.push(t("status.offline"));
    if (resp.from_history) bits.push(t("status.fromHistory"));
    const status = $("#find-status");
    if (status) status.innerHTML = `<span class="sources">${pills}</span>${bits.length ? `<span>${esc(bits.join(" · "))}</span>` : ""}`;
  }
  V.renderSourcePills = renderSourcePills;

  function statusError(err) {
    V.finishBusy();
    const status = $("#find-status");
    if (status) status.innerHTML = `<span>${esc(err.message || t("error.generic"))}</span>`;
  }
  V.statusError = statusError;

  // ------------------------------------------------------------------
  // Find: clarification
  // ------------------------------------------------------------------
  V.renderClarify = function (resp) {
    V.showWorkspace();
    const clarify = $("#clarify-panel"), results = $("#results-area"), empty = $("#find-empty");
    if (results) results.hidden = true; if (empty) empty.hidden = true;
    if (!clarify) return;
    const opts = resp.options || [];
    clarify.hidden = false;
    clarify.dataset.searchId = resp.search_id || "";
    clarify.innerHTML = `
      <div class="clarify-kicker lbl">${esc(t("search.clarifyKicker"))}</div>
      <div class="rise-mask"><h2 class="clarify-q rise">${esc(resp.message)}</h2></div>
      <p class="clarify-orig">${esc(t("search.clarifyOrig", { q: resp.original_query }))}</p>
      <div class="clarify-options">
        ${opts.map((o, i) => `<button type="button" class="clarity-choice" data-opt="${esc(o.id)}"><span class="num">0${i + 1}</span><span>${esc(o.label)}</span></button>`).join("")}
      </div>
      <div class="clarify-foot">
        <button type="button" class="clarify-skip" data-clarify-skip>${esc(resp.skip_label || t("search.skip"))}</button>
        <button type="button" class="box" data-clarify-edit>${esc(resp.custom_label || t("search.edit"))}</button>
      </div>`;
    const qi = $("#query-input"); if (qi) qi.value = resp.original_query || "";
    const status = $("#find-status");
    if (status) status.innerHTML = `<span>${esc(PD.state.lang === "zh" ? "先确认方向，不会消耗检索请求。" : "Pick a direction first — nothing has been searched yet.")}</span>`;
    V.finishBusy();
    clarify.onclick = (e) => {
      const c = e.target.closest(".clarity-choice");
      if (c) {
        const opt = opts.find((o) => String(o.id) === c.dataset.opt);
        PD.app.chooseClarify(resp, c.dataset.opt, opt ? opt.label : "");
        return;
      }
      if (e.target.closest("[data-clarify-skip]")) { PD.app.skipClarify(resp); return; }
      if (e.target.closest("[data-clarify-edit]")) { PD.app.editQuestion(resp.original_query || ""); }
    };
    PD.maskIn(clarify, ".rise", { delay: 30, step: 0, duration: 620 });
    PD.announce(resp.message + " " + opts.map((o) => o.label).join(", "));
  };

  // ------------------------------------------------------------------
  // Find: results
  // ------------------------------------------------------------------
  function yearFilterState(resp) {
    const now = new Date().getFullYear();
    const s = resp.since, u = resp.until;
    if (s == null && u == null) return { select: "all", from: now - 4, to: now };
    if (s === now - 4 && u === now) return { select: "5", from: s, to: u };
    if (s === now - 9 && u === now) return { select: "10", from: s, to: u };
    return { select: "custom", from: s != null ? s : "", to: u != null ? u : "" };
  }
  function syncControls(resp) {
    $$("#sort-tabs .box").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sort === (resp.sort || "relevance"))));
    const yf = $("#year-filter"), st = yearFilterState(resp);
    if (yf) yf.value = st.select;
    const cy = $("#custom-years"), from = $("#year-from"), to = $("#year-to");
    if (cy) cy.hidden = st.select !== "custom";
    if (from) from.value = st.from;
    if (to) to.value = st.to;
    const peer = $("#peer-filter"); if (peer) peer.setAttribute("aria-pressed", String(Boolean(resp.peer_reviewed_only)));
  }
  const say = (cn, en) => PD.state.lang === "zh" ? cn : en;
  let source, filters, matches = [];
  function paintMatches(patch = {}) {
    Object.assign(filters, patch);
    matches = Research.filter(source.results, filters);
    syncControls(filters);
    const list = $("#results-list");
    PD.state.visibleCount = 10;
    list.innerHTML = matches.slice(0, 10).map((p,i) => resultItemHTML(p,i+1)).join("");
    $("#load-more").hidden = matches.length <= 10;
    $("#match-count").textContent = matches.length + " / " + source.results.length + say(" 篇", " papers");
    $("#no-match").hidden = matches.length > 0;
    for (const b of $$("[data-narrow]")) b.setAttribute("aria-pressed", String(!!filters[b.dataset.narrow]));
    if (PD.companion) PD.companion.setBookmarks(matches.slice(0,4), p => PD.app.openPaper(p.id,null));
    $("#results-gallery").onclick = () => PD.studio.showGallery({ results: {...source, results: matches, sort: filters.sort} });
    $("#results-gallery").disabled = !matches.length;
    V.syncResultButtons();
  }
  V.filterResults = paintMatches;
  function narrow(resp) {
    if (source !== resp) {
      PD.state.resultsY = 0;
      source = resp;
      filters = {sort: resp.sort || "relevance", since: resp.since, until: resp.until, peer_reviewed_only: resp.peer_reviewed_only};
    }
    let bar = $("#narrow");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "narrow";
      $("#results-list").before(bar);
    }
    const prompt = say("在结果中找标题、作者或关键词", "Filter by title, author or keyword");
    bar.innerHTML = `<input type="search" aria-label="${prompt}" placeholder="${prompt}" value="${esc(filters.text || "")}">
      <button class="box" data-narrow="oa">${say("开放获取","Open access")}</button>
      <button class="box" data-narrow="review">${say("综述","Reviews")}</button>
      <span id="match-count" role="status"></span>
      <button class="box" id="reset-local">${say("重置筛选","Reset")}</button>
      <button class="box" id="search-again">${say("按年份、同行评审和排序重新检索","Search sources by year, peer review and order")}</button>
      <p id="no-match" hidden>${say("当前结果没有匹配项。请放宽筛选，或修改上方检索词。","No matches here. Reset filters or change your search.")}</p>`;
    const input = $("input",bar);
    input.oninput = () => paintMatches({text: input.value});
    for (const b of $$("[data-narrow]",bar)) b.onclick = () => paintMatches({[b.dataset.narrow]: !filters[b.dataset.narrow]});
    $("#reset-local").onclick = () => {
      filters = {sort:"relevance", since:undefined, until:undefined, peer_reviewed_only:false};
      input.value = "";
      paintMatches();
    };
    $("#search-again").onclick = () => PD.app.applyControls({since:undefined, until:undefined, peer_reviewed_only:false, ...filters});
    paintMatches();
  }

  function choose(p) {
    const cmp = PD.state.compare;
    const slot = cmp.a === p.id ? "a" : cmp.b === p.id ? "b" : !cmp.a ? "a" : !cmp.b ? "b" : null;
    if (!slot) return PD.toast(say("已选两篇，请先移除一篇。","Remove one paper before adding another."));
    PD.app.setCompareSlot(slot, p);
  }
  function syncSelection() {
    const {a,b} = PD.state.compare;
    const selected = [a,b].filter(Boolean);
    for (const button of $$("[data-choose]")) {
      const active = selected.includes(button.dataset.choose);
      button.setAttribute("aria-pressed", String(active));
      button.textContent = active ? say("✓ 已选 · 移除","✓ Remove") : say("＋ 加入对比","+ Compare");
    }
    let tray = $("#compare-tray");
    if (!tray) {
      tray = document.createElement("aside");
      tray.id = "compare-tray";
      document.body.append(tray);
    }
    tray.hidden = !selected.length || !((PD.state.view === "find" && PD.state.workspace && !$("#results-area").hidden)
      || (PD.state.view === "library" && !$("#den-list").hidden));
    if (!tray.hidden) {
      tray.innerHTML = `<strong>${say("待对比","Compare")} · ${selected.length}/2</strong>
        ${selected.map(id => `<button data-remove="${esc(id)}" title="${esc(paperOf(id)?.title || "")}"><span>${esc(paperOf(id)?.title || id)}</span> ×</button>`).join("")}
        ${selected.length === 1 ? `<span>${say("再选一篇","Pick one more")}</span>` : ""}
        <button class="pill cobalt" data-start ${selected.length < 2 ? "disabled" : ""}>${say("开始对比","Compare now")}</button>`;
      for (const btn of $$("[data-remove]",tray)) btn.onclick = () => choose({id:btn.dataset.remove});
      $("[data-start]",tray).onclick = () => PD.app.navigate("compare");
    }
    const start = $("#sheet-start");
    if (start) start.hidden = selected.length !== 2;
  }
  V.syncSelection = syncSelection;

  async function preview(p, button, box) {
    if (box.childNodes.length) {
      box.hidden = !box.hidden;
    } else {
      box.hidden = false;
      button.disabled = true;
      box.textContent = t("common.loading");
      try {
        const qr = await PD.api("/papers/" + encodeURIComponent(p.id) + "/quick-read",
          PD.jsonRequest("POST", {language: PD.state.lang}));
        const parts = qr.parts || [];
        box.innerHTML = parts.map(part => `<p><b>${esc(part.label)}</b> ${esc(part.text)}</p>`).join("") +
          `<small>${esc(qr.note || "")}</small>`;
      } catch (error) {
        box.replaceChildren();
        box.hidden = true;
        PD.toast(PD.friendlyError(error).message);
      } finally { button.disabled = false; }
    }
    button.setAttribute("aria-expanded",String(!box.hidden));
    button.textContent = box.hidden ? say("速读","Quick read") : say("收起","Collapse");
  }

  function resultItemHTML(p, num) {
    const abstract = Research.excerpt(p);
    const pdf = PD.safeUrl(p.pdf_url);
    const snippet = abstract
      ? `<p class="result-snippet clamp" data-role="snippet"><b>${say("摘要摘录","Abstract")}</b> ${esc(abstract)}</p>
        <div class="result-brief" hidden aria-live="polite"></div>`
      : `<p class="result-titleonly">${esc(t("badge.titleOnly"))} — ${esc(PD.state.lang === "zh" ? "没有摘要，仅作为书目线索，未据此判断结论。" : "No abstract was available; shown as a bibliographic lead, its findings were not assessed.")}</p>`;
    const meta = metaText(p);
    const authors = PD.formatAuthors(p.authors || [], 3);
    return `<li class="result-item" data-id="${esc(p.id)}">
      <div class="result-rank">${num}</div>
      <div class="result-main">
        <div class="result-tags">${tagsHTML(p, { titleOnly: !abstract })}</div>
        <h3 class="result-title"><button type="button" data-act="read">${esc(p.title)}</button></h3>
        <div class="result-meta">${authors ? `<span class="authors" title="${esc((p.authors || []).join(", "))}">${esc(authors)}</span>` : ""}${meta.map((m) => `<span>${esc(m)}</span>`).join("")}</div>
        ${snippet}
        <div class="paper-tools">${abstract ? `<button data-act="preview" aria-expanded="false">${say("速读","Quick read")}</button>` : ""}
          ${pdf ? `<a href="${esc(pdf)}" target="_blank" rel="noopener noreferrer">PDF ↗</a>` : ""}
          ${p.why_matched?.length ? `<details><summary>${say("匹配原因","Why this paper")}</summary>${whyHTML(p)}</details>` : ""}
        </div>
      </div>
      <div class="result-side">
        <button type="button" class="pill black" data-act="read">${PD.icon("doc")}<span>${esc(t("action.readShort"))}</span></button>
        <div class="result-actions-row">
          <button type="button" class="box" data-act="save">${esc(t("action.save"))}</button>
          <button type="button" class="box" data-act="choose" data-choose="${esc(p.id)}"></button>
        </div>
      </div>
    </li>`;
  }
  function bindResultList() {
    const list = $("#results-list");
    if (!list || list.dataset.bound) return;
    list.dataset.bound = "1";
    list.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-act]"); if (!btn) return;
      const li = btn.closest(".result-item"); const id = li && li.dataset.id; const p = V.mapResult(id);
      if (!p) return;
      const act = btn.dataset.act;
      if (act === "read") PD.app.openPaper(id, btn);
      else if (act === "save") PD.app.toggleSave(p, li);
      else if (act === "choose") choose(p);
      else if (act === "preview") preview(p,btn,$(".result-brief",li));
    });
  }
  V.bindResultList = bindResultList;
  V.mapResult = function (id) { return (PD.state.resultMap && PD.state.resultMap.get(id)) || paperOf(id); };
  V.syncResultButtons = function () {
    const saved = PD.state.savedIds || new Set();
    $$("#results-list .result-item").forEach((li) => {
      const id = li.dataset.id;
      const save = li.querySelector('[data-act="save"]');
      if (save) { const on = saved.has(id); save.classList.toggle("saved", on); save.textContent = on ? t("action.saved") : t("action.save"); save.setAttribute("aria-pressed", String(on)); }
    });
    if (sheetOpen && sheetDetail) V.syncSheetButtons();
    else syncSelection();
  };

  function bannersHTML(resp) {
    const out = [];
    if (resp.offline_fallback) out.push(`<div class="result-banner offline">${esc(t("banner.offline"))}</div>`);
    if (resp.broad && resp.result_count > 0) out.push(`<div class="result-banner broad">${esc(t("banner.broad"))}</div>`);
    if (resp.clarified && resp.choice_label) out.push(`<div class="result-banner">${esc(t("banner.clarified", { label: resp.choice_label }))}</div>`);
    if (resp.filtered_out > 0 && resp.result_count === 0) out.push(`<div class="result-banner">${esc(t("banner.filters", { n: resp.filtered_out }))}</div>`);
    (resp.warnings || []).forEach((w) => { if (w !== resp.message && !(resp.offline_fallback && w === resp.message)) out.push(`<div class="result-banner">${esc(w)}</div>`); });
    return out.join("");
  }

  V.renderResults = function (resp) {
    V.finishBusy();
    V.showWorkspace();
    const clarify = $("#clarify-panel"), results = $("#results-area"), empty = $("#find-empty");
    if (clarify) clarify.hidden = true;
    if (empty) empty.hidden = true;
    if (!results) return;
    if (!resp.results || !resp.results.length) { V.renderEmpty(resp); return; }
    results.hidden = false;
    const logEl = $("#search-log"); if (logEl && logEl.parentElement !== results) results.appendChild(logEl);
    PD.state.visibleCount = 10;
    remember(resp.results);
    const map = new Map(); resp.results.forEach((p) => map.set(p.id, p));
    PD.state.resultMap = map;
    renderSourcePills(resp);
    syncControls(resp);
    $$("#results-area .result-banner").forEach((el) => el.remove());
    const head = $("#results-area .results-head");
    if (head) head.insertAdjacentHTML("afterend", bannersHTML(resp));
    const title = $("#results-title"), message = $("#results-message");
    if (title) title.textContent = t("results.found", { q: resp.clarified && resp.choice_label ? resp.choice_label : (resp.resolved_query || resp.original_query) });
    if (message) message.textContent = resp.message;
    $("#results-gallery").textContent = say("在馆内查看结果 →","View results in library →");
    narrow(resp);
    const edit = $("#edit-query"); if (edit) edit.dataset.q = resp.original_query || "";
    renderTermsStrip(resp);
    renderLog(resp);
    PD.state.response = resp;
    PD.state.questionLang = resp.language || PD.state.questionLang;
    // Terms after paint
    PD.app.fetchTermsFor(resp);
  };
  V.loadMore = function () {
    const list = $("#results-list"); if (!list) return;
    const start = PD.state.visibleCount;
    PD.state.visibleCount = Math.min(matches.length, start + 10);
    list.insertAdjacentHTML("beforeend", matches.slice(start, PD.state.visibleCount).map((p, i) => resultItemHTML(p, start + i + 1)).join(""));
    const more = $("#load-more"); if (more) more.hidden = matches.length <= PD.state.visibleCount;
    V.syncResultButtons();
    const firstNew = list.children[start]; if (firstNew) firstNew.scrollIntoView({ block: "nearest" });
  };

  V.renderEmpty = function (resp) {
    V.finishBusy();
    V.showWorkspace();
    const results = $("#results-area"), empty = $("#find-empty"), clarify = $("#clarify-panel");
    if (clarify) clarify.hidden = true; if (results) results.hidden = true;
    if (!empty) return;
    empty.hidden = false;
    renderSourcePills(resp);
    const zh = (resp.language || qLang()) === "zh";
    const canBroad = resp.can_retry_broader;
    const filtered = (resp.filtered_out || 0) > 0;
    let html = `<div class="big-glyph">∅</div>
      <h2>${esc(filtered ? (zh ? "有相关论文，但被筛选排除了" : "Relevant papers were filtered out") : t("empty.title"))}</h2>
      <p>${esc(resp.message || t("empty.body"))}</p>`;
    if (!filtered && resp.broad && resp.clarified) html += `<p>${esc(zh ? "也可以回首页换一个方向，或者把问题写得更具体：研究对象 + 想了解的结果。" : "Pick another direction on the homepage, or name the population and outcome you care about.")}</p>`;
    html += `<div class="row">`;
    if (filtered) html += `<button type="button" class="pill black" data-empty="clear-filters">${esc(zh ? "清除年份与评审筛选" : "Clear year & peer-review filters")}</button>`;
    if (canBroad) html += `<button type="button" class="pill black" data-empty="broad">${esc(t("empty.tryBroad"))}</button>`;
    html += `<button type="button" class="pill" data-empty="edit">${esc(t("results.edit"))}</button>
      <button type="button" class="box" data-empty="home">${esc(t("empty.home"))}</button></div>
      <div id="empty-log" style="margin-top:22px;text-align:left"></div>`;
    empty.innerHTML = html;
    // Reuse the structured trail inside the empty state as well.
    const log = $("#search-log"); const clone = $("#log-body");
    if (log && clone) {
      const holder = $("#empty-log"); holder.appendChild(log);
      log.open = true;
    }
    empty.onclick = (e) => {
      const b = e.target.closest("[data-empty]"); if (!b) return;
      if (b.dataset.empty === "clear-filters") PD.app.clearFiltersAndRetry();
      else if (b.dataset.empty === "broad") PD.app.retryBroader(resp);
      else if (b.dataset.empty === "edit") PD.app.editQuestion(resp.original_query || "");
      else if (b.dataset.empty === "home") PD.app.goHome();
    };
  };

  // ------------------------------------------------------------------
  // Terms
  // ------------------------------------------------------------------
  function termChipsHTML(terms) {
    return terms.map((tm, i) => `<button type="button" class="term-chip" data-term="${i}" aria-expanded="false">${esc(tm.term)}</button>`).join("") + `<div class="term-detail" hidden></div>`;
  }
  function bindTerms(root) {
    if (!root || root.dataset.termsBound) return;
    root.dataset.termsBound = "1";
    root.addEventListener("click", (e) => {
      const chip = e.target.closest(".term-chip"); if (!chip || !root.contains(chip)) return;
      const terms = root._terms || [];
      const tm = terms[Number(chip.dataset.term)]; if (!tm) return;
      const detail = root.querySelector(".term-detail"); if (!detail) return;
      const open = detail.hidden || chip.getAttribute("aria-expanded") !== "true";
      $$(".term-chip", root).forEach((c) => c.setAttribute("aria-expanded", "false"));
      if (!open) { detail.hidden = true; return; }
      chip.setAttribute("aria-expanded", "true");
      const attribution = tm.provider === "glossary" ? esc(tm.license || "Paper Den glossary") : (PD.state.lang === "zh" ? "维基百科，CC BY-SA 4.0" : "Wikipedia, CC BY-SA 4.0");
      detail.innerHTML = `<strong>${esc(tm.term)}</strong><p>${esc(tm.definition)}</p><small>${esc(t("terms.source", { s: tm.source_title || tm.provider }))}${tm.source_url ? ` · <a href="${esc(PD.safeUrl(tm.source_url))}" target="_blank" rel="noopener noreferrer">${esc(PD.state.lang === "zh" ? "查看原页面" : "View source page")} ↗</a>` : ""} · ${attribution}</small>`;
      detail.hidden = false;
    });
  }
  function renderTermsStrip(resp) {
    const strip = $("#terms-strip"); if (!strip) return;
    const seed = resp.terms_seed || [];
    strip._terms = [];
    strip.hidden = false;
    strip.innerHTML = `<span class="lbl">${esc(t("terms.label"))}</span><span class="loader"><i></i>${esc(PD.state.lang === "zh" ? "正在查术语释义…" : "Looking up definitions…")}</span>`;
    bindTerms(strip);
  }
  V.renderTermsFor = function (resp, terms) {
    const strip = $("#terms-strip"); if (!strip) return;
    strip._terms = terms || [];
    if (!terms || !terms.length) {
      if (!(resp.terms_seed || []).length) { strip.hidden = true; strip.innerHTML = ""; return; }
      strip.hidden = false;
      strip.innerHTML = `<span class="lbl">${esc(t("terms.label"))}</span><span class="muted" style="font-size:12px">${esc(t("terms.none"))}</span>`;
      return;
    }
    strip.hidden = false;
    strip.innerHTML = `<span class="lbl">${esc(t("terms.label"))}</span>${termChipsHTML(terms)}`;
    bindTerms(strip);
  };
  V.termChipsHTML = termChipsHTML;
  V.bindTerms = bindTerms;

  // ------------------------------------------------------------------
  // Search log
  // ------------------------------------------------------------------
  const NODE_LABEL = { planner: "node.planner", researcher: "node.researcher", evaluator: "node.evaluator", responder: "node.responder", error_handler: "node.error_handler" };
  function renderLog(resp) {
    const log = $("#search-log"), summary = $("#log-summary"), body = $("#log-body");
    if (!log || !body || !summary) return;
    const trace = resp.trace || [];
    const stats = resp.stats || {};
    const tools = [];
    trace.forEach((n) => { if (n.node === "researcher") (n.tools || []).forEach((c) => tools.push(c)); });
    const kept = resp.result_count || 0;
    summary.textContent = PD.state.lang === "zh" ? `${tools.length} 次查询 · ${resp.total_candidates || 0} 个候选 · ${kept} 篇保留` : `${tools.length} queries · ${resp.total_candidates || 0} candidates · ${kept} kept`;
    let html = `<div class="log-nodes">`;
    const seen = {};
    trace.forEach((n) => {
      const label = t(NODE_LABEL[n.node] || n.node);
      let detail = Math.round(n.duration_ms || 0) + " ms";
      if (n.node === "researcher") detail = (PD.state.lang === "zh" ? `第 ${n.attempt || 1} 次 · ` : `attempt ${n.attempt || 1} · `) + `${n.candidates || 0} ${PD.state.lang === "zh" ? "个候选" : "candidates"} · ` + detail;
      else if (n.node === "evaluator") detail = `${n.kept || 0}/${n.evaluated || 0} ${PD.state.lang === "zh" ? "保留" : "kept"} · ` + detail;
      else if (n.mode) detail = `${n.mode}${n.kind ? " · " + n.kind : ""} · ` + detail;
      html += `<span class="log-node ${n.status === "failed" ? "failed" : ""}"><strong>${esc(label)}</strong><small>${esc(detail)}</small></span>`;
      seen[n.node] = true;
    });
    if (resp.status !== "error") {
      ["researcher", "evaluator"].forEach((nm) => {
        if (!seen[nm] && resp.status !== "clarify") html += `<span class="log-node"><strong>${esc(t(NODE_LABEL[nm]))}</strong><small>${esc(t("node.skipped"))}</small></span>`;
      });
    }
    html += `</div>`;
    if (resp.status === "clarify") {
      html += `<p class="log-reject">${esc(PD.state.lang === "zh" ? "方向还不清楚，Planner 先发出澄清选项，没有调用任何学术来源。" : "The direction was too unclear, so Planner asked a clarifying question and no scholarly source was queried.")}</p>`;
    }
    if (resp.resolved_query) html += `<p class="log-reject"><b>${esc(t("log.query"))}:</b> ${esc(resp.search_query || resp.resolved_query)}${resp.broad ? " · " + esc(PD.state.lang === "zh" ? "宽泛方向" : "broad direction") : ""}</p>`;
    if (tools.length) {
      html += `<div class="log-tools">${tools.map((c, i) => {
        const label = (SOURCE_LABEL[c.tool] || c.tool);
        const status = c.status === "completed" ? (PD.state.lang === "zh" ? "完成" : "completed") : c.status === "failed" ? (PD.state.lang === "zh" ? "失败" : "failed") : c.status;
        return `<details class="log-tool ${c.status === "failed" ? "failed" : ""}"><summary><span>${esc(label)} · ${esc(status)} · ${c.hits || 0} ${PD.state.lang === "zh" ? "命中" : "hits"}</span><span>${Math.round(c.duration_ms || 0)} ms</span></summary>
          <dl><dt>${esc(t("log.query"))}</dt><dd>${esc((c.params || {}).query || "")}</dd>
          <dt>${esc(t("log.include"))}</dt><dd>${esc([(c.params || {}).since, (c.params || {}).until].filter((x) => x !== null && x !== undefined).join(" – ") || (PD.state.lang === "zh" ? "不限" : "any"))}</dd>
          <dt>${esc(t("log.hits"))}</dt><dd>${c.hits || 0}${c.origin ? " · " + esc(c.origin) : ""}</dd>
          <dt>${esc(t("log.time"))}</dt><dd>${Math.round(c.duration_ms || 0)} ms</dd>
          ${c.error ? `<dt>${esc(t("log.error"))}</dt><dd>${esc(c.error)}</dd>` : ""}</dl></details>`;
      }).join("")}</div>`;
    }
    if (stats && (stats.evaluated !== undefined)) {
      const rej = stats.rejected || {};
      const parts = Object.entries(rej).filter(([, n]) => n > 0).map(([k, n]) => `${t("log.reject." + k)} ×${n}`);
      html += `<p class="log-reject"><b>${esc(t("log.why"))}:</b> ${esc(t("log.whyText"))}</p>
        <p class="log-reject">${esc(t("log.candidates"))}: ${stats.evaluated ?? 0} · ${esc(t("log.rejected"))}: ${parts.length ? parts.join(", ") : "0"} · ${esc(t("log.kept"))}: ${stats.before_filters ?? kept}${stats.after_filters !== undefined && stats.after_filters !== stats.before_filters ? ` → ${stats.after_filters}` : ""}</p>`;
    }
    if (resp.warnings && resp.warnings.length) html += `<p class="log-reject">${esc(resp.warnings.join(" · "))}</p>`;
    body.innerHTML = html;
    log.hidden = false;
  }

  // ------------------------------------------------------------------
  // Paper sheet (detail)
  // ------------------------------------------------------------------
  function wrapTitle(text, max = 15) {
    const words = String(text || "").split(/\s+/);
    if (words.length === 1 || /[\u4e00-\u9fff]/.test(text)) {
      const chars = Array.from(String(text || "")); const out = []; let line = "";
      chars.forEach((ch) => { if (line.length >= max) { out.push(line); line = ""; } line += ch; });
      if (line) out.push(line); return out.slice(0, 5);
    }
    const lines = []; let line = "";
    words.forEach((w) => { if ((line + " " + w).trim().length > max && line) { lines.push(line); line = w; } else line = (line + " " + w).trim(); });
    if (line) lines.push(line); return lines.slice(0, 5);
  }
  function plateSVG(paper) {
    const vol = PD.paperPalette(paper); const uid = "pl" + PD.uid();
    const lines = wrapTitle(paper.title || "Paper", 15);
    const titleSize = lines.length >= 4 ? 36 : lines.length === 3 ? 40 : 46;
    const lineHeight = titleSize * .98;
    const type = typeLabel(paper).toUpperCase();
    const year = paper.year || "—";
    const text = `PAPER DEN · INDEX PLATE`;
    const art = PD.coverArtMarkup(vol.id);
    const blobs = [[150, 330, 0], [340, 600, 120], [250, 120, 220], [90, 760, 300], [400, 250, 360], [260, 860, 420], [230, 470, 180]];
    return `<svg class="index-svg" viewBox="0 0 474 900" role="img" aria-label="${esc(PD.state.lang === "zh" ? "Paper Den 索引图版" : "Paper Den index plate")}" style="--art-ink:${vol.ink};--art-accent:${vol.accent}">
      <defs>
        <filter id="${uid}f" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".011" numOctaves="3" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="120" xChannelSelector="R" yChannelSelector="G"/></filter>
        <mask id="${uid}m" maskUnits="userSpaceOnUse" x="-200" y="-200" width="874" height="1300"><rect x="-200" y="-200" width="874" height="1300" fill="#000"/><g filter="url(#${uid}f)">${blobs.map((b, i) => `<circle class="ink-blob" data-delay="${b[2]}" cx="${b[0]}" cy="${b[1]}" r="0" fill="#fff"/>`).join("")}</g></mask>
        <clipPath id="${uid}c"><rect width="474" height="900"/></clipPath>
      </defs>
      <rect width="474" height="900" fill="#f4f1ea"/>
      <g clip-path="url(#${uid}c)"><g mask="url(#${uid}m)">
        <rect width="474" height="900" fill="${vol.cover}"/>
        <rect x="0" y="0" width="16" height="900" fill="rgba(0,0,0,.22)"/>
        <rect x="22" y="0" width="3" height="900" fill="rgba(255,255,255,.16)"/>
        <text x="44" y="52" font-family="Inter Tight, sans-serif" font-weight="600" font-size="12" letter-spacing="2.4" fill="${vol.text}">${esc(text)}</text>
        <text x="430" y="52" text-anchor="end" font-family="Inter Tight, sans-serif" font-weight="600" font-size="12" letter-spacing="2.4" fill="${vol.text}">${esc(year)}</text>
        ${lines.map((ln, i) => `<text x="42" y="${122 + i * lineHeight}" font-family="Newsreader, 'Noto Serif SC', serif" font-weight="400" font-size="${titleSize}" letter-spacing="-1" fill="${vol.text}">${esc(ln)}</text>`).join("")}
        <g transform="translate(57 372) scale(1.25)">${art}</g>
        <line x1="42" y1="794" x2="432" y2="794" stroke="${vol.text}" stroke-opacity=".4" stroke-width="1"/>
        <text x="42" y="826" font-family="Inter Tight, sans-serif" font-weight="600" font-size="11" letter-spacing="1.8" fill="${vol.text}">${esc(type)}</text>
        <text x="42" y="848" font-family="Newsreader, serif" font-style="italic" font-size="15" fill="${vol.text}">${esc(PD.formatAuthors(paper.authors || [], 2) || "Paper Den")}</text>
        <rect x="370" y="808" width="62" height="26" fill="none" stroke="${vol.text}" stroke-width="1.2"/>
        <text x="401" y="825" text-anchor="middle" font-family="Inter Tight, sans-serif" font-weight="600" font-size="10" letter-spacing="1.6" fill="${vol.text}">PAPER DEN</text>
        <text x="42" y="880" font-family="Inter Tight, sans-serif" font-weight="500" font-size="9.5" letter-spacing="1.4" fill="${vol.text}" opacity=".75">FIELD NOTES ${vol.num} · ORIGINAL ILLUSTRATION, NOT THE PUBLISHER'S COVER</text>
      </g></g>
    </svg>`;
  }
  function animateInk(root) {
    if (!root) return;
    const blobs = $$(".ink-blob", root);
    if (!blobs.length) return;
    if (PD.reducedMotion.matches) { blobs.forEach((b) => b.setAttribute("r", "780")); return; }
    const start = performance.now();
    function step(now) {
      let live = false;
      blobs.forEach((b) => {
        const delay = Number(b.dataset.delay || 0);
        const p = clamp01((now - start - 80 - delay) / 1250);
        if (p < 1) live = true;
        const e = 1 - Math.pow(1 - p, 3);
        b.setAttribute("r", Math.round(e * 760));
      });
      if (live && root.isConnected) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }

  function evidenceHTML(detail) {
    const ev = (detail && detail.evidence) || {};
    const paper = detail && detail.paper || {};
    const hasText = Boolean(paper.abstract) || (detail.fulltext && detail.fulltext.has_fulltext);
    return DIMS.map((d) => {
      const item = ev[d] || {};
      const missing = !item.available || !item.text;
      const reason = !hasText ? t("ev.noSource") : t("ev.notReported");
      return `<div class="ev-row" data-dim="${d}"><span class="ev-label">${esc(t("ev." + d))}</span><span class="ev-text ${missing ? "missing" : ""}">${esc(missing ? reason : item.text)}${!missing && item.location ? `<span class="ev-loc">${esc(item.location)}</span>` : ""}</span></div>`;
    }).join("");
  }
  function ftStatusTag(detail) {
    const ft = (detail && detail.fulltext) || {};
    if (ft.has_fulltext) return `<span class="tag green">${esc(t("ft.ok"))}</span>`;
    if (ft.status === "error") return `<span class="tag red" title="${esc(ft.error)}">${esc(t("ft.error"))}</span>`;
    if (ft.status === "unavailable") return `<span class="tag">${esc(t("ft.none"))}</span>`;
    return "";
  }
  function qrRender(qr) {
    if (!qr) return `<p class="quickread-note">${esc(t("common.loading"))}</p>`;
    if (qr.mode === "empty") return `<p class="quickread-note">${esc(qr.note || t("abstract.missing"))}</p>`;
    const parts = (qr.parts || []).map((p) => `<div class="qr-line"><span class="qr-label">${esc(p.label)}：</span>${esc(p.text)}${p.translated && p.original && p.original !== p.text ? `<details><summary>${say("对照原文","View original")}</summary>${esc(p.original)}</details>` : ""}</div>`).join("");
    const basis = t("ft.basis", { b: t("basis." + (qr.source_basis || "abstract")) });
    return `<div class="quickread-text">${parts}</div>${qr.note ? `<p class="quickread-note">${esc(qr.note)}</p>` : ""}
      <div class="quickread-basis"><span class="tag blue">${esc(basis)}</span><span class="tag">${esc(qr.translation === "model" ? (PD.state.lang === "zh" ? "模型翻译" : "model translation") : qr.translation === "mymemory" || qr.translation === "cache" || qr.translation === "mixed" ? (PD.state.lang === "zh" ? "公开翻译" : "public translation") : (PD.state.lang === "zh" ? "原文" : "original text"))}</span>${ftStatusTag(sheetDetail)}</div>`;
  }
  function sheetMarkup(detail, qr, terms) {
    const p = detail.paper; const saved = PD.state.savedIds.has(p.id);
    const doilink = PD.safeUrl(p.doi ? "https://doi.org/" + p.doi : p.url);
    const authors = PD.formatAuthors(p.authors || [], 8);
    const linkButtons = [];
    if (doilink) linkButtons.push(`<a class="box" href="${esc(doilink)}" target="_blank" rel="noopener noreferrer">${esc(t("detail.openDoi"))} ↗</a>`);
    if (p.url && p.url !== doilink) linkButtons.push(`<a class="box" href="${esc(PD.safeUrl(p.url))}" target="_blank" rel="noopener noreferrer">${esc(t("detail.openOriginal"))} ↗</a>`);
    if (!linkButtons.length) linkButtons.push(`<span class="box ghost">${esc(t("detail.noLink"))}</span>`);
    const ft = detail.fulltext || {};
    const canFetchFt = !ft.has_fulltext && (p.fulltext_url || p.pdf_url || p.fulltext_kind || p.pmcid || p.arxiv_id);
    const ftBtn = canFetchFt ? `<button type="button" class="box" id="sheet-fulltext">${esc(t("fulltext.fetch"))}</button>` : (!ft.has_fulltext && ft.status !== "error" ? `<span class="box ghost">${esc(t("fulltext.noAccess"))}</span>` : "");
    return `<button type="button" class="circled-btn sheet-close" id="sheet-close" aria-label="${esc(t("common.close"))}">${PD.icon("close")}</button>
      <div class="sheet-page">
        <div class="sheet-top"><span class="lbl muted">PAPER DEN · PAPER RECORD</span><span class="wordmark" style="pointer-events:none"><span class="wm-top">${esc(t("brand.cn"))}</span><span class="wm-bottom">PAPER DEN</span></span><span class="lbl muted">${esc(p.year || "—")} · ${esc(typeLabel(p))}</span></div>
        <div class="sheet-grid">
          <div class="sheet-main">
            <div class="sheet-kicker">${tagsHTML(p, { titleOnly: !p.abstract })}<span class="lbl">${esc(p.source || "")}</span></div>
            <div class="rise-mask"><h1 class="sheet-title rise" id="sheet-title">${esc(p.title)}</h1></div>
            ${authors ? `<div class="rise-mask"><p class="sheet-sub rise">${esc(authors)}</p></div>` : ""}
            <div class="sheet-meta">
              ${p.year ? `<span><strong>${esc(t("detail.year"))}</strong> ${p.year}</span>` : ""}
              ${p.venue ? `<span><strong>${esc(t("detail.venue"))}</strong> ${esc(p.venue)}</span>` : ""}
              ${p.cited_by_count !== null && p.cited_by_count !== undefined ? `<span><strong>${esc(t("detail.citations"))}</strong> ${p.cited_by_count}</span>` : ""}
              ${p.doi ? `<span><strong>${esc(t("detail.doi"))}</strong> ${esc(p.doi)}</span>` : ""}
              ${Number.isFinite(p.relevance) ? `<span><strong>${PD.state.lang === "zh" ? "相关度" : "Relevance"}</strong> ${Math.round(p.relevance * 100)}%</span>` : ""}
            </div>
            <div class="sheet-actions">
              <button type="button" class="pill save-btn ${saved ? "saved" : ""}" id="sheet-save" aria-pressed="${saved}">${PD.icon(saved ? "check" : "bookmark")}<span>${esc(saved ? t("detail.saved") : t("detail.save"))}</span></button>
              <button class="pill" id="sheet-choose" data-choose="${esc(p.id)}"></button>
              <button class="pill cobalt" id="sheet-start" hidden>${say("开始对比","Compare now")}</button>
              <button type="button" class="pill cobalt" id="sheet-gallery">${esc(PD.state.lang === "zh" ? "在馆内阅读" : "Read in library")}${PD.icon("arrow")}</button>
              <button type="button" class="box" id="sheet-copy">${esc(t("detail.copyCitation"))}</button>
              ${linkButtons.join("")}
            </div>
            <div class="sheet-section" id="quickread-section">
              <div class="sheet-section-head"><h3>${esc(t("quickread.title"))}</h3><span class="row"><button class="box" data-read-lang="zh">中文</button><button class="box" data-read-lang="en">English</button></span><button type="button" class="box" id="qr-refresh">${esc(t("quickread.refresh"))}</button></div>
              <div class="quickread-box" id="qr-body">${qr ? qrRender(qr) : `<span class="loader"><i></i>${esc(PD.state.lang === "zh" ? "正在生成有依据的摘要速读…" : "Writing a grounded quick read…")}</span>`}</div>
            </div>
            <div class="sheet-section" id="evidence-section">
              <div class="sheet-section-head"><h3>${esc(t("evidence.title"))}</h3><span class="row" style="gap:5px" id="ft-tags">${ftStatusTag(detail)}${ftBtn}</span></div>
              <div class="evidence-grid" id="evidence-body">${evidenceHTML(detail)}</div>
              <p class="quickread-note" id="ft-note"></p>
            </div>
            <div class="sheet-section">
              <div class="sheet-section-head"><h3>${esc(t("detail.abstract"))}</h3></div>
              <div class="rise-mask"><p class="sheet-abstract rise ${p.abstract ? "" : "empty"}" id="sheet-abstract">${esc(p.abstract || t("abstract.missing"))}</p></div>
              <p class="quickread-note" id="ft-more-note"></p>
            </div>
            <div class="sheet-section" id="sheet-terms-section">
              <div class="sheet-section-head"><h3>${esc(t("detail.terms"))}</h3></div>
              <div class="sheet-terms terms-box" id="sheet-terms">${terms === null ? `<span class="loader"><i></i></span>` : (terms && terms.length ? termChipsHTML(terms) : `<span class="quickread-note">${esc(t("terms.none"))}</span>`)}</div>
            </div>
            <div class="sheet-note-box">
              <label for="sheet-note">${esc(PD.state.lang === "zh" ? "我的笔记" : "My note")}</label>
              <textarea id="sheet-note" maxlength="4000" placeholder="${esc(t("detail.notePlaceholder"))}">${esc((detail.library && detail.library.note) || "")}</textarea>
              <div class="row"><button type="button" class="pill black small" id="sheet-save-note">${esc(t("detail.saveNote"))}</button><span class="quickread-note" id="sheet-note-hint"></span></div>
            </div>
          </div>
          <aside class="sheet-index">
            <div class="index-plate">${plateSVG(p)}</div>
            <div class="index-cap">${esc(t("detail.indexCap"))}</div>
            <p class="sheet-index-note">${esc(PD.state.lang === "zh" ? "图版只使用论文的真实类型、标题与领域配色；不是论文原图、出版社封面或研究数据图。" : "The plate uses only this record's real type, title and field palette — it is not a publisher cover, figure or data chart.")}</p>
          </aside>
        </div>
      </div>`;
  }

  function bindSheet(root, detail, qrState, termsState) {
    const p = detail.paper;
    const close = $("#sheet-close", root); if (close) close.addEventListener("click", () => V.closeSheet());
    $("#sheet-save", root)?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      await PD.app.toggleSave(p, btn);
      V.syncSheetButtons();
    });
    $("#sheet-choose",root).onclick = () => choose(p);
    $("#sheet-start",root).onclick = () => { V.closeSheet(true); PD.app.navigate("compare"); };
    syncSelection();
    $("#sheet-gallery", root)?.addEventListener("click", () => {
      const note = $("#sheet-note", root);
      const draft = note && note.value !== note.defaultValue ? note.value : undefined;
      PD.studio.showGallery({ paper: p.id, draft });
    });
    $("#sheet-copy", root)?.addEventListener("click", () => PD.copy(PD.citationText(p), t("detail.copied")));
    $("#sheet-save-note", root)?.addEventListener("click", async () => {
      const ta = $("#sheet-note", root); const hint = $("#sheet-note-hint", root);
      if (hint) hint.textContent = t("common.loading");
      const submitted = ta ? ta.value : "";
      const ok = await PD.app.saveNote(p.id, submitted);
      if (ok && ta) ta.defaultValue = submitted;
      if (hint) hint.textContent = ok ? t("detail.noteSaved") : t("toast.failed");
    });
    $$("[data-read-lang]",root).forEach(b => b.onclick = () => V.loadQuickRead(p.id,b.dataset.readLang));
    $("#qr-refresh", root).onclick = () => V.loadQuickRead(p.id, $("[data-read-lang][aria-pressed=true]",root)?.dataset.readLang);
    root.addEventListener("click", async (e) => {
      const ft = e.target.closest("#sheet-fulltext"); if (!ft) return;
      ft.disabled = true; ft.textContent = t("fulltext.loading");
      const note = $("#ft-note", root); if (note) note.textContent = t("fulltext.loading");
      try {
        const updated = await PD.api(`/papers/${encodeURIComponent(p.id)}/fulltext`, { method: "POST" });
        if (sheetPaperId !== p.id) return;
        sheetDetail = updated;
        const n = updated.fulltext && updated.fulltext.chars || 0;
        updateSheetDynamic(updated);
        const n2 = $("#ft-note", root); if (n2) n2.textContent = updated.fulltext.has_fulltext ? t("fulltext.loaded", { n }) : t("fulltext.failed", { e: updated.fulltext.error || "unavailable" });
        if (updated.fulltext.has_fulltext) V.loadQuickRead(p.id, $("[data-read-lang][aria-pressed=true]",root)?.dataset.readLang);
      } catch (err) {
        ft.disabled = false; ft.textContent = t("fulltext.fetch");
        if (note) note.textContent = PD.friendlyError(err).message;
      }
    });
    const termsBox = $("#sheet-terms", root);
    if (termsBox) { termsBox._terms = termsState || []; bindTerms(termsBox); }
    // gecko perch beside the first available evidence sentence
    requestAnimationFrame(() => {
      const section = $("#evidence-section", root);
      const target = section && section.querySelector(".ev-text:not(.missing)");
      if (target) V.placeGecko(section, target);
      V.bindGeckoSelection(root);
    });
  }
  function updateSheetDynamic(detail) {
    const root = $("#sheet-overlay"); if (!root) return;
    const body = $("#evidence-body", root), tags = $("#ft-tags", root), note = $("#ft-note", root);
    if (body) body.innerHTML = evidenceHTML(detail);
    if (tags) {
      const ft = detail.fulltext || {}; const p = detail.paper;
      const canFetch = !ft.has_fulltext && (p.fulltext_url || p.pdf_url || p.fulltext_kind || p.pmcid || p.arxiv_id);
      tags.innerHTML = ftStatusTag(detail) + (canFetch ? `<button type="button" class="box" id="sheet-fulltext">${esc(t("fulltext.fetch"))}</button>` : (!ft.has_fulltext && ft.status !== "error" ? `<span class="box ghost">${esc(t("fulltext.noAccess"))}</span>` : ""));
      const n = note;
      if (ft.has_fulltext) { $("#evidence-section .ev-loc", root); }
    }
    const section = $("#evidence-section", root);
    const target = section && section.querySelector(".ev-text:not(.missing)");
    if (target) V.placeGecko(section, target);
  }
  V.syncSheetButtons = function () {
    if (!sheetOpen || !sheetDetail) return;
    const root = $("#sheet-overlay"); if (!root) return;
    const id = sheetDetail.paper.id, saved = PD.state.savedIds.has(id);
    const save = $("#sheet-save", root);
    if (save) {
      save.classList.toggle("saved", saved); save.setAttribute("aria-pressed", String(saved));
      save.innerHTML = PD.icon(saved ? "check" : "bookmark") + `<span>${esc(saved ? t("detail.saved") : t("detail.save"))}</span>`;
    }
    syncSelection();
  };

  V.openPaper = async function (paperId, opener, opts = {}) {
    const token = ++sheetToken;
    if (sheetAbort) { try { sheetAbort.abort(); } catch { /* ignore */ } }
    sheetAbort = new AbortController();
    sheetDetail = null;
    sheetPaperId = paperId; sheetOpener = opener || document.activeElement; sheetOpen = true;
    const overlay = $("#sheet-overlay");
    const cached = paperOf(paperId);
    if (cached) remember([cached]);
    overlay.getAnimations().forEach((a) => a.cancel());
    overlay.hidden = false;
    document.body.classList.add("modal-open");
    overlay.innerHTML = `<div class="sheet-page"><span class="loader"><i></i>${esc(t("detail.loading"))}</span></div>`;
    // Clip-path paper expansion from the triggering card/row.
    if (!PD.reducedMotion.matches && opener && opener.getBoundingClientRect) {
      const r = opener.closest && opener.closest(".result-item, .lib-card, .myshelf-item") || opener;
      const rect = r.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const top = Math.max(0, rect.top), left = Math.max(0, rect.left), right = Math.max(0, window.innerWidth - rect.right), bottom = Math.max(0, window.innerHeight - rect.bottom);
        try {
          const anim = overlay.animate([
            { clipPath: `inset(${top}px ${right}px ${bottom}px ${left}px round 4px)`, transform: "rotate(-1.4deg)" },
            { clipPath: "inset(0px 0px 0px 0px round 0px)", transform: "rotate(0deg)" },
          ], { duration: 720, easing: "cubic-bezier(.76,0,.18,1)", fill: "both" });
          anim.onfinish = () => { try { anim.cancel(); } catch { /* ignore */ } };
        } catch { /* ignore */ }
      }
    }
    let detail;
    try {
      detail = await PD.api(`/papers/${encodeURIComponent(paperId)}`, { signal: sheetAbort.signal, lang: qLang() });
    } catch (err) {
      if (token !== sheetToken) return;
      if (err.name === "AbortError") return;
      overlay.innerHTML = `<button type="button" class="circled-btn sheet-close" id="sheet-close" aria-label="${esc(t("common.close"))}">${PD.icon("close")}</button><div class="sheet-page"><div class="empty-state"><h2>${esc(t("detail.failed"))}</h2><p>${esc(PD.friendlyError(err).message)}</p><div class="row"><button type="button" class="pill black" id="sheet-retry">${esc(PD.state.lang === "zh" ? "重试" : "Retry")}</button><button type="button" class="box" id="sheet-back">${esc(t("common.close"))}</button></div></div></div>`;
      $("#sheet-close")?.addEventListener("click", () => V.closeSheet());
      $("#sheet-back")?.addEventListener("click", () => V.closeSheet());
      $("#sheet-retry")?.addEventListener("click", () => V.openPaper(paperId, opener, opts));
      return;
    }
    if (token !== sheetToken) return;
    sheetDetail = detail; remember([detail.paper]);
    if (detail.library) { /* keep library state separate */ }
    overlay.innerHTML = sheetMarkup(detail, opts.quickRead || null, null);
    bindSheet(overlay, detail, null, null);
    animateInk(overlay);
    requestAnimationFrame(() => PD.maskIn(overlay, ".rise", { delay: PD.reducedMotion.matches ? 0 : 300, step: 60, duration: 760 }));
    const closeBtn = $("#sheet-close", overlay); if (closeBtn) closeBtn.focus({ preventScroll: true });
    overlay.onkeydown = (e) => {
      if (e.key === "Escape") { e.preventDefault(); V.closeSheet(); }
      else if (e.key === "Tab") {
        const f = $$("button:not(:disabled),a[href],textarea,input,select,summary,[tabindex]:not([tabindex='-1'])", overlay).filter((el) => el.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    // Quick read and terms load in parallel.
    V.loadQuickRead(paperId);
    V.loadSheetTerms(paperId, opts.termsQuery);
  };
  V.loadQuickRead = async function (paperId, language = PD.state.lang) {
    if (paperId !== sheetPaperId) return;
    const request = ++qrToken;
    $$("[data-read-lang]").forEach(b => b.setAttribute("aria-pressed",String(b.dataset.readLang === language)));
    const id = sheetPaperId; if (!id) return;
    const box = $("#qr-body"); if (box) box.innerHTML = `<span class="loader"><i></i>${esc(PD.state.lang === "zh" ? "正在生成有依据的摘要速读…" : "Writing a grounded quick read…")}</span>`;
    try {
      const qr = await PD.api(`/papers/${encodeURIComponent(id)}/quick-read`, PD.jsonRequest("POST", { language }));
      if (request !== qrToken || id !== sheetPaperId) return;
      if (!PD.state.quickCache) PD.state.quickCache = new Map();
      PD.state.quickCache.set(id, qr);
      const b = $("#qr-body"); if (b) b.innerHTML = qrRender(qr);
    } catch (err) {
      const b = $("#qr-body"); if (b && request === qrToken && id === sheetPaperId) b.innerHTML = `<p class="quickread-note">${esc(PD.friendlyError(err).message)}</p>`;
    }
  };
  V.loadSheetTerms = async function (paperId, queryOverride) {
    const box = $("#sheet-terms"); if (!box) return;
    const paper = paperOf(paperId); const lang = qLang();
    let q = queryOverride;
    if (!q) {
      const last = PD.state.lastSearchForTerms;
      q = last && last.lang === lang ? last.query : ((paper && paper.title) || "");
    }
    if (!q) { box.innerHTML = `<span class="quickread-note">${esc(t("terms.none"))}</span>`; return; }
    try {
      const key = lang + "|" + q;
      let terms = PD.state.termCache && PD.state.termCache.get(key);
      if (!terms) {
        const data = await PD.api("/terms", PD.jsonRequest("POST", { query: q, language: lang }));
        terms = data.terms || [];
        if (!PD.state.termCache) PD.state.termCache = new Map();
        PD.state.termCache.set(key, terms);
      }
      if (sheetPaperId !== paperId) return;
      const b = $("#sheet-terms"); if (!b) return;
      b._terms = terms; b.dataset.termsBound = "";
      b.innerHTML = terms.length ? V.termChipsHTML(terms) : `<span class="quickread-note">${esc(t("terms.none"))}</span>`;
      bindTerms(b);
    } catch (err) {
      if (sheetPaperId === paperId) box.innerHTML = `<span class="quickread-note">${esc(t("terms.none"))}</span>`;
    }
  };
  V.closeSheet = function (silent) {
    const overlay = $("#sheet-overlay"); if (!overlay || !sheetOpen) return;
    sheetOpen = false; sheetToken++; sheetPaperId = null; sheetDetail = null;
    if (sheetAbort) { try { sheetAbort.abort(); } catch { /* ignore */ } sheetAbort = null; }
    document.body.classList.remove("modal-open");
    const opener = sheetOpener; sheetOpener = null;
    const hide = () => { overlay.hidden = true; overlay.innerHTML = ""; overlay.onkeydown = null; if (!silent && opener && document.contains(opener) && opener.getClientRects().length) { try { opener.focus({ preventScroll: true }); } catch { /* ignore */ } } };
    if (!silent && !PD.reducedMotion.matches && opener && opener.getBoundingClientRect) {
      const r = opener.closest && opener.closest(".result-item, .lib-card, .myshelf-item") || opener;
      const rect = r.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const top = Math.max(0, rect.top), left = Math.max(0, rect.left), right = Math.max(0, window.innerWidth - rect.right), bottom = Math.max(0, window.innerHeight - rect.bottom);
        try {
          const anim = overlay.animate([
            { clipPath: "inset(0px 0px 0px 0px round 0px)", transform: "rotate(0deg)" },
            { clipPath: `inset(${top}px ${right}px ${bottom}px ${left}px round 4px)`, transform: "rotate(-1.4deg)" },
          ], { duration: 520, easing: "cubic-bezier(.76,0,.18,1)", fill: "both" });
          anim.onfinish = () => { hide(); };
          return;
        } catch { /* ignore */ }
      }
    }
    hide();
  };
  V.isSheetOpen = () => sheetOpen;
  V.sheetPaperId = () => sheetPaperId;

  // ------------------------------------------------------------------
  // Gecko helper
  // ------------------------------------------------------------------
  function activeLocateCompanion() {
    const c = PD.state.companion;
    if (c.mode === "hidden") return null;
    if (c.mode === "team" && c.pet !== "Gecko") return "Gecko";
    return c.pet;
  }
  V.placeGecko = function (container, target, selectionRect) {
    if (!container || !target) return;
    const animal = activeLocateCompanion(); if (!animal) return;
    const cr = container.getBoundingClientRect(), tr = selectionRect || target.getBoundingClientRect();
    if (!tr.width && !tr.height) return;
    let g = container.querySelector(":scope > .gecko-perch");
    if (!g) { g = document.createElement("div"); g.className = "gecko-perch"; g.setAttribute("aria-hidden", "true"); g.innerHTML = PD.petArt(animal); container.appendChild(g); }
    else if (!g.dataset.animal || g.dataset.animal !== animal) { g.innerHTML = PD.petArt(animal); }
    g.dataset.animal = animal;
    const top = clampTop(tr.top - cr.top + Math.min(20, tr.height / 2), 4, container.clientHeight - 40);
    const left = Math.max(2, tr.left - cr.left - 36);
    g.style.top = top + "px"; g.style.left = left + "px";
    if (PD.companion) PD.companion.show("locate", PD.state.lang === "zh" ? "我停在这句旁边，帮你守住位置。" : "I'm holding this line for you.", { duration: 3600, silent: true });
  };
  function clampTop(v, a, b) { return Math.max(a, Math.min(Math.max(a, b), v)); }
  V.bindGeckoSelection = function (root) {
    if (!root || root.dataset.geckoBound) return;
    root.dataset.geckoBound = "1";
    const handler = () => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed) return;
      const node = sel.anchorNode; if (!node) return;
      const el = node.nodeType === 1 ? node : node.parentElement;
      const target = el && el.closest && el.closest(".ev-text, .sheet-abstract, .cmp-quote");
      if (!target || !root.contains(target)) return;
      const range = sel.getRangeAt(0);
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
      if (!rects.length) return;
      const container = target.closest(".sheet-section, .cmp-quote-wrap, .sheet-abstract-wrap") || target.parentElement;
      V.placeGecko(container, target, rects[0]);
    };
    root.addEventListener("mouseup", () => setTimeout(handler, 0));
    root.addEventListener("touchend", () => setTimeout(handler, 60));
    root.addEventListener("keyup", () => setTimeout(handler, 0));
  };

  // ------------------------------------------------------------------
  // Compare
  // ------------------------------------------------------------------
  function comparePapers() {
    const map = new Map();
    (PD.state.library.papers || []).forEach((it) => { if (it.paper) map.set(it.paper.id, it.paper); });
    cache().forEach((p, id) => map.set(id, p));
    return Array.from(map.values());
  }
  V.comparePapers = comparePapers;
  V.renderCompare = function () {
    const root = $("#view-compare"); if (!root) return;
    const cmp = PD.state.compare; const papers = comparePapers();
    const zh = PD.state.lang === "zh";
    let html = `<div class="view-head"><div><h1 class="view-title">${esc(t("compare.title"))}</h1><p class="view-sub">${esc(t("compare.sub"))}</p></div>
      <div class="row">${source ? `<button class="box" data-cmp-go="find">${say("← 返回搜索结果","← Back to results")}</button>` : ""}${cmp.a && cmp.b ? `<button type="button" class="box" id="cmp-swap">${esc(t("compare.swap"))}</button>` : ""}</div></div>`;
    if (!papers.length) {
      root.innerHTML = html + `<div class="cmp-empty"><h3>${esc(t("compare.emptyTitle"))}</h3><p>${esc(t("compare.noPapers"))}</p><div class="row"><button type="button" class="pill black" data-cmp-go="find">${esc(t("compare.find"))}</button><button type="button" class="box" data-cmp-go="library">${esc(t("compare.library"))}</button></div></div>`;
      bindCompareStatic(root); return;
    }
    const optsFor = (slot) => `<option value="">${esc(t("compare.pickPlaceholder"))}</option>` + papers.map((p) => `<option value="${esc(p.id)}" ${cmp[slot] === p.id ? "selected" : ""}>${esc(PD.truncate(p.title, 96))}${p.year ? ` (${p.year})` : ""}</option>`).join("");
    html += `<div class="cmp-pickers">
      <div class="cmp-picker a"><label for="cmp-sel-a">${esc(t("compare.pickA"))}</label><select id="cmp-sel-a">${optsFor("a")}</select><div id="cmp-pick-a"></div></div>
      <div class="cmp-picker b"><label for="cmp-sel-b">${esc(t("compare.pickB"))}</label><select id="cmp-sel-b">${optsFor("b")}</select><div id="cmp-pick-b"></div></div>
    </div>`;
    const pa = cmp.a ? paperOf(cmp.a) : null, pb = cmp.b ? paperOf(cmp.b) : null;
    if (!pa || !pb) {
      html += `<div class="cmp-empty"><h3>${esc(t("compare.emptyTitle"))}</h3><p>${esc(t("compare.emptyBody"))}</p><div class="row"><button type="button" class="pill black" data-cmp-go="find">${esc(t("compare.find"))}</button><button type="button" class="box" data-cmp-go="library">${esc(t("compare.library"))}</button></div></div>`;
      root.innerHTML = html; bindCompareStatic(root); return;
    }
    const dim = DIMS.includes(cmp.dimension) ? cmp.dimension : "results";
    const da = cmp.details && cmp.details.a && cmp.details.a.paper.id === cmp.a ? cmp.details.a : null;
    const db = cmp.details && cmp.details.b && cmp.details.b.paper.id === cmp.b ? cmp.details.b : null;
    const loading = !da || !db;
    const prompts = {
      object: say("研究的是同一类人或问题吗？","Do the studies cover the same population or problem?"),
      methods: say("样本、实验设计和测量方式有什么不同？","How do the samples, designs and measurements differ?"),
      results: say("两篇测量的指标相同吗？结果是否一致？","Do the studies measure the same outcome and agree?"),
      limitations: say("哪些限制会影响你引用这些结论？","Which limitations affect how you can cite these findings?")
    };
    html += `<div id="overview"></div><h2 id="evidence-question">${prompts[dim]}</h2><div class="cmp-tabs-row">
        <div class="box-tabs dims" role="group" aria-label="${zh ? "对读维度" : "Comparison dimension"}">${DIMS.map((d) => `<button type="button" class="box" data-cmp-dim="${d}" data-prompt="${esc(prompts[d])}" aria-pressed="${d === dim}">${esc(t("compare.dim." + d))}</button>`).join("")}</div>

      </div>
      <div class="cmp-grid" id="cmp-grid">
        ${["a", "b"].map((slot) => {
          const p = slot === "a" ? pa : pb, d = slot === "a" ? da : db;
          const ev = d && d.evidence && d.evidence[dim];
          const hasText = d && d.paper && (d.paper.abstract || (d.fulltext && d.fulltext.has_fulltext));
          const missing = !ev || !ev.available || !ev.text;
          const qtext = missing ? (!d ? (zh ? "正在读取证据…" : "Loading evidence…") : (!hasText ? t("compare.missingNoText") : t("compare.missingAbstract"))) : ev.text;
          const loc = ev && ev.available && ev.location ? `<span class="cmp-loc">${esc(ev.location)}</span>` : "";
          const ft = d && d.fulltext || {};
          return `<article class="cmp-card ${slot}" data-slot="${slot}">
            <div class="cmp-card-top"><span class="cmp-letter">${slot.toUpperCase()}</span>
              <button type="button" class="box" data-cmp-read="${slot}">${esc(t("compare.readA"))}</button></div>
            <h3>${esc(p.title)}</h3>
            <p class="cmp-meta">${esc([PD.formatAuthors(p.authors || [], 4), p.year, p.venue || PD.host(p.url), typeLabel(p)].filter(Boolean).join(" · "))}</p>
            <div class="cmp-quote-wrap">
              <span class="cmp-dim-label">${esc(t("compare.dim." + dim))}</span>
              <blockquote class="cmp-quote ${missing ? "missing" : ""}" data-quote="${slot}">${esc(qtext)}</blockquote>
              ${loc}
            </div>
            <div class="cmp-card-actions">${p.doi ? `<a class="box" href="${esc(PD.safeUrl("https://doi.org/" + p.doi))}" target="_blank" rel="noopener noreferrer">DOI ↗</a>` : (p.url ? `<a class="box" href="${esc(PD.safeUrl(p.url))}" target="_blank" rel="noopener noreferrer">${esc(t("detail.openOriginal"))} ↗</a>` : "")}
              <button type="button" class="box" data-cmp-open="${slot}">${esc(PD.state.lang === "zh" ? "完整条目" : "Full record")}</button></div>
          </article>`;
        }).join("")}
      </div>`;
    if (!loading) {
      const anyFt = ["a", "b"].some((s) => { const d = s === "a" ? da : db; const p = s === "a" ? pa : pb; return !(d.fulltext && d.fulltext.has_fulltext) && (p.fulltext_url || p.pdf_url || p.fulltext_kind || p.pmcid || p.arxiv_id); });
      html += `<div class="row" style="margin-top:12px">${anyFt ? `<button type="button" class="box" id="cmp-fetch" ${cmp.fetching ? "disabled" : ""}>${esc(cmp.fetching ? t("fulltext.loading") : t("compare.fetchBoth"))}</button>` : ""}<span class="quickread-note" id="cmp-ft-note">${esc(zh ? "有开放全文时会补全方法与局限；没有时只用摘要。" : "Open-access text fills in methods and limitations when available; otherwise only the abstract is used.")}</span></div>`;
    } else html += `<p class="quickread-note" style="margin-top:12px"><span class="loader"><i></i>${esc(zh ? "正在读取两篇论文的证据与开放全文状态…" : "Loading evidence and open-text status for both papers…")}</span></p>`;
    html += `<div class="cmp-save">
        <label for="cmp-note">${esc(t("compare.noteLabel"))}</label>
        <textarea id="cmp-note" maxlength="2000" placeholder="${esc(t("compare.notePlaceholder"))}">${esc(cmp.note || "")}</textarea>
        <div class="row"><button type="button" class="pill black" id="cmp-save">${esc(t("compare.save"))}</button><button type="button" class="box" id="cmp-gallery">${esc(zh ? "在馆内对读" : "Compare in library")}</button><span class="quickread-note" id="cmp-save-hint"></span></div>
      </div>`;
    root.innerHTML = html;
    bindCompareStatic(root);
    if (!loading) {
      const labels = Object.fromEntries(DIMS.map(d => [d,t("compare.dim." + d)]));
      const panel = $("#overview",root);
      const table = Research.matrix([da,db],labels,zh,key => {
        PD.state.compare.dimension = key;
        V.updateCompareDOM(key);
        $("#evidence-question").scrollIntoView({block:"start"});
        $(`[data-cmp-dim="${key}"]`).focus({preventScroll:true});
      });
      const translate = document.createElement("button");
      translate.className = "box";
      translate.textContent = say("用中文对照原文","Show English alongside originals");
      const status = document.createElement("span");
      status.className = "quickread-note";
      status.setAttribute("role","status");
      translate.onclick = async () => {
        translate.disabled = true;
        status.textContent = t("common.loading");
        const pair = [da,db];
        const reads = await Promise.allSettled(pair.map(d => PD.api("/papers/" +
          encodeURIComponent(d.paper.id) + "/quick-read", PD.jsonRequest("POST",{language:zh ? "zh" : "en"}))));
        if (!panel.isConnected) return;
        let count = 0;
        reads.forEach((read,index) => {
          if (read.status !== "fulfilled") return;
          DIMS.forEach((key,row) => {
            const original = Research.evidence(pair[index],key)?.text;
            const part = read.value.parts?.find(p => p.key === key && p.original === original);
            if (!part?.translated || !part.text || original === part.text) return;
            const cell = $("tbody",table).rows[row+1].cells[index+1];
            const translation = document.createElement("p");
            translation.className = "parallel-text";
            translation.textContent = part.text;
            cell.prepend(translation);
            count++;
          });
        });
        translate.disabled = false;
        translate.hidden = !!count;
        status.textContent = count ? say("已添加译文，未翻译的条目保留原文。","Translations added where available.")
          : say("没有可添加的译文，请查看原文。","No additional translations available.");
      };
      panel.append(translate,status,table);
    }
    if (loading) loadCompareDetails(cmp.a, cmp.b);
    else requestAnimationFrame(() => {
      drawThread(root, PD.state.compare.dimension || "object");
      PD.maskIn(root, ".cmp-quote", { duration: 520, step: 0 });
      V.bindGeckoSelection(root);
      const card = root.querySelector(".cmp-card.a .cmp-quote-wrap"); const quote = root.querySelector(".cmp-card.a .cmp-quote");
      if (card && quote) V.placeGecko(card, quote);
    });
  };
  function bindCompareStatic(root) {
    $$("[data-cmp-go]", root).forEach((b) => b.addEventListener("click", () => { PD.app.navigate(b.dataset.cmpGo); }));
    const sa = $("#cmp-sel-a", root), sb = $("#cmp-sel-b", root);
    sa?.addEventListener("change", () => PD.app.pickCompare("a", sa.value));
    sb?.addEventListener("change", () => PD.app.pickCompare("b", sb.value));
    root.querySelectorAll("[data-cmp-dim]").forEach((b) => b.addEventListener("click", () => { PD.state.compare.dimension = b.dataset.cmpDim; updateCompareDOM(b.dataset.cmpDim); }));
    $("#cmp-swap", root)?.addEventListener("click", () => PD.app.swapCompare());
    root.querySelectorAll("[data-cmp-read], [data-cmp-open]").forEach((b) => b.addEventListener("click", () => {
      const slot = b.dataset.cmpRead || b.dataset.cmpOpen; const id = PD.state.compare[slot]; if (id) PD.app.openPaper(id, b);
    }));
    $("#cmp-note", root)?.addEventListener("input", (e) => { PD.state.compare.note = e.target.value; });
    $("#cmp-gallery", root)?.addEventListener("click", () => {
      const { a, b, dimension, note, id } = PD.state.compare;
      PD.studio.showGallery({ comparison: {
        paper_a: a, paper_b: b, dimension, note, id,
        paper_a_title: V.paperOf(a)?.title, paper_b_title: V.paperOf(b)?.title,
      } });
    });
    $("#cmp-save", root)?.addEventListener("click", async () => {
      const cmp = PD.state.compare; if (!cmp.a || !cmp.b) return;
      if (cmp.a === cmp.b) { PD.toast(t("compare.needTwo")); return; }
      const hint = $("#cmp-save-hint", root); if (hint) hint.textContent = t("common.loading");
      try {
        const body = { paper_a: cmp.a, paper_b: cmp.b, dimension: cmp.dimension || "object", note: cmp.note || "" };
        if (cmp.id) body.id = cmp.id;
        const res = await PD.api("/comparisons", PD.jsonRequest("POST", body));
        if (cmp.a === body.paper_a && cmp.b === body.paper_b) cmp.id = res.comparison?.id;
        if (hint) hint.textContent = t("compare.saved");
        PD.toast(t("compare.saved"));
        await PD.app.refreshLibrary();
      } catch (err) { if (hint) hint.textContent = PD.friendlyError(err).message; }
    });
    $("#cmp-fetch", root)?.addEventListener("click", fetchCompareFulltext);
  }
  async function loadCompareDetails(aId, bId) {
    const token = ++compareToken;
    const cmp = PD.state.compare;
    if (!cmp.details) cmp.details = {};
    try {
      const [da, db] = await Promise.all([PD.api(`/papers/${encodeURIComponent(aId)}`), PD.api(`/papers/${encodeURIComponent(bId)}`)]);
      if (token !== compareToken || cmp.a !== aId || cmp.b !== bId) return;
      cmp.details.a = da; cmp.details.b = db; remember([da.paper, db.paper]);
      if (PD.state.view === "compare") V.renderCompare();
    } catch (err) {
      if (token !== compareToken || PD.state.view !== "compare") return;
      const panel = $("#overview");
      if (!panel) return;
      panel.innerHTML = `<p>${esc(PD.friendlyError(err).message)}</p><button class="box">${say("重新加载证据","Retry evidence")}</button>`;
      $("button",panel).onclick = () => V.renderCompare();
      $$(".cmp-quote").forEach(q => { q.textContent = say("加载失败","Loading failed"); });
      $("#view-compare .loader")?.remove();
    }
  }
  async function fetchCompareFulltext() {
    const cmp = PD.state.compare; if (!cmp.a || !cmp.b || cmp.fetching) return;
    const {a,b} = cmp;
    cmp.fetching = true; renderCompare();
    try {
      const out = {};
      for (const slot of ["a", "b"]) {
        const id = cmp[slot]; const d = cmp.details && cmp.details[slot];
        if (!d) continue;
        const ft = d.fulltext || {}; const p = d.paper || {};
        const can = !ft.has_fulltext && (p.fulltext_url || p.pdf_url || p.fulltext_kind || p.pmcid || p.arxiv_id);
        if (can) out[slot] = await PD.api(`/papers/${encodeURIComponent(id)}/fulltext`, { method: "POST" });
        else out[slot] = d;
      }
      if (cmp.a === a && cmp.b === b) cmp.details = { ...cmp.details, ...out };
      cmp.fetching = false;
      if (PD.state.view === "compare") renderCompare();
    } catch (err) { cmp.fetching = false; PD.toast(PD.friendlyError(err).message); if (PD.state.view === "compare") renderCompare(); }
  }
  function compareEvidenceText(slot, dim) {
    const cmp = PD.state.compare; const d = cmp.details && cmp.details[slot];
    const p = slot === "a" ? paperOf(cmp.a) : paperOf(cmp.b);
    if (!p) return { text: "", missing: true, loc: "" };
    if (!d) return { text: PD.state.lang === "zh" ? "正在读取证据…" : "Loading evidence…", missing: true, loc: "", loading: true };
    const ev = d.evidence && d.evidence[dim];
    if (ev && ev.available && ev.text) return { text: ev.text, missing: false, loc: ev.location || "" };
    const hasText = Boolean(d.paper && (d.paper.abstract || (d.fulltext && d.fulltext.has_fulltext)));
    return { text: hasText ? t("compare.missingAbstract") : t("compare.missingNoText"), missing: true, loc: "" };
  }
  function updateCompareDOM(dim) {
    const root = $("#view-compare"); if (!root) return;
    $$("[data-cmp-dim]", root).forEach(b => {
      b.setAttribute("aria-pressed", String(b.dataset.cmpDim === dim));
      if (b.dataset.cmpDim === dim) $("#evidence-question",root).textContent = b.dataset.prompt;
    });
    ["a", "b"].forEach((slot) => {
      const ev = compareEvidenceText(slot, dim);
      const quote = root.querySelector(`[data-quote="${slot}"]`); const card = root.querySelector(`.cmp-card.${slot}`);
      if (quote) { quote.textContent = ev.text; quote.classList.toggle("missing", ev.missing); PD.maskIn(card || quote, ".cmp-quote", { duration: 420, step: 0 }); }
      const label = card && card.querySelector(".cmp-dim-label"); if (label) label.textContent = t("compare.dim." + dim);
      const oldLoc = card && card.querySelector(".cmp-loc"); if (oldLoc) oldLoc.remove();
      if (ev.loc) { const l = document.createElement("span"); l.className = "cmp-loc"; l.textContent = ev.loc; (card && card.querySelector(".cmp-quote-wrap") || card)?.appendChild(l); }
    });
    drawThread(root, dim);
  }
  function renderCompare() {
    const cmp = PD.state.compare; const root = $("#view-compare"); if (!root) return;
    // Preserve focus on the selected dimension tab if possible.
    const active = document.activeElement; const keepDim = active && active.dataset && active.dataset.cmpDim;
    V.renderCompare();
    if (keepDim) { const b = root.querySelector(`[data-cmp-dim="${keepDim}"]`); if (b) b.focus({ preventScroll: true }); }
  }
  V.updateCompareDOM = updateCompareDOM;
  function drawThread(root, dim) {
    root = root || $("#view-compare"); if (!root) return;
    root.querySelectorAll(".cmp-thread, .cmp-silkworm").forEach((n) => n.remove());
    const grid = $("#cmp-grid", root); if (!grid) return;
    const cards = $$(".cmp-card", grid); if (cards.length < 2) return;
    const qa = cards[0].querySelector(".cmp-quote-wrap"), qb = cards[1].querySelector(".cmp-quote-wrap");
    if (!qa || !qb) return;
    if (PD.reducedMotion.matches) { /* still draw the thread, static */ }
    const gr = grid.getBoundingClientRect(), ar = qa.getBoundingClientRect(), br = qb.getBoundingClientRect();
    const x1 = ar.right - gr.left - 6, x2 = br.left - gr.left + 6, y1 = ar.top - gr.top + 30, y2 = br.top - gr.top + 30;
    if (x2 - x1 < 14) return;
    const midX = (x1 + x2) / 2, lift = 26 + Math.abs(y1 - y2) * .25, midY = (y1 + y2) / 2 - lift * .78;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg"); svg.setAttribute("class", "cmp-thread"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("viewBox", `0 0 ${gr.width} ${gr.height}`);
    const path = document.createElementNS(ns, "path"); path.setAttribute("d", `M ${x1} ${y1} C ${x1 + 26} ${y1 - lift}, ${x2 - 26} ${y2 - lift}, ${x2} ${y2}`);
    const knot = document.createElementNS(ns, "circle"); knot.setAttribute("cx", midX); knot.setAttribute("cy", midY); knot.setAttribute("r", 4);
    svg.append(path, knot); grid.appendChild(svg);
    const worm = document.createElement("div"); worm.className = "cmp-silkworm"; worm.setAttribute("aria-hidden", "true"); worm.innerHTML = PD.petArt("Silkworm");
    worm.style.left = midX + "px"; worm.style.top = midY - 18 + "px";
    grid.appendChild(worm);
    if (!PD.reducedMotion.matches && path.getTotalLength) {
      try { const len = path.getTotalLength(); path.style.strokeDasharray = "1 7"; } catch { /* ignore */ }
    }
  }
  V.drawCompareThread = drawThread;

  // ------------------------------------------------------------------
  // Library
  // ------------------------------------------------------------------
  V.renderLibrary = function () {
    const root = $("#den-list"); if (!root) return;
    PD.studio.render();
    if (root.hidden) { syncSelection(); return; }
    const lib = PD.state.library || { papers: [], collections: [], comparisons: [], searches: [], count: 0 };
    const zh = PD.state.lang === "zh";
    const filter = PD.state.libCollection || "all";
    const papers = filter === "all" ? lib.papers : lib.papers.filter((it) => it.collection_id === filter);
    let html = `<div class="view-head"><div><h1 class="view-title">${esc(t("library.title"))}</h1><p class="view-sub">${esc(t("library.sub"))}</p></div>
      <div class="import-export"><a class="box" href="/api/v2/library/export" download="paper-den-library.json">${PD.icon("download")}<span>${esc(t("library.export"))}</span></a>
        <button type="button" class="box" id="lib-import-btn">${PD.icon("upload")}<span>${esc(t("library.import"))}</span></button><input type="file" id="lib-import-file" accept="application/json,.json" hidden></div></div>`;
    // Collections
    html += `<section class="lib-section"><div class="lib-section-head"><h2>${esc(t("library.collections"))}</h2><span class="count">${lib.collections.length}</span></div>
      <div class="collection-row">
        <button type="button" class="collection-chip" data-col="all" aria-pressed="${filter === "all"}">${esc(t("library.all"))}<span class="n">${lib.papers.length}</span></button>
        ${lib.collections.map((c) => `<span class="row" style="gap:3px"><button type="button" class="collection-chip" data-col="${esc(c.id)}" aria-pressed="${filter === c.id}">${esc(c.name)}<span class="n">${c.count || 0}</span></button><button type="button" class="box ghost" data-col-del="${esc(c.id)}" aria-label="${esc(zh ? "删除分组 " : "Delete collection ") + esc(c.name)}" title="${esc(t("common.delete"))}">×</button></span>`).join("")}
        <span class="collection-actions"><input type="text" id="new-collection" maxlength="80" placeholder="${esc(t("library.newCollection"))}"><button type="button" class="box" id="add-collection">${esc(t("library.addCollection"))}</button></span>
      </div></section>`;
    // Saved papers
    html += `<section class="lib-section"><div class="lib-section-head"><h2>${esc(t("library.saved"))}</h2><span class="count">${esc(t("library.savedCount", { n: papers.length }))}</span></div>`;
    if (!papers.length) html += `<p class="lib-empty">${esc(t("library.emptySaved"))}</p>`;
    else html += `<div class="lib-cards">${papers.map((it) => {
      const p = it.paper || {}; const vol = PD.paperPalette(p);
      return `<article class="lib-card" data-pid="${esc(it.paper_id)}">
        <div class="lib-card-top"><div class="lib-thumb">${thumbSVG(vol, 40, 54)}</div><div><h3><button type="button" data-lib-open>${esc(p.title)}</button></h3><p class="lib-card-meta">${esc([PD.formatAuthors(p.authors || [], 3), p.year, p.venue || PD.host(p.url), typeLabel(p)].filter(Boolean).join(" · "))}</p></div></div>
        <textarea class="lib-note" maxlength="4000" placeholder="${esc(t("library.notePlaceholder"))}" aria-label="${zh ? "笔记" : "Note"}">${esc(it.note || "")}</textarea>
        <div class="lib-card-foot"><select aria-label="${zh ? "分组" : "Collection"}" data-lib-col><option value="">${esc(zh ? "未分组" : "No collection")}</option>${lib.collections.map((c) => `<option value="${esc(c.id)}" ${it.collection_id === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select><span class="quickread-note">${esc(dateText(it.saved_at))}</span></div>
        <div class="lib-card-actions"><button type="button" class="box" data-lib-gallery>${esc(zh ? "在馆内阅读" : "Read in library")}</button><button type="button" class="box" data-lib-save-note>${esc(t("library.saveNote"))}</button><button type="button" class="box" data-lib-choose data-choose="${esc(p.id)}"></button><button type="button" class="box danger" data-lib-remove>${esc(t("library.unsave"))}</button></div>
      </article>`;
    }).join("")}</div>`;
    html += `</section>`;
    // Comparisons
    html += `<section class="lib-section"><div class="lib-section-head"><h2>${esc(t("library.comparisons"))}</h2><span class="count">${(lib.comparisons || []).length}</span></div>`;
    if (!(lib.comparisons || []).length) html += `<p class="lib-empty">${esc(t("library.emptyComparisons"))}</p>`;
    else html += `<div class="saved-grid">${lib.comparisons.map((c) => `<article class="cmp-saved-card" data-cmp-id="${esc(c.id)}">
        <div class="pair"><span>${esc(PD.truncate(c.paper_a_title || c.paper_a, 70))}</span><span class="vs">A / B</span><span>${esc(PD.truncate(c.paper_b_title || c.paper_b, 70))}</span></div>
        <small>${esc(t("compare.dim." + (c.dimension || "object")))}${c.note ? " · " + esc(c.note) : ""} · ${esc(dateText(c.updated_at))}</small>
        <div class="row"><button type="button" class="box" data-cmp-open-saved>${esc(t("library.openCompare"))}</button><button type="button" class="box danger" data-cmp-del>${esc(t("library.delete"))}</button></div>
      </article>`).join("")}</div>`;
    html += `</section>`;
    // Search history
    html += `<section class="lib-section"><div class="lib-section-head"><h2>${esc(t("library.history"))}</h2><span class="count">${(lib.searches || []).length}</span></div>`;
    if (!(lib.searches || []).length) html += `<p class="lib-empty">${esc(t("library.emptyHistory"))}</p>`;
    else html += `<div class="history-list">${lib.searches.map((s) => `<div class="history-row"><button type="button" class="hist-open" data-hist="${esc(s.id)}">${esc(s.query)}${s.resolved_query && s.resolved_query.toLowerCase() !== s.query.toLowerCase() ? ` <span class="muted">→ ${esc(s.resolved_query)}</span>` : ""}</button><span class="hist-meta">${esc(statusLabel(s.status))} · ${s.result_count || 0} ${zh ? "篇" : "papers"} · ${esc(dateText(s.created_at))}</span></div>`).join("")}</div>
      <div class="row" style="margin-top:10px"><button type="button" class="box" id="clear-history">${esc(t("library.clearHistory"))}</button></div>`;
    html += `</section>`;
    root.innerHTML = html;
    bindLibrary(root);
    syncSelection();
  };
  function statusLabel(s) { return s === "ok" ? t("status.complete") : s === "clarify" ? t("search.clarifyKicker") : s === "no_results" ? t("results.noResults") : t("status.failed"); }
  function bindLibrary(root) {
    root.querySelectorAll("[data-col]").forEach((b) => b.addEventListener("click", () => { PD.state.libCollection = b.dataset.col; V.renderLibrary(); }));
    root.querySelectorAll("[data-col-del]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm(PD.state.lang === "zh" ? "删除这个分组？论文仍会保留在书架里（变为未分组）。" : "Delete this collection? Its papers stay on your shelf without a collection.")) return;
      try { await PD.api("/collections/" + encodeURIComponent(b.dataset.colDel), { method: "DELETE" }); if (PD.state.libCollection === b.dataset.colDel) PD.state.libCollection = "all"; await PD.app.refreshLibrary(); V.renderLibrary(); PD.toast(PD.state.lang === "zh" ? "分组已删除" : "Collection deleted"); }
      catch (err) { PD.toast(PD.friendlyError(err).message); }
    }));
    const addCol = async () => {
      const inp = $("#new-collection", root); if (!inp || !inp.value.trim()) { inp && inp.focus(); return; }
      try { await PD.api("/collections", PD.jsonRequest("POST", { name: inp.value.trim() })); inp.value = ""; await PD.app.refreshLibrary(); V.renderLibrary(); }
      catch (err) { PD.toast(PD.friendlyError(err).message); }
    };
    $("#add-collection", root)?.addEventListener("click", addCol);
    $("#new-collection", root)?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addCol(); } });
    const importFile = $("#lib-import-file", root);
    $("#lib-import-btn", root)?.addEventListener("click", () => importFile && importFile.click());
    importFile?.addEventListener("change", async () => {
      const file = importFile.files && importFile.files[0]; if (!file) return;
      try {
        const text = await file.text(); let parsed;
        try { parsed = JSON.parse(text); } catch { throw new Error(PD.state.lang === "zh" ? "文件不是有效的 JSON。" : "The file is not valid JSON."); }
        const res = await PD.api("/library/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed) });
        await PD.app.refreshLibrary(); V.renderLibrary();
        PD.toast(t("library.imported", res.imported || {}));
      } catch (err) { PD.toast(t("library.importFailed") + ": " + PD.friendlyError(err).message); }
      importFile.value = "";
    });
    root.querySelectorAll(".lib-card").forEach((card) => {
      const pid = card.dataset.pid; const it = (PD.state.library.papers || []).find((x) => x.paper_id === pid);
      const paper = it && it.paper || paperOf(pid);
      card.querySelector("[data-lib-open]")?.addEventListener("click", (e) => { if (paper) PD.app.openPaper(pid, e.currentTarget); });
      const ta = card.querySelector(".lib-note");
      card.querySelector("[data-lib-gallery]").onclick = () => {
        PD.studio.showGallery({ paper: pid, draft: ta.value !== ta.defaultValue ? ta.value : undefined });
      };
      card.querySelector("[data-lib-save-note]")?.addEventListener("click", async () => {
        const ok = await PD.app.saveNote(pid, ta ? ta.value : "");
        if (ok) { PD.toast(t("detail.noteSaved")); PD.state.library = await PD.app.refreshLibrary(); V.renderLibrary(); }
      });
      card.querySelector("[data-lib-col]")?.addEventListener("change", async (e) => {
        try { await PD.api(`/library/${encodeURIComponent(pid)}`, PD.jsonRequest("PATCH", { collection_id: e.target.value || "" })); PD.state.library = await PD.app.refreshLibrary(); V.renderLibrary(); }
        catch (err) { PD.toast(PD.friendlyError(err).message); }
      });
      card.querySelector("[data-lib-choose]").onclick = () => { if (paper) choose(paper); };
      card.querySelector("[data-lib-remove]")?.addEventListener("click", async () => { if (paper) { await PD.app.toggleSave(paper, card); PD.state.library = await PD.app.refreshLibrary(); V.renderLibrary(); } });
    });
    root.querySelectorAll(".cmp-saved-card").forEach((card) => {
      const cid = card.dataset.cmpId; const c = (PD.state.library.comparisons || []).find((x) => x.id === cid); if (!c) return;
      card.querySelector("[data-cmp-open-saved]")?.addEventListener("click", () => {
        PD.state.compare = { a: c.paper_a, b: c.paper_b, dimension: c.dimension || "object", note: c.note || "", id: c.id, details: {} };
        if (c.paper_a_data) remember([c.paper_a_data]); if (c.paper_b_data) remember([c.paper_b_data]);
        PD.app.navigate("compare");
      });
      card.querySelector("[data-cmp-del]")?.addEventListener("click", async () => {
        try { await PD.api("/comparisons/" + encodeURIComponent(cid), { method: "DELETE" }); PD.state.library = await PD.app.refreshLibrary(); V.renderLibrary(); PD.toast(PD.state.lang === "zh" ? "对比已删除" : "Comparison deleted"); }
        catch (err) { PD.toast(PD.friendlyError(err).message); }
      });
    });
    root.querySelectorAll("[data-hist]").forEach((b) => b.addEventListener("click", () => PD.app.loadStoredSearch(b.dataset.hist)));
    $("#clear-history", root)?.addEventListener("click", async () => {
      if (!confirm(PD.state.lang === "zh" ? "清空全部搜索历史？收藏和对比不会受影响。" : "Clear all search history? Saved papers and comparisons are not affected.")) return;
      try { await PD.api("/searches", { method: "DELETE" }); PD.state.library = await PD.app.refreshLibrary(); V.renderLibrary(); }
      catch (err) { PD.toast(PD.friendlyError(err).message); }
    });
  }
  function thumbSVG(vol, w, h) {
    return `<svg viewBox="0 0 40 54" aria-hidden="true" width="${w}" height="${h}"><rect width="40" height="54" fill="${vol.cover}"/><rect x="3" y="0" width="2" height="54" fill="rgba(0,0,0,.25)"/><g transform="translate(5 5) scale(.1)" style="--art-ink:${vol.ink};--art-accent:${vol.accent}">${PD.coverArtMarkup(vol.id)}</g></svg>`;
  }
  V.thumbSVG = thumbSVG;

  // ------------------------------------------------------------------
  // Preferences
  // ------------------------------------------------------------------
  V.renderPreferences = function () {
    const root = $("#view-preferences"); if (!root) return;
    const c = PD.state.companion; const zh = PD.state.lang === "zh";
    const health = PD.state.health || {};
    const llm = health.llm && health.llm.configured;
    const cats = { all: "all" };
    let html = `<div class="view-head"><div><h1 class="view-title">${esc(t("prefs.title"))}</h1><p class="view-sub">${esc(t("prefs.sub"))}</p></div></div>
      <div class="pref-grid">
        <section class="pref-card">
          <h2>${esc(t("prefs.partner"))}</h2><p class="pref-desc">${esc(t("prefs.partnerDesc"))}</p>
          <div class="pref-pets">${PD.petNames.map((n) => `<button type="button" class="pref-pet" data-pet="${n}" aria-pressed="${c.pet === n}">${PD.petArt(n)}<span>${esc(t("prefs.pet." + n))}</span></button>`).join("")}</div>
          <div class="stack"><span class="lbl muted">${esc(t("prefs.mode"))}</span>
            <div class="seg" role="group" aria-label="${esc(t("prefs.mode"))}">${["team", "solo", "hidden"].map((m) => `<button type="button" data-pet-mode="${m}" aria-pressed="${c.mode === m}">${esc(t("prefs.mode." + m))}</button>`).join("")}</div>
            <p class="pref-desc" id="pet-mode-desc">${esc(t("prefs.mode." + c.mode + ".desc"))}</p></div>
          <div class="pref-name"><label for="pref-pet-name">${esc(t("prefs.name"))}</label><input id="pref-pet-name" maxlength="24" value="${esc(c.name)}" placeholder="${esc(PD.petLabel(c.pet))}"><button type="button" class="box" id="pref-save-name">${esc(t("prefs.saveName"))}</button></div>
        </section>
        <section class="pref-card">
          <h2>${esc(t("prefs.appearance"))}</h2>
          <div class="stack"><span class="lbl muted">${esc(t("prefs.theme"))}</span>
            <div class="seg" role="group" aria-label="${esc(t("prefs.theme"))}">${["system", "light", "dark"].map((m) => `<button type="button" data-pref-theme="${m}" aria-pressed="${PD.state.theme === m}">${esc(t("theme." + (m === "system" ? "auto" : m)))}</button>`).join("")}</div></div>
          <div class="stack"><span class="lbl muted">${esc(t("prefs.lang"))}</span>
            <div class="seg" role="group" aria-label="${esc(t("prefs.lang"))}"><button type="button" data-pref-lang="en" aria-pressed="${PD.state.lang === "en"}">English</button><button type="button" data-pref-lang="zh" aria-pressed="${PD.state.lang === "zh"}">中文</button></div>
            <p class="pref-desc">${esc(t("prefs.langDesc"))}</p></div>
          <p class="pref-desc">${esc(t("prefs.motion"))}</p>
        </section>
        <section class="pref-card wide">
          <h2>${esc(t("prefs.status"))}</h2>
          <div class="status-grid">
            <div class="status-cell"><span>${esc(t("prefs.status.answers"))}</span><strong>${esc(llm ? t("prefs.status.llm") : t("prefs.status.rules"))}</strong><small>${esc(zh ? "翻译与释义会严格保留原意；模型只负责改写措辞，不替代证据。" : "Translation keeps the original meaning; a model only rephrases, it never replaces evidence.")}</small></div>
            <div class="status-cell"><span>${esc(t("prefs.status.sources"))}</span><strong>${esc(t("prefs.status.sourcesValue"))}</strong><small>${esc(zh ? "无需密钥；并发查询，单点失败保留其余来源的结果。" : "No key needed; queried concurrently, one failing source never discards the others.")}</small></div>
            <div class="status-cell"><span>${esc(t("prefs.status.storage"))}</span><strong>${esc(t("prefs.status.storageValue"))}</strong><small>${esc(zh ? "收藏 " + ((PD.state.library && PD.state.library.count) || 0) + " 篇；无需登录，换机请导出 JSON。" : ((PD.state.library && PD.state.library.count) || 0) + " saved papers; no login. Export JSON to move machine.")}</small></div>
          </div>
          <p class="pref-desc">${esc(t("prefs.status.note"))}</p>
        </section>
      </div>`;
    root.innerHTML = html;
    root.querySelectorAll("[data-pet]").forEach((b) => b.addEventListener("click", () => { c.pet = b.dataset.pet; localStorage.setItem("den-v2-pet", c.pet); PD.companion.paint(); V.renderPreferences(); const again = root.querySelector(`[data-pet="${c.pet}"]`); if (again) again.focus(); }));
    root.querySelectorAll("[data-pet-mode]").forEach((b) => b.addEventListener("click", () => {
      c.mode = b.dataset.petMode; localStorage.setItem("den-v2-pet-mode", c.mode); PD.companion.paint();
      if (c.mode === "hidden") { PD.companion.bookmarks = []; if (PD.companion.renderBookmarks) PD.companion.renderBookmarks(); }
      V.renderPreferences(); const again = root.querySelector(`[data-pet-mode="${c.mode}"]`); if (again) again.focus();
    }));
    $("#pref-save-name", root)?.addEventListener("click", () => { const inp = $("#pref-pet-name", root); c.name = inp ? inp.value.trim() : ""; localStorage.setItem("den-v2-pet-name", c.name); PD.companion.paint(); PD.toast(t("prefs.nameSaved")); });
    root.querySelectorAll("[data-pref-theme]").forEach((b) => b.addEventListener("click", () => { PD.applyTheme(b.dataset.prefTheme); V.renderPreferences(); const again = root.querySelector(`[data-pref-theme="${b.dataset.prefTheme}"]`); if (again) again.focus(); }));
    root.querySelectorAll("[data-pref-lang]").forEach((b) => b.addEventListener("click", () => { PD.setLang(b.dataset.prefLang); }));
  };
  V.statusLabel = statusLabel;
})();
