# Paper Den v2 · Architecture

> Companion to `docs/requirements.md`. This file describes how the pieces fit and where to change them.

## 1. System overview

```
Browser (native HTML/CSS/JS, no build)
  index.html
  v2/core.js        i18n, API + SSE reader, theme, toast, maskIn, helpers
  v2/home.js        Field Volumes data, SVG cover art, 3D engine (Orbit/Shelf/Grid/Focus), suggestions, My Shelf
  v2/views.js       Find workspace, clarifications, results, paper sheet, compare, library, preferences
  v2/companions.js  five original SVG companions + quiet event dock
  v2/app.js         hash router, search orchestration, sheet/compare/library glue, keyboard
  v2/styles/*.css   tokens/fonts/base, home 3D, workspace views, responsive, reduced motion
        │  fetch / EventSource-like streaming via fetch + ReadableStream (POST SSE)
        ▼
FastAPI app (app/main.py)
  ├─ /api/v2/*  → app/v2/routes.py → V2Service (app/v2/service.py)
  │                                   ├─ LangGraph graph (app/v2/graph.py)
  │                                   │    planner → researcher → evaluator → responder/error_handler
  │                                   ├─ Source adapters (openalex, crossref, arxiv, pubmed, offline)
  │                                   ├─ Full-text fetcher/parser (PDF/XML/plain)
  │                                   ├─ Explanation (quick read, translation, terms)
  │                                   └─ V2Store (SQLite v2_* tables + checkpointer)
  ├─ /api/chat*, /api/threads* (legacy v1 compatibility; not called by v2 UI)
  ├─ /api/health (legacy health kept for compatibility)
  └─ /, /example (308 → /), /static (new index + v2 assets; old assets archived)
```

The v2 UI and backend share no runtime state with the legacy v1 frontend. v2 tables are namespaced `v2_*`; legacy tables in `data/state.db` are neither read nor modified.

## 2. Search graph

`app/v2/graph.py` builds a `StateGraph(SearchState)` with SQLite checkpointer (`SqliteSaver(store.connection)`) and `thread_id = v2-{search_id}`.

```
START → planner
planner ─clarify──▶ responder → END
planner ─invalid──▶ error_handler → END
planner ─search───▶ researcher ──all_sources_failed──▶ error_handler → END
                        ▲                                   │ (try offline fallback)
                        │ retry (attempt < 2, fallback differs, before_filters == 0)
                    evaluator ◀──┐
                        │        └── (attempt < 2 ...)
                        ├─ retry ┘
                        └─▶ responder → END
```

State (`SearchState`) carries the user message (`add_messages`), `search_id`, `query`, `language`, `choice`, `skip`, `sort`, `since`, `until`, `peer_reviewed_only`, `attempt`, `plan`/`spec`, `candidates`, `results`, `stats`, `trace`, `warnings`, `status`, `error`, etc.

- **Instrumentation**: `instrument(node)` emits `node_start` and `node_end` into the trace and pushes custom stream updates consumed by SSE.
- **`planner`**: calls `plan_search` (`clarity.plan_query`) → sets mode (`clarify` / `search` / `invalid`), QuerySpec, attempt = 0.
- **`researcher`**: runs active source functions in a module-level `ThreadPoolExecutor`, `wait(timeout=11s)`; attempt 0 uses `spec.search_query`; attempt 1 uses `fallback_query(spec)`. It records `tool_call` events (running/completed/failed) with real query, hits, elapsed, error code; merges with prior candidates on retry; keeps warnings for sources that failed.
- **`evaluator`**: `relevance.evaluate_papers(candidates, spec, sort)` → applies `since/until` and `peer_reviewed_only` → computes `stats.before_filters / after_filters / rejected` → selects `results[:30]`.
- **`responder`**: builds localized messages and the final response (`ok`, `no_results`, `clarify`); computes `filtered_out`, `can_retry_broader`, `terms_seed`, `source_stats`.
- **`error_handler`**: handles invalid input, all-sources-failed with optional offline fallback (only if offline results pass the same gate), otherwise `sources_unavailable`.
- **Serialization**: `V2Service.run_search` holds an in-process `_graph_lock` while streaming a graph run, because the SQLite checkpointer and store share one connection.

## 3. Clarity and QuerySpec

`app/v2/clarity.py`:

1. `detect_language` (CJK → `zh`).
2. Normalize, strip year phrases (`2020-2025`, `since 2022`, `after 2022` → `since/until`).
3. Determine units:
   - English: lowercase tokens minus stop words; known multi-word phrases (`critical thinking`, `video game industry`, `social media`, etc.) kept together; question focus (`benefits`, `effects`, `impact`).
   - Chinese: split on `对/与/及/和` (with lookaround to protect words like 应对/对象/相对), drop multi-character stop phrases and sentence particles, keep meaningful terms; map via `ZH_EN_GLOSSARY` + `ZH_EXTRA_VARIANTS` to English equivalents.
4. Decide mode:
   - `invalid`: empty/punctuation/single character;
   - `clarify`: ambiguous known terms (`gaming`, `doja cat`, `中国人`, `Tesla`), people/entity names, 1–2 generic units with no research angle;
   - `search`: everything else.
5. Build directions for clarify: 3 options with localized label/description and rewritten `query`; `choice` recomputes a narrow QuerySpec; `skip` takes option 0 with `broad=True`.
6. `_spec_from_parts`: builds concept groups (anchor first, variants/synonyms/Chinese originals in each group), sets `anchor_count`, `min_ratio`, `min_groups`:
   - `n <= 2`: ratio 1.0 (all groups must match);
   - `n ∈ 3..4`: ratio 0.75;
   - `n >= 5`: ratio 0.6 and at least 4 groups;
   - anchors always required.
7. `extract_display_terms`: 2–4 terms localized in the question language (Chinese units; English known phrases / entity lead like `doja cat`, then concrete single words).

## 4. Relevance

`app/v2/relevance.py`:

- `dedupe_papers`: key by normalized DOI or normalized title; merge complementary fields (abstract, authors, venue, OA/PDF link, citation count, preserving first source identity).
- `evaluate_papers(candidates, spec, sort)`:
  - For each group, match if any variant appears as whole token/phrase in `title + " " + abstract` (plus light stemming such as plural/`-ing` tolerance via `_matches_variant`).
  - Anchor groups must match; coverage ratio >= `min_ratio`; matched groups >= `min_groups`.
  - Score combines title matches, phrase matches, coverage, citation tie-break; `relevance` returned 0..1; `why_matched` uses the variant that literally appears in the resolved query (e.g. `esports`, `players`) with Chinese labels when the question is Chinese.
  - Rejects with reasons: `missing_anchor`, `low_coverage`, `too_few_groups`.
  - Sorts `relevance` / `newest` / `cited`.
- `fallback_query(spec)`: prefers the English variant of anchors (e.g. `ai tutor`).

## 5. Sources

`app/v2/sources.py` exposes `SOURCE_FUNCTIONS = {"openalex", "crossref", "arxiv", "pubmed"}` and `search_offline`. All adapters normalise to the same `Paper` dict from `models.make_paper` (`source`, `source_id`, `title`, `abstract`, `authors`, `year`, `venue`, `type`, `peer_reviewed`, `is_oa`, `doi`, `url`, `pdf_url`, `fulltext_kind`, `fulltext_url`, `cited_by_count`, `language`, ...).

- **OpenAlex**: `/works?search=...&filter=from_publication_date,to_publication_date&select=...`; inverted abstract reconstruction; OA/PDF preference; skips retracted and peer-review records; maps Crossref types (journal-article/review/preprint/conference/other).
- **Crossref**: `/works?query.bibliographic=...&filter=from-pub-date,until-pub-date`; strips JATS tags; skips retraction updates, peer-review and report types; parses authors and PDF links.
- **arXiv**: Atom feed (`export.arxiv.org/api/query`); search query constructed from English keywords joined with `AND`; skips non-Latin terms; extracts arXiv id, PDF link, DOI if present; always preprint/non-peer-reviewed.
- **PubMed**: esearch → efetch XML; splits labeled abstract sections; extracts authors, journal, year, DOI, PMCID → `fulltext_kind=xml` with Europe PMC fullTextXML URL; skips Retracted Publication.
- **Offline**: `data/mock_web.json` + `data/docs/*.md`, used only by `error_handler` when all live sources fail; every result is flagged `source="offline"`, `is_offline=True`.

HTTP uses a descriptive User-Agent and short timeouts; failures raise `SourceError`/exceptions that the researcher records without exposing internals. Any source returning HTML error pages is rejected before JSON/XML parsing.

## 6. Full text and evidence

`app/v2/fulltext.py`:

- `_url_is_safe(url)`: http/https only; resolves hostname; rejects private, loopback, link-local, reserved, multicast and unspecified addresses; validates each redirect target (max 3).
- `_fetch_limited(url)`: `httpx` stream with overall 8 s deadline and 8 MB cap; returns `(bytes, content_type, final_url)` or raises `TimeoutError` / `OverflowError` / `ValueError`.
- `_pdf_to_sections`: pypdf reader, first 35 pages, heading heuristics → `[("1 Introduction", text), ("Methods", text), ...]`.
- `sections_from_xml`: JATS `<sec><title>` extraction; `sections_from_plain_text`: detects heading lines and `›` paths.
- `extract_evidence_from_sections(sections, has_abstract, has_fulltext)`: cue regexes per dimension (object, methods, results, limitations); picks the best sentence with location (`Abstract` or `Full text · {section}`, never duplicated). Missing reasons: `not_reported` or `no_source`.
- `fetch_open_access_text(paper)` returns `{status, error, url, text, sections}`; failures persist `error` (e.g. `timeout`, `too_large`, `not_pdf`, `blocked_url`, `no_open_access`, `invalid_pdf`) and never break abstract-only reading.

## 7. Explanation

`app/v2/explain.py`:

- **Quick read**: `build_quick_read(paper, target_lang, store, model)` extracts dimension sentences from abstract/full-text evidence; if `target_lang` differs from detected text language → `translate_sentences` → mode `translated` (model or `mymemory`) / `untranslated` (original excerpts + localized labels + note) / `empty` for title-only records. Returns `summary`, `parts[{dimension,label,text,original,translated,location}]`, `missing`, `source_basis` (`abstract` / `fulltext`), `translation`.
- **Translation**: model batch first (JSON translations array; only sentences are sent), then MyMemory per sentence with cache lookup in `v2_translations`, minimum interval ~0.25 s and 6 s timeout; failures return `None` per sentence; partial results fall back to original text.
- **Glossary**: 17 method terms (critical thinking, meta-analysis, randomized controlled trial, effect size, peer review, preprint, open access, systematic review, correlation, longitudinal study, sample size, statistical significance, reproducibility, questionnaire, interview, case study, machine learning) with English/Chinese definitions and attribution.
- **Wikipedia**: descriptive UA; `action=query&list=search&srsearch=intitle:{term}` then plain search; title must contain the term or term contain the title (normalized) and share meaningful tokens; summary fetched from REST; cache in `v2_terms`; returns `provider`, `source_title`, `source_url`, `license`.
- `explain_terms(terms, language, store)`: for each term → glossary first, then Wikipedia (en/zh), skip misses.

## 8. Storage

`app/v2/store.py` (`V2Store`):

- Tables: `v2_papers`, `v2_library`, `v2_collections`, `v2_comparisons`, `v2_searches`, `v2_translations`, `v2_terms` (plus LangGraph checkpointer tables in the same SQLite connection).
- Library operations enforce existing paper/collection; `library_update(collection_id="")` clears grouping, `None` leaves unchanged; deleting a collection keeps saved papers with `collection_id=NULL`.
- `comparison_save` validates distinct existing papers; stores dimension + note; listing joins titles/years.
- `export_library` produces `{schema_version: 2, exported_at, papers, library, collections, comparisons}`; `import_library` validates top-level shape, upserts papers by id, merges saved records/collections/comparisons idempotently, tolerates missing referents by skipping.
- Search history stores the full response JSON for replay (`from_history=True`); `save_search` upserts by search id.

## 9. API and error contract

Routes in `app/v2/routes.py` mount under `/api/v2`. Errors from the v2 router and v2 request validation are normalised in `app/main.py`:

```json
{"status": "error", "error": {"code": "sources_unavailable", "message": "..."}, "message": "...", "results": [], "trace": [], "warnings": []}
```

- 422 validation errors → code `bad_request`; 404 → `not_found`; 400 → `bad_request`; `HTTPException` detail used; unhandled exceptions → 503 `service_unavailable` with a friendly message and no stack trace.
- SSE stream always ends with one `done` event carrying either the success payload or the friendly error (including unexpected exceptions inside `run_search`).

## 10. Frontend architecture

- **`core.js`**: `PD` namespace, `I18N.en` / `I18N.zh` dictionaries + `addI18n`, `PD.state` (`view`, `lang`, `theme`, `companion`, `lastSearch`, library, etc.), `PD.api`/`PD.searchStream`/`jsonRequest`, `PD.setLang`/`applyTheme`, toast, announcer, WAAPI `maskIn`.
- **`home.js`**: `VOLUMES` data (10 fields), hand-authored SVG art `ART`, `.book3d` DOM builder (`buildOrbitBooks`, `buildMiniBook`), spring engine `E` with one rAF loop (`computeOrbitTargets`, `updateBooks`, `updateShelf`), layout modes `orbit/shelf/grid`, `openFocus/closeFocus/switchFocusTo`, suggestion logic, search form, drag/throw/wheel/keys, `syncVideo`, My Shelf fly-in (`flyToShelf`).
- **`views.js`**: `V.beginSearch/liveEvent/finishBusy`, source pills, clarify card, results list (`renderResults`, `renderEmpty`, load more, terms, logs), `openPaper` (clip-path sheet, index plate with `feTurbulence` blobs, quick read, evidence, fulltext fetch, terms, gecko), compare (`renderCompare`, `updateCompareDOM`, `drawCompareThread`, pickers, save), library (`renderLibrary`, collections, notes, comparisons, history, import/export), preferences (`renderPreferences`).
- **`companions.js`**: inline SVG art for Dog/Gecko/Ray/Silkworm/Magpie; `PD.companion` actor with mode (`team/solo/hidden`), roles per event, bookmark dock, 30 s rest timer, mobile collapse popover.
- **`app.js`**: hash router (`#/find`, `#/compare`, `#/library`, `#/preferences`) with popstate/hashchange; `runSearch` (streams events, updates status, handles clarify/results/empty/error/abort); clarify choice/skip; controls; sheet/compare/library actions; global keydown (`/`, Esc, etc.); language change re-render.
- **Styling**: `base.css` (tokens, @font-face, topbar, grain, buttons, dark theme, breakpoints), `home.css` (video, hero, search, 3D book faces, layouts, shelf, Focus panel, responsive), `views.css` (find workspace, paper sheet, compare, library, preferences, companion, fly cover, silkworm, mobile companion popover). No CSS framework, no external URLs.

## 11. Build-time tools and assets

- `scripts/build_v2_media.py`: renders the warm-paper shelf backdrop frames (Pillow) and encodes `app/static/v2/media/den-hero.mp4` + WebP poster via `imageio-ffmpeg` (build-time optional dependencies only).
- `scripts/build_v2_fonts.py`: downloads Google Fonts text-subsetted WOFF2 for Newsreader, Inter Tight and Noto Serif SC; for the long CJK UI set, requests Noto Sans SC in 70-character chunks and emits `notosanssc-ui.css` with unicode-range rules (Google drops `text=` for very long query strings). The shipped `notosanssc-ui.woff2` is a single merged UI subset; `--check` reports collected characters without network. OFL texts are in `app/static/v2/fonts/licenses/`.
- Cover art and index plates are inline SVG generated from `home.js` `ART`; no image hosts are contacted at runtime.
