"""Researcher: fan out to public scholarly sources in parallel, with streaming tool events."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, wait
from time import perf_counter

from langgraph.config import get_stream_writer

from app.v2.relevance import english_terms, fallback_query

SOURCE_ORDER = ["openalex", "crossref", "arxiv", "pubmed"]
SOURCE_LABELS = {"openalex": "OpenAlex", "crossref": "Crossref", "arxiv": "arXiv", "pubmed": "PubMed"}
EXECUTOR = ThreadPoolExecutor(max_workers=8, thread_name_prefix="paperden-search")
SOURCE_WAIT_SECONDS = 11.0


def _safe_error(exc: Exception) -> str:
    name = type(exc).__name__
    text = str(exc)
    if "timeout" in text.lower() or "Timeout" in name:
        return "timeout"
    for code in ("http_429", "http_403", "http_404", "http_500", "http_502", "http_503", "http_504"):
        if code in text:
            return code
    if "invalid_json" in text or "invalid_xml" in text:
        return text
    return "connection_error"


def search_sources(state: dict, *, sources: dict) -> dict:
    if state.get("mode") != "search":
        return {}
    writer = get_stream_writer()
    spec = state.get("spec") or {}
    attempt = int(state.get("attempt") or 0)
    if attempt == 0:
        query = spec.get("search_query") or state.get("raw_query", "")
        keywords = english_terms(spec, limit=5)
    else:
        query = fallback_query(spec) or spec.get("search_query") or state.get("raw_query", "")
        keywords = english_terms(spec, limit=3)
    since, until = spec.get("since"), spec.get("until")
    limit = 14 if attempt == 0 else 10
    prior_candidates = list(state.get("candidates") or [])
    prior_errors = dict(state.get("source_errors") or {})
    prior_counts = dict(state.get("raw_counts") or {})
    prior_queries = list(state.get("attempt_queries") or [])
    trace_calls: list[dict] = []
    futures: dict[str, object] = {}
    started_at: dict[str, float] = {}
    events: list[dict] = []
    search_id = state.get("search_id", "search")

    for source in SOURCE_ORDER:
        function = sources.get(source)
        if function is None:
            continue
        call_id = f"{search_id}-{attempt}-{source}"
        event = {
            "type": "tool_call", "node": "researcher", "tool": source, "id": call_id, "attempt": attempt + 1,
            "params": {"query": query, "since": since, "until": until}, "status": "running",
        }
        writer({**event, "type": "tool_call"})
        events.append(event)
        started_at[source] = perf_counter()
        kwargs = {"limit": limit, "since": since, "until": until}
        if source in {"arxiv", "pubmed"}:
            kwargs["keywords"] = keywords
        futures[source] = EXECUTOR.submit(function, query, **kwargs)

    done, pending = wait(list(futures.values()), timeout=SOURCE_WAIT_SECONDS)
    done_ids = {id(f) for f in done}
    collected: list[dict] = []
    counts: dict[str, int] = {}
    errors: dict[str, str] = {}
    for source in SOURCE_ORDER:
        future = futures.get(source)
        if future is None:
            continue
        call_id = f"{search_id}-{attempt}-{source}"
        elapsed = round((perf_counter() - started_at[source]) * 1000, 1)
        if id(future) not in done_ids:
            errors[source] = "timeout"
            event = {
                "type": "tool_call", "node": "researcher", "tool": source, "id": call_id, "attempt": attempt + 1,
                "params": {"query": query, "since": since, "until": until}, "status": "failed",
                "hits": 0, "duration_ms": elapsed, "error": "timeout", "origins": [],
            }
            trace_calls.append({k: v for k, v in event.items() if k not in {"type", "node"}})
            writer(event)
            continue
        try:
            rows = future.result() or []
        except Exception as exc:  # source failures stay isolated
            code = _safe_error(exc)
            errors[source] = code
            event = {
                "type": "tool_call", "node": "researcher", "tool": source, "id": call_id, "attempt": attempt + 1,
                "params": {"query": query, "since": since, "until": until}, "status": "failed",
                "hits": 0, "duration_ms": elapsed, "error": code, "origins": [],
            }
            trace_calls.append({k: v for k, v in event.items() if k not in {"type", "node"}})
            writer(event)
            continue
        rows = [r for r in rows if isinstance(r, dict)]
        counts[source] = len(rows)
        collected.extend(rows)
        event = {
            "type": "tool_call", "node": "researcher", "tool": source, "id": call_id, "attempt": attempt + 1,
            "params": {"query": query, "since": since, "until": until}, "status": "completed",
            "hits": len(rows), "duration_ms": elapsed, "origins": [source] if rows else [],
        }
        trace_calls.append({k: v for k, v in event.items() if k not in {"type", "node"}})
        writer(event)

    attempted = {source: query for source in futures}
    merged = prior_candidates + collected
    all_failed = (not collected) and (not prior_candidates) and bool(errors) and len(errors) == len(futures)
    warnings = []
    for source in errors:
        code = f"source_unavailable:{source}"
        if code not in (state.get("warnings") or []):
            warnings.append(code)
    return {
        "candidates": merged,
        "attempt": attempt + 1,
        "raw_counts": {**prior_counts, **(counts if attempt == 0 else {k: prior_counts.get(k, 0) + v for k, v in counts.items()})},
        "source_errors": {**prior_errors, **errors},
        "attempt_queries": [*prior_queries, attempted],
        "all_sources_failed": all_failed,
        "last_query": query,
        "warnings": warnings,
        "_trace_calls": trace_calls,
    }
