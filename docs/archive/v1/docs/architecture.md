# Architecture

FastAPI exposes JSON chat and Server-Sent Events. Both endpoints invoke the same compiled LangGraph with SQLite checkpoints. The browser renders numbered evidence, can open saved source snapshots independently of the stream, and stores its reading desk per thread. The full product specification is in [requirements.md](requirements.md).

```mermaid
flowchart TD
    Start([New turn]) --> P[Planner]
    P -->|Invalid input or clarification needed| H[Error Handler]
    P -->|Acknowledgment or capability question| R[Responder]
    P -->|Saved citation or follow-up with enough evidence| R[Responder]
    P -->|New research or evidence needed| W[Researcher]
    W -->|Tool success or usable evidence| E[Evaluator]
    W -->|Tools failed and retries remain| W
    W -->|Tools failed and retries exhausted| H
    E -->|Relevant evidence covers the requested perspectives| R
    E -->|Insufficient evidence and retries remain| W
    E -->|Insufficient evidence and retries exhausted| H
    R --> End([Return answer, citations and trace])
    H --> End
    W -.-> T[Tool registry]
    T -.-> S[Web search: Tavily or offline summaries]
    T -.-> D[Document retrieval: Markdown or text]
    T -.-> A[OpenAlex for Papers]
    T -.-> B[Crossref on failure or no matches]
    T -.-> N[Summarizer]
    End -.-> C[(SQLite checkpoint per thread)]
    End -.-> K[(workspace_threads / reading_desks)]
```

## Data flow

| Stage | State and behavior |
|---|---|
| Planner | Validates input, appends the human message, resets turn-local fields (`retry_count`, `error`, `warnings`, `evaluation`, `tool_results`, `retrieved_sources`, `reuse_evidence`, etc.) and records `attempted_topic`. Resolves follow-ups against the last successful topic. Wealth goals and bare brands get structured clarification options (`error.options`). Educational questions that mention AI and children's thinking are inferred as AI in education even without the word “education”. |
| Researcher | Dispatches tools through the registry. Records parameters, hit count, origins, status and duration. Preserves evidence from surviving tools when one fails. Changes the query on each of at most two extra attempts; keeps the requested scope when rewriting. Papers tries OpenAlex, then Crossref only if the first fails or yields no usable record. |
| Evaluator | Uses `planned_notes` and `enough_evidence`: scope concepts must occur in candidate passages and requested perspectives must be supported. Records `evaluation = {candidates, usable, reason, scope}`; `reason` is `supported`, `no_candidates`, `candidates_irrelevant`, `partial_evidence` or `catalog_matches`. Trace entries expose the same fields. |
| Responder | Uses the same evidence selection as the evaluator. Builds answer text as: intro → **In short** first finding → Key Findings sections → caveats already present in cited sources (`What this evidence does—and doesn’t—show`) → numbered sources. Each citation stores its own `passages` and `limitations`. Optional model ranking only reorders preselected quotes. Updates successful memory (`topic`, `question`, `sources`) only here. |
| Error handler | Keeps structured clarification options, validation errors and `tool_failure`. For `no_results`, distinguishes unrelated candidates (“I found N candidate source(s)… doesn’t establish that detail”) from topics outside the offline library. Never changes the successful topic or evidence pool. |

`ResearchState` is a `TypedDict`; only `messages` uses `add_messages` because each turn adds one human and one assistant message. Active-turn fields are replaced explicitly. `attempted_topic` lives in the state and is copied into terminal message metadata together with `trace` and `sources`. `evaluation` holds the evaluator diagnosis. A short-lived stream writer emits node start/end and tool events while the graph runs.

`current_topic` and `memory` represent the latest grounded research answer. `research_topic` is the topic proposed for the current turn, which may fail. On legacy checkpoints, `successful_research` recovers the last cited successful answer from message metadata and re-retrieves sources if needed.

Answer allows up to three researcher attempts (two retries after the first). Papers allows one attempt per catalog. A LangGraph recursion limit of 14 is a second guard. `SqliteSaver` runs with exit durability, so a completed turn writes the full state once. API mutations sharing a thread are serialized within the server process. The database also stores `workspace_threads` and `reading_desks`.

## Research modes, evidence and saved references

- **Answer (Ask).** Offline summaries (`data/mock_web.json`) and local notes (`data/docs/`) are searched through one registry. Tavily is used first when `TAVILY_API_KEY` is configured; missing credentials, empty results or provider errors fall back to the bundled collection with a warning. Brand-specific queries require the brand name in retrieved text. The responder quotes verbatim source sentences and adds caveat sentences extracted from cited content.
- **Papers.** The query is cleaned by `paper_query` with optional Gemini/OpenAI rewriting. OpenAlex is queried first; Crossref is the fallback. Adapters reject retracted records, peer-review reports, editorial corrections and records with insufficient visible keyword overlap. At most five records are displayed. Each record shows available authors, year, journal, DOI, why it matched, and up to two verbatim abstract sentences. Records without an abstract are labelled bibliographic leads; no method or finding is generated from a title.
- **Numbered citation lookups.** Requests such as “source 2”, “第2篇的DOI” or “Which study was that?” read the latest successful answer snapshot and skip external tools. Numbers are local to the answer that displayed them.
- **Reading desk.** `PUT /api/threads/{thread_id}/desk` validates every `EvidenceRef` (`message_id, index, key`) against that thread's stored AI messages. A/B must be different works; local references are canonicalised by dropping `:Lx–Ly`, so two passages of one document cannot be compared as two sources. Dimensions are `Measures`, `Methods`, `Findings`, `Limitations`. The browser selects verbatim sentences with cue patterns and keeps missing dimensions explicit.
- **Browser persistence.** The browser remembers the current thread ID, theme, companion, companion name and companion mode in `localStorage`. Conversations, citations, trace and reading desks come from SQLite.

## Error and recovery contract

- Request-validation, rate-limit, 404/405 and unexpected 503 responses share one JSON error shape (`error.code`, `error.message`). Stack traces and provider bodies are not returned.
- During a stream, a fatal exception is emitted as a `done` event carrying the same error payload. A browser that disconnects leaves the worker to finish and checkpoint the turn; reopening the thread shows the saved answer.
- Stopping live viewing in the browser aborts the fetch, marks the local turn “Live viewing stopped” and leaves the composer usable. It does not roll back the server-side checkpoint.
- The browser maps 5xx/non-JSON, network failures, malformed SSE packets, provider tool failures, `no_results` and `clarification_needed` to distinct cards. Drafts are restored after failures. Clarifications render as neutral cards with option buttons, not as errors.

## Provider verification (2026-12-18)

| Provider | Code path | Access | Verification |
|---|---|---|---|
| OpenAlex | `app/tools/papers.py::search_papers` | No key; anonymous rate limits | Live query succeeded (5 displayed of 12 candidates) |
| Crossref | Same module | No key; anonymous rate limits | Live query with 2022+ filter succeeded (4 usable records) |
| Tavily | `app/tools/web_search.py` | Server `TAVILY_API_KEY` | Mock success and failure tests only; no key in this environment |
| OpenAI | `app/llm.py::_openai_text` (Chat Completions, JSON object) | Server `OPENAI_API_KEY` | Mock success/failure tests only |
| Gemini | `app/llm.py::_gemini_text` (`generateContent`, JSON MIME) | Server `GEMINI_API_KEY`; confirm model availability | Parsing and fallback tests only |

Providers are optional helpers for wording/ordering (models) or live web coverage (Tavily). Evidence for the bundled topics remains in the offline corpus regardless of model keys.
