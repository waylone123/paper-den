"""SQLite persistence for Paper Den v2 (v2_* tables only; old data is never read)."""
from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.v2.models import clean_text, make_paper


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _json(value: Any, default: Any = None) -> Any:
    try:
        return json.loads(value) if isinstance(value, str) else default
    except (TypeError, ValueError):
        return default


class V2Store:
    def __init__(self, db_path: Path, connection: sqlite3.Connection | None = None):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.connection = connection or sqlite3.connect(self.db_path, check_same_thread=False, timeout=20)
        self.connection.row_factory = sqlite3.Row
        self.init_schema()

    def close(self) -> None:
        try:
            self.connection.close()
        except sqlite3.Error:
            pass

    def init_schema(self) -> None:
        with self.connection:
            self.connection.executescript("""
                CREATE TABLE IF NOT EXISTS v2_papers (
                    id TEXT PRIMARY KEY,
                    data TEXT NOT NULL,
                    fulltext_text TEXT NOT NULL DEFAULT '',
                    fulltext_status TEXT NOT NULL DEFAULT '',
                    fulltext_error TEXT NOT NULL DEFAULT '',
                    fulltext_url TEXT NOT NULL DEFAULT '',
                    fulltext_fetched_at TEXT NOT NULL DEFAULT '',
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS v2_collections (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS v2_library (
                    paper_id TEXT PRIMARY KEY,
                    note TEXT NOT NULL DEFAULT '',
                    tags TEXT NOT NULL DEFAULT '[]',
                    collection_id TEXT,
                    saved_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS v2_comparisons (
                    id TEXT PRIMARY KEY,
                    paper_a TEXT NOT NULL,
                    paper_b TEXT NOT NULL,
                    dimension TEXT NOT NULL DEFAULT 'object',
                    note TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS v2_searches (
                    id TEXT PRIMARY KEY,
                    query TEXT NOT NULL,
                    language TEXT NOT NULL DEFAULT 'en',
                    resolved_query TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'ok',
                    sort TEXT NOT NULL DEFAULT 'relevance',
                    filters TEXT NOT NULL DEFAULT '{}',
                    response TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS v2_translations (
                    cache_key TEXT PRIMARY KEY,
                    translated TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS v2_terms (
                    cache_key TEXT PRIMARY KEY,
                    payload TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
            """)

    # ----------------------------- papers -----------------------------
    def upsert_paper(self, paper: dict) -> None:
        now = now_iso()
        data = json.dumps(paper, ensure_ascii=False)
        with self.connection:
            self.connection.execute("""
                INSERT INTO v2_papers (id, data, updated_at) VALUES (?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            """, (paper["id"], data, now))

    def upsert_papers(self, papers: list[dict]) -> None:
        for paper in papers:
            self.upsert_paper(paper)

    def _paper_row(self, row: sqlite3.Row | None) -> dict | None:
        if row is None:
            return None
        data = _json(row["data"], {}) or {}
        data = dict(data)
        data["fulltext_status"] = row["fulltext_status"] or ""
        data["fulltext_error"] = row["fulltext_error"] or ""
        data["fulltext_url"] = row["fulltext_url"] or data.get("fulltext_url") or ""
        data["has_fulltext"] = bool(row["fulltext_text"])
        data["fulltext_chars"] = len(row["fulltext_text"] or "")
        return data

    def get_paper(self, paper_id: str) -> dict | None:
        row = self.connection.execute("SELECT * FROM v2_papers WHERE id = ?", (paper_id,)).fetchone()
        return self._paper_row(row)

    def get_fulltext(self, paper_id: str) -> str:
        row = self.connection.execute("SELECT fulltext_text FROM v2_papers WHERE id = ?", (paper_id,)).fetchone()
        return (row["fulltext_text"] or "") if row else ""

    def save_fulltext(self, paper_id: str, text: str, status: str, error: str = "", url: str = "") -> None:
        now = now_iso()
        with self.connection:
            self.connection.execute("""
                UPDATE v2_papers SET fulltext_text = ?, fulltext_status = ?, fulltext_error = ?,
                    fulltext_url = COALESCE(NULLIF(?, ''), fulltext_url), fulltext_fetched_at = ?, updated_at = ?
                WHERE id = ?
            """, (text, status, error, url, now, now, paper_id))

    # ----------------------------- library -----------------------------
    def library_count(self) -> int:
        return int(self.connection.execute("SELECT COUNT(*) FROM v2_library").fetchone()[0])

    def library_add(self, paper_id: str, *, note: str | None = None, tags: list[str] | None = None,
                    collection_id: str | None = None) -> dict | None:
        if not self.get_paper(paper_id):
            return None
        now = now_iso()
        existing = self.connection.execute("SELECT * FROM v2_library WHERE paper_id = ?", (paper_id,)).fetchone()
        if existing is None:
            self.connection.execute(
                "INSERT INTO v2_library (paper_id, note, tags, collection_id, saved_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                (paper_id, clean_text(note or "", 4000), json.dumps(tags or [], ensure_ascii=False), collection_id, now, now),
            )
        else:
            self._library_update_raw(paper_id, note=note, tags=tags, collection_id=collection_id, force_collection=(collection_id is not None))
        self.connection.commit()
        return self.library_entry(paper_id)

    def _library_update_raw(self, paper_id: str, *, note: str | None = None, tags: list[str] | None = None,
                            collection_id: str | None = None, force_collection: bool = False) -> None:
        row = self.connection.execute("SELECT * FROM v2_library WHERE paper_id = ?", (paper_id,)).fetchone()
        if row is None:
            return
        new_note = row["note"] if note is None else clean_text(note, 4000)
        new_tags = row["tags"] if tags is None else json.dumps([clean_text(t, 40) for t in tags if clean_text(t, 40)][:16], ensure_ascii=False)
        new_collection = row["collection_id"]
        if collection_id is not None:
            if collection_id and not self.connection.execute("SELECT 1 FROM v2_collections WHERE id = ?", (collection_id,)).fetchone():
                raise ValueError("unknown_collection")
            new_collection = collection_id or None
        self.connection.execute(
            "UPDATE v2_library SET note = ?, tags = ?, collection_id = ?, updated_at = ? WHERE paper_id = ?",
            (new_note, new_tags, new_collection, now_iso(), paper_id),
        )

    def library_update(self, paper_id: str, *, note: str | None = None, tags: list[str] | None = None,
                       collection_id: str | None = None) -> dict | None:
        row = self.connection.execute("SELECT 1 FROM v2_library WHERE paper_id = ?", (paper_id,)).fetchone()
        if row is None:
            return None
        with self.connection:
            self._library_update_raw(paper_id, note=note, tags=tags, collection_id=collection_id)
        return self.library_entry(paper_id)

    def library_remove(self, paper_id: str) -> bool:
        with self.connection:
            cur = self.connection.execute("DELETE FROM v2_library WHERE paper_id = ?", (paper_id,))
        return cur.rowcount > 0

    def is_saved(self, paper_id: str) -> bool:
        return bool(self.connection.execute("SELECT 1 FROM v2_library WHERE paper_id = ?", (paper_id,)).fetchone())

    def library_entry(self, paper_id: str) -> dict | None:
        row = self.connection.execute("""
            SELECT l.*, p.data AS paper_data FROM v2_library l JOIN v2_papers p ON p.id = l.paper_id WHERE l.paper_id = ?
        """, (paper_id,)).fetchone()
        if row is None:
            return None
        paper = _json(row["paper_data"], {}) or {}
        return {
            "paper": paper,
            "paper_id": paper_id,
            "note": row["note"] or "",
            "tags": _json(row["tags"], []) or [],
            "collection_id": row["collection_id"],
            "saved_at": row["saved_at"],
            "updated_at": row["updated_at"],
        }

    def library_list(self) -> dict:
        rows = self.connection.execute("""
            SELECT l.*, p.data AS paper_data FROM v2_library l JOIN v2_papers p ON p.id = l.paper_id
            ORDER BY l.saved_at DESC
        """).fetchall()
        papers = []
        for row in rows:
            paper = _json(row["paper_data"], {}) or {}
            papers.append({
                "paper": paper, "paper_id": row["paper_id"], "note": row["note"] or "",
                "tags": _json(row["tags"], []) or [], "collection_id": row["collection_id"],
                "saved_at": row["saved_at"], "updated_at": row["updated_at"],
            })
        collections = [dict(r) for r in self.connection.execute("SELECT * FROM v2_collections ORDER BY created_at").fetchall()]
        counts: dict[str, int] = {}
        for row in self.connection.execute("SELECT collection_id, COUNT(*) AS n FROM v2_library WHERE collection_id IS NOT NULL GROUP BY collection_id"):
            counts[row["collection_id"]] = row["n"]
        for c in collections:
            c["count"] = counts.get(c["id"], 0)
        comparisons = self.comparisons_list()
        searches = self.list_searches(limit=20)
        return {"papers": papers, "collections": collections, "comparisons": comparisons, "searches": searches, "count": len(papers)}

    # ----------------------------- collections -----------------------------
    def collection_create(self, name: str) -> dict:
        name = clean_text(name, 80)
        if not name:
            raise ValueError("empty_name")
        existing = self.connection.execute("SELECT * FROM v2_collections WHERE lower(name) = lower(?)", (name,)).fetchone()
        if existing:
            return dict(existing)
        item = {"id": "c_" + uuid.uuid4().hex[:12], "name": name, "created_at": now_iso()}
        with self.connection:
            self.connection.execute("INSERT INTO v2_collections (id, name, created_at) VALUES (?, ?, ?)", (item["id"], item["name"], item["created_at"]))
        item["count"] = 0
        return item

    def collection_delete(self, collection_id: str) -> bool:
        with self.connection:
            self.connection.execute("UPDATE v2_library SET collection_id = NULL WHERE collection_id = ?", (collection_id,))
            cur = self.connection.execute("DELETE FROM v2_collections WHERE id = ?", (collection_id,))
        return cur.rowcount > 0

    def collection_rename(self, collection_id: str, name: str) -> dict | None:
        name = clean_text(name, 80)
        if not name:
            raise ValueError("empty_name")
        with self.connection:
            cur = self.connection.execute("UPDATE v2_collections SET name = ? WHERE id = ?", (name, collection_id))
        if not cur.rowcount:
            return None
        row = self.connection.execute("SELECT * FROM v2_collections WHERE id = ?", (collection_id,)).fetchone()
        return dict(row) if row else None

    # ----------------------------- comparisons -----------------------------
    def comparison_save(self, paper_a: str, paper_b: str, dimension: str = "object", note: str = "", comparison_id: str | None = None) -> dict:
        if paper_a == paper_b:
            raise ValueError("same_paper")
        for pid in (paper_a, paper_b):
            if not self.get_paper(pid):
                raise ValueError("unknown_paper")
        dimension = dimension if dimension in {"object", "methods", "results", "limitations"} else "object"
        now = now_iso()
        cid = comparison_id or f"cmp_{uuid.uuid4().hex[:12]}"
        existing = self.connection.execute("SELECT created_at FROM v2_comparisons WHERE id = ?", (cid,)).fetchone()
        created = existing["created_at"] if existing else now
        with self.connection:
            self.connection.execute("""
                INSERT INTO v2_comparisons (id, paper_a, paper_b, dimension, note, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET paper_a=excluded.paper_a, paper_b=excluded.paper_b, dimension=excluded.dimension,
                    note=excluded.note, updated_at=excluded.updated_at
            """, (cid, paper_a, paper_b, dimension, clean_text(note, 2000), created, now))
        row = self.connection.execute("SELECT * FROM v2_comparisons WHERE id = ?", (cid,)).fetchone()
        return dict(row)

    def comparisons_list(self) -> list[dict]:
        rows = self.connection.execute("SELECT * FROM v2_comparisons ORDER BY updated_at DESC").fetchall()
        out = []
        for row in rows:
            item = dict(row)
            a = self.get_paper(item["paper_a"])
            b = self.get_paper(item["paper_b"])
            item["paper_a_title"] = a.get("title") if a else ""
            item["paper_b_title"] = b.get("title") if b else ""
            item["paper_a_data"] = a
            item["paper_b_data"] = b
            out.append(item)
        return out

    def comparison_delete(self, comparison_id: str) -> bool:
        with self.connection:
            cur = self.connection.execute("DELETE FROM v2_comparisons WHERE id = ?", (comparison_id,))
        return cur.rowcount > 0

    # ----------------------------- searches -----------------------------
    def save_search(self, search_id: str, *, query: str, language: str, resolved_query: str, status: str,
                    sort: str, filters: dict, response: dict) -> None:
        with self.connection:
            self.connection.execute("""
                INSERT INTO v2_searches (id, query, language, resolved_query, status, sort, filters, response, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET response=excluded.response, status=excluded.status, created_at=excluded.created_at
            """, (search_id, clean_text(query, 500), language, clean_text(resolved_query, 500), status, sort,
                  json.dumps(filters, ensure_ascii=False), json.dumps(response, ensure_ascii=False), now_iso()))

    def list_searches(self, limit: int = 20) -> list[dict]:
        rows = self.connection.execute("SELECT * FROM v2_searches ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
        out = []
        for row in rows:
            response = _json(row["response"], {}) or {}
            out.append({
                "id": row["id"], "query": row["query"], "language": row["language"], "resolved_query": row["resolved_query"],
                "status": row["status"], "sort": row["sort"], "filters": _json(row["filters"], {}) or {},
                "created_at": row["created_at"], "result_count": len(response.get("results") or []),
            })
        return out

    def get_search(self, search_id: str) -> dict | None:
        row = self.connection.execute("SELECT * FROM v2_searches WHERE id = ?", (search_id,)).fetchone()
        if not row:
            return None
        response = _json(row["response"], {}) or {}
        response["search_id"] = row["id"]
        response["created_at"] = row["created_at"]
        response["from_history"] = True
        return response

    def clear_searches(self) -> int:
        with self.connection:
            cur = self.connection.execute("DELETE FROM v2_searches")
        return cur.rowcount

    # ----------------------------- caches -----------------------------
    def cache_get(self, table: str, key: str) -> Any:
        assert table in {"v2_translations", "v2_terms"}
        row = self.connection.execute(f"SELECT * FROM {table} WHERE cache_key = ?", (key,)).fetchone()
        if not row:
            return None
        return row["translated"] if table == "v2_translations" else _json(row["payload"], None)

    def cache_set(self, table: str, key: str, value: Any) -> None:
        assert table in {"v2_translations", "v2_terms"}
        payload = value if table == "v2_translations" else json.dumps(value, ensure_ascii=False)
        with self.connection:
            self.connection.execute(
                f"INSERT OR REPLACE INTO {table} (cache_key, {'translated' if table == 'v2_translations' else 'payload'}, created_at) VALUES (?, ?, ?)",
                (key, payload, now_iso()),
            )

    def cache_clear(self) -> None:
        with self.connection:
            self.connection.execute("DELETE FROM v2_translations")
            self.connection.execute("DELETE FROM v2_terms")

    # ----------------------------- export / import -----------------------------
    def export_library(self) -> dict:
        data = self.library_list()
        paper_ids = {p["paper_id"] for p in data["papers"]}
        for cmp in data["comparisons"]:
            paper_ids.add(cmp["paper_a"])
            paper_ids.add(cmp["paper_b"])
        papers = []
        for pid in sorted(paper_ids):
            paper = self.get_paper(pid)
            if paper:
                papers.append(paper)
        collections = [{"id": c["id"], "name": c["name"], "created_at": c["created_at"]} for c in data["collections"]]
        comparisons = [{k: v for k, v in c.items() if k not in {"paper_a_data", "paper_b_data", "paper_a_title", "paper_b_title"}} for c in data["comparisons"]]
        return {
            "schema_version": 2, "exported_at": now_iso(), "papers": papers, "collections": collections,
            "library": [{"paper_id": p["paper_id"], "note": p["note"], "tags": p["tags"], "collection_id": p["collection_id"], "saved_at": p["saved_at"]} for p in data["papers"]],
            "comparisons": comparisons,
        }

    def import_library(self, payload: Any) -> dict:
        if not isinstance(payload, dict) or payload.get("schema_version") != 2:
            raise ValueError("invalid_schema")
        papers_in = payload.get("papers")
        library_in = payload.get("library")
        collections_in = payload.get("collections", [])
        comparisons_in = payload.get("comparisons", [])
        if not isinstance(papers_in, list) or not isinstance(library_in, list) or len(papers_in) > 5000 or len(library_in) > 5000:
            raise ValueError("invalid_payload")
        if not isinstance(collections_in, list) or not isinstance(comparisons_in, list):
            raise ValueError("invalid_payload")
        imported = {"papers": 0, "saved": 0, "collections": 0, "comparisons": 0}
        valid_papers: dict[str, dict] = {}
        for raw in papers_in:
            if not isinstance(raw, dict) or not isinstance(raw.get("title"), str):
                continue
            paper = make_paper(**{k: v for k, v in raw.items() if k in {
                "id", "title", "abstract", "authors", "year", "venue", "doi", "url", "pdf_url", "fulltext_url",
                "fulltext_kind", "pmcid", "arxiv_id", "source", "source_id", "type", "peer_reviewed", "is_oa",
                "oa_status", "cited_by_count", "language", "why_matched", "relevance", "is_offline",
            }})
            valid_papers[paper["id"]] = paper
            self.upsert_paper(paper)
            imported["papers"] += 1
        now = now_iso()
        with self.connection:
            for raw in collections_in[:200]:
                if not isinstance(raw, dict):
                    continue
                cid = clean_text(str(raw.get("id") or ""), 80)
                name = clean_text(str(raw.get("name") or ""), 80)
                if not cid or not name:
                    continue
                self.connection.execute(
                    "INSERT INTO v2_collections (id, name, created_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name",
                    (cid, name, clean_text(str(raw.get("created_at") or now), 40)),
                )
                imported["collections"] += 1
            for raw in library_in:
                if not isinstance(raw, dict):
                    continue
                pid = clean_text(str(raw.get("paper_id") or ""), 80)
                if pid not in valid_papers and not self.get_paper(pid):
                    continue
                tags = raw.get("tags") if isinstance(raw.get("tags"), list) else []
                note = clean_text(str(raw.get("note") or ""), 4000)
                coll = raw.get("collection_id") if isinstance(raw.get("collection_id"), str) else None
                if coll and not self.connection.execute("SELECT 1 FROM v2_collections WHERE id = ?", (coll,)).fetchone():
                    coll = None
                self.connection.execute(
                    "INSERT INTO v2_library (paper_id, note, tags, collection_id, saved_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) "
                    "ON CONFLICT(paper_id) DO UPDATE SET note = excluded.note, tags = excluded.tags, collection_id = excluded.collection_id, updated_at = excluded.updated_at",
                    (pid, note, json.dumps([clean_text(str(t), 40) for t in tags][:16], ensure_ascii=False), coll,
                     clean_text(str(raw.get("saved_at") or now), 40), now),
                )
                imported["saved"] += 1
        for raw in comparisons_in[:1000]:
            if not isinstance(raw, dict):
                continue
            a, b = raw.get("paper_a"), raw.get("paper_b")
            if not isinstance(a, str) or not isinstance(b, str) or a == b:
                continue
            if not self.get_paper(a) or not self.get_paper(b):
                continue
            try:
                cid = clean_text(str(raw.get("id") or ""), 80) or None
                dim = raw.get("dimension") if raw.get("dimension") in {"object", "methods", "results", "limitations"} else "object"
                self.comparison_save(a, b, dim, clean_text(str(raw.get("note") or ""), 2000), cid)
                imported["comparisons"] += 1
            except ValueError:
                continue
        return imported
