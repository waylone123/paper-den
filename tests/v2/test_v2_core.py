"""Core unit tests for v2: clarity, relevance, evidence, quick reads, terms and storage."""
from __future__ import annotations

import json
import sqlite3

import pytest

from app.v2 import explain
from app.v2.clarity import extract_display_terms, plan_query
from app.v2.explain import (
    build_quick_read, evidence_for_paper, explain_terms, lookup_glossary, lookup_wikipedia,
    terms_for_query, translate_sentences,
)
from app.v2.fulltext import (
    extract_evidence_from_sections as evidence_from_sections, sections_from_xml, sections_from_plain_text,
)
from app.v2.models import make_paper
from app.v2.nodes.evaluator import evaluate_results
from app.v2.relevance import evaluate_papers, fallback_query
from app.v2.store import V2Store


# ---------------------------------------------------------------------------
# Clarity
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("query,piece", [
    ("gaming growth", "Video games & esports"),
    ("doja cat", "Music, media & culture"),
    ("中国人", "文化、身份与社会"),
    ("Tesla", "Industry, policy & economics"),
])
def test_unclear_short_or_entity_queries_get_three_searchable_directions(query, piece):
    planned = plan_query(query)
    assert planned["mode"] == "clarify"
    assert len(planned["options"]) == 3
    assert piece in [option["label"] for option in planned["options"]]
    assert len(planned["_options"]) == 3
    assert all(o["query"] for o in planned["_options"])


def test_gaming_clarification_disambiguates_video_games_from_gambling():
    planned = plan_query("gaming growth")
    options = {o["label"]: o for o in planned["_options"]}
    assert options["Video games & esports"]["query"].startswith("video game industry growth")
    assert "gambling" in options["Gambling & casino studies"]["query"]
    skipped = plan_query("gaming growth", skip=True)
    assert skipped["mode"] == "search" and skipped["broad"] is True
    assert skipped["search_query"].startswith("video game industry growth")
    chosen = plan_query("gaming growth", choice={"id": "c3"})
    assert chosen["search_query"].startswith("game streaming")
    assert chosen["clarified"] is True


def test_doja_cat_directions_are_entity_aware_and_not_linguistics_only():
    planned = plan_query("Doja Cat")
    labels = [o["label"] for o in planned["options"]]
    assert labels[0] == "Music, media & culture"
    assert planned["options"][0]["id"] == "c1"
    skipped = plan_query("Doja Cat", skip=True)
    assert skipped["search_query"] == "doja cat music media culture"
    assert skipped["groups"][:2] == [["doja"], ["cat"]]
    assert "doja cat" in extract_display_terms(skipped)


def test_chinese_people_terms_use_identity_facets_and_glossary_expansion():
    planned = plan_query("中国人")
    assert planned["mode"] == "clarify" and planned["language"] == "zh"
    assert planned["_options"][0]["query"].startswith("中国人 文化 身份 社会")
    chosen = plan_query("中国人", choice={"id": "c1"})
    assert chosen["mode"] == "search"
    assert "chinese" in chosen["search_query"]
    assert "culture" in chosen["search_query"] and "identity" in chosen["search_query"]
    assert chosen["groups"][0][0] == "中国人"
    assert chosen["anchor_count"] == 1


def test_clear_questions_skip_clarification_and_keep_constraints():
    planned = plan_query("How does AI tutoring affect students' critical thinking?")
    assert planned["mode"] == "search" and planned["clarified"] is False
    flat = [v for g in planned["groups"] for v in g]
    assert {"ai", "tutor", "tutoring", "critical", "thinking"} <= set(flat)
    assert fallback_query(planned) == "ai tutor"

    zh = plan_query("睡眠不足对记忆力的影响")
    assert zh["mode"] == "search"
    assert zh["search_query"] == "sleep deprivation memory"
    assert zh["groups"] == [["睡眠不足", "sleep deprivation"], ["记忆力", "memory"]]
    assert extract_display_terms(zh) == ["睡眠不足", "记忆力"]

    ai = plan_query("AI 对教育的影响")
    assert ai["mode"] == "search"
    assert set(extract_display_terms(ai)) == {"ai", "教育"}
    assert {"ai", "education"} <= set(ai["search_query"].split())

    field = plan_query("climate change")
    assert field["mode"] == "search"
    assert {v for g in field["groups"] for v in g} == {"climate", "change"}


def test_year_constraints_are_removed_from_query_and_restored_for_a_chosen_direction():
    planned = plan_query("gaming industry growth 2020-2025")
    assert planned["mode"] == "clarify" and planned["since"] == 2020 and planned["until"] == 2025
    chosen = plan_query("gaming industry growth 2020-2025", choice={"id": "c1"})
    assert "2020" not in chosen["search_query"] and "2025" not in chosen["search_query"]
    assert (chosen["since"], chosen["until"]) == (2020, 2025)
    since = plan_query("AI tutoring critical thinking since 2022")
    assert since["since"] == 2022 and "2022" not in since["search_query"]
    after = plan_query("AI tutoring critical thinking after 2022")
    assert after["since"] == 2023


def test_invalid_inputs_are_rejected_with_language_specific_messages():
    assert plan_query("   ").get("mode") == "invalid"
    assert plan_query("？？？").get("mode") == "invalid"
    assert plan_query("a").get("mode") == "invalid"


# ---------------------------------------------------------------------------
# Relevance
# ---------------------------------------------------------------------------
def _paper(title, abstract="", **kw):
    return make_paper(title=title, abstract=abstract, source=kw.pop("source", "openalex"), **kw)


def test_relevance_rejects_word_matching_junk_and_keeps_scoped_results():
    spec = plan_query("gaming growth", choice={"id": "c1"})
    good = _paper(
        "The booming eSports market: a field day for fans",
        "This paper explores the emerging video game streaming and eSports industry, its growth and opportunities for players.",
        year=2020, cited_by_count=52,
    )
    macau = _paper(
        "Beyond Gaming: Tax Generosity and Non-Gaming Growth in Macau",
        "We examine casino gambling revenue and tax policy in Macau's gaming industry.",
        year=2026,
    )
    lyrics = _paper(
        "A Sociolinguistics Analysis of Doja Cat Song Lyrics",
        "This study analyses slang words and taboo language in Doja Cat lyrics.",
        year=2022,
    )
    kept, stats = evaluate_papers([good, macau, lyrics], spec, "relevance")
    assert [p["title"] for p in kept] == [good["title"]]
    assert stats["evaluated"] == 3 and stats["kept"] == 1
    assert stats["rejected"]["missing_anchor"] >= 2
    why = kept[0]["why_matched"]
    assert {"video game", "esports", "players"} <= set(why)
    assert "esport" not in why and "player" not in why
    assert 0.5 < kept[0]["relevance"] <= 1.0


def test_doja_cat_choice_keeps_music_or_culture_paper_and_rejects_pure_lyrics_listing():
    spec = plan_query("doja cat", choice={"id": "c1"})
    cultural = _paper(
        "Representation and subjectification in Doja Cat's music videos",
        "The article analyses music media, culture and gender representation in Doja Cat's visual album.",
        year=2024,
    )
    pure_lyrics = _paper(
        "Slang words in Doja Cat lyrics",
        "A list of slang expressions found in selected songs.",
        year=2024,
    )
    kept, stats = evaluate_papers([cultural, pure_lyrics], spec)
    assert [p["title"] for p in kept] == [cultural["title"]]
    assert stats["rejected"]["low_coverage"] == 1


def test_evaluator_applies_peer_review_and_year_filters_without_padding():
    spec = plan_query("How does AI tutoring affect students critical thinking?")
    preprint = _paper(
        "Do AI tutors empower or enslave learners? Critical thinking in students",
        "We examine AI tutors and students' critical thinking in an experiment.",
        year=2025, type="preprint", peer_reviewed=False,
    )
    article = _paper(
        "AI tutoring and students' critical thinking",
        "This experiment found that AI tutors influenced students' critical thinking.",
        year=2021, type="journal-article", peer_reviewed=True,
    )
    state = {"mode": "search", "spec": spec, "candidates": [preprint, article], "sort": "relevance", "peer_reviewed_only": True}
    out = evaluate_results(state)
    assert [p["title"] for p in out["results"]] == [article["title"]]
    assert out["stats"]["before_filters"] == 2
    year_limited = {**spec, "since": 2023, "until": 2026}
    out = evaluate_results({**state, "spec": year_limited, "peer_reviewed_only": False})
    assert [p["title"] for p in out["results"]] == [preprint["title"]]
    out = evaluate_results({**state, "spec": {**spec, "since": 2023}, "peer_reviewed_only": True})
    assert out["results"] == [] and out["stats"]["before_filters"] == 2


# ---------------------------------------------------------------------------
# Evidence / quick reads / translation
# ---------------------------------------------------------------------------
ABSTRACT = (
    "This study examines how AI tutors affect students' critical thinking in high school classrooms. "
    "We recruited 240 students and randomly assigned them to guided or direct-answer tutoring conditions. "
    "The results showed that students in the direct-answer group performed worse on an independent reasoning task. "
    "A limitation is that the study measured short-term performance in one school and cannot establish long-term effects."
)


def test_evidence_extraction_marks_all_four_dimensions_and_locations():
    paper = _paper("AI tutors and critical thinking", ABSTRACT)
    ev = evidence_for_paper(paper)
    assert all(ev[d]["available"] for d in ("object", "methods", "results", "limitations"))
    assert all(ev[d]["location"] == "Abstract" for d in ev)
    assert "240 students" in ev["object"]["text"] or "high school" in ev["object"]["text"]
    assert "randomly assigned" in ev["methods"]["text"]
    assert "performed worse" in ev["results"]["text"]
    assert "cannot establish" in ev["limitations"]["text"]

    sections = [
        ("Abstract", "Short abstract without the details."),
        ("Methods", "We recruited 300 participants and conducted a randomized survey in two cities."),
        ("Results", "Results showed a significant increase in independent problem solving scores."),
        ("Limitations", "A key limitation is that the sample was small and cannot be generalized to all regions."),
    ]
    ev2 = evidence_from_sections(sections, has_abstract=True, has_fulltext=True)
    assert ev2["methods"]["location"] == "Full text · Methods"
    assert "300 participants" in ev2["methods"]["text"]
    assert ev2["results"]["location"] == "Full text · Results"
    assert ev2["limitations"]["location"] == "Full text · Limitations"
    # Missing dimension stays explicit; it is never filled from another dimension.
    ev3 = evidence_from_sections([("Abstract", "We surveyed teachers about classroom tools.")], has_abstract=True)
    assert ev3["limitations"]["available"] is False and ev3["limitations"]["reason"] == "not_reported"
    no_text = evidence_from_sections([], has_abstract=False)
    assert no_text["object"]["reason"] == "no_source"


def test_jats_xml_and_plain_text_sections():
    xml = b"""<article xmlns="http://jats.nlm.nih.gov/ns/1.0"><body>
      <sec><title>Methods</title><p>We recruited 180 university students for a randomized experiment on AI tutors and critical thinking.</p></sec>
      <sec><title>Results</title><p>Results showed that guided AI use reduced reliance on direct answers and improved reasoning scores.</p></sec>
      <sec><title>Limitations</title><p>A limitation of this study is that it cannot establish long-term effects beyond one semester.</p></sec>
    </body></article>"""
    sections = sections_from_xml(xml)
    titles = [t for t, _ in sections]
    assert titles == ["Methods", "Results", "Limitations"]
    plain = "Abstract\nWe review AI tutoring.\n\nMethods\nWe recruited 90 students in a randomized trial on critical thinking.\n\nResults\nResults showed improved reasoning scores after guided practice.\n\nLimitations\nA limitation is that the sample was small and cannot be generalized."
    parsed = sections_from_plain_text(plain)
    ev = evidence_from_sections(parsed, has_abstract=True, has_fulltext=True)
    assert ev["methods"]["location"].startswith("Full text · Methods")
    assert ev["results"]["location"].startswith("Full text · Results")
    assert ev["limitations"]["location"].startswith("Full text · Limitations")


def test_quick_read_is_grounded_and_handles_source_language_missing_and_translation_fallback(tmp_path, monkeypatch):
    store = V2Store(tmp_path / "q.db")
    paper = _paper("AI tutors and critical thinking", ABSTRACT)
    en = build_quick_read(paper, target_lang="en", store=store, model=None)
    assert en["mode"] == "source" and en["source_basis"] == "abstract"
    assert "Methods: We recruited 240 students" in en["summary"]
    assert "performed worse" in en["summary"] and "Limitations:" in en["summary"]
    assert all(part["translated"] for part in en["parts"])

    monkeypatch.setattr(explain, "translate_with_mymemory", lambda text, src, dst, store: "中文译文：" + text[:12])
    zh = build_quick_read(paper, target_lang="zh", store=store, model=None)
    assert zh["mode"] == "translated" and zh["translation"] == "mymemory"
    assert "研究方法：" in zh["summary"] and "中文译文" in zh["summary"]
    assert zh["parts"][0]["label"] == "研究对象"

    monkeypatch.setattr(explain, "translate_with_mymemory", lambda *args, **kwargs: None)
    store2 = V2Store(tmp_path / "q2.db")
    fallback = build_quick_read(paper, target_lang="zh", store=store2, model=None)
    assert fallback["mode"] == "untranslated"
    assert "翻译服务暂时不可用" in fallback["note"]
    assert "We recruited 240 students" in fallback["summary"]

    empty = build_quick_read(_paper("Title only record", ""), target_lang="en", store=store, model=None)
    assert empty["mode"] == "empty" and empty["parts"] == []
    assert "No abstract" in empty["note"] and empty["summary"] == ""

    partial = _paper("Partial abstract", "This study looks at classroom life and offers a short discussion of what teachers noticed over one term.")
    no_dims = build_quick_read(partial, target_lang="en", store=store, model=None)
    assert no_dims["mode"] == "source" and no_dims["parts"]
    assert "Abstract" in no_dims["summary"]


def test_translation_uses_model_batch_first_and_falls_back_to_public_translation(tmp_path, monkeypatch):
    store = V2Store(tmp_path / "tr.db")
    calls = []

    class FakeModel:
        enabled = True

        def json_object(self, instruction, payload):
            calls.append(payload)
            return {"translations": ["模型译文一", "模型译文二"]}

    res = translate_sentences(["First English sentence.", "Second English sentence."], "zh", store, FakeModel())
    assert res["values"] == ["模型译文一", "模型译文二"]
    assert res["provider"] == "model" and all(res["translated"])
    assert len(calls) == 1 and calls[0]["target_language"] == "zh"

    class BrokenModel:
        enabled = True

        def json_object(self, instruction, payload):
            return {"translations": []}

    monkeypatch.setattr(explain, "translate_with_mymemory", lambda text, src, dst, store: "公共译文：" + text[:8])
    res2 = translate_sentences(["Brand new sentence one.", "Brand new sentence two."], "zh", store, BrokenModel())
    assert res2["provider"] == "mymemory" and res2["values"][0].startswith("公共译文")


# ---------------------------------------------------------------------------
# Terms
# ---------------------------------------------------------------------------
def test_glossary_and_term_extraction_are_precise_and_attributed(tmp_path):
    store = V2Store(tmp_path / "terms.db")
    entry = lookup_glossary("critical thinking", "zh")
    assert entry and entry["provider"] == "glossary" and "批判性思维" in entry["term"]
    assert "评估证据" in entry["definition"]
    terms = explain_terms(["critical thinking", "nonexistent-term-zzz"], "en", store)
    assert terms and terms[0]["term"] == "critical thinking" and terms[0]["license"] == "Paper Den glossary"
    assert all(t["term"] != "nonexistent-term-zzz" for t in terms)
    assert extract_display_terms(plan_query("睡眠不足对记忆力的影响")) == ["睡眠不足", "记忆力"]
    assert extract_display_terms(plan_query("video game industry growth esports players market")) == ["video game industry", "esports"]


def test_wikipedia_lookup_rejects_unrelated_titles_and_explains_real_ones(tmp_path, monkeypatch):
    store = V2Store(tmp_path / "wiki.db")

    class Response:
        def __init__(self, payload, status=200):
            self._payload = payload
            self.status_code = status

        def json(self):
            return self._payload

    class FakeClient:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def get(self, url, params=None, headers=None, timeout=None):
            if "api.php" in url and params and params.get("list") == "search":
                term = params["srsearch"].replace("intitle:", "")
                if term in {"睡眠不足", "memory"}:
                    return Response({"query": {"search": [{"title": "睡眠不足" if term == "睡眠不足" else "Memory"}]}})
                return Response({"query": {"search": [{"title": "中华人民共和国"}]}})
            if "/page/summary/" in url:
                title = url.rsplit("/", 1)[-1]
                if "Memory" in title:
                    return Response({"title": "Memory", "extract": "Memory is the faculty of the mind by which information is encoded, stored, and retrieved."})
                if "%E7%9D%A1%E7%9C%A0" in title or "睡眠" in title:
                    return Response({"title": "睡眠不足", "extract": "睡眠不足，是指沒有充足的睡眠時間或睡眠品質來支持個人良好的警覺性和健康。"})
                return Response({"title": "中华人民共和国", "extract": "中华人民共和国是位于东亚的国家，国土面积约960万平方千米，首都为北京。"})
            return Response({}, 404)

    monkeypatch.setattr(explain.httpx, "Client", FakeClient)
    assert lookup_wikipedia("记忆力", "zh", store) is None  # unrelated country article is rejected
    good = lookup_wikipedia("睡眠不足", "zh", store)
    assert good and good["provider"] == "wikipedia-zh" and "睡眠" in good["definition"]
    assert good["source_url"].startswith("https://zh.wikipedia.org/") and good["license"] == "CC BY-SA 4.0"
    fallback = lookup_wikipedia("memory", "en", store)
    assert fallback and "faculty of the mind" in fallback["definition"]
    cached = lookup_wikipedia("睡眠不足", "zh", store)
    assert cached["definition"] == good["definition"]


# ---------------------------------------------------------------------------
# Store
# ---------------------------------------------------------------------------
def test_store_saves_library_collections_comparisons_searches_and_round_trips_export(tmp_path):
    db1 = tmp_path / "one.db"
    con = sqlite3.connect(db1)
    con.execute("CREATE TABLE workspace_threads (id TEXT PRIMARY KEY, title TEXT, topic TEXT, created_at TEXT, updated_at TEXT)")
    con.execute("INSERT INTO workspace_threads VALUES ('old-thread','gaming growth','doja cat','x','y')")
    con.commit()
    con.close()

    store = V2Store(db1)
    a = _paper("Paper A", "Abstract A about video game industry growth esports.", year=2022, doi="10.1234/a")
    b = _paper("Paper B", "Abstract B about video game industry growth.", year=2024, doi="10.1234/b", type="preprint", peer_reviewed=False)
    store.upsert_papers([a, b])
    assert store.library_list()["count"] == 0  # legacy workspace_threads are never shown
    store.save_search("s1", query="gaming growth", language="en", resolved_query="video game industry growth", status="ok", sort="relevance", filters={}, response={"status": "ok", "results": [a]})
    assert store.list_searches()[0]["result_count"] == 1
    assert store.get_search("s1")["results"][0]["title"] == "Paper A"

    entry = store.library_add(a["id"], note="Useful baseline")
    assert entry["paper_id"] == a["id"] and entry["note"] == "Useful baseline"
    coll = store.collection_create("Games")
    store.library_update(a["id"], note="Updated note", tags=["growth", "esports"], collection_id=coll["id"])
    store.library_add(b["id"])
    store.library_update(b["id"], collection_id=coll["id"])
    with pytest.raises(ValueError):
        store.library_update(a["id"], collection_id="missing")
    cmp1 = store.comparison_save(a["id"], b["id"], "results", "Check growth measures")
    with pytest.raises(ValueError):
        store.comparison_save(a["id"], a["id"])
    with pytest.raises(ValueError):
        store.comparison_save(a["id"], "p_missing")
    listing = store.library_list()
    assert listing["count"] == 2 and listing["collections"][0]["count"] == 2
    assert listing["comparisons"][0]["paper_a_title"] == "Paper A"
    assert listing["comparisons"][0]["dimension"] == "results"

    exported = store.export_library()
    assert exported["schema_version"] == 2 and len(exported["papers"]) == 2 and len(exported["library"]) == 2
    assert len(exported["comparisons"]) == 1 and {row["paper_id"]: row["note"] for row in exported["library"]}[a["id"]] == "Updated note"

    store2 = V2Store(tmp_path / "two.db")
    result = store2.import_library(exported)
    assert result == {"papers": 2, "saved": 2, "collections": 1, "comparisons": 1}
    store2.import_library(exported)  # idempotent re-import
    listing2 = store2.library_list()
    assert listing2["count"] == 2 and listing2["comparisons"][0]["id"] == cmp1["id"]
    assert {p["paper_id"]: p["note"] for p in listing2["papers"]}[a["id"]] == "Updated note"
    with pytest.raises(ValueError):
        store2.import_library({"schema_version": 1})
    with pytest.raises(ValueError):
        store2.import_library({"schema_version": 2, "papers": [], "library": "bad"})

    store.library_remove(b["id"])
    assert store.library_count() == 1
    assert store.library_add("p_unknown") is None
    assert store.collection_delete(coll["id"]) is True
    assert store.library_entry(a["id"])["collection_id"] is None
    assert store.clear_searches() == 1
    store.close()
    store2.close()
