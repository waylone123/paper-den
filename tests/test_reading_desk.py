from fastapi.testclient import TestClient

from app.main import create_app


def test_saved_reading_belongs_to_its_session(settings):
    with TestClient(create_app(settings)) as client:
        reply = client.post("/api/chat", json={"thread_id": "read", "message":
            "What are the benefits of electric vehicles?"}).json()
        refs = [{"message_id": reply["message_id"], "index": i,
                 "key": s.get("doi") or s.get("reference") or s["url"]}
                for i, s in enumerate(reply["sources"][:2])]
        desk = dict(a=refs[0], b=refs[1], clips=refs, dimension="Methods",
                    position=refs[1], note="Compare methods")
        assert client.put("/api/threads/read/desk", json=desk).status_code == 200
        assert client.put("/api/threads/other/desk", json=desk).status_code == 409
        assert client.put("/api/threads/read/desk", json={**desk, "a": refs[1]}).status_code == 409
    with TestClient(create_app(settings)) as client:
        assert client.get("/api/history/read").json()["desk"] == desk
        client.delete("/api/threads/read")
        assert client.get("/api/history/read").json()["desk"] is None


def test_desk_accepts_limitations_dimension_and_rejects_two_excerpts_from_one_document(settings):
    with TestClient(create_app(settings)) as client:
        reply = client.post("/api/chat", json={"thread_id": "limits", "message":
            "What are the risks of AI in education?"}).json()
        sources = reply["sources"]
        refs = [{"message_id": reply["message_id"], "index": i,
                 "key": s.get("doi") or s.get("reference") or s["url"]}
                for i, s in enumerate(sources)]
        distinct = next((i for i, s in enumerate(sources) if s.get("reference") != sources[0].get("reference")), None)
        assert distinct is not None
        desk = dict(a=refs[0], b=refs[distinct], clips=[], dimension="Limitations", position=refs[0], note="")
        assert client.put("/api/threads/limits/desk", json=desk).status_code == 200
        assert client.get("/api/history/limits").json()["desk"]["dimension"] == "Limitations"
        assert client.put("/api/threads/limits/desk", json={**desk, "dimension": "Unknown"}).status_code == 422

        local = [(i, s) for i, s in enumerate(sources) if s.get("reference")]
        docs = {}
        for i, source in local:
            docs.setdefault(source["reference"].split(":L")[0], []).append(i)
        repeated = next((indexes[:2] for indexes in docs.values() if len(indexes) >= 2), None)
        if repeated:
            pair = dict(a=refs[repeated[0]], b=refs[repeated[1]])
            assert client.put("/api/threads/limits/desk", json={**desk, **pair, "dimension": "Measures"}).status_code == 409
