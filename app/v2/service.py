"""V2Service: orchestration around the LangGraph search workflow and v2 persistence."""
from __future__ import annotations

import threading
import uuid
from functools import partial
from pathlib import Path
from typing import Any, Callable

from langchain_core.messages import HumanMessage
from langgraph.checkpoint.sqlite import SqliteSaver

from app.config import Settings
from app.llm import LanguageModel
from app.v2.explain import build_quick_read, terms_for_query
from app.v2.fulltext import evidence_for_paper, fetch_open_access_text, sections_from_plain_text
from app.v2.graph import GRAPH_RECURSION_LIMIT, build_search_graph
from app.v2.sources import SOURCE_FUNCTIONS, search_offline
from app.v2.store import V2Store


class V2Service:
    def __init__(self, settings: Settings, store: V2Store | None = None):
        self.settings = settings
        self.store = store or V2Store(settings.state_db)
        self.model = LanguageModel(settings)
        self.saver = SqliteSaver(self.store.connection)
        offline = partial(search_offline, mock_file=settings.mock_file, docs_dir=settings.docs_dir)
        self.graph = build_search_graph(sources=SOURCE_FUNCTIONS, offline_search=offline, checkpointer=self.saver)
        self._graph_lock = threading.Lock()

    def close(self) -> None:
        self.store.close()

    # ----------------------------- search -----------------------------
    def _config(self, search_id: str) -> dict:
        return {"configurable": {"thread_id": "v2-" + search_id}, "recursion_limit": GRAPH_RECURSION_LIMIT}

    def _error_payload(self, search_id: str, language: str, raw_query: str, query_text: str = "") -> dict:
        message = (
            "检索过程遇到意外问题，请稍后重试；你的问题没有被清空。"
            if language == "zh" else
            "Something went wrong during the search. Please try again; your question is kept."
        )
        return {
            "status": "error", "search_id": search_id, "language": language, "original_query": raw_query,
            "message": message, "results": [], "result_count": 0, "warnings": [], "terms_seed": [],
            "error": {"code": "internal_error", "message": message}, "trace": [],
        }

    def run_search(self, payload: dict, emit: Callable[[dict], None] | None = None) -> dict:
        search_id = uuid.uuid4().hex
        raw_query = str(payload.get("query") or "").strip()
        language = payload.get("language") if payload.get("language") in {"en", "zh"} else ""
        request = {
            "skip_clarification": bool(payload.get("skip_clarification")),
            "choice": payload.get("choice") if isinstance(payload.get("choice"), dict) else None,
            "sort": payload.get("sort") if payload.get("sort") in {"relevance", "newest", "cited"} else "relevance",
            "since": payload.get("since") if isinstance(payload.get("since"), int) else None,
            "until": payload.get("until") if isinstance(payload.get("until"), int) else None,
            "peer_reviewed_only": bool(payload.get("peer_reviewed_only")),
        }
        initial = {
            "search_id": search_id, "raw_query": raw_query, "language": language, "request": request,
            "trace": [], "messages": [HumanMessage(content=raw_query or "(empty)")],
        }
        config = self._config(search_id)
        try:
            with self._graph_lock:
                for event in self.graph.stream(initial, config, stream_mode="custom", durability="exit"):
                    if emit and isinstance(event, dict):
                        emit({**event, "search_id": search_id})
                state = self.graph.get_state(config).values
            response = state.get("response") or self._error_payload(search_id, language or "en", raw_query)
            response["search_id"] = search_id
            response["trace"] = state.get("trace") or []
            response["source_counts"] = state.get("raw_counts") or {}
            response["language"] = response.get("language") or language or "en"
            response.pop("internal_options", None)
            results = response.get("results") or []
            if results:
                self.store.upsert_papers(results)
            spec = state.get("spec") or {}
            self.store.save_search(
                search_id, query=raw_query, language=response.get("language") or "en",
                resolved_query=response.get("resolved_query") or spec.get("resolved_query") or raw_query,
                status=response.get("status") or "error", sort=request["sort"],
                filters={"since": request["since"], "until": request["until"], "peer_reviewed_only": request["peer_reviewed_only"]},
                response=response,
            )
        except Exception:
            response = self._error_payload(search_id, language or "en", raw_query)
            if emit:
                try:
                    self.store.save_search(search_id, query=raw_query, language=language or "en", resolved_query=raw_query,
                                           status="error", sort=request["sort"], filters=request, response=response)
                except Exception:
                    pass
        if emit:
            emit({"type": "done", **response})
        return response

    def graph_mermaid(self) -> str:
        return self.graph.get_graph().draw_mermaid()

    # ----------------------------- paper detail -----------------------------
    def _public_paper(self, paper: dict) -> dict:
        return {k: v for k, v in paper.items() if k not in {"fulltext_text"}}

    def paper_detail(self, paper_id: str) -> dict | None:
        paper = self.store.get_paper(paper_id)
        if not paper:
            return None
        fulltext_text = self.store.get_fulltext(paper_id)
        sections = sections_from_plain_text(fulltext_text) if fulltext_text else None
        evidence = evidence_for_paper(paper, fulltext_text=fulltext_text, fulltext_sections=sections)
        detail = {
            "paper": self._public_paper(paper),
            "evidence": evidence,
            "fulltext": {
                "status": paper.get("fulltext_status") or ("ok" if fulltext_text else ""),
                "error": paper.get("fulltext_error") or "",
                "url": paper.get("fulltext_url") or paper.get("pdf_url") or "",
                "has_fulltext": bool(fulltext_text),
                "chars": len(fulltext_text),
            },
            "saved": self.store.is_saved(paper_id),
        }
        entry = self.store.library_entry(paper_id)
        if entry:
            detail["library"] = {"note": entry["note"], "tags": entry["tags"], "collection_id": entry["collection_id"], "saved_at": entry["saved_at"]}
        return detail

    def fetch_paper_fulltext(self, paper_id: str) -> dict | None:
        paper = self.store.get_paper(paper_id)
        if not paper:
            return None
        existing = self.store.get_fulltext(paper_id)
        if existing:
            return self.paper_detail(paper_id)
        result = fetch_open_access_text(paper, trusted_only=True) if self.settings.public_mode else fetch_open_access_text(paper)
        status = result.get("status") or "error"
        error = result.get("error") or ""
        url = result.get("url") or ""
        self.store.save_fulltext(paper_id, result.get("text") if status == "ok" else "", status, error, url)
        return self.paper_detail(paper_id)

    def quick_read(self, paper_id: str, language: str) -> dict | None:
        paper = self.store.get_paper(paper_id)
        if not paper:
            return None
        fulltext_text = self.store.get_fulltext(paper_id)
        language = "zh" if language == "zh" else "en"
        return build_quick_read(paper, target_lang=language, store=self.store, model=self.model, fulltext_text=fulltext_text)

    def terms(self, query: str, language: str | None = None) -> list[dict]:
        query = str(query or "").strip()
        if not query:
            return []
        language = language if language in {"en", "zh"} else None
        return terms_for_query(query, language=language, store=self.store)

    def health(self) -> dict:
        return {
            "status": "ok", "version": "2.0", "mode": self.settings.mode,
            "llm": {"configured": self.settings.mode == "llm"},
            "translation": "mymemory+model-fallback" if self.model.enabled else "mymemory",
            "sources": list(SOURCE_FUNCTIONS),
            "storage": "sqlite",
            "filters": {"sorts": ["relevance", "newest", "cited"], "types": "all", "peer_reviewed_only": True},
        }
