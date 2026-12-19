import json

from fastapi.testclient import TestClient

from app.main import create_app


def test_api_chat_sse_history_graph_and_thread_crud(settings):
    with TestClient(create_app(settings)) as client:
        assert client.get("/api/health").json() == {"status": "ok", "mode": "rules", "search": "mock"}
        mermaid = client.get("/api/graph").json()["mermaid"]
        assert "planner" in mermaid and "error_handler" in mermaid and "retry" in mermaid
        assert client.get("/api/history/ui-demo").json()["messages"] == []
        question = {"thread_id": "ui-demo", "message": "What are the benefits of electric vehicles?"}
        first = client.post("/api/chat", json=question).json()
        assert first["error"] is None and first["sources"]

        with client.stream("POST", "/api/chat/stream", json={
            **question, "message": "What are their disadvantages?",
        }) as stream:
            assert stream.status_code == 200
            assert "text/event-stream" in stream.headers["Content-Type"]
            events = [json.loads(line[6:]) for line in stream.iter_lines() if line.startswith("data: ")]
        assert events[0]["type"] == "node_start"
        assert events[-1]["type"] == "done"
        assert events[-1]["topic"] == "electric vehicles"
        assert events[-1]["error"] is None
        assert any(event["type"] == "token" for event in events)
        assert len(client.get("/api/history/ui-demo").json()["messages"]) == 4
        assert client.get("/api/threads").json()["threads"][0]["title"] == "electric vehicles"
        assert client.patch("/api/threads/ui-demo", json={"title": "EV notes"}).json()["title"] == "EV notes"
        assert client.delete("/api/threads/ui-demo").json()["deleted"] == "ui-demo"
        assert client.get("/api/history/ui-demo").json()["messages"] == []


def test_input_validation_and_missing_thread_share_error_format(settings):
    with TestClient(create_app(settings)) as client:
        malformed = client.post("/api/chat", json={"thread_id": "bad/id", "message": "x" * 2001})
        assert malformed.status_code == 422
        assert malformed.json()["error"]["code"] == "validation_error"
        missing = client.patch("/api/threads/absent", json={"title": "Valid title"})
        assert missing.status_code == 404
        assert missing.json()["error"]["code"] == "http_404"
        assert malformed.json().keys() == missing.json().keys()
        assert client.get("/api/does-not-exist").json()["error"]["code"] == "http_404"


def test_unexpected_errors_hide_stack_trace(settings, monkeypatch):
    app = create_app(settings)
    with TestClient(app, raise_server_exceptions=False) as client:
        def broken(*_args, **_kwargs):
            raise RuntimeError("internal details")

        monkeypatch.setattr(app.state.runtime, "turn", broken)
        payload = {"thread_id": "error", "message": "electric vehicles"}
        response = client.post("/api/chat", json=payload)
        assert response.status_code == 503
        assert response.json()["error"]["code"] == "internal_error"
        assert "internal details" not in response.text
        with client.stream("POST", "/api/chat/stream", json=payload) as stream:
            assert '"code": "internal_error"' in stream.read().decode("utf-8")


def test_clarification_options_survive_json_and_sse_and_followup_context_is_kept(settings):
    with TestClient(create_app(settings)) as client:
        question = {"thread_id": "ask-first", "message": "What are the benefits of electric vehicles?"}
        assert client.post("/api/chat", json=question).json()["error"] is None
        vague = {"thread_id": "ask-first", "message": "Tesla brand"}
        payload = client.post("/api/chat", json=vague).json()
        assert payload["error"]["code"] == "clarification_needed"
        assert payload["topic"] == "electric vehicles"
        assert [option["label"] for option in payload["error"]["options"]] == ["Tesla models", "Tesla prices", "Tesla charging"]
        history = client.get("/api/history/ask-first").json()
        assert history["topic"] == "electric vehicles"
        assert history["messages"][-1]["error"]["options"] == payload["error"]["options"]
        assert history["messages"][-1]["attempted_topic"] == "Tesla electric vehicles"

        with client.stream("POST", "/api/chat/stream", json=vague) as stream:
            events = [json.loads(line[6:]) for line in stream.iter_lines() if line.startswith("data: ")]
        done = events[-1]
        assert done["type"] == "done" and done["answer"] == payload["answer"]
        assert done["error"]["options"] == payload["error"]["options"]
        assert done["sources"] == []
        followed = client.post("/api/chat", json={"thread_id": "ask-first", "message": "What about their disadvantages?"}).json()
        assert followed["error"] is None and followed["topic"] == "electric vehicles"
        assert "purchase price" in followed["answer"]
