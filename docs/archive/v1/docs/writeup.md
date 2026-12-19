# Paper Den design write-up

## A. Architecture

```mermaid
flowchart LR
    UI[Browser or CLI] --> API[FastAPI or CLI runtime]
    API --> G[LangGraph with conditional edges]
    G --> P[Planner]
    P --> W[Researcher]
    W --> E[Evaluator]
    E --> R[Responder]
    E -->|Revised query, max two retries| W
    P -->|Clarify / invalid| H[Error handler]
    G --> SQLite[(SqliteSaver)]
    W --> Tools[Registry: web, documents, OpenAlex, Crossref, summarizer]
    UI --> Desk[(Reading desks by thread)]
```

[Full graph and data flow](architecture.md) · [Requirements, design and acceptance record](requirements.md)

## B. Design decisions and trade-offs

**Workflow.** Intent resolution, retrieval and evidence evaluation fail in different ways, so they are separate LangGraph nodes with conditional edges. Planner owns the distinction between a follow-up and a new topic, and between a clear request and one that needs a direction. Researcher owns tool calls and bounded retries, with a different query on each retry. Evaluator owns the evidence threshold. Responder only quotes material that passed evaluation. Error handler keeps the successful context intact.

**Keeping the meaning of the question.** The evaluator requires the requested concepts (a population, outcome, product attribute, institution, and so on) to appear in usable passages. Concept normalisation maps paraphrases such as “kids thinking for themselves”, “thinking independently” and “critical thinking” to the same outcome; possessives and common misspellings are normalised before matching. This is deliberately conservative: a topic match without the requested detail becomes an explained gap rather than a confident generic answer. Broad wealth goals (`how to be rich`) and bare brands (`Tesla brand`) are clarified with structured options before any search, and each option leads to a real retrievable question. These rules are vocabulary- and structure-driven, not answer templates for specific test sentences.

**Hits are not evidence.** Evaluator output records candidates, usable passages and a reason. Agent Activity shows these alongside real tool queries, hit counts and timings. “Found 8 candidates, 0 usable passages” is a first-class result, not a silent success. The answer adds a limitation section only when a cited source actually contains a caveat sentence, and attaches those caveat sentences to citation snapshots for the Limitations comparison view.

**State and persistence.** Each turn proposes `research_topic`; only a grounded response updates `current_topic` and `memory`. Terminal messages carry their own sources, trace, error and `attempted_topic`, so failed new questions stay in history without replacing the last successful topic. SqliteSaver provides thread recovery. A small `reading_desks` table stores A/B references, dimension, saved excerpts and the next question; every reference is re-validated against the thread's snapshots, and two excerpts of one document are rejected as an A/B pair.

**Browser experience.** The UI stays framework-free HTML/CSS/JS. The home page moved to a local full-window video with a poster, a hand-drawn headline treatment, and liquid glass limited to the few interactive controls. The workspace uses a quiet paper surface for reading. The reading desk shows one dimension at a time on both sides, with explicit missing-state copy and a silkworm thread tying the active dimension. Companions are event-driven: dog listening on input focus, magpie numbered bookmarks only for returned sources (clickable to the real reader), gecko beside the cited or selected line, silkworm across the matching dimension, and the primary companion settling after 30 seconds without activity.

**Failure handling as part of the product.** Fetch, SSE decoding, provider errors and no-evidence results are separate cases in the browser. A 503 HTML response, an interrupted network, a malformed event and a rate limit each produce specific copy and a retry path; the failed question returns to the composer. Clarifications use a neutral conversation card, while red is reserved for genuine failures. Stopping live viewing marks the turn stopped without pretending the server rolled back.

**Provider behavior.** Keyless operation remains the reproducible baseline. OpenAI and Gemini are wired with JSON-mode requests and only rewrite queries or rank candidates; arbitrary model prose never enters an answer. Tavily supplies live excerpts when configured and falls back to the offline collection with a visible warning. OpenAlex and Crossref were called live during this delivery; OpenAI, Gemini and Tavily were exercised with mocked HTTP responses only because no keys were available.

## C. What was verified

- `pytest -q`: **121 passed, 3 skipped**. The skipped tests are the opt-in live OpenAI/Gemini/Tavily smoke tests.
- Chrome (Playwright) on desktop and 390×844 mobile emulation: first-screen no-scroll metrics at five viewports, local video playback, reduced-motion poster fallback, wealth-goal clarification, children-thinking follow-up, source bookmarks, reader + gecko placement, A/B comparison across four dimensions, save/reload restore, Library, Preferences, Markdown export numbering, 503 HTML / network abort / malformed SSE handling, draft restoration, and stop-generation state.
- Live catalogs on 2026-12-18: OpenAlex returned 5 displayed records from 12 candidates in 1.67 s; Crossref returned 4 usable records with a 2022+ filter in 4.43 s.
- Not verified: real devices and soft keyboards, Firefox/Safari, live paid provider calls, Render deployment, and a full screen-reader or automated contrast audit. The complete list is in [requirements.md](requirements.md) §8.4.

## D. Challenges encountered

1. **Intent drift on short inputs.** “Tesla brand” was either treated as a brand-new topic or answered with a model description; “how to be rich” lost its financial meaning and retrieved particle-detector papers. The fix separates entity resolution, requested attribute and scope: a brand carries its category into the query, a brand-specific query requires the brand in retrieved text, and a request without an attribute becomes a clarification with options.
2. **Scope precision for children's thinking.** Early follow-ups repeated general classroom risks, and later variants such as “kids thinking for themselves” or “childrens thinking” failed because matching was literal. Normalising possessives and mapping a broader set of paraphrases to the same outcome concept fixed retrieval; keeping caveat sentences from cited sources fixed the answer, which now states that the high-school maths experiment cannot establish effects on children's long-term cognitive development.
3. **Context after failures.** Saving only “current topic” allowed failed suggestions to overwrite a successful research thread. Separating the proposed topic, the attempted topic stored on messages, and the successful memory made recovery deterministic; the activity log and history now show what was tried without losing what worked.
4. **Browser errors leaking implementation details.** An HTML 503 from a proxy surfaced as `Unexpected token 'u'` because the client parsed JSON unconditionally. Classifying by HTTP status and content type, guarding stream event parsing, and returning the failed question to the composer removed the leak and made retry meaningful.
5. **Making companions honest and useful.** Decorative reactions were easy; tying them to real state was not. Magpie bookmarks are built only from the current answer's sources and open the same reader as citations. The gecko must live in the dialog's top layer to appear beside text, while the text itself stays a normal selectable DOM node. The silkworm thread redraws when the dimension changes and is hidden on stacked mobile layouts where dimension tabs already carry the comparison.

## E. Future work

- Extend A/B excerpt extraction so real details present in a source but outside the cited sentences (and abstract-less catalog records) are surfaced more often, while keeping the rule that a missing detail is never invented.
- Add hybrid lexical/embedding retrieval and a curated benchmark for paraphrases, mixed-language queries, relevance and comparison support.
- Add optional pointer dragging of sources into A/B with keyboard equivalents, keeping the current click paths.
- Harden public deployment: persistent storage, authentication/ownership, history pagination, and measured quotas.
- Run real-device, Safari/Firefox, screen-reader and automated contrast audits; exercise paid providers with real keys.
