# Paper Den v2 · Demo Script

A continuous path that touches every major promise of v2. Run `start.bat` first (opens http://127.0.0.1:8000). Screenshots matching these steps live in `docs/design/v2/`.

## 1. Home — pointer or keyboard (desktop)

1. Land on `/`. The hero video plays softly behind 10 original 3D Field Volumes orbiting the headline; nothing scrolls at 1440×900 or 1366×768.
2. Move the pointer: books tilt and repel; hover one (e.g. Games & Growth) — it lifts, cover opens slightly, black tooltip shows its sample question. Drag a book and throw it; it swings out and springs back. A click (movement < 6 px) opens Focus.
3. Switch `ORBIT → SHELF`: the same books deform into a continuous shelf; the center volume pulls out and opens. Use ← → or the round arrows: the caption masks in with the new field; chips move the cobalt indicator.
4. Switch `SHELF → GRID` and back to `ORBIT`; no reload.
5. Press `/`: focus lands in the search capsule. Type `gaming` — a mini Games & Growth cover and “Search all papers” appear with yellow highlight; ↑↓ and Enter work; Esc closes.
6. Click the inline mini book in the headline: the shelf shuffles and a toast confirms.
7. Press `Escape`/close Focus, then open a volume with keyboard/click: its cover opens to the first page in the center of the book (mobile: top of screen) with the info panel beside/below. Click a sample question, then “Find papers in this field” — it runs a real search.
8. Click `中文` in the top bar: every label and sample question switches to Chinese; reload the page — Chinese persists. Click `EN` to return if you want the English flow.

## 2. Ambiguous input — clarify once, skip or choose

1. Type `gaming growth` and press Enter.
2. The clarification card shows three directions: Video games & esports / Gambling & casino studies / Game streaming & creator economy, plus skip and edit.
3. Choose **Video games & esports**. Results appear: e.g. “The booming eSports market: a field day for fans”, “Esports Industry, Video Game Industry and Economic Growth”, “Alternative Dispute Resolution in the Video Game and Esports Industry” — no Macau casino-tax paper.
4. Open the collapsible research log: planner → OpenAlex/Crossref/arXiv/PubMed tool calls with real queries, hits and timing → evaluator rejects with reasons → responder.
5. Run `中国人` (with interface in 中文 or English): three Chinese directions appear. Click **跳过，直接看相关论文** (skip). The results header says broad matching was used and labels it; results stay on identity/culture topics instead of textbook analyses. Try `doja cat` the same way: first direction is Music, media & culture; skipping does not return the old lyrics-only paper.
6. Try `gaming growth` → Gambling & casino studies to see the same engine intentionally retrieve gambling-policy papers when that is the chosen meaning.

## 3. Clear question, Chinese quick read and terms

1. Search `睡眠不足对记忆力的影响` (interface language can stay English or Chinese — replies follow the question).
2. Results show sleep-deprivation-and-memory papers with author/year/venue, type/peer-review/OA badges, citations, match reasons (`匹配依据 睡眠不足 · 记忆力`).
3. Click the term chip `睡眠不足`: a sourced definition appears (Wikipedia, CC BY-SA 4.0, with link); `记忆力` resolves to memory, not an unrelated country article.
4. Click **Read / 速读** on the meta-analysis. The paper sheet expands from the entry with a clip-path reveal; the Paper Den index plate (hand-drawn art with ink-blob reveal) settles on the right.
5. The quick read is in Chinese: 研究方法 / 主要发现 / 局限, with “摘要未交代：研究对象” listed honestly and “依据：摘要｜公开翻译” at the bottom. Each paragraph is grounded in the abstract; no invented findings.
6. Close the sheet with Esc/×; focus returns to the entry.

## 4. English question, open-access full text

1. Search `retrieval augmented generation hallucination`.
2. Open an arXiv or OA result with a full-text button (`Try open-access full text`).
3. Wait briefly (8 s cap). On success the evidence dimensions update to `Full text · …` locations, the quick read basis flips to full text, and the fetched text is cached for the next open.
4. On a record with no OA link the panel says `No open full text`; on timeout/size/parse failure it says why and keeps abstract-only reading. Nothing blocks.

## 5. Save, compare, annotate

1. In the `gaming growth` results, click **Save** on two papers. The My Shelf counter increments (0 → 2) and the button turns green “Saved ✓”. Open My Shelf: mini index-plate thumbnails list the two saved papers; clicking one opens its detail.
2. Click **A** on the first result and **B** on the second: the app jumps to Compare. Switch between Research object / Methods / Results / Limitations; each side shows its excerpt with location, or explicit “Not reported in the abstract” / “No abstract or open-access text…”. The silkworm draws between matching dimensions; the gecko sits at the quote line.
3. Use “Try open-access full text for both” when available to fill in methods/limitations.
4. Type a note (“Compare how each paper measures growth.”) and click **Save comparison**. The saved comparison appears in Library.
5. Swap A ↔ B; change a picker to a third paper; setting the same paper to both is prevented.

## 6. Library, preferences, backup and restart

1. Open **Library**: saved papers show notes, tags, collection selector, Set as A/B, Remove; saved comparison card; search history rows; collections chips with real counts.
2. Create collection `Games & growth`, assign a paper, write a note, Save note. Remove a paper. Open a saved comparison; delete it.
3. Click **Export JSON** to download a backup (`schema_version: 2`); use **Import JSON** to re-import it — counts stay stable (idempotent).
4. Open **Preferences**: switch to Magpie, Solo mode, name it `Maggie`, theme Dark. Toggle back to Auto/Light as desired. Observe current status cards (Rules + public translation, four sources, local SQLite).
5. Refresh the browser and restart the server; Library, notes, collections, comparisons and history are still there.
6. On mobile width (Chrome device toolbar, 390×844): home fits the screen, bottom nav has Find/Compare/Library + Preferences, the companion is a small icon above the nav (tap to expand bookmarks), and results/sheet/compare/library never scroll sideways.

## 7. Failure and honesty checks

- Stop the network or block the sources: a single failed source keeps the others with a warning; all failed → bundled offline samples appear only if relevant and labelled offline, otherwise a friendly “public scholarly sources could not be reached” error with the input preserved and a retry control. No raw JSON/HTML parse errors appear.
- Filter a result set with a year or Peer-reviewed only that excludes everything: the empty state reports how many relevant papers were excluded and offers to clear filters. A genuinely unmatched query shows the no-direct-paper message and suggestions, with zero padded rows.
- With OS “reduce motion” enabled: the hero video pauses on its poster, books snap instead of flying, Focus opens immediately, sheets and ink blots appear instantly.
