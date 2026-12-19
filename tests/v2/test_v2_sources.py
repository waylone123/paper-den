"""Adapter tests with realistic fixtures; no test in this file touches the network."""
from __future__ import annotations

import json

import httpx

from app.v2 import sources as src
from app.v2.fulltext import fetch_open_access_text
from app.v2.models import merge_paper
from app.v2.relevance import evaluate_papers
from app.v2.clarity import plan_query


def _response(payload=None, *, content: bytes | None = None, status: int = 200):
    req = httpx.Request("GET", "https://example.test/")
    if content is not None:
        return httpx.Response(status, content=content, request=req)
    return httpx.Response(status, json=payload, request=req)


def _inverted(text: str) -> dict:
    out: dict[str, list[int]] = {}
    for index, word in enumerate(text.split()):
        out.setdefault(word, []).append(index)
    return out


def test_openalex_adapter_maps_metadata_abstract_and_rejects_retracted_or_peer_review(monkeypatch):
    captured = {}

    def fake_get(client, url, *, params=None):
        captured["url"], captured["params"] = url, params
        assert "from_publication_date:2020-01-01" in params["filter"]
        return _response({"results": [
            {
                "id": "https://openalex.org/W123", "title": "Video game industry growth and esports players",
                "doi": "https://doi.org/10.1234/ABC", "publication_year": 2023,
                "authorships": [{"author": {"display_name": "Ada Lovelace"}}, {"author": {"display_name": "Jun Okafor"}}],
                "primary_location": {"source": {"display_name": "Journal of Games"}},
                "best_oa_location": {"pdf_url": "https://repo.example/paper.pdf", "landing_page_url": "https://repo.example/paper"},
                "abstract_inverted_index": _inverted("The video game industry growth depends on esports players."),
                "type": "article", "is_retracted": False, "cited_by_count": 42, "language": "en",
                "open_access": {"is_oa": True, "oa_status": "green", "oa_url": "https://repo.example/paper.pdf"},
            },
            {"id": "https://openalex.org/W2", "title": "Retracted paper", "is_retracted": True, "type": "article"},
            {"id": "https://openalex.org/W3", "title": "Peer review report", "type": "peer-review"},
            {"id": "https://openalex.org/W4", "title": "A preprint on esports", "type": "preprint", "publication_year": 2024,
             "doi": "10.1234/pre", "open_access": {"is_oa": False}},
        ]})

    monkeypatch.setattr(src, "_get", fake_get)
    rows = src.search_openalex("video game industry growth", since=2020, limit=5)
    assert captured["url"] == "https://api.openalex.org/works"
    assert [r["title"] for r in rows] == ["Video game industry growth and esports players", "A preprint on esports"]
    good = rows[0]
    assert good["doi"] == "10.1234/abc" and good["url"] == "https://doi.org/10.1234/abc"
    assert good["pdf_url"] == "https://repo.example/paper.pdf" and good["fulltext_kind"] == "pdf"
    assert good["abstract"] == "The video game industry growth depends on esports players."
    assert good["authors"] == ["Ada Lovelace", "Jun Okafor"] and good["venue"] == "Journal of Games"
    assert good["type"] == "journal-article" and good["peer_reviewed"] is True and good["is_oa"] is True
    assert good["cited_by_count"] == 42 and good["source"] == "openalex" and good["source_id"] == "W123"
    assert rows[1]["type"] == "preprint" and rows[1]["peer_reviewed"] is False


def test_crossref_adapter_strips_jats_rejects_retractions_and_keeps_title_only(monkeypatch):
    captured = {}

    def fake_get(client, url, *, params=None):
        captured["url"], captured["params"] = url, params
        return _response({"message": {"items": [
            {"title": ["Esports Industry, Video Game Industry and Economic Growth"], "DOI": "10.1234/GROW",
             "type": "journal-article", "issued": {"date-parts": [[2022]]}, "container-title": ["Games and Economy"],
             "author": [{"given": "Wei", "family": "Chen"}, {"name": "Consortium X"}],
             "abstract": "<jats:p>We study the growth of the video game and esports industry.</jats:p>",
             "is-referenced-by-count": 12, "link": [{"URL": "https://repo.example/a.pdf", "content-type": "application/pdf"}]},
            {"title": ["Retracted record"], "DOI": "10.1234/ret", "type": "journal-article", "updated-by": [{"type": "retraction"}]},
            {"title": ["Peer Review #2 of Coastal erosion"], "DOI": "10.1234/pr", "type": "journal-article"},
            {"title": ["Review report"], "DOI": "10.1234/rep", "type": "peer-review"},
            {"title": ["Title only working paper"], "DOI": "10.1234/solo", "type": "posted-content", "issued": {"date-parts": [[2024]]}},
        ]}})

    monkeypatch.setattr(src, "_get", fake_get)
    rows = src.search_crossref("video game industry growth", since=2020, limit=5)
    assert "from-pub-date:2020-01-01" in captured["params"]["filter"]
    assert [r["title"] for r in rows] == [
        "Esports Industry, Video Game Industry and Economic Growth", "Title only working paper",
    ]
    first = rows[0]
    assert first["doi"] == "10.1234/grow" and first["year"] == 2022 and first["venue"] == "Games and Economy"
    assert first["abstract"] == "We study the growth of the video game and esports industry."
    assert first["authors"] == ["Wei Chen", "Consortium X"] and first["pdf_url"] == "https://repo.example/a.pdf"
    assert first["cited_by_count"] == 12 and first["peer_reviewed"] is True
    assert rows[1]["type"] == "preprint" and rows[1]["abstract"] == "" and rows[1]["peer_reviewed"] is False


def test_arxiv_adapter_parses_atom_pdf_and_filters_years(monkeypatch):
    atom = b"""<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom">
      <entry>
        <id>http://arxiv.org/abs/2401.01234v2</id>
        <published>2024-01-08T00:00:00Z</published>
        <title>Video game industry growth: evidence from esports</title>
        <summary>We study growth in the video game and esports industry using a new dataset of players.</summary>
        <author><name>Ada Lovelace</name></author><author><name>Grace Hopper</name></author>
        <link href="http://arxiv.org/abs/2401.01234v2" rel="alternate"/>
        <link href="http://arxiv.org/pdf/2401.01234v2" rel="related" title="pdf" type="application/pdf"/>
        <category term="econ.GN"/>
        <arxiv:doi>10.1234/arxiv-doi</arxiv:doi>
      </entry>
      <entry>
        <id>http://arxiv.org/abs/1901.00001v1</id><published>2019-01-01T00:00:00Z</published>
        <title>Old paper</title><summary>Old work.</summary>
      </entry>
    </feed>"""

    def fake_get(client, url, *, params=None):
        assert url == "https://export.arxiv.org/api/query"
        assert "video" in params["search_query"] and "AND" in params["search_query"]
        return _response(content=atom)

    monkeypatch.setattr(src, "_get", fake_get)
    rows = src.search_arxiv("video game industry growth", since=2020, keywords=["video", "game", "industry"])
    assert len(rows) == 1
    paper = rows[0]
    assert paper["title"] == "Video game industry growth: evidence from esports"
    assert paper["source"] == "arxiv" and paper["type"] == "preprint" and paper["peer_reviewed"] is False
    assert paper["year"] == 2024 and paper["arxiv_id"] == "2401.01234"
    assert paper["pdf_url"] == "http://arxiv.org/pdf/2401.01234v2" and paper["fulltext_kind"] == "pdf"
    assert paper["doi"] == "10.1234/arxiv-doi" and paper["authors"] == ["Ada Lovelace", "Grace Hopper"]
    assert paper["is_oa"] is True and paper["url"].endswith("/abs/2401.01234v2")
    assert src.search_arxiv("视频", keywords=[]) == []


def test_pubmed_adapter_parses_review_abstract_pmcid_and_rejects_retraction(monkeypatch):
    esearch = {"esearchresult": {"idlist": ["111", "222"]}}
    fetch_xml = b"""<?xml version="1.0"?>
    <PubmedArticleSet>
      <PubmedArticle>
        <MedlineCitation><PMID>111</PMID><Article>
          <ArticleTitle>AI tutors and critical thinking in students: a randomized trial</ArticleTitle>
          <Abstract><AbstractText Label="BACKGROUND">AI tutors are spreading in classrooms.</AbstractText>
            <AbstractText Label="RESULTS">Students in guided tutor groups showed improved critical thinking.</AbstractText></Abstract>
          <AuthorList><Author><LastName>Lovelace</LastName><ForeName>Ada</ForeName></Author><Author><CollectiveName>Study Group</CollectiveName></Author></AuthorList>
          <Journal><Title>Journal of Educational AI</Title><JournalIssue><PubDate><Year>2024</Year></PubDate></JournalIssue></Journal>
          <PublicationTypeList><PublicationType>Journal Article</PublicationType></PublicationTypeList>
          <ELocationID EIdType="doi">10.1234/PUBMED</ELocationID>
        </Article></MedlineCitation>
        <PubmedData><ArticleIdList><ArticleId IdType="doi">10.1234/pubmed</ArticleId><ArticleId IdType="pmc">PMC9999</ArticleId></ArticleIdList></PubmedData>
      </PubmedArticle>
      <PubmedArticle>
        <MedlineCitation><PMID>222</PMID><Article>
          <ArticleTitle>Retracted AI tutoring paper</ArticleTitle>
          <PublicationTypeList><PublicationType>Retracted Publication</PublicationType></PublicationTypeList>
        </Article></MedlineCitation>
      </PubmedArticle>
    </PubmedArticleSet>"""

    def fake_get(client, url, *, params=None):
        if "esearch" in url:
            assert "students" in params["term"] and "AI" in params["term"]
            return _response(esearch)
        assert params["id"] == "111,222"
        return _response(content=fetch_xml)

    monkeypatch.setattr(src, "_get", fake_get)
    rows = src.search_pubmed("AI tutors students critical thinking", keywords=["AI", "students", "critical thinking"])
    assert len(rows) == 1
    paper = rows[0]
    assert paper["source"] == "pubmed" and paper["source_id"] == "111"
    assert paper["doi"] == "10.1234/pubmed" and paper["pmcid"] == "PMC9999"
    assert paper["venue"] == "Journal of Educational AI" and paper["year"] == 2024
    assert paper["authors"] == ["Ada Lovelace", "Study Group"]
    assert "BACKGROUND: AI tutors are spreading" in paper["abstract"] and "improved critical thinking" in paper["abstract"]
    assert paper["fulltext_kind"] == "xml" and "PMC9999/fullTextXML" in paper["fulltext_url"]
    assert paper["peer_reviewed"] is True and paper["is_oa"] is True
    assert paper["type"] == "journal-article"


def test_dedupe_merges_crossref_into_openalex_and_prefers_open_access_copy():
    base = {
        "title": "Video game industry growth", "doi": "10.1234/same", "year": 2023, "source": "openalex",
        "source_id": "W1", "abstract": "Full abstract from OpenAlex.", "url": "https://doi.org/10.1234/same",
    }
    from app.v2.models import make_paper
    a = make_paper(**base, pdf_url="", is_oa=False)
    b = make_paper(**{**base, "source": "crossref", "source_id": "10.1234/same", "abstract": "", "cited_by_count": 9,
                      "pdf_url": "https://repo.example/a.pdf", "fulltext_kind": "pdf", "is_oa": True})
    from app.v2.relevance import dedupe_papers
    merged = dedupe_papers([b, a])
    assert len(merged) == 1
    m = merged[0]
    assert m["source"] == "openalex" and m["abstract"] == "Full abstract from OpenAlex."
    assert m["pdf_url"] == "https://repo.example/a.pdf" and m["is_oa"] is True and m["cited_by_count"] == 9


def test_fulltext_fetch_blocks_private_hosts_and_sanitizes_failures(monkeypatch):
    paper = {"fulltext_kind": "pdf", "fulltext_url": "http://127.0.0.1/secret.pdf", "pdf_url": ""}
    blocked = fetch_open_access_text(paper)
    assert blocked["status"] == "error" and blocked["error"] in {"blocked_url", "invalid_url"}

    no_link = fetch_open_access_text({"fulltext_kind": "", "fulltext_url": "", "pdf_url": ""})
    assert no_link["status"] == "unavailable" and no_link["error"] == "no_open_access"

    monkeypatch.setattr("app.v2.fulltext._url_is_safe", lambda url: (True, ""))
    monkeypatch.setattr("app.v2.fulltext._fetch_limited", lambda *a, **k: (_ for _ in ()).throw(TimeoutError("slow")))
    timed = fetch_open_access_text(paper)
    assert timed["status"] == "error" and timed["error"] == "timeout"

    monkeypatch.setattr("app.v2.fulltext._fetch_limited", lambda *a, **k: (_ for _ in ()).throw(OverflowError("big")))
    big = fetch_open_access_text(paper)
    assert big["status"] == "error" and big["error"] == "too_large"

    monkeypatch.setattr("app.v2.fulltext._fetch_limited", lambda *a, **k: (b"<html>not a pdf</html>", "text/html", "https://x.test/"))
    wrong = fetch_open_access_text(paper)
    assert wrong["status"] == "error" and wrong["error"] == "not_pdf"

    monkeypatch.setattr("app.v2.fulltext._fetch_limited", lambda *a, **k: (b"%PDF-broken", "application/pdf", "https://x.test/a.pdf"))
    broken = fetch_open_access_text(paper)
    assert broken["status"] == "error" and broken["error"] in {"invalid_pdf", "empty_pdf_text", "parse_failed"}
    assert "nightly" not in json.dumps(broken)


def test_offline_fallback_is_only_local_and_evaluable():
    from app.config import Settings
    from app.v2.sources import search_offline
    settings = Settings()
    rows = search_offline("What are the benefits of electric vehicles?", mock_file=settings.mock_file, docs_dir=settings.docs_dir)
    assert rows and all(r["is_offline"] and r["source"] == "offline" for r in rows)
    assert all(r["tool"] if "tool" in r else True for r in rows)
    spec = plan_query("What are the benefits of electric vehicles?")
    kept, _ = evaluate_papers(rows, spec)
    assert kept and "electric" in " ".join(kept[0]["why_matched"]).lower()
