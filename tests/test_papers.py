"""Exercise the actual graph and catalog adapters without depending on remote uptime."""
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.runtime import ResearchRuntime


EXCERPT = "The study found that sleep deprivation affected memory in university students."


def works():
    positions = {}
    for index, token in enumerate(EXCERPT.split()):
        positions.setdefault(token, []).append(index)
    first = {
        "title": "Sleep deprivation and memory",
        "authorships": [{"author": {"display_name": "Test Author"}}],
        "publication_year": 2024,
        "abstract_inverted_index": positions,
        "doi": "https://doi.org/10.1234/test-one",
    }
    return [
        None, {}, first, first,
        {**first, "is_retracted": True, "doi": "10.1234/removed"},
        {**first, "publication_year": 2021, "doi": "10.1234/old"},
        {"title": "Sleep disorders", "publication_year": 2024, "doi": "10.1234/unrelated"},
        {**first, "title": "Sleep deprivation and memory in students", "publication_year": 2025,
         "abstract_inverted_index": None, "doi": "10.1234/test-two"},
    ]


@pytest.fixture
def catalog(monkeypatch):
    requests = []

    def get(url, *, params, timeout):
        requests.append((url, params))
        if "openalex" in url:
            rows = works() if "memory" in params["search"] else []
            data = {"results": rows}
        else:
            data = {"message": {"items": []}}
        return httpx.Response(200, json=data, request=httpx.Request("GET", url))

    monkeypatch.setattr(httpx, "get", get)
    return requests


def test_unlisted_question_offline_then_papers_then_numbered_lookup(settings, catalog):
    with ResearchRuntime(settings) as rt:
        q = "How does sleep deprivation affect memory?"
        assert rt.turn("a", q)["error"]["code"] == "no_results"
        assert not catalog
        first = rt.turn("a", q, search_mode="papers")
        assert first["topic"] == "sleep deprivation memory"
        assert len(first["sources"]) == 3
        result = rt.turn("a", "只看2022年之后的论文", search_mode="papers")
        assert catalog[-1][1]["filter"] == "from_publication_date:2023-01-01"
        assert [s["year"] for s in result["sources"]] == [2024, 2025]
        assert result["sources"][0]["authors"] == ["Test Author"]
        assert EXCERPT == result["sources"][0]["abstract"]
        assert f"“{EXCERPT}” [1]" in result["answer"]
        assert result["answer"].count("“") == 1
        assert rt.turn("a", "unrelated topic", search_mode="papers")["error"]["code"] == "no_results"
    with ResearchRuntime(settings) as rt:
        calls = len(catalog)
        second = rt.turn("a", "第2篇的DOI")
        assert second["sources"] == result["sources"][1:]
        assert "10.1234/test-two" in second["answer"]
        assert "(2025)" in rt.turn("a", "这篇论文是哪一年发表的？")["answer"]
        assert "10.1234/test-one" in rt.turn("a", "Show me source 1")["answer"]
        assert rt.turn("a", "source 8")["error"]["code"] == "clarification_needed"
        assert rt.turn("b", "source 1")["error"]["code"] == "clarification_needed"
        assert len(catalog) == calls
        rt.turn("a", "What about students?", search_mode="papers")
        assert catalog[-1][1]["filter"] == "from_publication_date:2023-01-01"
        assert "students" in catalog[-1][1]["search"]


@pytest.mark.parametrize("question", ["帮我找五篇关于睡眠不足对记忆力影响的论文", "Find 5 papers on sleep deprivation and memory"])
def test_keyword_extraction_and_stream(settings, catalog, question):
    with TestClient(create_app(settings)) as client:
        body = {"thread_id": "web", "message": question, "search_mode": "papers"}
        assert client.post("/api/chat", json={**body, "search_mode": "other"}).status_code == 422
        assert client.post("/api/chat", json=body).json()["sources"]
        response = client.post("/api/chat/stream", json=body)
        events = [json.loads(line[6:]) for line in response.iter_lines() if line.startswith("data: ")]
        assert events[-1]["type"] == "done" and events[-1]["sources"][0]["origin"] == "openalex"
        assert any(e.get("tool") == "openalex" and e.get("hits") for e in events)
        assert catalog[-1][1]["search"] == "sleep deprivation memory"


@pytest.mark.parametrize("problem", ["empty", "failed"])
def test_crossref_fallback_and_title_only(settings, monkeypatch, problem):
    def get(url, *, params, timeout):
        if "openalex" in url:
            if problem == "failed":
                raise httpx.TimeoutException("sensitive provider details")
            data = {"results": []}
        else:
            assert params["filter"] == "from-pub-date:2022-01-01"
            item = {"title": ["Coastal erosion"], "DOI": "10.1234/example",
                    "issued": {"date-parts": [[2023]]}, "container-title": ["Test Journal"]}
            data = {"message": {"items": [
                item,
                {**item, "DOI": "10.1234/retracted", "updated-by": [{"type": "retraction"}]},
                {**item, "DOI": "10.1234/review", "type": "peer-review"},
                {**item, "DOI": "10.1234/report", "title": ["Peer Review #2 of Coastal erosion"]},
            ]}}
        return httpx.Response(200, json=data, request=httpx.Request("GET", url))

    monkeypatch.setattr(httpx, "get", get)
    with ResearchRuntime(settings) as rt:
        result = rt.turn("a", "Coastal erosion since 2022", search_mode="papers")
        assert result["error"] is None and len(result["sources"]) == 1
        assert result["sources"][0]["tool"] == "crossref"
        assert "Abstract excerpts" not in result["answer"]
        assert "sensitive" not in str(result)
        assert bool(result["warnings"]) == (problem == "failed")


def test_both_catalogs_unavailable_then_answer_recovers(settings, monkeypatch):
    def broken(*args, **kwargs):
        raise httpx.ConnectError("connection error")

    monkeypatch.setattr(httpx, "get", broken)
    with ResearchRuntime(settings) as rt:
        result = rt.turn("a", "Coastal erosion", search_mode="papers")
        assert result["error"]["code"] == "tool_failure"
        assert sum(n["node"] == "researcher" for n in result["trace"]) == 2
        assert rt.turn("a", "electric vehicles")["error"] is None


def test_real_offline_brands_and_unrelated_questions(settings, catalog):
    with ResearchRuntime(settings) as rt:
        assert rt.turn("a", "Why is the sky blue?")["trace"][0]["intent"] == "new_research"
        brands = rt.turn("a", "electric car brands")
        assert all(name in brands["answer"] for name in ("Tesla", "Ford", "Nissan"))
        vague = rt.turn("a", "tesla brand")
        assert vague["error"]["code"] == "clarification_needed"
        assert vague["topic"] == "electric vehicles"
        assert {option["label"] for option in vague["error"]["options"]} == {
            "Tesla models", "Tesla prices", "Tesla charging",
        }
        models = rt.turn("a", "Tesla models")
        assert "tesla.com/model3" in models["sources"][0]["url"]
        assert rt.turn("a", "Tesla prices in Malaysia")["error"]["code"] == "no_results"
        rt.turn("b", "What are the risks of AI in education?")
        rt.turn("b", "Will this affect how children thinking?")
        study = rt.turn("b", "Which study was that?")
        assert "10.1073/pnas.2422633122" in study["answer"]
        assert not catalog


def test_informal_phrasing_and_chinese_attributes_do_not_lose_constraints(settings, catalog):
    with ResearchRuntime(settings) as rt:
        assert rt.turn("a", "品牌")["error"]["code"] == "clarification_needed"
        assert rt.turn("a", "电动车有什么好处？")["topic"] == "electric vehicles"
        assert "charging" in rt.turn("a", "它们的缺点呢？")["answer"]
        for q in ("What brands are there?", "Can you give me some examples of electric car brands?",
                  "电动车有哪些品牌？"):
            result = rt.turn("a", q)
            assert result["topic"] == "electric vehicles"
            assert all(name in result["answer"] for name in ("Tesla", "Nissan", "Ford"))
        for q in ("What models does Tesla make?", "特斯拉有哪些车型？"):
            assert "Model 3" in rt.turn("a", q)["answer"]
        for q in ("特斯拉在马来西亚的价格", "Tesla Model 9"):
            assert rt.turn("a", q)["error"]["code"] == "no_results"
        assert not catalog


def test_personal_goal_keeps_financial_intent(settings):
    from app.literature import paper_query
    from app.llm import LanguageModel
    from app.tools.papers import publication

    query, _, _ = paper_query("how to be rich", "", LanguageModel(settings), [])
    assert "finance" in query and "rich" not in query.split()
    for title in ("Performance of the LHCb RICH detector", "Nickel rich layered oxide cathodes",
                  "A rich landscape of affordances"):
        assert publication({"title": [title], "DOI": "10.1234/test"},
                           "crossref", query, None) is None
    assert publication({"title": ["Personal finance and wealth accumulation"],
                        "DOI": "10.1234/wealth"}, "crossref", query, None)
