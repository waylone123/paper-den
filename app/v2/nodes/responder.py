"""Responder: build localized search/clarification payloads."""
from __future__ import annotations

from app.v2.clarity import extract_display_terms
from app.v2.relevance import fallback_query

SOURCE_NAMES_EN = {"openalex": "OpenAlex", "crossref": "Crossref", "arxiv": "arXiv", "pubmed": "PubMed"}
SOURCE_NAMES_ZH = {"openalex": "OpenAlex", "crossref": "Crossref", "arxiv": "arXiv", "pubmed": "PubMed"}
TYPE_NAMES_ZH = {
    "journal-article": "期刊论文", "review": "综述", "conference": "会议论文", "preprint": "预印本",
    "thesis": "学位论文", "book-chapter": "书籍章节", "book": "图书", "report": "报告",
    "web-summary": "离线网页摘要", "note": "离线笔记", "other": "其他",
}


def _source_warnings(codes: list[str], language: str) -> list[str]:
    out: list[str] = []
    for code in codes or []:
        if not isinstance(code, str) or not code.startswith("source_unavailable:"):
            continue
        src = code.split(":", 1)[1]
        if language == "zh":
            label = SOURCE_NAMES_ZH.get(src, src)
            text = f"{label} 暂时无法访问，结果来自其余可用来源。"
        else:
            label = SOURCE_NAMES_EN.get(src, src)
            text = f"{label} could not be reached; these results come from the other available sources."
        if text not in out:
            out.append(text)
    return out


def _base(state: dict) -> dict:
    spec = state.get("spec") or {}
    return {
        "search_id": state.get("search_id"),
        "language": state.get("language") or "en",
        "original_query": state.get("raw_query", ""),
        "resolved_query": state.get("resolved_query") or spec.get("resolved_query") or "",
        "search_query": spec.get("search_query") or "",
        "clarified": bool(spec.get("clarified")),
        "broad": bool(spec.get("broad")),
        "choice_id": spec.get("choice_id"),
        "choice_label": spec.get("choice_label") or "",
        "sort": state.get("sort") or "relevance",
        "since": state.get("since"),
        "until": state.get("until"),
        "peer_reviewed_only": bool(state.get("peer_reviewed_only")),
    }


def build_response(state: dict) -> dict:
    mode = state.get("mode")
    if mode == "clarify":
        plan = state.get("plan") or {}
        lang = plan.get("language") or state.get("language") or "en"
        return {
            "response": {
                "status": "clarify", "search_id": state.get("search_id"), "language": lang,
                "original_query": plan.get("original_query") or state.get("raw_query", ""),
                "question": plan.get("question") or state.get("raw_query", ""),
                "message": plan.get("message") or "", "options": plan.get("options") or [],
                "skip_label": plan.get("skip_label") or "", "custom_label": plan.get("custom_label") or "",
                "since": plan.get("since"), "until": plan.get("until"),
                "results": [], "result_count": 0, "warnings": [], "error": None,
            }
        }
    if mode != "search":
        return {}
    spec = state.get("spec") or {}
    language = state.get("language") or "en"
    results = state.get("results") or []
    stats = state.get("stats") or {}
    base = _base(state)
    warnings = _source_warnings(state.get("warnings") or [], language)
    terms_seed = extract_display_terms(spec, limit=4)
    before_filters = int(stats.get("before_filters") or 0)
    filters = stats.get("filters") or {}
    has_filters = bool(filters.get("since") or filters.get("until") or filters.get("peer_reviewed_only"))
    n = len(results)
    if n:
        if language == "zh":
            message = f"为“{state.get('raw_query', '')}”找到 {n} 篇相关论文。"
            if spec.get("clarified") and spec.get("choice_label"):
                message += f"已按方向「{spec['choice_label']}」检索。"
            if spec.get("broad"):
                message += "这次使用的是较宽泛的方向，结果可能包含宽泛匹配，可继续点击澄清问题收窄。"
            if stats.get("sort") == "newest":
                message += "当前按最新年份排序。"
            elif stats.get("sort") == "cited":
                message += "当前按被引次数排序。"
        else:
            message = f"Found {n} relevant paper{'s' if n != 1 else ''} for “{state.get('raw_query', '')}”."
            if spec.get("clarified") and spec.get("choice_label"):
                message += f" Searched using the direction “{spec['choice_label']}”."
            if spec.get("broad"):
                message += " This uses a broad default direction, so some results may be loose matches; refine the question to narrow them."
            if stats.get("sort") == "newest":
                message += " Sorted by newest first."
            elif stats.get("sort") == "cited":
                message += " Sorted by most cited."
        status = "ok"
        filtered_out = 0
    else:
        filtered_out = before_filters if before_filters > 0 else 0
        if language == "zh":
            if filtered_out:
                message = f"有 {filtered_out} 篇相关论文，但被当前的年份或“仅同行评审”筛选排除了。可以放宽筛选后再试。"
            else:
                message = "没有找到直接研究这个问题的论文。可以换一个更具体的问法，或选择一个研究方向再试。"
                if spec.get("broad") and spec.get("clarified"):
                    message = "按这个较宽的方向也没有找到相关度足够的论文。可以尝试写得更具体，例如补充研究对象、结果或比较条件。"
        else:
            if filtered_out:
                message = f"{filtered_out} relevant paper{'s were' if filtered_out != 1 else ' was'} found but excluded by the current year or peer-review filters. Try relaxing the filters."
            else:
                message = "No paper directly addresses this question yet. Try a more specific question, or pick a research direction to search."
                if spec.get("broad") and spec.get("clarified"):
                    message = "Even with this broader direction, no paper passed the relevance threshold. Try naming the population, outcome, or comparison you care about."
        status = "no_results"
    fallback = fallback_query(spec)
    can_refine = bool(fallback and fallback.strip().casefold() != (spec.get("search_query") or "").strip().casefold())
    response = {
        **base,
        "status": status,
        "message": message,
        "results": results,
        "result_count": n,
        "total_candidates": len(state.get("candidates") or []),
        "filtered_out": filtered_out,
        "stats": stats,
        "terms_seed": terms_seed,
        "warnings": warnings,
        "error": None,
        "offline_fallback": False,
        "can_retry_broader": bool(status == "no_results" and filtered_out == 0 and stats.get("before_filters", 0) == 0 and can_refine and int(state.get("attempt") or 0) < 2),
    }
    return {"response": response}
