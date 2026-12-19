"use strict";

/* ------------------------------------------------------------------ */
/* Saved references and source snapshots                               */
/* ------------------------------------------------------------------ */
function emptyDesk() {
  return {a: null, b: null, clips: [], dimension: "Measures", position: null, note: ""};
}
let readingDesk = emptyDesk();
let savingDesk = false;
let deskReturn = false;
const DIMENSIONS = ["Measures", "Methods", "Findings", "Limitations"];

function evidenceRef(source, index, message_id) {
  return {message_id, index, key: source.doi || source.reference || source.url || ""};
}

function sameRef(left, right) {
  return Boolean(left && right && left.message_id === right.message_id && left.index === right.index && left.key === right.key);
}

function sameWork(left, right) {
  const clean = (value) => String(value || "").replace(/:L\d+(?:–L\d+)?$/, "");
  return Boolean(left && right && clean(left.key) === clean(right.key));
}

function resolveSource(ref) {
  if (!ref) return null;
  const source = history.find((item) => item.message_id === ref.message_id)?.sources?.[ref.index];
  return source && evidenceRef(source, ref.index, ref.message_id).key === ref.key ? source : null;
}

function updateDeskBadge() {
  const count = [readingDesk.a, readingDesk.b].filter(Boolean).length;
  const badge = $("desk-count");
  if (!badge) return;
  badge.textContent = String(count);
  badge.hidden = count === 0;
  $("reading").title = count
    ? "Reading desk: " + count + " of 2 comparison sources selected"
    : "Reading desk: choose two sources from an answer to compare";
  $("reading").setAttribute("aria-label", count
    ? "Open reading desk, " + count + " of 2 comparison sources selected"
    : "Open reading desk");
}

function syncCompareButtons() {
  document.querySelectorAll(".compare-slot").forEach((control) => {
    const ref = {message_id: control.dataset.message, index: Number(control.dataset.index), key: control.dataset.key};
    control.setAttribute("aria-pressed", String(Boolean(readingDesk[control.dataset.slot] && sameRef(readingDesk[control.dataset.slot], ref))));
  });
}

function action(label, handler, className = "den-btn") {
  const control = button(label, className);
  control.onclick = handler;
  return control;
}

function isPaper(source) {
  return ["openalex", "crossref"].includes(source.tool);
}

function sourceDomain(source) {
  const url = safeURL(source.url || (source.doi && "https://doi.org/" + source.doi));
  if (!url) return "";
  return url.hostname.replace(/^www\./, "");
}

function excerpt(source) {
  if (isPaper(source)) return source.abstract || "";
  const pieces = [];
  const cited = source.passages?.join("\n") || "";
  if (cited) pieces.push(cited);
  if (source.limitations?.length) pieces.push(source.limitations.join("\n"));
  const snippet = source.snippet || "";
  if (snippet && !pieces.some((piece) => piece.includes(snippet) || snippet.includes(piece.slice(0, Math.min(60, piece.length))))) {
    pieces.push(snippet);
  }
  return pieces.join("\n");
}

function excerptLabel(source) {
  return isPaper(source) ? "Abstract" : "Excerpt behind the answer";
}

const cues = {
  Measures: /\b(measur\w*|assess\w*|participants?|sample of|sampling|population|outcome|enrol\w*|data from|survey of|indicators?|metrics?|temperature|performance|test scores?|students? surveyed|drivers?|households?)\b/i,
  Methods: /\b(randomi[sz]\w*|survey\w*|field experiment|controlled trial|clinical trial|cohort|interview\w*|regression|method\w*|we used|sampling|compare[sd]?|using|analysis|study of|experiment (?:measured|tested|examined)|measured how)\b/i,
  Findings: /\b(found|observed|associated|increased|decreased|reduce|reduced|reduces|lower|raise|improve|helps?|gives?|offers?|provides?|results?|returns?|showed|reported|performed worse|improved|can help|can improve|affect(?:s|ed)?|suggests?|indicates?|highlights?|identifies|mitigated|rise|depends on|usually|generally|typically|combines|means|works|can earn)\b/i,
  Limitations: /\b(limitation\w*|cannot establish|cannot be generalized|do(?:es)? not (?:prove|guarantee)|not a guarantee|cannot|uncertain|generali[sz]\w*|specific classroom|only measured|may vary|varies|future research|risk of bias|bias|observational|short-term|context-dependent|caveat|depends on (?:task|the needs|the existing|how|who|context|circumstances|assumptions|the quality|the way)|depend on (?:task|the needs|the existing|how|who|context|circumstances|assumptions|the quality|the way))\b/i,
};

function passage(source, dimension) {
  const text = excerpt(source);
  if (!text) return "";
  const sentences = (text.match(/[^.!?\n]+(?:[.!?]+(?=\s|$)|$)/g) || [text]).map((line) => line.trim());
  const cue = cues[dimension] || cues.Findings;
  const matches = sentences.filter((line) => line.length > 24 && cue.test(line));
  if (dimension !== "Limitations") {
    // A caveat is evidence about limitations, not about what was measured or
    // found. Keep the dimensions distinct when a source reports both.
    const clean = matches.filter((line) => !cues.Limitations.test(line));
    if (clean.length) return clean[0];
    return "";
  }
  return matches[0] || "";
}

function missingDimension(source) {
  return excerpt(source) ? "Not reported in the available excerpt." : "Bibliographic record only — no abstract or excerpt was saved.";
}

function sourceDetails(source) {
  const bits = [];
  if (source.year) bits.push(String(source.year));
  if (source.authors?.length) bits.push(source.authors[0] + (source.authors.length > 1 ? " et al." : ""));
  bits.push(source.journal || sourceDomain(source) || source.reference || "Local note");
  const kinds = {mock_web: "Offline web", tavily: "Live web", openalex: "OpenAlex", crossref: "Crossref", local_document: "Local document"};
  bits.push(kinds[source.origin] || "Source");
  return bits.filter(Boolean).join(" · ");
}

function sourceLink(source, className = "den-btn") {
  const url = safeURL(source.url || (source.doi && "https://doi.org/" + source.doi));
  if (!url) return el("span", "authors", source.reference ? "Saved location: " + source.reference : "No external link is available for this source.");
  const label = ["openalex", "crossref"].includes(source.tool) ? "Open record ↗" : "Open original ↗";
  const link = el("a", className, label);
  link.href = url.href;
  link.rel = "noopener noreferrer";
  link.target = "_blank";
  return link;
}

/* ------------------------------------------------------------------ */
/* Research companion: real events only                                */
/* ------------------------------------------------------------------ */
const animals = {Dog: "折纸狗", Gecko: "壁虎", Ray: "鳐鱼", Silkworm: "小蚕", Magpie: "喜鹊"};
const petNames = Object.keys(animals);
const petLabels = {
  Dog: "Paper dog", Gecko: "Gecko", Ray: "Ray", Silkworm: "Silkworm", Magpie: "Magpie",
};
const ROLE_ANIMAL = {listen: "Dog", source: "Dog", sources: "Magpie", locate: "Gecko", compare: "Silkworm", path: "Ray"};
let companion = petNames.includes(localStorage.getItem("den-pet")) ? localStorage.getItem("den-pet") : "Dog";
let petMode = ["Team", "Solo", "Hidden"].includes(localStorage.getItem("den-pet-mode")) ? localStorage.getItem("den-pet-mode") : "Team";
let petTimer;
let petRole = null;

function nicknamed(animal) {
  const nickname = localStorage.getItem("den-pet-name") || "";
  return animal === companion && nickname ? nickname : petLabels[animal] || animal;
}

function activePetFor(role) {
  if (petMode === "Hidden") return null;
  const helper = ROLE_ANIMAL[role] || companion;
  if (petMode === "Solo" || companion === helper) return companion;
  return helper;
}

function settlePet(message = "Ready when you are.", delay = 4200) {
  clearTimeout(petTimer);
  petTimer = setTimeout(() => {
    const dock = $("companion-dock");
    dock.dataset.action = "";
    $("pet-helper").hidden = true;
    if (petRole !== "listen") {
      $("pet-message").textContent = message;
      petRole = null;
    }
  }, delay);
}

function petCue(role, message, {toastMessage = false, duration = 4200} = {}) {
  if (toastMessage) toast(message);
  const dock = $("companion-dock");
  if (petMode === "Hidden") return;
  clearTimeout(petTimer);
  dock.classList.remove("resting");
  if (role && role !== "listen") dock.classList.remove("listening");
  const helper = $("pet-helper");
  const actor = role ? activePetFor(role) : companion;
  petRole = role || null;
  dock.dataset.action = role || "idle";
  $("pet-message").textContent = message;
  if (role && actor && actor !== companion && actor !== $("pet-portrait").dataset.animal) {
    helper.src = "/static/pets/" + actor + ".svg";
    helper.alt = actor + " is helping";
    helper.dataset.helper = actor;
    helper.hidden = false;
  } else {
    helper.hidden = true;
  }
  settlePet("Ready when you are.", duration);
}

function formatPetError(error) {
  if (!error) return "Ready when you are.";
  if (error.code === "clarification_needed") return "Pick a direction and I’ll follow.";
  if (error.code === "no_results") return "No usable source for that yet — want to rephrase it?";
  if (["service_unavailable", "network_error", "stream_error", "tool_failure", "bad_response", "internal_error"].includes(error.code)) {
    return "The connection stumbled. Your question is still in the box.";
  }
  return "That turn didn’t finish. Your draft is safe.";
}

function clearBookmarks() {
  const wrap = $("pet-bookmarks");
  if (!wrap) return;
  wrap.replaceChildren();
  wrap.hidden = true;
}

function bringBookmarks(sources, messageId) {
  clearBookmarks();
  if (petMode === "Hidden") return;
  const items = (sources || []).map((source, index) => ({source, ref: evidenceRef(source, index, messageId)}))
    .filter((item) => item.ref.key);
  if (!items.length) {
    petCue(null, "No source came back for that. Ask a follow-up or rephrase it.");
    return;
  }
  const wrap = $("pet-bookmarks");
  items.slice(0, 4).forEach(({source, ref}, index) => {
    const bookmark = el("button", "pet-bookmark");
    bookmark.type = "button";
    bookmark.title = "Open source " + (index + 1) + ": " + source.title;
    bookmark.setAttribute("aria-label", "Open source " + (index + 1) + " brought back for this answer: " + source.title);
    bookmark.append(el("span", "pet-bookmark-no", String(index + 1)), el("span", "pet-bookmark-title", source.title));
    bookmark.addEventListener("click", () => openReader(ref, bookmark));
    wrap.append(bookmark);
  });
  wrap.hidden = false;
  const count = Math.min(items.length, 4);
  petCue("sources", count + " source" + (count === 1 ? "" : "s") + " ready — tap a numbered bookmark.", {duration: 6500});
}

function paintCompanion() {
  const dock = $("companion-dock");
  dock.hidden = petMode === "Hidden";
  const portrait = $("pet-portrait");
  portrait.src = "/static/pets/" + companion + ".svg";
  portrait.dataset.animal = companion;
  const name = nicknamed(companion);
  $("pet-touch").setAttribute("aria-label", "Pet " + name + ", your " + petLabels[companion].toLowerCase());
  if (!$("pet-message").dataset.fixed) $("pet-message").textContent = name + " is here with you.";
  if (petMode === "Hidden") {
    clearBookmarks();
    $("pet-helper").hidden = true;
    removePerch();
  }
}

function setListening(on) {
  const dock = $("companion-dock");
  if (petMode === "Hidden") return;
  if (on) {
    const actor = activePetFor("listen");
    if (actor === companion) {
      dock.classList.add("listening");
      petCue(null, "I’m listening — take your time.", {duration: 5000});
      petRole = "listen";
    } else {
      dock.classList.remove("listening");
      petCue("listen", "I’m listening — take your time.", {duration: 5000});
    }
  } else {
    dock.classList.remove("listening");
    if (petRole === "listen") {
      petRole = null;
      clearTimeout(petTimer);
      const dockEl = $("companion-dock");
      dockEl.dataset.action = "";
      $("pet-helper").hidden = true;
      $("pet-message").textContent = nicknamed(companion) + " is here with you.";
    }
  }
}

/* ------------------------------------------------------------------ */
/* Gecko: stay on the evidence line without covering the text          */
/* ------------------------------------------------------------------ */
function removePerch() {
  document.querySelectorAll(".gecko-perch").forEach((node) => node.remove());
}

function placePerch(rect, target, {selection = false} = {}) {
  const animal = activePetFor("locate");
  if (!animal || !rect || (rect.width === 0 && rect.height === 0 && rect.top === 0)) {
    removePerch();
    return;
  }
  removePerch();
  const perch = el("div", "gecko-perch" + (selection ? " selection" : "") + (animal !== "Gecko" ? " solo" : ""));
  perch.setAttribute("aria-hidden", "true");
  const img = el("img");
  img.src = "/static/pets/" + animal + ".svg";
  img.alt = "";
  perch.append(img);
  const top = Math.max(8, Math.min(window.innerHeight - 48, rect.top + Math.min(18, Math.max(2, rect.height / 2 - 4))));
  const left = Math.max(44, Math.min(window.innerWidth - 40, selection ? rect.left + 2 : rect.left));
  perch.style.left = left + "px";
  perch.style.top = top + "px";
  // The modal dialog lives in the browser's top layer, so the gecko must sit
  // inside it to appear beside the highlighted line rather than behind it.
  (dialog.open ? dialog : document.body).append(perch);
  if (target) target.dataset.perched = animal;
}

function perchOnQuote(blockquote, source) {
  const focus = source.passages?.[0] || source.limitations?.[0] || source.snippet || source.abstract || "";
  const node = blockquote.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) return;
  const text = node.textContent;
  const needle = focus.slice(0, 90);
  const index = needle ? text.indexOf(needle) : -1;
  if (index >= 0) {
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, Math.min(text.length, index + needle.length));
    const rects = Array.from(range.getClientRects()).filter((rect) => rect.height > 0 && rect.width > 0);
    if (rects.length) {
      placePerch(rects[0], blockquote);
      return;
    }
  }
  const blockRect = blockquote.getBoundingClientRect();
  placePerch({left: blockRect.left, top: blockRect.top + 12, height: 24, width: 1}, blockquote);
}

/* ------------------------------------------------------------------ */
/* Saving the desk                                                     */
/* ------------------------------------------------------------------ */
async function saveDesk(next, role, message, {toastMessage = true, quiet = false, toastText = ""} = {}) {
  if (savingDesk) return false;
  const target = thread;
  savingDesk = true;
  try {
    await api("/threads/" + encodeURIComponent(target) + "/desk", jsonRequest("PUT", next));
    if (thread !== target) return false;
    readingDesk = next;
    updateDeskBadge();
    syncCompareButtons();
    if (!quiet) petCue(role, message, {toastMessage});
    if (toastText) toast(toastText);
    return true;
  } catch (error) {
    toast(error.message);
    return false;
  } finally {
    savingDesk = false;
  }
}

async function assignSlot(slot, ref, opener = null, context = "answer") {
  if (pending) return false;
  if (!ref?.key) {
    toast("This source has no stable identifier to save.");
    return false;
  }
  const other = slot === "a" ? "b" : "a";
  if (readingDesk[other] && sameWork(readingDesk[other], ref)) {
    toast("Choose two different sources for A and B.");
    return false;
  }
  const becomesPair = Boolean(readingDesk[other]);
  const next = {...readingDesk, [slot]: ref, position: ref};
  const ok = await saveDesk(
    next,
    becomesPair ? "compare" : "locate",
    becomesPair ? "Two sources ready — let’s line them up." : "Source " + slot.toUpperCase() + " is ready. Pick a second source to compare.",
  );
  if (!ok) return false;
  if (readingDesk.a && readingDesk.b) {
    openDesk();
  } else if (context === "desk") {
    openDesk();
  } else if (dialog.open) {
    dialog.close();
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Source reader                                                       */
/* ------------------------------------------------------------------ */
function openReader(ref, opener = null, {fromDesk = false} = {}) {
  const source = resolveSource(ref);
  if (!source) {
    toast("Reopen this session to load the saved source.");
    return;
  }
  removePerch();
  const body = el("div", "reader");
  const meta = el("div", "reader-meta");
  meta.append(el("span", "", sourceDetails(source)));
  if (source.reference) meta.append(el("span", "", "Location: " + source.reference));
  if (source.doi) meta.append(el("span", "", "DOI: " + source.doi));
  const blockquote = el("blockquote", "reader-excerpt");
  blockquote.tabIndex = 0;
  blockquote.setAttribute("aria-label", excerptLabel(source) + " for " + source.title);
  const text = excerpt(source);
  if (text) {
    blockquote.textContent = text;
  } else {
    blockquote.textContent = isPaper(source)
      ? "No abstract was provided for this record. Treat it as a bibliographic lead, not as evidence of a finding."
      : "No excerpt was saved for this source.";
    blockquote.classList.add("missing");
  }
  body.append(el("h3", "", source.title), meta, el("span", "dim-label", excerptLabel(source)), blockquote);

  const note = el("p", "reader-note", "Select a sentence in the excerpt to move the gecko to that line. The text stays selectable and copyable.");
  note.id = "reader-note";
  body.append(note);

  const buttons = el("div", "den-actions");
  const clipIndex = readingDesk.clips.findIndex((item) => sameRef(item, ref));
  const saveExcerpt = action(clipIndex >= 0 ? "Saved to desk ✓" : "Save excerpt", null);
  saveExcerpt.setAttribute("aria-pressed", String(clipIndex >= 0));
  saveExcerpt.onclick = async () => {
    const already = readingDesk.clips.some((item) => sameRef(item, ref));
    const clips = already
      ? readingDesk.clips.filter((item) => !sameRef(item, ref))
      : [...readingDesk.clips, ref];
    const ok = await saveDesk(
      {...readingDesk, position: ref, clips},
      "locate",
      already ? "Removed from saved excerpts." : "Excerpt saved. I’ll keep your place.",
      {toastText: already ? "Excerpt removed" : "Excerpt saved"},
    );
    if (ok && dialog.open) {
      saveExcerpt.textContent = already ? "Save excerpt" : "Saved to desk ✓";
      saveExcerpt.setAttribute("aria-pressed", String(!already));
    }
  };
  buttons.append(saveExcerpt);
  const copyCitation = action("Copy citation", async () => {
    if (await copy(citationText(source), "Citation copied")) petCue("sources", "Citation copied to your clipboard.", {toastMessage: false});
  });
  buttons.append(copyCitation);
  for (const slot of ["a", "b"]) {
    const control = action("Use as " + slot.toUpperCase(), () => assignSlot(slot, ref, opener));
    control.classList.add("compare-slot", "slot-" + slot);
    control.dataset.slot = slot;
    control.dataset.message = ref.message_id || "";
    control.dataset.index = String(ref.index);
    control.dataset.key = ref.key;
    control.setAttribute("aria-pressed", String(Boolean(readingDesk[slot] && sameRef(readingDesk[slot], ref))));
    buttons.append(control);
  }
  body.append(buttons, sourceLink(source, "den-btn"));

  if (readingDesk.a && readingDesk.b && resolveSource(readingDesk.a) && resolveSource(readingDesk.b)) {
    const back = action("Back to comparison", () => {
      deskReturn = true;
      dialog.close();
    });
    body.append(back);
  }

  const onSelect = () => {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount || selection.isCollapsed) return;
    if (!blockquote.contains(selection.anchorNode) || !blockquote.contains(selection.focusNode)) return;
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (!rect.width && !rect.height) return;
    placePerch(rect, blockquote, {selection: true});
    note.textContent = "The gecko is holding your selected line. The text stays selectable and copyable.";
  };
  blockquote.addEventListener("mouseup", () => setTimeout(onSelect, 0));
  blockquote.addEventListener("keyup", () => setTimeout(onSelect, 0));
  blockquote.addEventListener("touchend", () => setTimeout(onSelect, 40));

  showDialog("Source " + (ref.index + 1), body);
  deskReturn = Boolean(fromDesk);
  if (!opener) $("close-dialog").focus();
  requestAnimationFrame(() => {
    if (text) perchOnQuote(blockquote, source);
    if (/[.!?]/.test(text) && text.length > 180) {
      petCue("locate", "I’ll hold your place on that line. Select any sentence to move me.", {toastMessage: false});
    }
  });
}

/* ------------------------------------------------------------------ */
/* Reading desk: A/B, four dimensions, silkworm thread                 */
/* ------------------------------------------------------------------ */
function availableSources() {
  const seen = new Set();
  const items = [];
  for (const item of [...history].reverse()) {
    if (item.role !== "assistant") continue;
    (item.sources || []).forEach((source, index) => {
      const ref = evidenceRef(source, index, item.message_id);
      const identity = String(ref.key || "").replace(/:L\d+(?:–L\d+)?$/, "");
      if (!identity || seen.has(identity)) return;
      seen.add(identity);
      items.push({source, ref});
    });
  }
  return items;
}

function openDesk() {
  removePerch();
  const body = el("div", "reader desk");
  const aSource = resolveSource(readingDesk.a);
  const bSource = resolveSource(readingDesk.b);
  const pair = Boolean(aSource && bSource);
  if (!pair) {
    body.classList.add("desk-empty");
    body.append(el("p", "", "Pick two different sources from any answer. Paper Den keeps each source’s own excerpt, then lines up the same dimension on both sides: measures, methods, findings, and limitations."));
    const picks = availableSources().slice(0, 8);
    if (picks.length) {
      body.append(el("span", "dim-label", "Sources from this notebook"));
      const list = el("div", "desk-picks");
      picks.forEach(({source, ref}) => {
        const row = el("div", "desk-pick");
        const text = el("span", "", (ref.index + 1) + ". " + source.title + " · " + sourceDetails(source));
        const actions = el("div", "source-actions");
        for (const slot of ["a", "b"]) {
          const control = button("Set " + slot.toUpperCase(), "den-btn mini-btn slot-" + slot + " compare-slot");
          control.dataset.slot = slot;
          control.dataset.message = ref.message_id || "";
          control.dataset.index = String(ref.index);
          control.dataset.key = ref.key;
          control.setAttribute("aria-pressed", String(Boolean(readingDesk[slot] && sameRef(readingDesk[slot], ref))));
          control.onclick = () => assignSlot(slot, ref, control, "desk");
          actions.append(control);
        }
        row.append(text, actions);
        list.append(row);
      });
      body.append(list);
    } else {
      body.append(el("p", "empty-note", "No sources yet. Ask a question first, then choose Use as A and Use as B under two results."));
    }
    const prefs = action("Companion settings", () => openPreferences("pets"));
    body.append(prefs);
    showDialog("Reading desk", body);
    deskReturn = false;
    updateDeskBadge();
    return;
  }

  let dim = DIMENSIONS.includes(readingDesk.dimension) ? readingDesk.dimension : "Measures";
  const head = el("div", "desk-head");
  const tabs = el("div", "desk-dimensions");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "Comparison dimension");
  const tabButtons = {};
  DIMENSIONS.forEach((name) => {
    const control = action(name, () => selectDimension(name), "den-btn");
    control.setAttribute("aria-pressed", "false");
    tabButtons[name] = control;
    tabs.append(control);
  });
  const swap = action("Swap A ↔ B", async () => {
    const note = $("next-question");
    const ok = await saveDesk({...readingDesk, a: readingDesk.b, b: readingDesk.a, dimension: dim, note: note?.value ?? readingDesk.note}, "compare", "Sources swapped. I’ll keep the same dimension tied.");
    if (ok) openDesk();
  });
  head.append(tabs, swap);
  body.append(head, el("p", "desk-sub", "Both columns show the same dimension. Each side keeps its own excerpt, and a missing detail stays marked rather than filled in."));

  const compare = el("div", "compare");
  compare.dataset.dimension = dim;
  const panels = [];
  for (const [slot, source, ref] of [["a", aSource, readingDesk.a], ["b", bSource, readingDesk.b]]) {
    const panel = el("section", "film-slot " + slot);
    panel.setAttribute("aria-label", "Source " + slot.toUpperCase() + ": " + source.title);
    const block = el("div", "dim-block");
    const label = el("span", "dim-label", dim);
    const quote = el("blockquote", "dim-quote");
    block.append(label, quote);
    const actions = el("div", "film-actions");
    const read = action("Read source", () => openReader(ref, read, {fromDesk: true}), "den-btn mini-btn");
    actions.append(read, sourceLink(source, "den-btn mini-btn"));
    panel.append(
      el("strong", "film-letter", slot.toUpperCase()),
      el("h3", "", source.title),
      el("p", "authors", sourceDetails(source)),
      block,
      actions,
    );
    compare.append(panel);
    panels.push({slot, source, ref, panel, block, label, quote});
  }
  body.append(compare);

  const noteLabel = el("label", "", "Question for next time");
  noteLabel.htmlFor = "next-question";
  const note = el("textarea");
  note.id = "next-question";
  note.maxLength = 1000;
  note.value = readingDesk.note || "";
  note.placeholder = "What do you want to check when you come back?";
  const saveRow = el("div", "desk-saved");
  const savePosition = action("Save reading position", async () => {
    const ok = await saveDesk(
      {...readingDesk, dimension: dim, note: note.value, position: readingDesk.position || readingDesk.a},
      "locate", "Saved. I’ll keep this comparison and your next question.",
      {toastText: "Reading position saved"},
    );
    if (ok) openDesk();
  }, "primary-button");
  if (readingDesk.position && resolveSource(readingDesk.position)) {
    saveRow.append(action("Resume last source", () => openReader(readingDesk.position, null, {fromDesk: true}), "den-btn mini-btn"));
  }
  saveRow.append(savePosition);
  const savedWrap = el("div", "desk-note");
  savedWrap.append(noteLabel, note, saveRow);
  body.append(savedWrap);

  if (readingDesk.clips.length) {
    body.append(el("h3", "", "Saved excerpts"));
    const clips = el("div", "desk-saved");
    readingDesk.clips.forEach((ref) => {
      const source = resolveSource(ref);
      if (source) clips.append(action("Source " + (ref.index + 1) + " · " + source.title, () => openReader(ref, null, {fromDesk: true}), "den-btn mini-btn"));
    });
    body.append(clips);
  }

  function drawThread() {
    compare.querySelectorAll(".compare-thread").forEach((node) => node.remove());
    if (window.matchMedia("(max-width: 767px)").matches) return;
    const base = compare.getBoundingClientRect();
    const left = panels[0].block.getBoundingClientRect();
    const right = panels[1].block.getBoundingClientRect();
    const x1 = left.right - base.left - 8;
    const x2 = right.left - base.left + 8;
    if (x2 - x1 < 18) return;
    const y1 = left.top - base.top + 16;
    const y2 = right.top - base.top + 16;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "compare-thread");
    svg.setAttribute("viewBox", "0 0 " + base.width + " " + base.height);
    svg.setAttribute("aria-hidden", "true");
    const lift = 22 + Math.abs(y1 - y2);
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M " + x1 + " " + y1 + " C " + (x1 + 24) + " " + (y1 - lift) + ", " + (x2 - 24) + " " + (y2 - lift) + ", " + x2 + " " + y2);
    const knotX = (x1 + x2) / 2;
    const knotY = (y1 + y2) / 2 - lift * 0.75;
    const knot = document.createElementNS(ns, "circle");
    knot.setAttribute("class", "silk-knot");
    knot.setAttribute("cx", knotX);
    knot.setAttribute("cy", knotY);
    knot.setAttribute("r", 3.6);
    svg.append(path, knot);
    compare.append(svg);
  }

  function renderDimension() {
    panels.forEach(({source, block, label, quote}) => {
      const text = passage(source, dim);
      label.textContent = dim;
      quote.textContent = text || missingDimension(source);
      block.classList.toggle("missing", !text);
      block.dataset.dimension = dim;
    });
    Object.entries(tabButtons).forEach(([name, control]) => control.setAttribute("aria-pressed", String(name === dim)));
    compare.dataset.dimension = dim;
    requestAnimationFrame(drawThread);
  }

  function selectDimension(value, {persist = true} = {}) {
    dim = value;
    renderDimension();
    if (persist) {
      saveDesk({...readingDesk, dimension: dim, note: note.value}, "compare", "", {quiet: true});
      toast(dim + " saved for this comparison");
    }
  }

  readingDesk.dimension = dim;
  renderDimension();
  const refreshThread = () => requestAnimationFrame(drawThread);
  window.addEventListener("resize", refreshThread, {passive: true});
  dialog.addEventListener("close", () => window.removeEventListener("resize", refreshThread), {once: true});
  showDialog("Reading desk", body);
  deskReturn = false;
  petCue("compare", "Two sources side by side — I tied the matching dimension for you.", {toastMessage: false});
}

/* ------------------------------------------------------------------ */
/* Preferences and library                                             */
/* ------------------------------------------------------------------ */
function openPreferences(section = "partner") {
  const body = el("div", "prefs");

  const partner = el("section", "library-section");
  partner.id = "pref-partner";
  partner.append(el("h3", "", "Research partner"));
  const grid = el("div", "pref-grid");
  for (const name of petNames) {
    const pick = el("button", "pref-pet");
    pick.type = "button";
    pick.setAttribute("aria-label", "Choose " + petLabels[name] + " as your main companion");
    pick.setAttribute("aria-pressed", String(name === companion));
    const portrait = el("img");
    portrait.src = "/static/pets/" + name + ".svg";
    portrait.alt = "";
    pick.append(portrait, el("span", "", petLabels[name]));
    pick.onclick = () => {
      companion = name;
      localStorage.setItem("den-pet", name);
      paintCompanion();
      openPreferences("partner");
      requestAnimationFrame(() => $("dialog-body").querySelector('.pref-pet[aria-pressed="true"]')?.focus());
    };
    grid.append(pick);
  }
  partner.append(grid);
  const modes = el("div", "pref-row");
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", "Companion mode");
  const modeCopy = {
    Team: "Your main companion plus one helper for each task.",
    Solo: "Only your main companion responds to every task.",
    Hidden: "Hide companions. Citations, reading desk, and saving still work.",
  };
  const modeNote = el("p", "pref-note", modeCopy[petMode]);
  for (const name of ["Team", "Solo", "Hidden"]) {
    const control = action(name, () => {
      petMode = name;
      localStorage.setItem("den-pet-mode", name);
      if (name === "Hidden") clearBookmarks();
      paintCompanion();
      openPreferences("partner");
      requestAnimationFrame(() => $("dialog-body").querySelector('[aria-label="Companion mode"] [aria-pressed="true"]')?.focus());
    });
    control.setAttribute("aria-pressed", String(name === petMode));
    modes.append(control);
  }
  const naming = el("label", "pref-name", "Name your main companion");
  const nickname = el("input");
  nickname.maxLength = 24;
  nickname.value = localStorage.getItem("den-pet-name") || "";
  nickname.placeholder = petLabels[companion];
  naming.append(nickname);
  const saveName = action("Save name", () => {
    localStorage.setItem("den-pet-name", nickname.value.trim());
    paintCompanion();
    toast("Companion name saved");
  });
  const nameRow = el("div", "pref-row");
  nameRow.append(naming, saveName);
  partner.append(modes, modeNote, nameRow);

  const appearance = el("section", "library-section");
  appearance.id = "pref-appearance";
  appearance.append(el("h3", "", "Appearance and motion"));
  const themeRow = el("div", "pref-row");
  themeRow.setAttribute("role", "group");
  themeRow.setAttribute("aria-label", "Color theme");
  const currentTheme = localStorage.getItem(themeKey) || "system";
  for (const [value, label] of [["system", "Auto"], ["light", "Light"], ["dark", "Dark"]]) {
    const control = action(label, () => {
      applyTheme(value);
      openPreferences("appearance");
      requestAnimationFrame(() => $("dialog-body").querySelector('[aria-label="Color theme"] [aria-pressed="true"]')?.focus());
    });
    control.setAttribute("aria-pressed", String(value === currentTheme));
    themeRow.append(control);
  }
  appearance.append(themeRow, el("p", "pref-note", "Ambient motion follows your system’s “reduce motion” setting: the homepage keeps its poster, companion cues become text, and paragraph text keeps the system caret."));

  const status = el("section", "library-section");
  status.append(el("h3", "", "Current research status"));
  const statusBox = el("div", "pref-status");
  statusBox.append(
    el("strong", "", researchStatus()),
    el("span", "", "The first label explains how answers are composed; the second explains where evidence is retrieved. A model key improves wording and ordering, but it does not add offline sources."),
  );
  status.append(statusBox);
  body.append(partner, appearance, status);
  showDialog("Preferences", body);
  if (section === "appearance") requestAnimationFrame(() => $("dialog-body").querySelector('[aria-label="Color theme"] [aria-pressed="true"]')?.focus());
}

function petSettings() {
  openPreferences("partner");
}

async function openLibrary() {
  const body = el("div", "library");
  const loading = el("p", "empty-note", "Opening your library…");
  body.append(loading);
  showDialog("Library", body);
  try {
    await refreshThreads();
    body.replaceChildren();
    const top = el("div", "pref-row");
    top.append(el("p", "scope-hint", "Sessions and saved reading live in this notebook’s own SQLite database."));
    const fresh = action("New research", () => {
      dialog.close();
      $("new-thread").click();
    }, "den-btn mini-btn");
    top.append(fresh);
    body.append(top);

    const sessions = el("section", "library-section");
    sessions.append(el("h3", "", "Research sessions"));
    if (!threads.length) sessions.append(el("p", "empty-note", "No research sessions yet. Ask a question to start one."));
    threads.forEach((item) => {
      const row = el("div", "library-row");
      const info = el("div", "library-row-info");
      const stamp = item.updated_at ? new Date(item.updated_at).toLocaleDateString(undefined, {month: "short", day: "numeric"}) : "";
      info.append(el("strong", "", item.title), el("span", "", [item.topic || "No successful topic yet", stamp].filter(Boolean).join(" · ")));
      const open = action("Open", async () => {
        if (pending) return;
        dialog.close();
        try {
          await switchThread(item.id);
        } catch (error) {
          toast(error.message);
        }
      }, "den-btn mini-btn");
      open.disabled = Boolean(pending);
      const rename = button("Rename " + item.title, "icon-button", "pencil", false);
      rename.onclick = () => manageThread(item);
      const remove = button("Delete " + item.title, "icon-button", "trash", false);
      remove.onclick = () => confirmDelete(item);
      row.append(info, open, rename, remove);
      sessions.append(row);
    });
    body.append(sessions);

    const savedSection = el("section", "library-section");
    savedSection.append(el("h3", "", "Saved reading"));
    const savedThreads = threads.filter((item) => item.has_saved);
    if (!savedThreads.length) {
      savedSection.append(el("p", "empty-note", "No saved reading positions yet. Open Reading desk, compare two sources, and save a question for next time."));
    } else {
      const loaded = await Promise.all(savedThreads.map(async (item) => {
        try {
          return {item, restored: await api("/history/" + encodeURIComponent(item.id))};
        } catch {
          return {item, restored: null};
        }
      }));
      loaded.forEach(({item, restored}) => {
        const desk = restored?.desk;
        const card = el("button", "saved-card");
        card.type = "button";
        card.append(el("strong", "", item.title));
        if (desk) {
          const parts = [desk.dimension || "Measures"];
          const refs = [desk.a, desk.b].filter(Boolean).length;
          parts.push(refs + " of 2 sources in A/B");
          parts.push((desk.clips?.length || 0) + " saved excerpt" + ((desk.clips?.length || 0) === 1 ? "" : "s"));
          card.append(el("span", "", parts.join(" · ")));
          if (desk.note) card.append(el("span", "", "Next question: " + desk.note));
        } else {
          card.append(el("span", "", "Saved reading position (details unavailable until the notebook loads)"));
        }
        card.onclick = async () => {
          if (pending) return;
          dialog.close();
          try {
            await switchThread(item.id);
            openDesk();
          } catch (error) {
            toast(error.message);
          }
        };
        savedSection.append(card);
      });
    }
    body.append(savedSection);
  } catch (error) {
    body.replaceChildren(el("p", "empty-note", error.message));
  }
}

/* ------------------------------------------------------------------ */
/* Wiring                                                              */
/* ------------------------------------------------------------------ */
$("pet-touch").onclick = () => petCue(null, "A little break together — I’m here.", {toastMessage: false, duration: 3200});
$("pet-options").onclick = () => openPreferences("partner");
$("pet-treat").onclick = () => {
  petCue(null, "A treat for me? Thank you!", {duration: 3200});
  if (reducedMotion.matches) return;
  const heart = el("span", "treat-heart", "♥");
  $("pet-touch").append(heart);
  heart.addEventListener("animationend", () => heart.remove(), {once: true});
};
document.querySelectorAll("[data-preferences]").forEach((control) => {
  control.addEventListener("click", () => openPreferences("partner"));
});
$("reading").addEventListener("click", openDesk);
$("library").addEventListener("click", openLibrary);
dialog.addEventListener("close", () => {
  removePerch();
  if ($("toast").parentElement === dialog) {
    $("toast").hidden = true;
    document.body.append($("toast"));
  }
  if (deskReturn) {
    deskReturn = false;
    if (readingDesk.a && readingDesk.b) openDesk();
  }
});
$("dialog-body").addEventListener("scroll", removePerch, {passive: true});
window.addEventListener("resize", removePerch);

paintCompanion();
updateDeskBadge();
