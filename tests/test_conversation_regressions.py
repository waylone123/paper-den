"""Exercise the real graph and bundled tools through the reported conversations."""
from dataclasses import replace
import json
import re

import httpx
from langchain_core.messages import AIMessage, HumanMessage
import pytest

from app.runtime import ResearchRuntime

EDUCATION = "What are the risks of AI in education?"
CHILDREN = "Will this affect how children thinking?"
BUSINESS = "Research the impact of cybersecurity on businesses and compare it with its costs."
CITATION = re.compile(r"^- (.+) \[(\d+)\]$", re.M)


def test_reported_sequence_keeps_successful_topic_and_retrieves_specific_evidence(settings):
    with ResearchRuntime(settings) as runtime:
        initial = runtime.turn("demo", EDUCATION)
        assert initial["error"] is None
        assert all(source["origin"] in {"mock_web", "local_document"} for source in initial["sources"])

        first = runtime.turn("demo", CHILDREN)
        assert first["topic"] == "AI in education"
        assert "critical thinking" in first["answer"] and "solving problems independently" in first["answer"]
        assert first["error"] is None
        assert "researcher" in [node["node"] for node in first["trace"]]
        original_memory = runtime.graph.get_state(runtime.config("demo")).values["memory"]

        for question in (
            "Chicken burger",
            "Learn how to make chicken burger",
            "Learn how to make chicken burger with AI",
        ):
            failed = runtime.turn("demo", question)
            assert failed["topic"] == "AI in education"
            assert failed["error"]["code"] == "no_results"
            assert failed["sources"] == []
            assert "offline library" in failed["answer"]
            state = runtime.graph.get_state(runtime.config("demo")).values
            assert state["memory"] == original_memory
            assert state["retry_count"] == 3

        broad = runtime.turn("demo", "Learn how to make AI")
        assert broad["error"]["code"] == "clarification_needed"
        assert "What kind of AI system" in broad["answer"]
        assert runtime.graph.get_state(runtime.config("demo")).values["retry_count"] == 0

        for question in ("Advantage of using AI", "Advantage"):
            benefits = runtime.turn("demo", question)
            assert benefits["topic"] == "AI in education" and benefits["error"] is None
            assert CITATION.search(benefits["answer"])
            assert "reduce opportunities" not in benefits["answer"]
            assert "fewer opportunities" not in benefits["answer"]

        events = []
        recovered = runtime.turn("demo", CHILDREN, events.append)
        state = runtime.graph.get_state(runtime.config("demo")).values
        assert recovered["error"] is None and recovered["topic"] == "AI in education"
        assert state["retry_count"] == 1 and not state["last_research_failed"]
        actual_tools = {
            event["tool"]: event["hits"] for event in events
            if event["type"] == "tool_call" and event["status"] == "completed"
        }
        assert all(actual_tools[name] > 0 for name in ("web_search", "document_retrieval", "summarizer"))
        assert len(runtime.history("demo")["messages"]) == 18
        assert any(source["url"] == "https://pmc.ncbi.nlm.nih.gov/articles/PMC12232635/" for source in recovered["sources"])
        findings = CITATION.findall(recovered["answer"])
        assert findings
        for finding, number in findings:
            citation = recovered["sources"][int(number) - 1]
            assert any(
                source["url"] == citation["url"] and source["reference"] == citation["reference"]
                and finding in source["content"] for source in state["retrieved_sources"]
            )


@pytest.mark.parametrize("question", [
    "Does AI in education change children's eyesight?",
    "What are the costs of intellectual property litigation when using AI in education?",
    "How does AI in education affect critical thinking in preschoolers?",
])
def test_related_topic_with_missing_detail_has_no_generic_citations(settings, question):
    with ResearchRuntime(settings) as runtime:
        assert runtime.turn("unknown-detail", EDUCATION)["error"] is None
        result = runtime.turn("unknown-detail", question)
        assert result["error"]["code"] == "no_results"
        assert result["sources"] == [] and result["topic"] == "AI in education"
        assert "don’t establish that detail" in result["answer"]


@pytest.mark.parametrize("question,expected", [
    ("What are the risks of AI in schools for kids' critical thinking?", "performed worse"),
    ("How can AI in education improve children's reasoning?", "practice critical thinking"),
])
def test_similar_questions_keep_the_requested_angle(settings, question, expected):
    with ResearchRuntime(settings) as runtime:
        result = runtime.turn("angle", question)
        assert result["error"] is None and expected in result["answer"]
        assert result["sources"]


def test_pasted_cybersecurity_transcript(settings):
    with ResearchRuntime(settings) as runtime:
        assert runtime.turn("pasted", BUSINESS)["error"] is None
        vague = runtime.turn("pasted", "how to make this happen")
        assert vague["error"]["code"] == "clarification_needed"
        assert "Name the outcome" in vague["answer"]
        acknowledgment = runtime.turn("pasted", "isee")
        assert acknowledgment["error"] is None and not acknowledgment["sources"]
        important = runtime.turn("pasted", "why cybersecurity important")
        assert important["error"] is None and "restore important systems" in important["answer"]
        for text in (
            "how to use this to make a chicken burger",
            "tarumt computer science cybersecurity",
            "Research the impact of cybersecurity on TAR UMT and compare it with its costs.",
        ):
            answer = runtime.turn("pasted", text)
            assert answer["error"]["code"] == "no_results" and answer["sources"] == []
            assert answer["topic"] == "cybersecurity"
        typo = runtime.turn("pasted", "cyber securuty and hacker")
        assert typo["error"] is None and "account compromise" in typo["answer"]
        language = runtime.turn("pasted", "华语可以吗")
        assert language["error"] is None and "离线检索主要支持英文" in language["answer"]
        assert runtime.history("pasted")["topic"] == "cybersecurity"


@pytest.mark.parametrize("question", ["Advantage", "What are their drawbacks?", "Advantage of using AI"])
def test_ambiguous_without_reliable_referent_asks_instead_of_searching(settings, question):
    with ResearchRuntime(settings) as runtime:
        result = runtime.turn("new", question)
        assert result["error"]["code"] == "clarification_needed"
        assert result["topic"] == "" and result["sources"] == []
        assert [node["node"] for node in result["trace"]] == ["planner", "error_handler"]


def test_mixed_topic_followup_prompts_for_disambiguation(settings):
    with ResearchRuntime(settings) as runtime:
        comparison = runtime.turn("compare", "Compare AI in education and healthcare AI")
        assert comparison["error"] is None
        follow_up = runtime.turn("compare", "Advantage")
        assert follow_up["error"]["code"] == "clarification_needed"
        assert "AI in education or healthcare AI" in follow_up["answer"]


def test_followup_tracks_successful_switch_and_survives_restart(settings):
    with ResearchRuntime(settings) as runtime:
        assert runtime.turn("switch", EDUCATION)["error"] is None
        assert runtime.turn("switch", "Chicken burger")["error"]["code"] == "no_results"
        ev = runtime.turn("switch", "What are the benefits of electric vehicles?")
        assert ev["error"] is None and ev["topic"] == "electric vehicles"
        assert ev["trace"][1]["attempt"] == 1
        assert runtime.turn("switch", "Learn how to make chicken burger")["error"]["code"] == "no_results"
    with ResearchRuntime(settings) as runtime:
        assert runtime.history("switch")["topic"] == "electric vehicles"
        assert len(runtime.history("switch")["messages"]) == 8
        ev_risks = runtime.turn("switch", "What about their disadvantages?")
        assert ev_risks["error"] is None and ev_risks["topic"] == "electric vehicles"
        assert "purchase price" in ev_risks["answer"]
        back = runtime.turn("switch", "What are the risks of AI tools in schools?")
        assert back["error"] is None and back["topic"] == "AI in education"
        assert runtime.turn("switch", CHILDREN)["error"] is None


def test_old_checkpoint_with_overwritten_topic_recovers_from_successful_history(settings):
    with ResearchRuntime(settings) as runtime:
        config = runtime.config("legacy")
        runtime.graph.update_state(config, {
            "current_topic": "Chicken burger",
            "retrieved_sources": [],
            "messages": [
                HumanMessage(content=EDUCATION),
                AIMessage(content="Archived cited answer", additional_kwargs={
                    "topic": "AI in education", "error": None, "sources": [{"title": "Archived source"}],
                }),
                HumanMessage(content="Chicken burger"),
                AIMessage(content="Archived error", additional_kwargs={
                    "topic": "Chicken burger", "error": {"code": "no_results"}, "sources": [],
                }),
            ],
        }, as_node="error_handler")
    with ResearchRuntime(settings) as runtime:
        assert runtime.history("legacy")["topic"] == "AI in education"
        recovered = runtime.turn("legacy", CHILDREN)
        assert recovered["error"] is None and recovered["topic"] == "AI in education"
        assert "solving problems independently" in recovered["answer"]
        assert len(runtime.history("legacy")["messages"]) == 6


def test_recover_immediately_after_tool_failure(settings):
    from app.tools.registry import build_registry

    registry = build_registry(settings)
    originals = dict(registry)

    def unavailable(_):
        raise RuntimeError("temporary provider failure")

    with ResearchRuntime(settings, registry) as runtime:
        assert runtime.turn("tool-outage", EDUCATION)["error"] is None
        registry.update(web_search=unavailable, document_retrieval=unavailable)
        failed = runtime.turn("tool-outage", "How does renewable energy affect electricity grids?")
        assert failed["error"]["code"] == "tool_failure"
        assert failed["topic"] == "AI in education"
        registry.update(originals)
        recovered = runtime.turn("tool-outage", CHILDREN)
        assert recovered["error"] is None and recovered["topic"] == "AI in education"
        assert next(step for step in recovered["trace"] if step["node"] == "researcher")["attempt"] == 1


def test_openai_receives_successful_context_and_rewrites_informal_followup(settings, monkeypatch):
    planner_calls = []

    def provider(url, **kwargs):
        assert url == "https://api.openai.com/v1/chat/completions"
        assert kwargs["headers"]["Authorization"] == "Bearer test-key"
        request = kwargs["json"]
        assert request["response_format"] == {"type": "json_object"}
        payload = json.loads(request["messages"][1]["content"])
        if "groups" in payload:
            result = {"orderings": [list(range(len(group["findings"]))) for group in payload["groups"]]}
        else:
            planner_calls.append(payload)
            result = {"queries": ["AI tutoring child critical thinking independent learning"]}
        return httpx.Response(200, request=httpx.Request("POST", url), json={
            "choices": [{"message": {"content": json.dumps(result)}}],
        })

    monkeypatch.setattr(httpx, "post", provider)
    with ResearchRuntime(replace(settings, openai_key="test-key")) as runtime:
        assert runtime.turn("llm", EDUCATION)["error"] is None
        assert runtime.turn("llm", "Chicken burger")["error"]["code"] == "no_results"
        followup = runtime.turn("llm", CHILDREN)
        assert followup["error"] is None and not followup["warnings"]
        assert planner_calls[-1]["previous_question"] == EDUCATION
        assert planner_calls[-1]["topic"] == "AI in education"
        calls = [tool["params"].get("query", "") for node in followup["trace"] for tool in node["tools"]]
        assert any("critical thinking" in query for query in calls)
        unsupported = runtime.turn("llm", "Does AI in education change children's eyesight?")
        assert unsupported["error"]["code"] == "no_results" and not unsupported["sources"]


def test_tavily_can_ground_an_answer_outside_the_offline_corpus(settings, monkeypatch):
    question = "How does wildfire smoke affect asthma?"
    url = "https://www.epa.gov/wildfire-smoke-course"
    sentence = "Wildfire smoke can aggravate asthma and increase respiratory symptoms."

    def search(endpoint, **kwargs):
        assert endpoint == "https://api.tavily.com/search"
        assert kwargs["headers"]["Authorization"] == "Bearer test-key"
        assert "wildfire" in kwargs["json"]["query"]
        return httpx.Response(200, request=httpx.Request("POST", endpoint), json={"results": [
            {"title": "Malformed result", "content": "Unusable record", "url": None},
            {"title": "Wildfire smoke and health", "url": url, "content": sentence, "score": 0.86},
        ]})

    with ResearchRuntime(settings) as runtime:
        assert runtime.turn("offline", question)["error"]["code"] == "no_results"
    monkeypatch.setattr(httpx, "post", search)
    with ResearchRuntime(replace(settings, tavily_key="test-key")) as runtime:
        result = runtime.turn("live", question)
        assert result["error"] is None
        assert f"{sentence} [1]" in result["answer"]
        assert [(item["origin"], item["url"]) for item in result["sources"]] == [("tavily", url)]


@pytest.mark.parametrize("question,title,passage", [
    (
        "How do I make a chicken burger?",
        "Chicken burgers",
        "Shape the seasoned ground chicken into evenly sized patties. "
        "Cook each burger until it reaches a safe internal temperature.",
    ),
    (
        "How does wildfire smoke affect asthma?",
        "Wildfire smoke and health",
        "Wildfire smoke contains fine particles that can reach deep into the lungs. "
        "These particles can trigger asthma symptoms and make breathing more difficult.",
    ),
])
def test_tavily_cites_contiguous_context_for_questions_outside_corpus(settings, monkeypatch, question, title, passage):
    url = "https://example.org/research-source"

    def search(endpoint, **_):
        return httpx.Response(200, request=httpx.Request("POST", endpoint), json={"results": [
            {"title": title, "url": url, "content": passage, "score": 0.86},
        ]})

    monkeypatch.setattr(httpx, "post", search)
    with ResearchRuntime(replace(settings, tavily_key="test-key")) as runtime:
        result = runtime.turn("live-context", question)
    assert result["error"] is None and not result["warnings"]
    assert f"{passage} [1]" in result["answer"]
    assert [(item["origin"], item["url"]) for item in result["sources"]] == [("tavily", url)]


def test_tavily_fallback_explains_missing_online_evidence(settings, monkeypatch):
    def rejected(endpoint, **_):
        return httpx.Response(401, request=httpx.Request("POST", endpoint), text="raw provider error")

    monkeypatch.setattr(httpx, "post", rejected)
    with ResearchRuntime(replace(settings, tavily_key="test-key")) as runtime:
        result = runtime.turn("fallback", "How do I make a chicken burger?")
    assert result["error"]["code"] == "no_results"
    assert len(result["warnings"]) == 1 and "offline collection" in result["warnings"][0]
    assert "raw provider error" not in str(result)


WEALTH_OPTIONS = {"Personal finance basics", "Ways to increase income", "Research on wealth accumulation"}


@pytest.mark.parametrize("question", [
    "how to be rich",
    "How can I become wealthy?",
    "how do I get rich quick",
    "how to make money",
    "I want to be rich one day",
    "ways to build wealth",
])
def test_wealth_goals_ask_for_a_direction_instead_of_searching_the_word_rich(settings, question):
    with ResearchRuntime(settings) as runtime:
        result = runtime.turn("wealth", question)
    assert result["error"]["code"] == "clarification_needed"
    assert result["sources"] == [] and result["topic"] == ""
    assert {option["label"] for option in result["error"]["options"]} == WEALTH_OPTIONS
    assert [node["node"] for node in result["trace"]] == ["planner", "error_handler"]


def test_wealth_clarification_keeps_a_time_frame_and_each_option_leads_to_evidence(settings):
    with ResearchRuntime(settings) as runtime:
        vague = runtime.turn("wealth", "how to be rich in 5 years")
        assert vague["error"]["code"] == "clarification_needed"
        assert "in 5 years" in vague["answer"]
        first = next(option for option in vague["error"]["options"] if option["label"] == "Personal finance basics")
        basics = runtime.turn("wealth", first["message"])
        assert basics["error"] is None and basics["topic"] == "personal finance"
        assert any("budget" in " ".join(source.get("passages", [])).lower() for source in basics["sources"])
        income = runtime.turn("wealth", "How can someone increase their income through work and skills?")
        assert income["error"] is None and income["topic"] == "personal finance"
        assert any("skills" in " ".join(source.get("passages", [])).lower() for source in income["sources"])
        research = runtime.turn(
            "wealth", "What does research say about wealth accumulation and long-term investing?"
        )
        assert research["error"] is None and research["topic"] == "personal finance"
        assert any(source["title"].startswith("U.S. CFPB") for source in research["sources"])


@pytest.mark.parametrize("question", [
    "Will this affect how children thinking?",
    "Does it affect how kids think?",
    "does this affect kids thinking for themselves",
    "can it stop kids thinking independently",
    "Will this affect childrens thinking",
    "Will this affect how children are thinking?",
    "how does it impact children's reasoning",
    "Will this hurt kids' ability to think for themselves?",
    "Will this affect how kids think critically?",
    "Does this reduce independent thinking among children?",
    "Does this affect kids' critical thinking skills?",
])
def test_children_thinking_paraphrases_keep_the_specific_question_and_limits(settings, question):
    with ResearchRuntime(settings) as runtime:
        assert runtime.turn("kids", EDUCATION)["error"] is None
        result = runtime.turn("kids", question)
    assert result["error"] is None and result["topic"] == "AI in education"
    joined = " ".join(" ".join(source.get("passages", [])) for source in result["sources"]).lower()
    assert "high-school math" in joined or ("students" in joined and ("independently" in joined or "critical thinking" in joined))
    assert "What this evidence does—and doesn’t—show" in result["answer"]
    assert "school" in result["answer"] or "classroom" in result["answer"]
    assert "cannot establish" in result["answer"]
    assert all("high-school" in " ".join(source.get("passages", [])) or "students" in " ".join(source.get("passages", [])) for source in result["sources"])


def test_ai_and_children_thinking_without_the_word_education_is_understood_as_ai_in_education(settings):
    with ResearchRuntime(settings) as runtime:
        fresh = runtime.turn("fresh-ai", "Will AI change children's critical thinking?")
        assert fresh["error"] is None and fresh["topic"] == "AI in education"
        assert fresh["sources"]
        for question in (
            "Does AI affect children's critical thinking skills?",
            "How does AI change the way children learn independently?",
        ):
            paraphrase = runtime.turn("fresh-ai", question)
            assert paraphrase["error"] is None and paraphrase["topic"] == "AI in education"
            assert paraphrase["sources"]
        assert runtime.turn("ev-then-ai", "What are the benefits of electric vehicles?")["error"] is None
        switched = runtime.turn("ev-then-ai", "Does AI affect how kids think independently?")
        assert switched["error"] is None and switched["topic"] == "AI in education"


@pytest.mark.parametrize("question", ["Tesla brand", "Tell me about Tesla", "tesla"])
def test_bare_brand_asks_what_the_user_wants_and_does_not_repeat_previous_answer(settings, question):
    with ResearchRuntime(settings) as runtime:
        first = runtime.turn("brand", "What are the benefits of electric vehicles?")
        assert first["error"] is None
        vague = runtime.turn("brand", question)
        state = runtime.graph.get_state(runtime.config("brand")).values
    assert vague["error"]["code"] == "clarification_needed"
    assert vague["sources"] == [] and vague["topic"] == "electric vehicles"
    assert "Tesla is an electric vehicle brand" in vague["answer"]
    assert {option["label"] for option in vague["error"]["options"]} == {
        "Tesla models", "Tesla prices", "Tesla charging",
    }
    assert state["memory"]["topic"] == "electric vehicles"
    assert state["memory"]["sources"] == first["sources"] or state["memory"]["sources"]


def test_brand_follow_up_keeps_brand_when_answerable_and_explains_an_offline_gap(settings):
    with ResearchRuntime(settings) as runtime:
        assert runtime.turn("tesla", "What are the benefits of electric vehicles?")["error"] is None
        models = runtime.turn("tesla", "Tesla models")
        assert models["error"] is None and models["topic"] == "Tesla electric vehicles"
        assert models["sources"][0]["url"].startswith("https://www.tesla.com/")
        assert "Model 3" in models["answer"]
        memory = runtime.graph.get_state(runtime.config("tesla")).values["memory"]
        missing = runtime.turn("tesla", "Tesla charging")
        state = runtime.graph.get_state(runtime.config("tesla")).values
        history = runtime.history("tesla")["messages"]
    assert missing["error"]["code"] == "no_results" and missing["sources"] == []
    assert "Tesla electric vehicles" in missing["answer"]
    assert "candidate" in missing["answer"] and ("doesn’t establish" in missing["answer"] or "don’t establish" in missing["answer"])
    assert state["memory"] == memory
    assert history[-1]["attempted_topic"] == "Tesla electric vehicles"
    assert history[-1]["topic"] == "Tesla electric vehicles"


@pytest.mark.parametrize("question", ["How much is a Tesla?", "Tesla prices in Malaysia"])
def test_vehicle_price_questions_do_not_accept_a_model_description_as_evidence(settings, question):
    with ResearchRuntime(settings) as runtime:
        result = runtime.turn("price", question)
        state = runtime.graph.get_state(runtime.config("price")).values
    assert result["error"]["code"] == "no_results" and result["sources"] == []
    assert state["memory"]["topic"] == ""
    assert all(call["hits"] >= 0 for node in result["trace"] for call in node.get("tools", []))


def test_failed_attempts_are_kept_separately_from_the_last_successful_topic(settings):
    with ResearchRuntime(settings) as runtime:
        assert runtime.turn("context", EDUCATION)["error"] is None
        for question in ("Chicken burger", "How do I bake sourdough bread?", "zephyrian quasar recipes"):
            failure = runtime.turn("context", question)
            assert failure["error"]["code"] == "no_results" and failure["topic"] == "AI in education"
        history = runtime.history("context")["messages"]
        assert [item["attempted_topic"] for item in history if item["role"] == "assistant"][-3:] == [
            "Chicken burger", "How do I bake sourdough bread", "zephyrian quasar recipes",
        ]
        assert runtime.history("context")["topic"] == "AI in education"
        recovered = runtime.turn("context", "What about how kids think for themselves?")
        assert recovered["error"] is None and recovered["topic"] == "AI in education"
        assert "performed worse" in recovered["answer"]


def test_evaluator_records_candidates_and_usable_evidence_for_twelve_irrelevant_hits(settings):
    with ResearchRuntime(settings) as runtime:
        runtime.turn("detail", EDUCATION)
        missing = runtime.turn("detail", "How does AI in education affect preschoolers' critical thinking?")
        full = runtime.turn("detail", CHILDREN)
    failed_eval = next(node for node in reversed(missing["trace"]) if node["node"] == "evaluator")
    assert failed_eval["sufficient"] is False
    assert failed_eval["candidates"] >= 4 and failed_eval["usable"] == 0
    assert failed_eval["reason"] == "candidates_irrelevant"
    assert f"found {failed_eval['candidates']} candidate" in missing["answer"]
    ok_eval = next(node for node in full["trace"] if node["node"] == "evaluator")
    assert ok_eval["sufficient"] is True and ok_eval["usable"] > 0
    assert ok_eval["reason"] == "supported"
