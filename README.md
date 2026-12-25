# Paper Den v2 · 论文手账

A bilingual (English / 中文) paper finder for curious students. Ask in everyday language, get real scholarly papers from public sources, read an honest quick read and four-dimension evidence, compare two papers side by side, and keep what matters on your own shelf.

v2 replaces the previous research-assistant interface with a paper-first tool and a new warm-paper visual system (3D field-volume book orbit, continuous shelf, grid, Focus reading panel, paper sheets and index plates). Everything is local: no account, no API key required, SQLite + JSON backup.

## Quick start

Requires Python 3.10+ (verified on 3.14).

```bash
# Windows
start.bat

# macOS / Linux
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open <http://127.0.0.1:8000>. `start.bat` creates/reuses `.venv`, installs `requirements.txt`, and launches on port 8000 (use `python -m app.launcher --port 8011` for another port). The first page load needs no network; searching live papers needs internet access to OpenAlex, Crossref, arXiv and PubMed.

Optional environment variables (`.env` is read if present; never commit it):

| Variable | Purpose |
|---|---|
| `OPENAI_API_KEY` / `GEMINI_API_KEY` | Optional: prefer a configured model for quick-read translation instead of public MyMemory |
| `RESEARCH_STATE_DB` | Use a different SQLite file (default `data/state.db`; v2 only touches `v2_*` tables) |

## Search and comparison

Filter the current results by keywords, author, year, open access, review type or peer review. Sorting and filtering run locally. To request fresh results, use the source search button. Only year, peer review and sort settings are sent with the original query. Quick read uses the existing translation service. The reader can switch languages and reveal original sentences.

Choose **+ Compare** on two results, then **Compare now**. The table aligns source excerpts by question. Select a row heading for full evidence. Method keywords are literal mentions, not validated study classifications. Missing excerpts are marked. The library desk also compares unsaved results. Optional AI analysis requires two saved abstracts, localhost and an explicit provider submission.

Run `node --test tests/research.cjs` for the local research controls.

## Three-floor library

Open [Library](http://127.0.0.1:8000/#/library) in Paper Den. The three-floor hall loads on first entry and keeps its camera position while you visit other views. Select **My Shelf** for all saved papers. The six most recent saves have clickable index plates on the left at the entrance. Paper Den draws them from the title, authors and year.

**View results in library**, **Read in library** and **Compare in library** take the current results, paper or pair into the Chinese-language research desk. Use **主站详情** for the main paper record. The desk also opens from the magnifier, a nearby shelf, or a room. Use room 102 for search, 201 for notes, 202 to compare saved papers, 207 for the shelf and 306 for links based on shared authors or tags. Opening a public text retrieves up to the existing extraction limit. The original source remains available where provided.

Press **F** or click **自由视角** to look around by moving the mouse. Click the target under the center dot, use **WASD** to walk, or press **Esc** to release the pointer. **M** opens the guide and **R** opens the research desk. On touchscreens, swipe to turn and use the stick to walk.

The [glass controls](docs/liquid-glass.md) are part of the main workspace. The guide offers automatic, power-saving and high-quality rendering. [List management](http://127.0.0.1:8000/#/library/list) and the [standalone hall](http://127.0.0.1:8000/v7/) use the same collection. Earlier library bookmarks redirect to this hall. Open [reading mode](http://127.0.0.1:8000/v7/?read) to use the desk without loading the 3D scene.

Choose **音乐** to loop *Atrium Ripples* in the hall. Adjust the volume in **全馆导览** or beside the music button at the research desk. The recording loads only on first play. Leaving the library pauses it, and the next click resumes it.

The desk shares the running server’s v2 SQLite library. A different installation has its own database. Choose 资料库 in the hall for JSON backup and transfer. No account sync is performed. Save edits before reloading the page. A standalone static server can display the scene but cannot serve the research APIs.

## What you can do

- **Find papers** — ask a clear question in English or Chinese and get results from OpenAlex, Crossref, arXiv and PubMed in parallel, with type / peer-review / open-access badges, citation counts, real match reasons and a live collapsible research log.
- **Clarify once, skip freely** — short or ambiguous inputs such as `gaming growth`, `中国人`, `doja cat` or `Tesla` first offer 3 concrete directions plus “skip”; skipped searches are labelled broad and still must pass the relevance threshold. Clear questions search immediately.
- **No padding** — a concept-coverage + anchor gate rejects keyword-overlap junk (e.g. Macau casino-tax papers for “gaming growth”). When nothing strong matches, the empty state says so and explains what was filtered out.
- **Quick read + terms** — four-dimension evidence (research object, methods, results, limitations) with positions (`Abstract` / `Full text · Methods`), quick reads in the question's language (model → MyMemory → original-text fallback with a clear note), and sourced term explanations (method glossary + Wikipedia with title validation).
- **Open-access full text on demand** — arXiv PDFs, PMC/Europe PMC XML and OpenAlex OA PDFs are fetched only when asked, with SSRF guards, an 8 s total timeout, an 8 MB cap, pypdf parsing, caching and honest failure messages.
- **Compare** — put two different papers side by side across the four dimensions, see excerpts with locations or explicit “not reported / not available” states, and save the comparison with a note.
- **Library + backup** — saved papers, notes, tags, collections, saved comparisons, search history, and JSON export/import (`schema_version: 2`). Survives browser refresh and server restart.
- **Home** — full-window local hand-drawn video background (poster under reduced motion), 10 original bilingual Field Volumes in Orbit / Shelf / Grid layouts with spring physics, drag-and-throw, Focus open-book panel, `/` search with suggestions, inline mini book and My Shelf fly-in.
- **Preferences** — five original hand-drawn companions (Paper dog, Gecko, Ray, Silkworm, Magpie), Team / Solo / Hidden mode, name, Auto/Light/Dark theme, English/中文 interface language.
- **Honest about limits** — if every live source is unreachable, bundled offline samples are used only when they pass the gate and are labelled offline; if a translation or full-text fetch fails, the app says so rather than inventing content.

## Language behaviour

- Interface buttons, navigation, clarification options and system messages follow the **interface language** toggle (English default; 中文 remembered in `localStorage`).
- Quick reads, term explanations and search replies follow the **language of your question** (e.g. a Chinese question gets a Chinese quick read and Chinese term chips; paper titles stay in their original language).

## Project layout

```
app/
  main.py                 FastAPI app: v2 router + legacy v1 compatibility routes
  config.py, state.py...  settings, legacy runtime, workspace helpers
  v2/
    models.py             paper types, normalisation, stable p_ ids, merge
    clarity.py            language detection, clarity gate, directions, ZH→EN glossary, QuerySpec
    relevance.py          concept groups, anchors, thresholds, why-matched, dedupe, sort
    sources.py            OpenAlex / Crossref / arXiv / PubMed / offline adapters
    fulltext.py           safe fetch, PDF/XML/plain sections, four-dimension evidence
    explain.py            quick reads, translation fallback, glossary, Wikipedia validation
    store.py              v2_* SQLite tables, library, comparisons, import/export
    service.py, routes.py V2Service (LangGraph + SSE) and /api/v2 routes
    graph.py, nodes/      planner → researcher → evaluator → responder / error_handler
  static/
    index.html            v2 shell
    v2/
      core.js             i18n, API/SSE client, theme, toast, helpers
      home.js             10 Field Volumes, 3D engine, Orbit/Shelf/Grid, Focus, suggestions, My Shelf
      views.js            find workspace, paper sheet, compare, library, preferences
      companions.js       five original hand-drawn SVG companions
      app.js              hash routing, search orchestration, event wiring
      styles/             base.css, home.css, views.css
      fonts/              self-hosted WOFF2 subsets + OFL licences + README
      media/              den-hero.mp4 + poster (generated locally)
data/                     offline docs/mock web; state.db (v1 data kept untouched)
docs/
  requirements.md         v2 PRD, design system, architecture, acceptance criteria, test record
  architecture.md         backend/frontend architecture and API reference
  writeup.md              design and engineering rationale
  demo_script.md          continuous demo path
  design/v2/              screenshots of the v2 UI (desktop + mobile)
  archive/v1/             archived v1 docs, screenshots, old frontend assets and register page
scripts/
  build_v2_media.py       renders den-hero.mp4 / poster (build-time only)
  build_v2_fonts.py       fetches text-subsetted WOFF2 + emits Noto Sans SC chunk CSS (build-time only)
tests/
  v2/                     clarity, relevance, adapters, fulltext, quick reads, store, API/SSE, restart
  test_frontend_contract.py  static v2 contract checks
  test_*.py               legacy v1 backend tests (kept passing; v2 UI does not call them)
```

## Testing

```bash
.venv/Scripts/python.exe -m pytest -q          # Windows
.venv/bin/python -m pytest -q                  # macOS / Linux
```

Last run in this environment: **159 passed, 3 skipped**. The 3 skipped tests are optional live paid-model tests (`tests/test_live_providers.py`) that require explicit opt-in environment variables. All v2 tests run offline against fixtures/fake sources; the source adapters are additionally probed live during manual verification (see `docs/requirements.md` §10.4).

## Data, privacy and old data

- No telemetry, no accounts, no external runtime scripts/fonts/images.
- v2 stores papers, library, collections, comparisons, searches, translations and term cache in `v2_*` tables inside `data/state.db` (or `RESEARCH_STATE_DB`).
- Existing v1 data in `data/state.db` is never deleted or displayed by v2.
- Export a JSON backup from Library at any time; import validates `schema_version: 2` and merges by paper id/DOI/title.
- Never commit `.env`, API keys, databases, virtual environments or caches. This repository was **not** pushed to GitHub during this work.

## Known limits / not verified here

- Physical phones/tablets, real paid model providers (OpenAI/Gemini) and Render deployment were not tested in this environment; they are exercised through unit fakes/mocks only.
- Public MyMemory translation can throttle or time out; the app falls back to original excerpts with Chinese field labels and an explanatory note.
- Semantic Scholar's anonymous endpoint returned HTTP 429 here and is intentionally not a v2 dependency.
- Ambiguity directions cover `gaming`, `doja cat`, `中国人`, `Tesla` and generic short/entity heuristics; other domain-polysemous words rely on relevance thresholds and may return broader results.
- Some records are title-only (no abstract) in their source APIs; they are kept when relevant and explicitly labelled, with no invented summary.
