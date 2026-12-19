"""Evaluator: relevance gate, filters, and human-readable rejection statistics."""
from __future__ import annotations

from app.v2.relevance import evaluate_papers


def evaluate_results(state: dict) -> dict:
    if state.get("mode") != "search":
        return {}
    spec = state.get("spec") or {}
    candidates = state.get("candidates") or []
    sort = state.get("sort") or "relevance"
    kept, stats = evaluate_papers(candidates, spec, sort)
    before_filters = len(kept)
    since, until = spec.get("since"), spec.get("until")
    if since is not None:
        kept = [p for p in kept if isinstance(p.get("year"), int) and p["year"] >= since]
    if until is not None:
        kept = [p for p in kept if isinstance(p.get("year"), int) and p["year"] <= until]
    if state.get("peer_reviewed_only"):
        kept = [p for p in kept if p.get("peer_reviewed") is True]
    stats["before_filters"] = before_filters
    stats["after_filters"] = len(kept)
    stats["filters"] = {"since": since, "until": until, "peer_reviewed_only": bool(state.get("peer_reviewed_only"))}
    stats["sort"] = sort
    return {"results": kept[:30], "stats": stats}
