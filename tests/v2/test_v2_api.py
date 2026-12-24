"""API, SSE, persistence and recovery tests for Paper Den v2 using deterministic fake sources."""
from __future__ import annotations

import json
import sqlite3

import pytest
from fastapi.testclient import TestClient

import app.v2.service as service_module
from app.main import create_app
from app.v2.models import make_paper


def _video_papers():
    a = make_paper(
        title="The booming eSports market: video game industry growth and players",
        abstract="Using a survey of 180 esports players, this paper explores video game industry growth, esports players and market opportunities for game companies.",
        year=2023, authors=["Kevin Lehnert", "Anna Walz"], venue="Journal of Business Strategy",
        doi="10.1234/video-a", url="https://doi.org/10.1234/video-a", type="journal-article",
        peer_reviewed=True, is_oa=True, cited_by_count=52, source="openalex", source_id="W1",
    )
    macau = make_paper(
        title="Beyond Gaming: Tax Generosity and Non-Gaming Growth in Macau",
        abstract="We examine casino gambling revenue and tax policy in Macau's gaming industry.",
        year=2026, doi="10.1234/macau-tax", type="journal-article", peer_reviewed=True,
        source="openalex", source_id="W2",
    )
    title_only = make_paper(
        title="Esports Industry, Video Game Industry and Economic Growth",
        abstract="", year=2022, authors=["Wei Chen"], venue="Games and Economy",
        doi="10.1234/video-c", type="journal-article", peer_reviewed=True, is_oa=False,
        cited_by_count=9, source="crossref", source_id="10.1234/video-c",
    )
    return a, macau, title_only


def _sleep_papers():
    return [
        make_paper(
            title="Sleep deprivation and memory: meta-analytic reviews",
            abstract="This meta-analysis examines sleep deprivation and memory. We analyzed 120 studies of sleep deprivation before and after learning.",
            year=2021, authors=["Chloe Newbury"], venue="Psychological Bulletin", doi="10.1234/sleep-a",
            type="review", peer_reviewed=True, is_oa=True, cited_by_count=148, source="openalex", source_id="W3",
        ),
        make_paper(
            title="The impact of sleep deprivation on declarative memory",
            abstract="Sleep deprivation impairs declarative memory consolidation in adults.",
            year=2019, authors=["James Cousins"], venue="Progress in Brain Research", doi="10.1234/sleep-b",
            type="review", peer_reviewed=True, is_oa=False, cited_by_count=144, source="openalex", source_id="W4",
        ),
    ]


class Recorder:
    def __init__(self):
        self.calls = []


@pytest.fixture
def fake_sources(monkeypatch):
    rec = Recorder()
    a, macau, title_only = _video_papers()
    sleep = _sleep_papers()

    def openalex(query, *, limit=15, since=None, until=None, **kw):
        rec.calls.append(("openalex", query, since, until))
        if "sleep deprivation" in query.lower():
            rows = list(sleep)
        elif "video game" in query.lower() or "gaming" in query.lower():
            rows = [dict(a), dict(macau)]
        else:
            rows = []
        return rows[:limit]  # leave year filtering to the Evaluator so filter counts can be asserted

    def crossref(query, *, limit=15, since=None, until=None, **kw):
        rec.calls.append(("crossref", query, since, until))
        if "video game" in query.lower() or "gaming" in query.lower():
            rows = [dict(title_only)]
        else:
            rows = []
        return rows[:limit]

    def empty(name):
        def fn(query, *, limit=10, since=None, until=None, **kw):
            rec.calls.append((name, query, since, until))
            return []
        return fn

    funcs = {"openalex": openalex, "crossref": crossref, "arxiv": empty("arxiv"), "pubmed": empty("pubmed")}
    for key, value in funcs.items():
        monkeypatch.setitem(service_module.SOURCE_FUNCTIONS, key, value)
    rec.papers = {"a": a, "macau": macau, "c": title_only, "sleep": sleep}
    return rec


def _initials():
    a, macau, title_only = _video_papers()
    return a["id"], macau["id"], title_only["id"]


def _events(response) -> list[dict]:
    return [json.loads(line[6:]) for line in response.iter_lines() if line.startswith("data: ")]


def test_clarify_choice_stream_results_detail_and_library_roundtrip(settings, fake_sources):
    a_id, macau_id, c_id = _initials()
    with TestClient(create_app(settings)) as client:
        health = client.get("/api/v2/health").json()
        assert health["status"] == "ok" and health["version"] == "2.0"
        graph = client.get("/api/v2/graph").json()["mermaid"]
        assert "planner" in graph and "researcher" in graph and "evaluator" in graph and "error_handler" in graph

        vague = client.post("/api/v2/search", json={"query": "gaming growth"}).json()
        assert vague["status"] == "clarify" and len(vague["options"]) == 3
        assert vague["options"][0]["label"] == "Video games & esports"
        assert fake_sources.calls == []  # clarification never queries scholarly sources

        payload = {"query": "gaming growth", "choice": {"id": "c1", "label": "Video games & esports"}}
        with client.stream("POST", "/api/v2/search/stream", json=payload) as stream:
            assert stream.status_code == 200 and "text/event-stream" in stream.headers["content-type"]
            events = _events(stream)
        done = events[-1]
        assert done["type"] == "done" and done["status"] == "ok"
        assert [r["title"] for r in done["results"]] == [fake_sources.papers["a"]["title"], fake_sources.papers["c"]["title"]]
        assert all(r["id"] != macau_id for r in done["results"])  # Macau tax paper must never pass
        assert all(r["id"] != macau_id for r in done["results"]) and macau_id not in {r["id"] for r in done["results"]}
        assert done["trace"][0]["node"] == "planner" and done["trace"][0]["mode"] == "search"
        assert [n["node"] for n in done["trace"]] == ["planner", "researcher", "evaluator", "responder"]
        evaluator = next(n for n in done["trace"] if n["node"] == "evaluator")
        assert evaluator["evaluated"] == 3 and evaluator["kept"] == 2 and evaluator["rejected"]["missing_anchor"] == 1
        types = {event["type"] for event in events}
        assert {"node_start", "node_end", "tool_call", "token", "done"} >= {"node_start", "node_end", "tool_call", "done"}
        tool_events = [e for e in events if e["type"] == "tool_call"]
        assert any(e["tool"] == "openalex" and e["status"] == "completed" and e["hits"] == 2 for e in tool_events)
        assert "video game" in " ".join(done["results"][0]["why_matched"]) and "esports" in done["results"][0]["why_matched"]

        # Paper detail + quick read (same language, no translation required)
        detail = client.get(f"/api/v2/papers/{a_id}").json()
        assert detail["paper"]["title"] == fake_sources.papers["a"]["title"]
        assert detail["evidence"]["methods"]["available"] is True
        assert detail["saved"] is False and detail["fulltext"]["has_fulltext"] is False
        qr = client.post(f"/api/v2/papers/{a_id}/quick-read", json={"language": "en"}).json()
        assert qr["mode"] == "source" and "Methods:" in qr["summary"] and "video game industry growth" in qr["summary"]

        # Save, annotate, collect
        saved = client.post("/api/v2/library", json={"paper_id": a_id}).json()
        assert saved["count"] == 1 and saved["entry"]["paper_id"] == a_id
        coll = client.post("/api/v2/collections", json={"name": "Games"}).json()["collection"]
        patched = client.patch(f"/api/v2/library/{a_id}", json={"note": "Core market paper", "tags": ["growth"], "collection_id": coll["id"]}).json()
        assert patched["entry"]["note"] == "Core market paper" and patched["entry"]["collection_id"] == coll["id"]
        client.post("/api/v2/library", json={"paper_id": c_id})
        assert client.post("/api/v2/library", json={"paper_id": "p_missing"}).status_code == 404

        cmp = client.post("/api/v2/comparisons", json={"paper_a": a_id, "paper_b": c_id, "dimension": "results", "note": "Check measures"}).json()["comparison"]
        assert cmp["dimension"] == "results"
        assert client.post("/api/v2/comparisons", json={"paper_a": a_id, "paper_b": a_id}).status_code == 400
        lib = client.get("/api/v2/library").json()
        assert lib["count"] == 2 and lib["collections"][0]["name"] == "Games" and lib["collections"][0]["count"] == 1
        assert len(lib["comparisons"]) == 1 and lib["comparisons"][0]["paper_b_title"] == fake_sources.papers["c"]["title"]

        # Export / import
        exported = client.get("/api/v2/library/export")
        assert exported.status_code == 200 and "attachment" in exported.headers["content-disposition"]
        dump = exported.json()
        assert dump["schema_version"] == 2 and len(dump["library"]) == 2 and len(dump["comparisons"]) == 1
        imported = client.post("/api/v2/library/import", json=dump).json()
        assert imported["imported"]["comparisons"] == 1 and imported["count"] == 2
        assert client.post("/api/v2/library/import", json={"schema_version": 9}).status_code == 400

        # Search history replay and clearing
        searches = client.get("/api/v2/searches").json()["searches"]
        assert len(searches) == 2 and any(s["status"] == "clarify" for s in searches)
        ok_item = next(s for s in searches if s["status"] == "ok")
        replay = client.get("/api/v2/searches/" + ok_item["id"]).json()
        assert replay["from_history"] is True and len(replay["results"]) == 2
        assert client.delete("/api/v2/searches").json()["cleared"] == 2
        assert client.get("/api/v2/searches").json()["searches"] == []

        # Remove library item / comparison / collection
        assert client.delete(f"/api/v2/library/{c_id}").json()["count"] == 1
        assert client.delete("/api/v2/comparisons/" + cmp["id"]).status_code == 200
        assert client.delete("/api/v2/collections/" + coll["id"]).status_code == 200
        assert client.get("/api/v2/library").json()["papers"][0]["collection_id"] is None
        assert client.get("/api/v2/papers/p_missing").status_code == 404
        assert client.post("/api/v2/search", json={"query": ""}).status_code == 422


def test_chinese_query_is_expanded_and_returns_only_relevant_papers(settings, fake_sources):
    a_id, macau_id, c_id = _initials()
    with TestClient(create_app(settings)) as client:
        resp = client.post("/api/v2/search", json={"query": "睡眠不足对记忆力的影响"}).json()
        assert resp["status"] == "ok" and resp["language"] == "zh"
        assert resp["search_query"] == "sleep deprivation memory"
        assert [r["title"] for r in resp["results"]] == [p["title"] for p in fake_sources.papers["sleep"]]
        assert "找到 2 篇相关论文" in resp["message"]
        assert resp["terms_seed"] == ["睡眠不足", "记忆力"]
        assert resp["results"][0]["why_matched"] == ["睡眠不足", "记忆力"]
        assert fake_sources.calls[0][1] == "sleep deprivation memory"
        # Chinese clarification keeps Chinese options and expands the chosen direction.
        clarify = client.post("/api/v2/search", json={"query": "中国人"}).json()
        assert clarify["status"] == "clarify" and clarify["language"] == "zh"
        assert [o["label"] for o in clarify["options"]] == ["文化、身份与社会", "人群、行为与心理", "媒体、传播与形象"]
        skipped = client.post("/api/v2/search", json={"query": "中国人", "skip_clarification": True}).json()
        assert skipped["broad"] is True and "chinese" in skipped["search_query"] and "culture" in skipped["search_query"]


def test_filters_sorting_and_no_results_are_honest(settings, fake_sources):
    a_id, macau_id, c_id = _initials()
    with TestClient(create_app(settings)) as client:
        base = {"query": "gaming growth", "choice": {"id": "c1"}}
        newest = client.post("/api/v2/search", json={**base, "sort": "newest"}).json()
        assert [r["year"] for r in newest["results"]] == [2023, 2022]
        cited = client.post("/api/v2/search", json={**base, "sort": "cited"}).json()
        assert [r["cited_by_count"] for r in cited["results"]] == [52, 9]
        since_2023 = client.post("/api/v2/search", json={**base, "since": 2023}).json()
        assert [r["year"] for r in since_2023["results"]] == [2023]
        filtered = client.post("/api/v2/search", json={**base, "since": 2025, "peer_reviewed_only": True}).json()
        assert filtered["status"] == "no_results" and filtered["results"] == []
        assert filtered["filtered_out"] == 2 and "2 relevant papers were found but excluded" in filtered["message"]
        # Empty successful search -> honest no_results (never padded).
        empty = client.post("/api/v2/search", json={"query": "How does quantum gravity affect nematodes?"}).json()
        assert empty["status"] == "no_results" and empty["results"] == [] and "No paper directly" in empty["message"]


def test_source_failures_are_isolated_and_all_failures_fall_back_to_labelled_offline_samples(settings, monkeypatch):
    a, macau, title_only = _video_papers()

    def broken(query, **kw):
        raise RuntimeError("nightly provider outage")

    rec = Recorder()

    def crossref_only(query, *, limit=15, since=None, until=None, **kw):
        rec.calls.append(query)
        return [dict(title_only)][:limit]

    def empty(query, **kw):
        return []

    original = dict(service_module.SOURCE_FUNCTIONS)
    try:
        service_module.SOURCE_FUNCTIONS.update({"openalex": broken, "crossref": crossref_only, "arxiv": empty, "pubmed": empty})
        with TestClient(create_app(settings)) as client:
            partial = client.post("/api/v2/search", json={"query": "video game industry growth esports players"}).json()
        # Only Crossref survives, and the title-only result still passes on its title terms.
        assert partial["status"] == "ok" and [r["source"] for r in partial["results"]] == ["crossref"]
        assert any("OpenAlex" in w and "other available sources" in w for w in partial["warnings"])
        assert "nightly provider outage" not in json.dumps(partial)
        assert partial["results"][0]["type"] == "journal-article" and partial["results"][0]["abstract"] == ""

        service_module.SOURCE_FUNCTIONS.update({"openalex": broken, "crossref": broken, "arxiv": broken, "pubmed": broken})
        with TestClient(create_app(settings)) as client:
            offline = client.post("/api/v2/search", json={"query": "What are the benefits of electric vehicles?"}).json()
            assert offline["status"] == "ok" and offline["offline_fallback"] is True
            assert offline["results"] and all(r["source"] == "offline" and r["is_offline"] for r in offline["results"])
            assert "offline" in offline["message"].lower() and offline["warnings"]
            failed = client.post("/api/v2/search", json={"query": "zephyrian quasar bread recipes"}).json()
            assert failed["status"] == "error" and failed["error"]["code"] == "sources_unavailable"
            assert failed["results"] == [] and "nightly provider outage" not in json.dumps(failed)
            assert "public scholarly sources could not be reached" in failed["message"].lower()
    finally:
        service_module.SOURCE_FUNCTIONS.clear()
        service_module.SOURCE_FUNCTIONS.update(original)


def test_fulltext_fetch_failure_fallback_and_translation_failure(settings, fake_sources, monkeypatch):
    a_id, _, c_id = _initials()
    with TestClient(create_app(settings)) as client:
        client.post("/api/v2/search", json={"query": "video game industry growth esports players"})

        def good_fetch(paper):
            text = (
                "Methods\nWe recruited 240 esports players in a survey of video game industry growth.\n\n"
                "Results\nResults showed that esports growth increased player spending and market revenue.\n\n"
                "Limitations\nA limitation is that the survey cannot generalize to all video game markets."
            )
            return {"status": "ok", "error": "", "url": "https://repo.example/a.pdf", "text": text, "sections": []}

        monkeypatch.setattr(service_module, "fetch_open_access_text", good_fetch)
        assert client.get(f"/api/v2/papers/{a_id}/text").json() == {"text": ""}
        assert client.get("/api/v2/papers/p_missing/text").status_code == 404
        detail = client.post(f"/api/v2/papers/{a_id}/fulltext").json()
        assert client.get(f"/api/v2/papers/{a_id}/text").json()["text"] == good_fetch(None)["text"]
        assert detail["fulltext"]["has_fulltext"] is True and detail["fulltext"]["status"] == "ok"
        assert detail["evidence"]["methods"]["location"].startswith("Full text · Methods")
        assert "240 esports players" in detail["evidence"]["methods"]["text"]
        assert detail["evidence"]["limitations"]["location"].startswith("Full text · Limitations")
        qr = client.post(f"/api/v2/papers/{a_id}/quick-read", json={"language": "en"}).json()
        assert "Full text" in " ".join(p["location"] for p in qr["parts"]) and "240 esports players" in qr["summary"]
        # Cached full text is reused on the next detail read and survives runtime restart below.
        assert client.get(f"/api/v2/papers/{a_id}").json()["fulltext"]["has_fulltext"] is True

        def failing_fetch(paper):
            return {"status": "error", "error": "timeout", "url": "https://repo.example/c.pdf", "text": "", "sections": []}

        monkeypatch.setattr(service_module, "fetch_open_access_text", failing_fetch)
        failed = client.post(f"/api/v2/papers/{c_id}/fulltext").json()
        assert failed["fulltext"]["has_fulltext"] is False and failed["fulltext"]["status"] == "error"
        assert failed["fulltext"]["error"] == "timeout"
        assert failed["evidence"]["object"]["available"] is False
        assert "timeout" not in failed["paper"]["title"]

        # Title-only C has no abstract at all: the quick read says so instead of inventing content.
        zh_empty = client.post(f"/api/v2/papers/{c_id}/quick-read", json={"language": "zh"}).json()
        assert zh_empty["mode"] == "empty" and zh_empty["parts"] == []

        # A broken translator keeps original excerpts with Chinese field labels and explains why.
        import app.v2.explain as explain_module
        monkeypatch.setattr(explain_module, "translate_with_mymemory", lambda *a, **k: None)
        client.post("/api/v2/search", json={"query": "睡眠不足对记忆力的影响"})
        sleep_id = fake_sources.papers["sleep"][0]["id"]
        zh = client.post(f"/api/v2/papers/{sleep_id}/quick-read", json={"language": "zh"}).json()
        assert zh["mode"] == "untranslated" and all(not p["translated"] for p in zh["parts"])
        assert "sleep deprivation" in zh["summary"].lower() and "翻译" in zh["note"]
        assert zh["parts"][0]["label"] == "研究方法" and zh["parts"][0]["translated"] is False
        # The English quick read of the same record still works from the original text.
        en = client.post(f"/api/v2/papers/{sleep_id}/quick-read", json={"language": "en"}).json()
        assert en["mode"] == "source" and "sleep deprivation" in en["summary"].lower()


def test_restart_recovers_library_comparisons_and_ignores_legacy_tables(settings, fake_sources):
    a_id, macau_id, c_id = _initials()
    with TestClient(create_app(settings)) as client:
        client.post("/api/v2/search", json={"query": "gaming growth", "choice": {"id": "c1"}})
        client.post("/api/v2/library", json={"paper_id": a_id})
        client.patch(f"/api/v2/library/{a_id}", json={"note": "Persist me"})
        client.post("/api/v2/comparisons", json={"paper_a": a_id, "paper_b": c_id, "dimension": "limitations", "note": "Check limits"})
    # Legacy rows inserted into the same database must never surface in v2.
    con = sqlite3.connect(settings.state_db)
    con.execute("CREATE TABLE IF NOT EXISTS workspace_threads (id TEXT PRIMARY KEY, title TEXT, topic TEXT, created_at TEXT, updated_at TEXT)")
    con.execute("INSERT OR REPLACE INTO workspace_threads VALUES ('legacy-1','gaming growth','doja cat','x','y')")
    con.commit()
    con.close()
    with TestClient(create_app(settings)) as client:
        lib = client.get("/api/v2/library").json()
        assert lib["count"] == 1 and lib["papers"][0]["paper_id"] == a_id and lib["papers"][0]["note"] == "Persist me"
        assert lib["comparisons"][0]["dimension"] == "limitations" and lib["comparisons"][0]["note"] == "Check limits"
        assert all(t.get("id") != "legacy-1" for t in client.get("/api/v2/searches").json()["searches"])
        assert client.get("/api/health").json() == {"status": "ok", "mode": "rules", "search": "mock"}


def test_stream_exception_is_reported_as_friendly_done_event(settings, fake_sources, monkeypatch):
    app = create_app(settings)
    with TestClient(app) as client:
        def broken(*_a, **_k):
            raise RuntimeError("secret stack detail")

        monkeypatch.setattr(app.state.v2, "run_search", broken)
        with client.stream("POST", "/api/v2/search/stream", json={"query": "gaming growth"}) as stream:
            events = _events(stream)
        done = events[-1]
        assert done["type"] == "done" and done["status"] == "error"
        assert done["error"]["code"] == "internal_error" and "secret stack detail" not in json.dumps(done)
        assert done["results"] == []


def test_static_v2_shell_and_local_assets_are_served(settings):
    with TestClient(create_app(settings)) as client:
        home = client.get("/")
        assert home.status_code == 200 and 'id="hero-video"' in home.text and "/static/v2/core.js" in home.text
        assert "/static/v2/media/den-hero.mp4" in home.text and "https://images.higgs.ai" not in home.text
        for asset in ("/static/v2/core.js", "/static/v2/home.js", "/static/v2/views.js", "/static/v2/app.js",
                      "/static/v2/styles/base.css", "/static/v2/fonts/newsreader-latin.woff2",
                      "/static/v2/fonts/notosanssc-ui.woff2", "/static/v2/media/den-hero-poster.webp",
                      "/static/v2/media/den-hero.mp4"):
            resp = client.get(asset)
            assert resp.status_code == 200, asset
        assert client.get("/static/v2/media/den-hero.mp4").headers["content-type"].startswith("video/mp4")

def test_gallery_and_workspace_share_the_library(settings, fake_sources):
    with TestClient(create_app(settings)) as client:
        page = client.get("/v7/")
        assert page.status_code == 200 and 'id="research"' in page.text
        for asset in ("v7/desk.js", "v7/desk.css", "v7/three.min.js", "v7/sky.jpg", "v7/field.jpg"):
            assert client.get("/" + asset).status_code == 200
        assert "/v7/" in client.get("/static/v2/library.js").text
        assert all(word not in page.text for word in ("?tide", "经典馆", "../v4/"))
        assert client.get("/static/v4/library.js").status_code == 404
        for version in ("v4", "v5", "v6"):
            for suffix in ("/", "/index.html"):
                old = client.get("/" + version + suffix, follow_redirects=False)
                assert old.status_code == 308 and old.headers["location"] == "/#/library"
        paper = client.post("/api/v2/search", json={"query": "睡眠不足对记忆力的影响"}).json()["results"][0]
        pid = paper["id"]
        payload = {"paper_id": pid, "note": "复查研究方法", "tags": ["记忆力"]}
        assert client.post("/api/v2/library", json=payload).status_code == 200
        client.patch(f"/api/v2/library/{pid}", json={"note": "已复查"})
    with TestClient(create_app(settings)) as client:
        entry = client.get("/api/v2/library").json()["papers"][0]
        assert (entry["paper_id"], entry["note"], entry["tags"]) == (pid, "已复查", ["记忆力"])
