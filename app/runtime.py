"""Run turns against the durable graph and maintain the workspace thread index."""
from collections.abc import Callable
from datetime import datetime, timezone
import json
import re
import sqlite3
from threading import Lock
from time import time

from langchain_core.messages import AIMessage, HumanMessage
from langgraph.checkpoint.sqlite import SqliteSaver

from app.config import Settings
from app.graph import GRAPH_RECURSION_LIMIT, build_graph
from app.memory import successful_research


def timestamp() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def message_payload(message) -> dict:
    payload = {"message_id": message.id, "role": "assistant" if isinstance(message, AIMessage) else "user", "content": message.content}
    if isinstance(message, AIMessage):
        payload.update(message.additional_kwargs)
    return payload


class ResearchRuntime:
    """One connection per server process, with serialized mutations per thread."""

    def __init__(self, settings: Settings, registry: dict | None = None):
        self.settings = settings
        settings.state_db.parent.mkdir(parents=True, exist_ok=True)
        self.connection = sqlite3.connect(settings.state_db, check_same_thread=False, timeout=15)
        self.connection.row_factory = sqlite3.Row
        self.saver = SqliteSaver(self.connection)
        self.graph = build_graph(settings, self.saver, registry)
        # A bounded pool of locks covers same-thread chat, rename and delete races.
        self.locks = [Lock() for _ in range(64)]
        with self.saver.cursor() as cursor:
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS workspace_threads (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    topic TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
            """)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS reading_desks (
                    thread TEXT PRIMARY KEY, contents TEXT NOT NULL, updated_at TEXT NOT NULL
                )
            """)
            if settings.public_mode:
                cursor.execute("""
                    CREATE TABLE IF NOT EXISTS public_turn_usage (
                        bucket TEXT PRIMARY KEY,
                        resets_at INTEGER NOT NULL,
                        turns INTEGER NOT NULL
                    )
                """)

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.connection.close()

    def lock(self, thread: str):
        return self.locks[hash(thread) % len(self.locks)]

    @staticmethod
    def config(thread: str) -> dict:
        return {"configurable": {"thread_id": thread}, "recursion_limit": GRAPH_RECURSION_LIMIT}

    def turn(self, thread: str, message: str, emit: Callable[[dict], None] | None = None,
             *, search_mode: str = "answer") -> dict:
        config = self.config(thread)
        with self.lock(thread):
            # Exit durability avoids persisting the same growing message history once per node.
            for event in self.graph.stream(
                {"user_input": message, "trace": [], "search_mode": search_mode},
                config, stream_mode="custom", durability="exit"
            ):
                if emit:
                    emit(event)
            state = self.graph.get_state(config).values
            last = state["messages"][-1]
            metadata = last.additional_kwargs
            result = {"message_id": last.id, "answer": last.content, **metadata}
            now = timestamp()
            title = (state.get("current_topic") or "Untitled research")[:100]
            with self.saver.cursor() as cursor:
                cursor.execute("""
                    INSERT INTO workspace_threads (id, title, topic, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        title = CASE WHEN workspace_threads.title = 'Untitled research'
                                     THEN excluded.title ELSE workspace_threads.title END,
                        topic = excluded.topic, updated_at = excluded.updated_at
                """, (thread, title, state.get("current_topic", ""), now, now))
        if emit:
            # These chunks are grounded final Markdown. Streaming tool events happen during execution.
            for chunk in re.findall(r"(?:\S+\s*|\s+){1,5}", result["answer"]):
                emit({"type": "token", "text": chunk})
            emit({"type": "done", **result})
        return result

    def history(self, thread: str) -> dict:
        with self.lock(thread):
            state = self.graph.get_state(self.config(thread)).values
            messages = [message_payload(item) for item in state.get("messages", []) if isinstance(item, (HumanMessage, AIMessage))]
            with self.saver.cursor() as cursor:
                row = cursor.execute("SELECT contents FROM reading_desks WHERE thread=?", (thread,)).fetchone()
            return {"desk": json.loads(row[0]) if row else None, "thread_id": thread, "topic": successful_research(state)["topic"], "messages": messages}

    def threads(self, namespace: str = "") -> list[dict]:
        with self.saver.cursor() as cursor:
            cursor.execute("""
                SELECT t.*, (d.thread IS NOT NULL) AS has_saved FROM workspace_threads t
                LEFT JOIN reading_desks d ON d.thread = t.id
                WHERE substr(id, 1, ?) = ? OR ? = ''
                ORDER BY t.updated_at DESC, id
            """, (len(namespace), namespace, namespace))
            return [{**dict(item), "id": item["id"][len(namespace):]} for item in cursor.fetchall()]

    def reserve_public_turn(self, namespace: str) -> int:
        """Charge both limits atomically. Return seconds to retry if either limit is exhausted."""
        now = int(time())
        minute_window = 10 * 60
        day = 24 * 60 * 60
        # Check the shared quota as well as the visitor quota so clearing a
        # cookie cannot grant additional service-wide capacity.
        limits = (
            (namespace, now - now % minute_window + minute_window, self.settings.public_browser_turns),
            ("site", now - now % day + day, self.settings.public_daily_turns),
        )
        with self.saver.cursor(transaction=False) as cursor, self.connection:
            cursor.execute("BEGIN IMMEDIATE")
            cursor.execute("DELETE FROM public_turn_usage WHERE resets_at <= ?", (now,))
            retry_after = 0
            for bucket, resets_at, maximum in limits:
                row = cursor.execute("SELECT turns FROM public_turn_usage WHERE bucket = ?", (bucket,)).fetchone()
                if row and row["turns"] >= maximum:
                    retry_after = max(retry_after, resets_at - now)
            if retry_after:
                return retry_after
            cursor.executemany("""
                INSERT INTO public_turn_usage (bucket, resets_at, turns) VALUES (?, ?, 1)
                ON CONFLICT(bucket) DO UPDATE SET turns = turns + 1
            """, [(bucket, resets_at) for bucket, resets_at, _ in limits])
            return 0

    @staticmethod
    def canonical_identity(identity: str) -> str:
        """Two excerpts from the same document still belong to one source."""
        return re.sub(r":L\d+(?:–L\d+)?$", "", identity or "")

    def save_desk(self, thread: str, desk: dict) -> bool:
        # References are resolved against this thread's checkpoint, never client-supplied prose.
        with self.lock(thread):
            state = self.graph.get_state(self.config(thread)).values
            sources = {m.id: m.additional_kwargs.get("sources", []) for m in state.get("messages", [])
                       if isinstance(m, AIMessage)}
            if not sources:
                return False
            refs = [*desk["clips"], desk["a"], desk["b"], desk["position"]]
            for ref in filter(None, refs):
                items = sources.get(ref["message_id"], [])
                if ref["index"] >= len(items):
                    return False
                source = items[ref["index"]]
                identity = source.get("doi") or source.get("reference") or source.get("url")
                if ref["key"] != identity:
                    return False
            if desk["a"] and desk["b"]:
                left = self.canonical_identity(desk["a"]["key"])
                right = self.canonical_identity(desk["b"]["key"])
                if left == right:
                    return False
            with self.saver.cursor() as cursor:
                cursor.execute("INSERT OR REPLACE INTO reading_desks VALUES (?, ?, ?)",
                               (thread, json.dumps(desk), timestamp()))
            return True

    def rename(self, thread: str, title: str) -> bool:
        with self.lock(thread), self.saver.cursor() as cursor:
            cursor.execute("UPDATE workspace_threads SET title = ? WHERE id = ?", (title, thread))
            return bool(cursor.rowcount)

    def delete(self, thread: str) -> None:
        with self.lock(thread):
            self.saver.delete_thread(thread)
            with self.saver.cursor() as cursor:
                cursor.execute("DELETE FROM reading_desks WHERE thread=?", (thread,))
                cursor.execute("DELETE FROM workspace_threads WHERE id = ?", (thread,))
