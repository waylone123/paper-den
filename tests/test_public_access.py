"""Public mode isolates anonymous browsers and limits shared research usage."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from dataclasses import replace
import json

from fastapi.testclient import TestClient
import pytest

from app.main import create_app
from app.public_access import COOKIE_NAME
from app.runtime import ResearchRuntime

HTTPS = "https://testserver"
SIGNING_SECRET = "a test-only cookie secret with more than 32 characters"
QUESTION = {"thread_id": "my-thread", "message": "What are the benefits of electric vehicles?"}


def public_settings(settings, **options):
    return replace(settings, public_mode=True, session_secret=SIGNING_SECRET, **options)


def test_public_mode_requires_a_session_secret_and_positive_limits(settings):
    with pytest.raises(ValueError, match="RESEARCH_SESSION_SECRET"):
        create_app(replace(settings, public_mode=True))
    with pytest.raises(ValueError, match="positive integers"):
        create_app(public_settings(settings, public_daily_turns=0))


def test_visitors_cannot_view_edit_or_delete_each_others_conversations(settings):
    app = create_app(public_settings(settings))
    with TestClient(app, base_url=HTTPS) as alice, closing(TestClient(app, base_url=HTTPS)) as bob:
        first = alice.get("/")
        assert "Paper Den" in first.text and "no-store" in first.headers["cache-control"]
        cookie = first.headers["set-cookie"].lower()
        assert COOKIE_NAME.lower() in cookie
        assert all(flag in cookie for flag in ("httponly", "secure", "samesite=lax", "path=/"))
        assert alice.post("/api/chat", json=QUESTION).json()["sources"]
        assert bob.get("/api/threads").json() == {"threads": []}
        assert bob.get("/api/history/my-thread").json()["messages"] == []
        assert bob.patch("/api/threads/my-thread", json={"title": "Taken"}).status_code == 404
        assert bob.delete("/api/threads/my-thread").status_code == 200
        assert alice.get("/api/history/my-thread").json()["topic"] == "electric vehicles"

        # The same client-provided ID belongs to a different conversation in the other browser.
        with bob.stream("POST", "/api/chat/stream", json={
            **QUESTION, "message": "What are the benefits of renewable energy?",
        }) as response:
            assert response.status_code == 200
            events = [json.loads(line[6:]) for line in response.iter_lines() if line.startswith("data: ")]
            assert events[-1]["topic"] == "renewable energy"
        assert alice.get("/api/threads").json()["threads"][0]["id"] == "my-thread"
        assert alice.get("/api/history/my-thread").json()["topic"] == "electric vehicles"
        assert bob.get("/api/history/my-thread").json()["topic"] == "renewable energy"
        assert bob.patch("/api/threads/my-thread", json={"title": "My renewable research"}).status_code == 200
        assert alice.get("/api/threads").json()["threads"][0]["title"] == "electric vehicles"
        assert bob.get("/api/threads").json()["threads"][0]["title"] == "My renewable research"
        assert bob.delete("/api/threads/my-thread").status_code == 200
        assert bob.get("/api/history/my-thread").json()["messages"] == []
        assert len(alice.get("/api/history/my-thread").json()["messages"]) == 2


def test_forged_cookie_gets_a_new_namespace(settings):
    with TestClient(create_app(public_settings(settings)), base_url=HTTPS) as client:
        client.get("/")
        cookie = client.cookies.get(COOKIE_NAME)
        assert client.post("/api/chat", json=QUESTION).json()["sources"]
        invalid = cookie[:-1] + ("0" if cookie[-1] != "0" else "1")
        with closing(TestClient(client.app, base_url=HTTPS, headers={"Cookie": f"{COOKIE_NAME}={invalid}"})) as other:
            response = other.get("/api/history/my-thread")
            assert response.json()["messages"] == []
            assert response.cookies.get(COOKIE_NAME) != invalid


def test_browser_and_site_limits_cover_both_chat_routes(settings, monkeypatch):
    monkeypatch.setattr("app.runtime.time", lambda: 1_000)
    app = create_app(public_settings(settings, public_browser_turns=1, public_daily_turns=2))
    with TestClient(app, base_url=HTTPS) as alice, closing(TestClient(app, base_url=HTTPS)) as bob:
        assert alice.post("/api/chat", json=QUESTION).status_code == 200
        blocked = alice.post("/api/chat/stream", json=QUESTION)
        assert blocked.status_code == 429
        assert blocked.json()["error"]["code"] == "rate_limited"
        assert blocked.headers["retry-after"] == "200"

        assert bob.post("/api/chat/stream", json=QUESTION).status_code == 200
        assert len(bob.get("/api/history/my-thread").json()["messages"]) == 2
        with closing(TestClient(app, base_url=HTTPS)) as charlie:
            blocked = charlie.post("/api/chat", json=QUESTION)
            assert blocked.status_code == 429 and blocked.headers["retry-after"] == "85400"
            assert charlie.get("/api/threads").json()["threads"] == []


def test_restart_preserves_browser_history_and_quota_with_the_same_database(settings, monkeypatch):
    configured = public_settings(settings, public_browser_turns=1, public_daily_turns=10)
    monkeypatch.setattr("app.runtime.time", lambda: 1_000)
    with TestClient(create_app(configured), base_url=HTTPS) as first:
        assert first.post("/api/chat", json=QUESTION).status_code == 200
        cookie = first.cookies.get(COOKIE_NAME)

    with TestClient(create_app(configured), base_url=HTTPS) as restarted:
        restarted.cookies.set(COOKIE_NAME, cookie)
        assert restarted.get("/api/history/my-thread").json()["topic"] == "electric vehicles"
        assert restarted.post("/api/chat", json=QUESTION).status_code == 429
        monkeypatch.setattr("app.runtime.time", lambda: 1_200)
        assert restarted.post("/api/chat", json=QUESTION).status_code == 200


def test_simultaneous_visitors_cannot_exceed_the_shared_daily_limit(settings):
    with ResearchRuntime(public_settings(settings, public_daily_turns=3)) as runtime:
        with ThreadPoolExecutor(max_workers=6) as workers:
            results = list(workers.map(runtime.reserve_public_turn, (f"visitor-{i}:" for i in range(12))))
    assert results.count(0) == 3
    assert all(delay > 0 for delay in results if delay != 0)


def test_v2_library_is_isolated_and_embed_cookie_works(settings):
    app = create_app(public_settings(settings))
    with TestClient(app, base_url=HTTPS) as alice, closing(TestClient(app, base_url=HTTPS)) as bob:
        first = alice.get("/api/v2/library")
        assert first.status_code == 403
        page = alice.get("/")
        assert "Partitioned" in first.headers.get_list("set-cookie")[-1]
        assert alice.post("/api/v2/collections", json={"name": "Alice only"}).status_code == 200
        assert "Alice only" in alice.get("/api/v2/library").text
        bob.get("/")
        assert "Alice only" not in bob.get("/api/v2/library").text
        assert bob.post("/api/v2/collections", json={"name": "Bob only"}).status_code == 200
        assert "Bob only" not in alice.get("/api/v2/library").text
        assert bob.post("/api/v2/collections", headers={"Origin": "https://other.example"}, json={"name": "Injected"}).status_code == 403
        alice.cookies.delete(COOKIE_NAME)
        assert "Alice only" in alice.get("/api/v2/library").text
