"use strict";

const $ = (id) => document.getElementById(id);
const messages = $("messages");
const composer = $("composer");
const prompt = $("prompt");
const workspace = $("workspace");
const dialog = $("dialog");
const userTheme = window.matchMedia("(prefers-color-scheme: dark)");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const desktop = window.matchMedia("(min-width: 1100px)");
const mobile = window.matchMedia("(max-width: 767px)");

const stages = {
  planner: ["Planner", "Interprets the question", "plan"],
  researcher: ["Researcher", "Searches and gathers evidence", "search"],
  evaluator: ["Evaluator", "Checks relevance and coverage", "scale"],
  responder: ["Responder", "Writes findings with citations", "write"],
  error_handler: ["Error handler", "Explains what happened", "alert"],
};
const toolIcons = {web_search: "globe", document_retrieval: "file", summarizer: "note", openalex: "book", crossref: "book"};
const currentThreadKey = "research-desk-thread";
const themeKey = "research-desk-theme";

function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (value) => value.toString(16).padStart(2, "0")).join("");
}

let thread = localStorage.getItem(currentThreadKey) || newId();
let threads = [];
let history = [];
let pending = null;
let loadId = 0;
let currentTopic = "";
let runStatus = "ready";
let drawer = null;
let drawerOpener = null;
let toastTimer;
let searchMode = "answer";
let answerScope = "Offline search";
let generationMode = "rules";

function researchStatus() {
  const compact = mobile.matches;
  const generation = generationMode === "llm" ? (compact ? "LLM" : "LLM answers") : (compact ? "Rules" : "Rules answers");
  const retrieval = searchMode === "papers"
    ? (compact ? "Online papers" : "Online paper search")
    : compact && answerScope === "Live web + local notes" ? "Live web + notes" : answerScope;
  return generation + " · " + retrieval;
}

function setSearchMode(mode) {
  searchMode = mode;
  const papers = mode === "papers";
  $("answer-search").setAttribute("aria-pressed", String(!papers));
  $("paper-search").setAttribute("aria-pressed", String(papers));
  const status = researchStatus();
  $("scope-hint").textContent = status;
  $("mode-label").textContent = status;
  $("mode").title = status + (generationMode === "llm"
    ? " (language model with rules fallback)"
    : " (deterministic rules)") + (papers ? " · OpenAlex, then Crossref" : "");
  prompt.placeholder = papers ? "Search any topic, e.g. sleep and memory since 2022…" : "Ask a research question…";
}

for (const mode of ["answer", "paper"]) {
  $(mode + "-search").addEventListener("click", () => {
    setSearchMode(mode === "paper" ? "papers" : "answer");
    prompt.focus();
  });
}
mobile.addEventListener("change", () => setSearchMode(searchMode));
const nodes = new Map();
const tools = new Map();

function el(tag, className = "", value = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== null) element.textContent = value;
  return element;
}

function icon(name) {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(namespace, "use");
  use.setAttribute("href", "#i-" + name);
  svg.append(use);
  return svg;
}

function button(label, style, iconName = null, visible = true) {
  const control = el("button", style, visible ? label : null);
  control.type = "button";
  if (!visible) control.setAttribute("aria-label", label);
  if (iconName) control.prepend(icon(iconName));
  return control;
}

function toast(message) {
  clearTimeout(toastTimer);
  (dialog.open ? dialog : document.body).append($("toast"));
  $("toast").textContent = message;
  $("toast").hidden = false;
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 3800);
}

function codedError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function networkError() {
  return codedError(
    "The connection was interrupted. Check your network and try again — your question is kept here.",
    "network_error",
  );
}

async function responseBody(response) {
  if (!response.headers.get("content-type")?.includes("application/json")) return null;
  return response.json().catch(() => null);
}

async function requestError(response) {
  const payload = await responseBody(response);
  const detail = payload?.error;
  if (detail?.message) {
    const error = codedError(detail.message, detail.code || "service_error");
    error.options = detail.options;
    return error;
  }
  if (response.status === 401) return codedError("Sign in to the preview again, then retry.", "unauthorized");
  if (response.status === 429) return codedError("Too many requests just now. Wait a moment and try again.", "rate_limited");
  if (response.status === 503 || response.status >= 500) {
    return codedError(
      "The research service is temporarily unavailable. Your question is kept here — try again in a moment.",
      "service_unavailable",
    );
  }
  if (response.status === 404) return codedError("That item could not be found. Refresh and try again.", "http_404");
  return codedError("The research service could not complete that request. Please try again.", "http_" + response.status);
}

async function api(path, options) {
  let response;
  try {
    response = await fetch("/api" + path, options);
  } catch {
    throw networkError();
  }
  if (!response.ok) throw await requestError(response);
  const body = await responseBody(response);
  if (!body) {
    throw codedError("The research service returned an unreadable response. Your question is kept — try again.", "bad_response");
  }
  return body;
}

function jsonRequest(method, body) {
  return {method, headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)};
}

function applyTheme(choice) {
  const theme = ["light", "dark", "system"].includes(choice) ? choice : "system";
  document.documentElement.dataset.theme = theme === "system" ? (userTheme.matches ? "dark" : "light") : theme;
  document.querySelectorAll("[data-theme-option]").forEach((control) => {
    control.setAttribute("aria-pressed", String(control.dataset.themeOption === theme));
  });
  localStorage.setItem(themeKey, theme);
}
applyTheme(localStorage.getItem(themeKey) || "system");
userTheme.addEventListener("change", () => applyTheme(localStorage.getItem(themeKey)));
document.querySelectorAll("[data-theme-option]").forEach((control) => {
  control.addEventListener("click", () => applyTheme(control.dataset.themeOption));
});

function setDrawer(next, opener = null) {
  const restoreFocus = !next && drawer ? drawerOpener : null;
  drawer = next;
  drawerOpener = opener;
  workspace.classList.toggle("sidebar-open", drawer === "sidebar");
  workspace.classList.toggle("activity-open", drawer === "activity");
  $("scrim").hidden = !drawer;
  $("main-panel").inert = Boolean(drawer);
  $("sidebar").inert = drawer === "activity";
  $("activity").inert = drawer === "sidebar";
  $("open-sidebar").setAttribute("aria-expanded", String(drawer === "sidebar"));
  $("open-activity").setAttribute("aria-expanded", String(drawer === "activity" || (desktop.matches && !workspace.classList.contains("activity-collapsed"))));
  if (drawer) $(drawer === "sidebar" ? "close-sidebar" : "close-activity").focus();
  else if (restoreFocus?.getClientRects().length) restoreFocus.focus();
}
$("open-sidebar").addEventListener("click", (event) => setDrawer("sidebar", event.currentTarget));
$("close-sidebar").addEventListener("click", () => setDrawer(null));
$("scrim").addEventListener("click", () => setDrawer(null));
$("open-activity").addEventListener("click", (event) => {
  if (desktop.matches) {
    workspace.classList.remove("activity-collapsed");
    setDrawer(null);
    $("close-activity").focus();
  } else {
    setDrawer("activity", event.currentTarget);
  }
});
$("close-activity").addEventListener("click", () => {
  if (desktop.matches) {
    workspace.classList.add("activity-collapsed");
    setDrawer(null);
    $("open-activity").focus();
  } else {
    setDrawer(null);
  }
});
[desktop, mobile].forEach((query) => query.addEventListener("change", () => setDrawer(null)));
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && drawer && !dialog.open) setDrawer(null);
});
setDrawer(null);

function threadLabel() {
  return threads.find((item) => item.id === thread)?.title || (currentTopic || "New research");
}

function drawThreads() {
  $("thread-title").textContent = threadLabel();
  const list = $("threads");
  list.replaceChildren();
  if (!threads.length) list.append(el("p", "empty-history", "No research sessions yet"));
  for (const item of threads) {
    const row = el("div", "thread-row" + (item.id === thread ? " active" : ""));
    const open = button("Open " + item.title, "thread-open", "chat", false);
    open.append(el("span", "", item.title));
    open.title = item.title;
    open.disabled = Boolean(pending);
    if (item.id === thread) open.setAttribute("aria-current", "true");
    open.addEventListener("click", () => {
      setDrawer(null);
      switchThread(item.id).catch((error) => toast(error.message));
    });
    const manage = button("Manage " + item.title, "icon-button", "more", false);
    manage.title = "Rename or delete";
    manage.disabled = Boolean(pending);
    manage.addEventListener("click", () => manageThread(item));
    row.append(open, manage);
    list.append(row);
  }
}

async function refreshThreads() {
  threads = (await api("/threads")).threads;
  drawThreads();
}

function setTopic(topic) {
  currentTopic = topic || "";
  $("current-topic").textContent = currentTopic || "No active topic";
  $("current-topic").classList.toggle("inactive", !currentTopic);
  $("thread-title").textContent = threadLabel();
}

function drawTimeline() {
  const openPlan = Boolean($("timeline").querySelector("details[open]"));
  const timeline = $("timeline");
  timeline.replaceChildren();
  for (const [name, [label, description, glyph]] of Object.entries(stages)) {
    const node = nodes.get(name);
    if (name === "error_handler" && !node) continue;
    let state = node?.status || (["completed", "failed", "stopped"].includes(runStatus) ? "skipped" : "waiting");
    if (runStatus === "stopped" && state === "running") state = "stopped";
    const row = el("li", "timeline-item " + state);
    row.dataset.node = name;
    const marker = el("span", "node-icon");
    marker.append(icon(glyph));
    const meta = el("div", "node-meta");
    const title = el("div", "node-title");
    const status = state[0].toUpperCase() + state.slice(1);
    const duration = node?.duration_ms;
    const badge = el("span", "node-status", duration === undefined ? status : status + " · " + duration + " ms");
    title.append(el("strong", "", label), badge);
    let detail = description;
    if (name === "planner" && node?.reused_evidence) detail = "Reused the previous turn’s evidence";
    if (name === "researcher" && node?.attempt > 1) {
      detail = nodes.get("planner")?.search_mode === "papers" ? "Checking the next catalog" : "Attempt " + node.attempt + " of 3";
    }
    if (name === "evaluator" && typeof node?.sufficient === "boolean") {
      const candidates = node.candidates ?? node.hits ?? 0;
      const usable = node.usable ?? 0;
      if (node.sufficient) detail = usable + " usable passage" + (usable === 1 ? "" : "s") + " from " + candidates + " candidate" + (candidates === 1 ? "" : "s");
      else if (node.reason === "candidates_irrelevant" || (candidates > 0 && usable === 0)) detail = "Found " + candidates + " candidate" + (candidates === 1 ? "" : "s") + ", but none answer this question";
      else if (candidates === 0) detail = "No relevant candidates were returned";
      else detail = "Only part of the question is supported (" + usable + " usable passage" + (usable === 1 ? "" : "s") + ")";
    }
    if (name === "error_handler") detail = "Explains what happened and the next step";
    meta.append(title, el("span", "node-description", detail));
    if (name === "evaluator" && node && (node.candidates !== undefined || node.reason)) {
      const candidates = node.candidates ?? node.hits ?? 0;
      const usable = node.usable ?? 0;
      const meter = el("div", "evidence-meter");
      meter.dataset.ok = String(Boolean(node.sufficient));
      meter.append(
        el("span", "", "Candidates returned: " + candidates),
        el("span", "", "Passages that answer the question: " + usable),
        el("strong", "", node.sufficient ? "Evidence passes the check" : (candidates > 0 && usable === 0 ? "Hits are not evidence for this question" : "Evidence is not sufficient yet")),
      );
      meta.append(meter);
    }
    if (name === "planner" && node?.questions?.length) {
      const plan = el("details", "plan-questions");
      plan.open = openPlan;
      plan.append(el("summary", "", "Research plan"));
      const items = el("ul");
      node.questions.forEach((question) => items.append(el("li", "", question)));
      plan.append(items);
      meta.append(plan);
    }
    row.append(marker, meta);
    timeline.append(row);
  }
  const run = $("run-status");
  const label = {ready: "Ready", running: "In progress", completed: "Complete", failed: "Needs attention", stopped: "Stopped"}[runStatus];
  run.className = "run-status " + runStatus;
  run.replaceChildren(el("span"), document.createTextNode(label));
}

function drawTools() {
  const list = $("tool-list");
  const open = new Set(Array.from(list.querySelectorAll("details[open]"), (item) => item.dataset.call));
  list.replaceChildren();
  $("tool-panel").hidden = !tools.size;
  for (const call of tools.values()) {
    const row = el("li");
    const detail = el("details");
    detail.dataset.call = call.id;
    detail.open = open.has(call.id);
    const summary = el("summary", "", call.tool);
    const count = call.status === "running" ? "Running…" : call.status === "failed" ? "Failed" : call.hits + " hit" + (call.hits === 1 ? "" : "s");
    summary.append(el("span", "tool-count", count));
    const facts = el("dl", "tool-pair");
    for (const [key, value] of Object.entries(call.params || {})) {
      facts.append(el("dt", "", key), el("dd", "", String(value)));
    }
    facts.append(el("dt", "", "status"), el("dd", "", call.status));
    if (call.duration_ms !== undefined) facts.append(el("dt", "", "time"), el("dd", "", call.duration_ms + " ms"));
    if (call.origins?.length) facts.append(el("dt", "", "origin"), el("dd", "", call.origins.join(", ")));
    detail.append(summary, facts);
    row.append(detail);
    list.append(row);
  }
}

function resetActivity(trace = [], topic = "", error = null) {
  if (typeof clearBookmarks === "function") clearBookmarks();
  nodes.clear();
  tools.clear();
  trace.forEach((item) => {
    nodes.set(item.node, item);
    (item.tools || []).forEach((call) => tools.set(call.id, call));
  });
  runStatus = trace.length ? (error ? "failed" : "completed") : (error ? "failed" : "ready");
  setTopic(topic);
  drawTimeline();
  drawTools();
}

function safeURL(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

// Rendering uses text nodes for all content, including evidence from external search.
function inline(target, text, citations) {
  const tokens = /\\([\\^*_{}\[\]<>])|\*\*([^*\n]+)\*\*|\[(\d+)\]/g;
  let start = 0;
  for (const match of text.matchAll(tokens)) {
    target.append(document.createTextNode(text.slice(start, match.index)));
    if (match[1]) {
      target.append(document.createTextNode(match[1]));
    } else if (match[2]) {
      const strong = el("strong");
      inline(strong, match[2], []);
      target.append(strong);
    } else if (citations[Number(match[3]) - 1]) {
      const citation = button(match[3], "citation");
      citation.setAttribute("aria-label", "Show source " + match[3]);
      citation.addEventListener("click", () => {
        citations.forEach((card) => card.classList.remove("highlight"));
        const source = citations[Number(match[3]) - 1];
        source.classList.add("highlight");
        openReader(source.evidenceRef, citation);
        return;

      });
      target.append(citation);
    } else {
      target.append(document.createTextNode(match[0]));
    }
    start = match.index + match[0].length;
  }
  target.append(document.createTextNode(text.slice(start)));
}

function renderMarkdown(target, text, citations = []) {
  target.replaceChildren();
  let list = null;
  for (const line of text.split("\n")) {
    const heading = /^(#{1,3}) (.+)$/.exec(line);
    const item = /^([-*]|\d+\.) (.+)$/.exec(line);
    if (item) {
      const tag = item[1].endsWith(".") ? "OL" : "UL";
      if (list?.tagName !== tag) {
        list = el(tag);
        target.append(list);
      }
      const entry = el("li");
      inline(entry, item[2], citations);
      list.append(entry);
    } else {
      list = null;
      if (!line.trim()) continue;
      const node = el(heading ? "h" + (Math.max(2, heading[1].length)) : "p");
      inline(node, heading ? heading[2] : line, citations);
      target.append(node);
    }
  }
}

function citationText(source) {
  const authors = source.authors?.join(", ");
  const link = source.doi ? "https://doi.org/" + source.doi : source.url || source.reference;
  return [authors, source.year && "(" + source.year + ")", source.title, source.journal, link].filter(Boolean).join(". ");
}

function sourceCard(source, index, messageId) {
  const item = el("li", "source-card");
  item.tabIndex = -1;
  item.evidenceRef = evidenceRef(source, index, messageId);
  item.setAttribute("aria-label", "Source " + (index + 1) + ", " + source.title);
  const url = source.url && safeURL(source.url);
  const body = el("div", "source-body");
  const title = el(url ? "a" : "span", "source-title", source.title);
  if (url) {
    title.href = url.href;
    title.target = "_blank";
    title.rel = "noopener noreferrer";
    title.append(icon("diagonal"));
  }
  const meta = el("p", "source-meta");
  const origins = {mock_web: "Offline web", tavily: "Tavily", openalex: "OpenAlex", crossref: "Crossref"};
  const origin = origins[source.origin] || "Document";
  const paper = ["openalex", "crossref"].includes(source.tool);
  const location = source.journal || url?.hostname || source.reference;
  meta.append(icon(toolIcons[source.tool] || "file"), document.createTextNode([source.year, location, origin].filter(Boolean).join(" · ")));
  meta.title = source.tool;
  const relevance = el("progress", "relevance");
  relevance.max = 100;
  relevance.value = Math.round((source.score || 0) * 100);
  relevance.setAttribute("aria-label", "Relevance " + relevance.value + "%");
  relevance.title = "Relevance " + relevance.value + "%";
  body.append(title, meta);
  if (paper || source.doi) {
    item.classList.add("publication");
    if (source.authors?.length) {
      const authors = el("details", "author-list");
      authors.append(el("summary", "", source.authors.slice(0, 3).join(", ") +
        (source.authors.length > 3 ? " + " + (source.authors.length - 3) + " authors" : "")),
        el("p", "authors", source.authors.join(", ")));
      body.append(authors);
    }
    if (source.doi) body.append(el("p", "authors", "DOI " + source.doi));
    if (source.correction) {
      const notice = el("a", "correction", "Publisher correction");
      notice.href = "https://doi.org/" + source.correction;
      notice.target = "_blank";
      notice.rel = "noopener noreferrer";
      body.append(notice);
    }
    if (paper && !source.abstract) body.append(el("p", "authors", "No abstract provided"));
  } else {
    body.append(relevance);
  }
  const excerpt = paper ? source.abstract : source.snippet;
  if (excerpt) {
    const details = el("details", "excerpt");
    details.append(el("summary", "", paper ? "Abstract" : "Preview"), el("p", "", excerpt));
    body.append(details);
  }
  if (paper || source.doi) {
    const copyCitation = button("Copy citation", "copy-reference", "copy");
    copyCitation.addEventListener("click", () => copy(citationText(source), "Citation copied"));
    body.append(copyCitation);
  }
  const actions = el("div", "source-actions");
  const read = button("Read evidence", "den-btn mini-btn", "search");
  read.onclick = () => openReader(item.evidenceRef, read);
  actions.append(read);
  if (item.evidenceRef.key) {
    for (const slot of ["a", "b"]) {
      const control = button("Use as " + slot.toUpperCase(), "den-btn mini-btn slot-" + slot);
      control.classList.add("compare-slot");
      control.dataset.slot = slot;
      control.dataset.message = item.evidenceRef.message_id || "";
      control.dataset.index = String(item.evidenceRef.index);
      control.dataset.key = item.evidenceRef.key;
      control.setAttribute("aria-label", "Use " + source.title + " as source " + slot.toUpperCase() + " for comparison");
      control.setAttribute("aria-pressed", String(Boolean(readingDesk[slot] && sameRef(readingDesk[slot], item.evidenceRef))));
      control.addEventListener("click", () => assignSlot(slot, item.evidenceRef, control));
      actions.append(control);
    }
  }
  body.append(actions);
  item.append(el("span", "source-number", String(index + 1)), body);
  return item;
}

function renderUser(text) {
  const bubble = el("p", "bubble", text.trim() ? text : "Empty question");
  if (!text.trim()) bubble.classList.add("empty");
  messages.append(bubble);
}

function answerShell(error = false) {
  const card = el("article", "answer-card" + (error ? " error-card" : ""));
  const header = el("div", "answer-header");
  const avatar = el("span", "answer-avatar");
  avatar.append(icon(error ? "alert" : "orbit"));
  header.append(avatar, el("span", "", error ? "Research couldn’t finish" : "Research Assistant"));
  const content = el("div", "answer-content");
  card.append(header, content);
  return {card, header, content};
}

function markdownAnswer(item) {
  let text = item.content;
  if (item.sources?.length) {
    text += "\n\n## Sources\n" + item.sources.map((source, index) => (
      (index + 1) + ". " + citationText(source) + " (" + source.tool + ")"
    )).join("\n");
  }
  return text;
}

async function copy(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    toast(message);
    return true;
  } catch {
    toast("Copy is unavailable. You can select the text or export the session.");
  }
}

const TRANSIENT_CODES = new Set([
  "service_unavailable", "network_error", "stream_error", "tool_failure", "internal_error",
  "bad_response", "rate_limited", "http_500", "http_502", "http_503", "http_504",
]);

function renderAssistant(item, question) {
  const clarify = item.error?.code === "clarification_needed";
  const {card, header, content} = answerShell(Boolean(item.error) && !clarify);
  if (clarify) {
    card.classList.add("clarify-card");
    header.querySelector(".answer-avatar use")?.setAttribute("href", "#i-chat");
    header.lastElementChild.textContent = "One quick question";
  }
  if (item.stopped) header.lastElementChild.textContent = "Live viewing stopped";
  const result = item.sources || [];
  const cards = result.map((source, i) => sourceCard(source, i, item.message_id));
  if (item.error) {
    const mode = item.trace?.[0]?.search_mode || item.searchMode || "answer";
    content.append(el("p", "", item.content));
    if (Array.isArray(item.error.options) && item.error.options.length) {
      const options = el("div", "clarify-options");
      options.setAttribute("aria-label", "Choose a direction");
      item.error.options.forEach((option) => {
        const choose = button(option.label, "clarify-button");
        choose.addEventListener("click", () => {
          if (pending) return;
          setSearchMode(option.mode || mode);
          send(option.message || option.label, option.mode || mode);
        });
        options.append(choose);
      });
      card.append(options);
    }
    const actions = el("div", "error-actions");
    const retryStyle = item.error.code === "clarification_needed" ? "secondary-button" : "retry-button";
    const retry = button(TRANSIENT_CODES.has(item.error.code) ? "Try again" : "Edit question", retryStyle, "retry");
    retry.addEventListener("click", () => {
      if (pending) return;
      if (TRANSIENT_CODES.has(item.error.code)) {
        send(question, mode);
      } else {
        setSearchMode(mode);
        prompt.value = question;
        resizePrompt();
        prompt.focus();
      }
    });
    actions.append(retry);
    if (item.error.code === "no_results" && mode === "answer") {
      const expand = button("Search papers online", "secondary-button", "book");
      expand.title = "Search OpenAlex and Crossref with this question";
      expand.addEventListener("click", () => {
        if (pending) return;
        setSearchMode("papers");
        send(question, "papers");
      });
      actions.append(expand);
    }
    card.append(actions);
    if (item.error.code === "no_results" || item.error.code === "clarification_needed") {
      card.append(el("p", "pet-fallback-note", "The question above is still yours to edit — nothing was overwritten."));
    }
  } else {
    const copyButton = button("Copy answer", "icon-button", "copy", false);
    copyButton.title = "Copy answer";
    copyButton.addEventListener("click", () => copy(markdownAnswer(item), "Answer copied"));
    header.append(copyButton);
    renderMarkdown(content, item.content, cards);
  }
  if (cards.length) {
    const section = el("section", "source-section");
    const list = el("ol", "sources");
    list.append(...cards);
    section.append(el("h3", "", "Sources"), list);
    card.append(section);
  }
  (item.warnings || []).forEach((warning) => card.append(el("p", "answer-warning", warning)));
  messages.append(card);
}

function revealMessages(show) {
  $("field").hidden = show;
  workspace.hidden = !show;
  document.body.classList.toggle("reading-mode", show);
  (show ? $("main-panel") : $("home-input")).append(composer.parentElement);
  messages.hidden = !show;
}

function scrollConversation(force = false) {
  const scroller = $("conversation");
  if (force || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 160) {
    scroller.scrollTop = scroller.scrollHeight;
  }
}

function scrollToLatestAnswer() {
  const card = messages.lastElementChild;
  if (!card) return;
  // Bring the new answer's opening lines into view instead of leaving them
  // below the composer. "auto" under reduced motion avoids a long glide.
  card.scrollIntoView({block: "start", behavior: reducedMotion.matches ? "auto" : "smooth"});
}

function drawHistory(items) {
  history = items;
  messages.replaceChildren();
  let previousQuestion = "";
  items.forEach((item) => {
    if (item.role === "user") {
      previousQuestion = item.content;
      renderUser(item.content);
    } else {
      renderAssistant(item, previousQuestion);
    }
  });
  revealMessages(Boolean(items.length));
  $("export").disabled = !items.length;
  scrollConversation(true);
}

async function switchThread(id) {
  if (pending) return;
  const requestId = ++loadId;
  thread = id;
  readingDesk = emptyDesk();
  setSearchMode("answer");
  localStorage.setItem(currentThreadKey, id);
  drawHistory([]);
  resetActivity();
  drawThreads();
  updateDeskBadge();
  const restored = await api("/history/" + encodeURIComponent(id));
  if (loadId !== requestId || pending) return;
  readingDesk = restored.desk || emptyDesk();
  drawHistory(restored.messages);
  updateDeskBadge();
  const last = restored.messages.filter((item) => item.role === "assistant").at(-1);
  resetActivity(last?.trace, restored.topic, last?.error);
}

$("new-thread").addEventListener("click", () => {
  if (pending) return;
  setDrawer(null);
  switchThread(newId()).catch((error) => toast(error.message));
  prompt.value = "";
  resizePrompt();
  prompt.focus();
});

function showDialog(title, body) {
  $("dialog-title").textContent = title;
  $("dialog-body").replaceChildren(body);
  if (!dialog.open) dialog.showModal();
}
$("close-dialog").addEventListener("click", () => dialog.close());

function manageThread(item) {
  const form = el("form");
  const label = el("label", "", "Session name");
  label.htmlFor = "rename-field";
  const input = el("input");
  input.id = "rename-field";
  input.value = item.title;
  input.maxLength = 100;
  input.required = true;
  const actions = el("div", "dialog-actions");
  const rename = button("Save name", "primary-button");
  rename.type = "submit";
  const remove = button("Delete session", "secondary-button", "trash");
  remove.addEventListener("click", () => confirmDelete(item));
  actions.append(remove, rename);
  form.append(label, input, actions);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!input.value.trim()) {
      input.focus();
      return;
    }
    rename.disabled = true;
    try {
      await api("/threads/" + item.id, jsonRequest("PATCH", {title: input.value.trim()}));
      dialog.close();
      await refreshThreads();
      toast("Session renamed");
    } catch (error) {
      toast(error.message);
    } finally {
      rename.disabled = false;
    }
  });
  showDialog("Manage session", form);
  input.focus();
  input.select();
}

function confirmDelete(item) {
  const body = el("div");
  const actions = el("div", "dialog-actions");
  const cancel = button("Cancel", "secondary-button");
  cancel.addEventListener("click", () => manageThread(item));
  const remove = button("Delete session", "danger-button");
  remove.addEventListener("click", async () => {
    remove.disabled = true;
    try {
      await api("/threads/" + item.id, {method: "DELETE"});
      dialog.close();
      if (item.id === thread) await switchThread(newId());
      await refreshThreads();
      toast("Session deleted");
    } catch (error) {
      toast(error.message);
    } finally {
      remove.disabled = false;
    }
  });
  actions.append(cancel, remove);
  body.append(el("p", "dialog-body-text", "Delete “" + item.title + "” and its messages?"), actions);
  showDialog("Delete session", body);
  cancel.focus();
}

$("show-graph").addEventListener("click", async () => {
  const body = el("div");
  const flow = el("div", "graph-steps");
  ["Planner", "Researcher", "Evaluator", "Responder"].forEach((stage, index) => {
    if (index) flow.append(icon("chevron"));
    flow.append(el("span", "graph-step", stage));
  });
  const conditions = el("ul", "graph-conditions");
  [
    "Planner → Error handler for invalid or unclear input. A follow-up with relevant saved evidence can go straight to Responder.",
    "Researcher → Evaluator after retrieval. Tool failures can trigger up to two retries.",
    "Evaluator → Responder when the evidence covers the question. Insufficient evidence triggers a revised search or a friendly error.",
  ].forEach((line) => conditions.append(el("li", "", line)));
  body.append(flow, conditions);
  showDialog("Research workflow", body);
  try {
    const {mermaid} = await api("/graph");
    const details = el("details", "graph-details");
    const copyGraph = button("Copy Mermaid", "secondary-button", "copy");
    copyGraph.addEventListener("click", () => copy(mermaid, "Mermaid copied"));
    details.append(el("summary", "", "Mermaid diagram"), el("pre", "", mermaid), copyGraph);
    body.append(details);
  } catch (error) {
    body.append(el("p", "answer-warning", error.message));
  }
});

$("export").addEventListener("click", () => {
  const lines = ["# " + threadLabel()];
  history.forEach((item) => lines.push("## " + (item.role === "user" ? "You" : "Research Assistant"), markdownAnswer(item)));
  if (readingDesk.a || readingDesk.b || readingDesk.clips.length || readingDesk.note) {
    lines.push("## Reading desk", readingDesk.dimension);
    for (const slot of ["a", "b"]) {
      const source = resolveSource(readingDesk[slot]);
      if (source) {
        const quote = passage(source, readingDesk.dimension);
        lines.push(
          slot.toUpperCase() + ". " + citationText(source),
          quote || (excerpt(source) ? "Not reported in the available excerpt." : "Bibliographic record only."),
        );
      }
    }
    for (const ref of readingDesk.clips) {
      const source = resolveSource(ref);
      if (source) lines.push(citationText(source), excerpt(source));
    }
    if (readingDesk.note) lines.push("Next question", readingDesk.note);
  }
  const file = URL.createObjectURL(new Blob([lines.join("\n\n") + "\n"], {type: "text/markdown;charset=utf-8"}));
  const anchor = el("a");
  anchor.href = file;
  anchor.download = "research-" + thread + ".md";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(file), 500);
  toast("Session exported");
});

function resizePrompt() {
  prompt.style.height = "auto";
  prompt.style.height = Math.min(prompt.scrollHeight, 148) + "px";
}

function setBusy(busy) {
  prompt.disabled = busy;
  $("answer-search").disabled = busy;
  $("paper-search").disabled = busy;
  $("new-thread").disabled = busy;
  document.querySelectorAll(".suggestion").forEach((control) => { control.disabled = busy; });
  $("send").setAttribute("aria-label", busy ? "Stop response" : "Send message");
  $("send").title = busy ? "Stop response" : "Send message";
  $("send").replaceChildren(icon(busy ? "stop" : "up"));
  drawThreads();
}

async function readEvents(response, onEvent) {
  if (!response.ok || !response.headers.get("content-type")?.includes("text/event-stream")) {
    throw await requestError(response);
  }
  const reader = response.body.getReader();
  const decode = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const {done, value} = await reader.read();
      buffer += decode.decode(value, {stream: !done});
      const packets = buffer.split("\n\n");
      buffer = packets.pop();
      for (const packet of packets) {
        const data = packet.split("\n").filter((line) => line.startsWith("data: ")).map((line) => line.slice(6));
        if (!data.length) continue;
        let event;
        try {
          event = JSON.parse(data.join("\n"));
        } catch {
          throw codedError(
            "The research stream was interrupted before it finished. Your question is kept here — try again.",
            "stream_error",
          );
        }
        onEvent(event);
      }
      if (done) return;
    }
  } finally {
    reader.releaseLock();
  }
}

function onActivity(event) {
  if (event.type === "tool_call") {
    tools.set(event.id, event);
    drawTools();
  } else if (event.type === "node_start" || event.type === "node_end") {
    nodes.set(event.node, event);
    if (event.topic) setTopic(event.topic);
    drawTimeline();
  }
}

async function send(question, mode = searchMode) {
  question = String(question || "").trim();
  if (pending || !question) return;
  pending = new AbortController();
  const controller = pending;
  loadId += 1;
  localStorage.setItem(currentThreadKey, thread);
  prompt.value = "";
  resizePrompt();
  setBusy(true);
  revealMessages(true);
  renderUser(question);
  const placeholder = answerShell();
  const dots = el("div", "loading-dots");
  dots.setAttribute("aria-label", "Research in progress");
  dots.append(el("span"), el("span"), el("span"));
  placeholder.content.append(dots);
  messages.append(placeholder.card);
  resetActivity([], currentTopic);
  runStatus = "running";
  drawTimeline();
  scrollConversation(true);
  $("announcement").textContent = "Research started";
  petCue(null, "Thinking with you…");
  let result;
  let stopped = false;
  let tokens = "";
  let frame;
  try {
    let response;
    try {
      response = await fetch("/api/chat/stream", {
        ...jsonRequest("POST", {thread_id: thread, message: question, search_mode: mode}),
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) throw error;
      throw networkError();
    }
    await readEvents(response, (event) => {
      if (event.type === "done") {
        result = {role: "assistant", content: event.answer, ...event};
      } else if (event.type === "token") {
        tokens += event.text;
        if (!frame) frame = requestAnimationFrame(() => {
          frame = null;
          renderMarkdown(placeholder.content, tokens);
          scrollConversation();
        });
      } else {
        onActivity(event);
      }
    });
    if (!result) {
      throw codedError("The research stream ended before an answer arrived. Your question is kept here — try again.", "stream_error");
    }
    result.searchMode = mode;
    resetActivity(result.trace, result.topic, result.error);
    $("export").disabled = false;
    refreshThreads().catch((error) => toast(error.message));
  } catch (error) {
    if (controller.signal.aborted) {
      stopped = true;
      runStatus = "stopped";
      drawTimeline();
      result = {
        role: "assistant", stopped: true, searchMode: mode,
        content: "You stopped live viewing. Paper Den is still finishing and saving this turn — reopen the session in a moment to read the full answer.",
      };
      refreshThreads().catch(() => {});
      toast("Live response stopped");
    } else {
      const normalized = error instanceof TypeError ? networkError() : error;
      const code = normalized.code || "stream_error";
      const fallback = code === "network_error"
        ? normalized.message
        : "The research service could not finish this turn. Your question is kept here — try again.";
      runStatus = "failed";
      drawTimeline();
      result = {
        role: "assistant", content: normalized.message || fallback,
        error: {code}, searchMode: mode,
      };
    }
  } finally {
    if (frame) cancelAnimationFrame(frame);
    placeholder.card.remove();
    history.push({role: "user", content: question}, result);
    renderAssistant(result, question);
    pending = null;
    setBusy(false);
    if (!stopped && result.error && !prompt.value.trim()) {
      // Keep the failed question as an editable draft; nothing is lost.
      prompt.value = question;
      resizePrompt();
    }
    if (!drawer && !dialog.open) prompt.focus({preventScroll: true});
    if (stopped) {
      clearBookmarks();
      petCue(null, "Paused. Pick up whenever you like.");
    } else if (result.error) {
      clearBookmarks();
      petCue(null, formatPetError(result.error));
    } else if (result.sources?.length) {
      bringBookmarks(result.sources, result.message_id);
    } else {
      clearBookmarks();
      petCue(null, "All yours. Ask a follow-up whenever you like.");
    }
    updateDeskBadge();
    requestAnimationFrame(scrollToLatestAnswer);
    $("announcement").textContent = stopped ? "Response stopped" : result.error ? result.content : "Research complete";
  }
}

prompt.addEventListener("input", resizePrompt);
prompt.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    composer.requestSubmit();
  }
});
composer.addEventListener("submit", (event) => {
  event.preventDefault();
  if (pending) pending.abort();
  else send(prompt.value);
});
document.querySelectorAll("[data-prompt]").forEach((example) => {
  example.addEventListener("click", () => send(example.dataset.prompt));
});

$("mode").addEventListener("click", () => toast($("mode").title));

async function initialize() {
  revealMessages(false);
  resetActivity();
  const results = await Promise.allSettled([
    api("/health").then(({mode, search}) => {
      generationMode = mode === "llm" ? "llm" : "rules";
      answerScope = search === "tavily" ? "Live web + local notes" : "Offline search";
      $("mode").dataset.ready = "true";
      setSearchMode(searchMode);
    }),
    refreshThreads(),
    switchThread(thread),
  ]);
  const failure = results.find((result) => result.status === "rejected");
  if (failure) {
    if (!$("mode").dataset.ready) {
      $("mode-label").textContent = "Service unavailable";
      $("mode").title = "The research service is unavailable. Your draft stays in the box; try again when the connection returns.";
      $("scope-hint").textContent = "Rules answers · Offline search";
    }
    toast(failure.reason.message);
  }
}

document.addEventListener("DOMContentLoaded", initialize);
