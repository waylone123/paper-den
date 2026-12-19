"""Planner: decide clarify/search/invalid and build the query specification."""
from __future__ import annotations

from app.v2.clarity import plan_query


def plan_search(state: dict, *, now_year: int = 2026) -> dict:
    request = state.get("request") or {}
    planned = plan_query(
        state.get("raw_query", ""),
        language=state.get("language") if state.get("language") in {"en", "zh"} else None,
        choice=request.get("choice") if isinstance(request.get("choice"), dict) else None,
        skip=bool(request.get("skip_clarification")),
        since=request.get("since") if isinstance(request.get("since"), int) else None,
        until=request.get("until") if isinstance(request.get("until"), int) else None,
        now_year=now_year,
    )
    mode = planned.get("mode")
    base = {
        "language": planned.get("language") or "en",
        "plan": planned,
        "mode": mode,
    }
    if mode == "search":
        sort = request.get("sort") if request.get("sort") in {"relevance", "newest", "cited"} else "relevance"
        return {
            **base,
            "spec": planned,
            "resolved_query": planned.get("resolved_query") or planned.get("original_query") or state.get("raw_query", ""),
            "sort": sort,
            "attempt": 0,
            "candidates": [],
            "raw_counts": {},
            "source_errors": {},
            "attempt_queries": [],
            "warnings": [],
            "since": planned.get("since"),
            "until": planned.get("until"),
            "peer_reviewed_only": bool(request.get("peer_reviewed_only")),
        }
    return base
