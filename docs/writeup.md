# Paper Den v2 · Design & Engineering Writeup

## Why v2 exists

v1 answered the wrong question. When the user typed `gaming growth`, `中国人`, or `doja cat` into “找论文”, v1 passed the words straight to OpenAlex. OpenAlex faithfully returned papers containing those tokens — Macau casino tax policy, a 1989 Chinese textbook analysis, Doja Cat lyrics linguistics — and v1 presented them as a reading pair for A/B comparison. The flow worked; the product did not.

v2 starts from a narrower, clearer promise: **help a curious student find real papers that actually speak to what they mean, then help them read and compare those papers honestly.** Everything else (the companion animals, the 3D shelf, the video) serves that promise or steps out of its way.

## Product decisions that shaped the build

1. **Paper first, explanation second.** No independent Ask mode. Explanations are anchored to a specific paper's abstract/full text (quick read, four-dimension evidence) or to search terms (term chips). Nothing is generated without a source location.
2. **Clarify only when the input is genuinely unclear.** Clear questions go straight to research. Short/ambiguous ones get 3 concrete, searchable directions plus a skip. Skipping is allowed but marked broad, and the same relevance gate still applies — so `gaming growth` can never silently return Macau gambling-tax papers.
3. **Relevance is structural, not keyword-sum.** QuerySpec groups carry synonyms, English variants for Chinese terms, and anchors that must match. Coverage thresholds depend on how many concept groups there are. `why_matched` shows the exact query variant that matched, so a student can audit why a paper appeared.
4. **Missing is a first-class answer.** Abstract-only, not reported, full text unavailable, translation unavailable, no strong matches, sources unreachable — each has explicit copy and, where relevant, a recoverable action (relax filters, edit query, retry, fetch open-access text).
5. **Bilingual by role.** Navigation and controls follow the interface language switch; replies, quick reads, term chips and clarification follow the question's language. A student asking in Chinese gets Chinese study aids but original paper titles; a student browsing the UI in English still gets Chinese quick reads when they ask in Chinese.
6. **Local-first.** No accounts, no telemetry, no API keys, no runtime CDNs. SQLite + JSON backup. The old `data/state.db` is left untouched; v2 uses `v2_*` tables.

## Visual direction

The user supplied two references after rejecting the first v2 plan:

- **Leon Vasari / VHS filmography shelf** — warm paper, ink, cobalt, vermilion, grain, boxed labels, mixed serif/sans typography, ring cursor, paper-sheet expansion, ink blot reveal, continuous horizontal shelf.
- **Folio Room 3D book-orbit** — CSS-3D hardcover books orbiting a headline, spring physics, drag-and-throw, Focus open-book panel, `/` search with suggestions, chips, Orbit→Grid deformation, inline mini book, My Shelf fly-in.

Both were synthesized into one system rather than copied:

- The 10 books are Paper Den **Field Volumes** — original bilingual research-topics, not fake papers or real published book titles. Each has its own hand-authored SVG cover illustration, colour palette, description and three real searchable questions.
- Typography is self-hosted: Newsreader for titles/serif text, Inter Tight for labels/controls, Noto Serif SC for the Chinese wordmark, Noto Sans SC for Chinese UI. No external font requests.
- `.box`/`.lbl` (1px ink rules, uppercase tracked sans, no radius/shadow) carry directory-like surfaces: navigation, badges, filters, tabs, result entries. Pills are reserved for the home search capsule, primary CTAs, chips, My Shelf and layout switch. The two shape languages do not mix inside one control group.
- The index plate on a paper sheet is explicitly a generated illustration — not a publisher cover or a figure from the paper. It uses only the record's real type, title, authors and field palette, and says so in the caption.
- Motion is concentrated: one rAF loop drives the 3D books with spring integration (4 substeps); reveals use masks, clip-paths, scale and WAAPI rather than opacity fades. `prefers-reduced-motion` pauses video, snaps books, opens sheets immediately and hides grain.

## Engineering notes

### The search graph

LangGraph gives the search a small, inspectable state machine: planner → researcher → evaluator → responder/error_handler, with conditional retry edges. The SQLite checkpointer writes by `v2-{search_id}` into the same database as the v2 tables. Node and tool events are streamed as SSE so the UI can show real queries, source hits, times and rejections while the search runs. A single in-process lock serializes graph runs to avoid concurrent SQLite writes from the shared checkpointer connection.

### Making relevance honest

The core failure mode of v1 was token overlap. v2's evaluator requires anchor concepts and a coverage ratio; matching is on token/phrase boundaries, not substrings. Chinese questions are expanded with a controlled glossary and extra variants, and the Chinese original stays an anchor. The evaluator reports counts (`evaluated`, `kept`, `rejected` reasons, `before_filters`, `after_filters`) so the responder can distinguish “nothing relevant” from “relevant papers excluded by your filters”.

Two subtle cases shaped the implementation:

- `gaming` needs domain disambiguation (video games vs gambling vs streaming). It is in `AMBIGUOUS_TERMS` with three self-contained queries; the video-games direction includes `esports players market` and rejects a Macau tax paper even though that paper contains `gaming` and `growth`.
- `why_matched` must display real words. Early builds showed stems like `esport`/`player`; the evaluator now picks the variant literally present in the resolved query (`esports`, `players`).

### Full text, safely and on demand

OA PDF hosts can be slow or hostile. `_fetch_limited` enforces an overall 8 s deadline and 8 MB cap; URLs are restricted to http/https and validated after DNS resolution (private/loopback/link-local rejected) on every redirect (max 3). PDFs are parsed with pypdf (first 35 pages); PMC/Europe PMC XML and plain text use lightweight section parsers. Evidence sentences carry locations (`Abstract`, `Full text · Methods`). Failures are stored per paper (`timeout`, `too_large`, `not_pdf`, `blocked_url`, `no_open_access`, etc.) and degrade to abstract-only reading.

### Translation with a graceful floor

Quick reads and term explanations follow the question language. If a configured model is available it translates batch sentences first; otherwise MyMemory is called sentence by sentence with hash caching, a minimum interval and a 6 s timeout. If translation fails, the response keeps original excerpts under Chinese field labels and states that translation is temporarily unavailable — it never invents Chinese text. English quick reads use source sentences directly.

### Term explanations that don't lie

A built-in method glossary gives deterministic definitions (critical thinking, meta-analysis, randomized controlled trial, effect size, peer review, preprint, open access, systematic review, correlation, longitudinal study, sample size, statistical significance, reproducibility, questionnaire, interview, case study, machine learning) in both languages. Wikipedia lookup uses a descriptive User-Agent (browser UA returned 403 in testing), tries `intitle:` first, and rejects results whose title is unrelated to the term — this was added after “记忆力” resolved to “中华人民共和国”.

### Storage and recovery

`V2Store` owns `v2_papers`, `v2_library`, `v2_collections`, `v2_comparisons`, `v2_searches`, `v2_translations`, `v2_terms`. Import/export uses `schema_version: 2`; import validates shape and is idempotent. Saved library papers, notes, collections, comparisons and replayable searches survive a server restart, verified in both API tests and browser use.

### Frontend without a build step

The UI is plain HTML/CSS/JS split into five scripts. `home.js` contains the 3D book engine: CSS 3D hardcover faces, superellipse ring placement, spring targets, drag/throw with rebound, shelf deformation and grid positions all feed one rAF loop. Focus moves the selected volume to the left (desktop) or top (mobile) and opens its cover to reveal an original first page; the info panel is a real dialog with keyboard support.

Mobile required dedicated work: a miscalculation in the initial ring geometry put books over the headline; CSS defaults on `.book3d` overrode stage-level size variables; the bottom nav was hidden because its wrapper was `display:none`; library history rows caused layout viewport expansion (627px) on a 390px phone. Each was found by measuring real bounding boxes and `scrollWidth` in headless Chrome and fixed with measured screenshots, not guesswork.

The companion dock is event-driven only: search focus wakes the dog; returned results ask the magpie for numbered bookmarks that open the corresponding paper; paper/compare views place the gecko at the evidence line; selecting two papers lets the silkworm draw the same-dimension thread; 30 s idle rests the active companion; Hidden removes all. On mobile the dock collapses to a small icon above the bottom nav and expands into a popover on tap so it never covers result text.

## Verification summary

- Automated: `pytest -q` → **159 passed, 3 skipped**. `tests/v2/` contains 35 tests (core logic, source fixtures, API/SSE/persistence) and `tests/test_frontend_contract.py` contains 7 static v2 checks. Legacy v1 tests still pass against the retained compatibility routes.
- Live: OpenAlex, Crossref, arXiv and PubMed each returned results for a real query; Wikipedia returned a definition with the descriptive UA; MyMemory produced a Chinese quick read for `睡眠不足对记忆力的影响`; an arXiv OA PDF full text was fetched in 1.8 s and fed quick read/evidence with `source_basis=fulltext`.
- Browser (headless Chrome): 1440×900, 1366×768, 390×844 — zero console/page errors; no horizontal overflow or page scroll on home; Focus on desktop and mobile; Orbit/Shelf/Grid; clarification and results for `gaming growth`; `中国人` clarification and skip; Chinese results/quick read/terms; save/MyShelf; paper sheet with rendered index plate; compare and saved comparison; library notes/collections; preferences dark theme + Magpie + Solo + name; reduced-motion video paused and Focus immediate. Screenshots are in `docs/design/v2/`.

## What remains unverified

Physical mobile devices, real paid model providers and a Render deployment were not available here and are marked unverified. The 3 opt-in live provider tests are skipped by default. MyMemory is a shared public service and may throttle; the fallback path is tested both in unit tests and by monkeypatching during API tests. Unlisted polysemous terms beyond the curated ambiguity list rely on the relevance gate and may produce broader results.
