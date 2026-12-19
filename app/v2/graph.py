"""LangGraph v2: plan → clarify or research → evaluate (bounded retry) → respond/error."""
from __future__ import annotations

from functools import partial
from time import perf_counter
from typing import Annotated, Any, TypedDict

from langchain_core.messages import AnyMessage
from langgraph.config import get_stream_writer
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages

from app.v2.nodes.error_handler import handle_failure
from app.v2.nodes.evaluator import evaluate_results
from app.v2.nodes.planner import plan_search
from app.v2.nodes.researcher import search_sources
from app.v2.nodes.responder import build_response
from app.v2.relevance import fallback_query

GRAPH_NAME = "Paper Den Search v2"
GRAPH_RECURSION_LIMIT = 14


class SearchState(TypedDict, total=False):
    search_id: str
    raw_query: str
    language: str
    request: dict[str, Any]
    messages: Annotated[list[AnyMessage], add_messages]
    trace: list[dict[str, Any]]
    mode: str
    plan: dict[str, Any]
    spec: dict[str, Any]
    sort: str
    resolved_query: str
    since: int | None
    until: int | None
    peer_reviewed_only: bool
    attempt: int
    candidates: list[dict[str, Any]]
    raw_counts: dict[str, int]
    source_errors: dict[str, str]
    attempt_queries: list[dict[str, str]]
    warnings: list[str]
    all_sources_failed: bool
    last_query: str
    results: list[dict[str, Any]]
    stats: dict[str, Any]
    response: dict[str, Any]
    error: dict[str, str] | None


def after_planner(state: SearchState) -> str:
    mode = state.get("mode")
    if mode == "clarify":
        return "respond"
    if mode == "invalid":
        return "error"
    return "research"


def after_researcher(state: SearchState) -> str:
    if state.get("all_sources_failed"):
        return "retry" if int(state.get("attempt") or 0) < 2 else "failed"
    return "evaluate"


def _can_refine(state: SearchState) -> bool:
    spec = state.get("spec") or {}
    fb = fallback_query(spec) if spec else ""
    primary = (spec.get("search_query") or "").strip().casefold()
    return bool(fb and fb.strip().casefold() != primary)


def after_evaluator(state: SearchState) -> str:
    if state.get("results"):
        return "respond"
    stats = state.get("stats") or {}
    if int(stats.get("before_filters") or 0) > 0:
        # Papers existed; filters removed them. Retrying a different query would not help.
        return "respond"
    if int(state.get("attempt") or 0) < 2 and _can_refine(state):
        return "retry"
    return "respond"


def instrument(name: str, node):
    def run(state: SearchState) -> dict:
        writer = get_stream_writer()
        first: dict[str, Any] = {"node": name, "status": "running"}
        if name == "researcher":
            first["attempt"] = int(state.get("attempt") or 0) + 1
        writer({"type": "node_start", **first})
        started = perf_counter()
        update = node(state) or {}
        calls = update.pop("_trace_calls", []) if isinstance(update, dict) else []
        failed = bool(update.get("error")) if isinstance(update, dict) else False
        entry: dict[str, Any] = {
            "node": name, "status": "failed" if failed else "completed",
            "duration_ms": round((perf_counter() - started) * 1000, 1),
        }
        if name == "planner":
            planned = update.get("plan") or {}
            entry.update({
                "language": update.get("language") or planned.get("language") or "en",
                "mode": update.get("mode") or "",
                "kind": planned.get("kind") or "",
                "resolved_query": update.get("resolved_query") or (update.get("spec") or {}).get("resolved_query") or "",
            })
        elif name == "researcher":
            entry.update({
                "attempt": first.get("attempt", 1), "tools": calls,
                "candidates": len(update.get("candidates") or []), "query": update.get("last_query") or "",
            })
        elif name == "evaluator":
            stats = update.get("stats") or {}
            entry.update({
                "kept": len(update.get("results") or []), "evaluated": stats.get("evaluated", 0),
                "rejected": stats.get("rejected", {}), "before_filters": stats.get("before_filters", 0),
            })
        elif name in {"responder", "error_handler"}:
            resp = update.get("response") or {}
            entry.update({"status": resp.get("status") or entry["status"], "result_count": resp.get("result_count", 0)})
            if resp.get("status") != "error" and failed:
                entry["status"] = "completed"
        trace = [*(state.get("trace") or []), entry]
        writer({"type": "node_end", **entry})
        update["trace"] = trace
        return update

    return run


def build_search_graph(*, sources: dict, offline_search=None, checkpointer=None, now_year: int = 2026):
    builder = StateGraph(SearchState)
    nodes = {
        "planner": partial(plan_search, now_year=now_year),
        "researcher": partial(search_sources, sources=sources),
        "evaluator": evaluate_results,
        "responder": build_response,
        "error_handler": partial(handle_failure, offline_search=offline_search),
    }
    for name, function in nodes.items():
        builder.add_node(name, instrument(name, function))
    builder.add_edge(START, "planner")
    builder.add_conditional_edges("planner", after_planner, {
        "respond": "responder", "error": "error_handler", "research": "researcher",
    })
    builder.add_conditional_edges("researcher", after_researcher, {
        "evaluate": "evaluator", "retry": "researcher", "failed": "error_handler",
    })
    builder.add_conditional_edges("evaluator", after_evaluator, {
        "respond": "responder", "retry": "researcher",
    })
    builder.add_edge("responder", END)
    builder.add_edge("error_handler", END)
    return builder.compile(checkpointer=checkpointer, name=GRAPH_NAME)
