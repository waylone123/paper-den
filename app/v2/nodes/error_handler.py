"""Error handler: invalid input and total source failure, with an explicit offline fallback."""
from __future__ import annotations

from app.v2.clarity import extract_display_terms
from app.v2.relevance import evaluate_papers


def _error_response(state: dict, code: str, message: str, **extra) -> dict:
    spec = state.get("spec") or {}
    language = state.get("language") or (state.get("plan") or {}).get("language") or "en"
    response = {
        "status": "error", "search_id": state.get("search_id"), "language": language,
        "original_query": state.get("raw_query", ""), "resolved_query": state.get("resolved_query") or spec.get("resolved_query") or "",
        "message": message, "results": [], "result_count": 0, "warnings": [], "terms_seed": [],
        "error": {"code": code, "message": message}, "offline_fallback": False,
        "sort": state.get("sort") or "relevance", "since": state.get("since"), "until": state.get("until"),
        "peer_reviewed_only": bool(state.get("peer_reviewed_only")),
    }
    response.update(extra)
    return response


def handle_failure(state: dict, *, offline_search=None) -> dict:
    mode = state.get("mode")
    language = state.get("language") or (state.get("plan") or {}).get("language") or "en"
    if mode == "invalid":
        plan = state.get("plan") or {}
        message = plan.get("message") or ("Enter a topic or question." if language == "en" else "请输入一个要找论文的主题或问题。")
        code = plan.get("code") or "invalid_query"
        return {"response": _error_response(state, code, message), "error": {"code": code, "message": message}}
    if mode != "search":
        return {}
    # Every online source failed and nothing was collected: try the bundled corpus.
    spec = state.get("spec") or {}
    offline_note_zh = "在线学术库暂时无法连接，以下是离线样例，并非实时检索结果。"
    offline_note_en = "The online scholarly sources could not be reached. These are bundled offline samples, not live search results."
    if offline_search is not None:
        query = spec.get("search_query") or spec.get("resolved_query") or state.get("raw_query", "")
        try:
            offline_candidates = offline_search(query, limit=10) or []
        except Exception:
            offline_candidates = []
        if offline_candidates:
            kept, stats = evaluate_papers([*offline_candidates], spec, state.get("sort") or "relevance")
            if state.get("peer_reviewed_only"):
                kept = []
            if state.get("since") is not None:
                kept = [p for p in kept if isinstance(p.get("year"), int) and p["year"] >= state["since"]]
            if state.get("until") is not None:
                kept = [p for p in kept if isinstance(p.get("year"), int) and p["year"] <= state["until"]]
            if kept:
                message = offline_note_zh if language == "zh" else offline_note_en
                response = {
                    "status": "ok", "search_id": state.get("search_id"), "language": language,
                    "original_query": state.get("raw_query", ""), "resolved_query": spec.get("resolved_query") or "",
                    "search_query": spec.get("search_query") or "", "clarified": bool(spec.get("clarified")),
                    "broad": bool(spec.get("broad")), "choice_id": spec.get("choice_id"), "choice_label": spec.get("choice_label") or "",
                    "sort": state.get("sort") or "relevance", "since": state.get("since"), "until": state.get("until"),
                    "peer_reviewed_only": bool(state.get("peer_reviewed_only")), "message": message, "results": kept[:30],
                    "result_count": len(kept[:30]), "total_candidates": len(offline_candidates), "filtered_out": 0,
                    "stats": stats, "terms_seed": extract_display_terms(spec, limit=4), "warnings": [message],
                    "error": None, "offline_fallback": True, "can_retry_broader": False,
                }
                return {"response": response}
    if language == "zh":
        message = "公开学术库暂时无法连接。请检查网络后重试；你的问题已经保留，可以在输入框里直接再次提交。"
    else:
        message = "The public scholarly sources could not be reached. Check your connection and try again; your question is kept in the search box."
    return {"response": _error_response(state, "sources_unavailable", message), "error": {"code": "sources_unavailable", "message": message}}
