"""Keyless public scholarly source adapters for Paper Den v2."""
from __future__ import annotations

import html
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

import httpx

from app.v2.clarity import CJK, EN_STOP
from app.v2.models import clean_doi, clean_text, make_paper

USER_AGENT = "PaperDen/2.0 (local source-grounded paper finder; contact: paperden@example.org)"
TIMEOUT = httpx.Timeout(connect=4.0, read=6.5, write=4.0, pool=4.0)
HEADERS = {"User-Agent": USER_AGENT, "Accept": "application/json, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5"}


class SourceError(RuntimeError):
    """A source could not be reached or returned an unusable response."""


def _get(client: httpx.Client, url: str, *, params: dict | None = None) -> httpx.Response:
    try:
        response = client.get(url, params=params, headers=HEADERS, timeout=TIMEOUT, follow_redirects=True)
        response.raise_for_status()
        return response
    except httpx.TimeoutException as exc:
        raise SourceError("timeout") from exc
    except httpx.HTTPStatusError as exc:
        raise SourceError(f"http_{exc.response.status_code}") from exc
    except httpx.HTTPError as exc:
        raise SourceError("connection_error") from exc


# ---------------------------------------------------------------------------
# OpenAlex
# ---------------------------------------------------------------------------
OPENALEX_TYPE = {
    "article": "journal-article", "journal-article": "journal-article", "review": "review",
    "preprint": "preprint", "posted-content": "preprint", "proceedings-article": "conference",
    "dissertation": "thesis", "book-chapter": "book-chapter", "book": "book", "report": "report",
    "editorial": "other", "letter": "other", "erratum": "other", "paratext": "other",
}
OPENALEX_SKIP = {"peer-review", "paratext", "erratum", "dataset", "supplementary-materials", "libguides", "reference-entry"}


def unpack_abstract(index: Any) -> str:
    if not isinstance(index, dict):
        return ""
    tokens: dict[int, str] = {}
    for word, positions in index.items():
        if not isinstance(positions, list):
            continue
        for pos in positions:
            if type(pos) is int and 0 <= pos < 1500:
                tokens[pos] = str(word)
    if not tokens:
        return ""
    return " ".join(tokens.get(i, "…") for i in range(max(tokens) + 1))


def _openalex_source(item: dict, query: str) -> dict | None:
    kind = item.get("type") or ""
    if item.get("is_retracted") or kind in OPENALEX_SKIP:
        return None
    title = clean_text(item.get("title") or "", 600)
    if not title:
        return None
    best = item.get("best_oa_location") or {}
    primary = item.get("primary_location") or {}
    oa = item.get("open_access") or {}
    pdf_url = clean_text(best.get("pdf_url") or "", 900)
    if pdf_url and not re.match(r"^https?://", pdf_url, re.I):
        pdf_url = ""
    oa_url = clean_text(oa.get("oa_url") or "", 900)
    if not pdf_url and oa_url.lower().split("?")[0].endswith(".pdf"):
        pdf_url = oa_url
    landing = clean_text(best.get("landing_page_url") or "", 900)
    authors = []
    for authorship in item.get("authorships") or []:
        name = ((authorship or {}).get("author") or {}).get("display_name")
        if isinstance(name, str) and name.strip():
            authors.append(name.strip())
    doi = clean_doi(item.get("doi") or "")
    source_id = str(item.get("id") or "").rsplit("/", 1)[-1]
    paper_type = OPENALEX_TYPE.get(kind, "other")
    if paper_type == "other" and kind:
        paper_type = "journal-article" if "article" in kind else "other"
    url = ("https://doi.org/" + doi) if doi else (clean_text(item.get("id") or "", 900) or landing)
    if not re.match(r"^https?://", url or "", re.I):
        return None
    venue = (((item.get("primary_location") or {}).get("source") or {}).get("display_name")
             or ((best.get("source") or {}).get("display_name")) or "")
    paper = make_paper(
        title=title, abstract=unpack_abstract(item.get("abstract_inverted_index")),
        authors=authors, year=item.get("publication_year"), venue=venue, doi=doi, url=url,
        pdf_url=pdf_url, fulltext_url=pdf_url, fulltext_kind="pdf" if pdf_url else "",
        source="openalex", source_id=source_id, type=paper_type,
        peer_reviewed=True if paper_type in {"journal-article", "review", "conference"} else False,
        is_oa=bool(oa.get("is_oa")), oa_status=clean_text(oa.get("oa_status") or "", 40),
        cited_by_count=item.get("cited_by_count"), language=clean_text(item.get("language") or "", 16),
    )
    return paper


def search_openalex(query: str, *, limit: int = 15, since: int | None = None, until: int | None = None, **_kw) -> list[dict]:
    params: dict[str, Any] = {
        "search": query, "per_page": min(25, max(limit, 12)),
        "select": "id,title,doi,publication_year,authorships,primary_location,best_oa_location,"
                  "abstract_inverted_index,type,is_retracted,open_access,cited_by_count,language",
    }
    filters = []
    if since:
        filters.append(f"from_publication_date:{int(since)}-01-01")
    if until:
        filters.append(f"to_publication_date:{int(until)}-12-31")
    if filters:
        params["filter"] = ",".join(filters)
    with httpx.Client() as client:
        response = _get(client, "https://api.openalex.org/works", params=params)
    try:
        rows = response.json().get("results") or []
    except ValueError as exc:
        raise SourceError("invalid_json") from exc
    out = []
    for item in rows:
        if not isinstance(item, dict):
            continue
        try:
            paper = _openalex_source(item, query)
        except (AttributeError, KeyError, TypeError, ValueError):
            continue
        if paper:
            out.append(paper)
    return out[:limit]


# ---------------------------------------------------------------------------
# Crossref
# ---------------------------------------------------------------------------
CROSSREF_TYPE = {
    "journal-article": "journal-article", "proceedings-article": "conference", "posted-content": "preprint",
    "dissertation": "thesis", "book-chapter": "book-chapter", "book": "book", "monograph": "book",
    "report": "report", "edited-book": "book", "reference-book": "book", "standard": "report",
}
CROSSREF_SKIP = {"peer-review", "component", "dataset", "grant", "journal", "journal-issue", "proceedings",
                 "book-series", "book-set", "book-section", "report-series"}


def strip_jats(text: str) -> str:
    value = re.sub(r"<[^>]+>", " ", text or "")
    return clean_text(html.unescape(value), 9000)


def _crossref_year(item: dict) -> int | None:
    for field in ("issued", "published-print", "published-online", "created"):
        parts = ((item.get(field) or {}).get("date-parts") or [[None]])[0]
        if parts and isinstance(parts[0], int):
            return parts[0]
        if parts and isinstance(parts[0], str) and parts[0][:4].isdigit():
            return int(parts[0][:4])
    return None


def _crossref_source(item: dict) -> dict | None:
    kind = str(item.get("type") or "").lower()
    if kind in CROSSREF_SKIP:
        return None
    titles = item.get("title") or []
    title = clean_text(titles[0] if isinstance(titles, list) and titles else titles, 600)
    if not title or re.match(r"^(correction (for|to)|retraction[: ]|retracted[: ]|peer review #\d+ of )", title, re.I):
        return None
    if any((u or {}).get("type") in {"retraction", "withdrawal"} for u in item.get("updated-by") or []):
        return None
    if item.get("update-to") and any((u or {}).get("type") in {"retraction", "withdrawal"} for u in item.get("update-to") or []):
        return None
    doi = clean_doi(item.get("DOI") or "")
    authors = []
    for author in item.get("author") or []:
        name = author.get("name") or " ".join(x for x in (author.get("given"), author.get("family")) if x)
        if isinstance(name, str) and name.strip():
            authors.append(name.strip())
    containers = item.get("container-title") or []
    venue = clean_text(containers[0] if isinstance(containers, list) and containers else containers, 300)
    abstract = strip_jats(item.get("abstract") or "")
    links = item.get("link") or []
    pdf_url = ""
    for link in links:
        if isinstance(link, dict) and str(link.get("content-type") or "").lower() == "application/pdf":
            candidate = clean_text(link.get("URL") or "", 900)
            if candidate.startswith(("http://", "https://")):
                pdf_url = candidate
                break
    url = ("https://doi.org/" + doi) if doi else clean_text(item.get("URL") or "", 900)
    if not url.startswith(("http://", "https://")):
        return None
    paper_type = CROSSREF_TYPE.get(kind, "other")
    return make_paper(
        title=title, abstract=abstract, authors=authors, year=_crossref_year(item), venue=venue, doi=doi, url=url,
        pdf_url=pdf_url, fulltext_url=pdf_url, fulltext_kind="pdf" if pdf_url else "",
        source="crossref", source_id=doi, type=paper_type,
        peer_reviewed=True if paper_type in {"journal-article", "conference"} else False,
        is_oa=bool(pdf_url), oa_status="", cited_by_count=item.get("is-referenced-by-count"),
        language=clean_text(item.get("language") or "", 16),
    )


def search_crossref(query: str, *, limit: int = 15, since: int | None = None, until: int | None = None, **_kw) -> list[dict]:
    params: dict[str, Any] = {"query.bibliographic": query, "rows": min(20, max(limit, 12))}
    filters = []
    if since:
        filters.append(f"from-pub-date:{int(since)}-01-01")
    if until:
        filters.append(f"until-pub-date:{int(until)}-12-31")
    if filters:
        params["filter"] = ",".join(filters)
    with httpx.Client() as client:
        response = _get(client, "https://api.crossref.org/works", params=params)
    try:
        rows = ((response.json().get("message") or {}).get("items")) or []
    except ValueError as exc:
        raise SourceError("invalid_json") from exc
    out = []
    for item in rows:
        if not isinstance(item, dict):
            continue
        try:
            paper = _crossref_source(item)
        except (AttributeError, KeyError, TypeError, ValueError):
            continue
        if paper:
            out.append(paper)
    return out[:limit]


# ---------------------------------------------------------------------------
# arXiv
# ---------------------------------------------------------------------------
ATOM = {"a": "http://www.w3.org/2005/Atom", "arxiv": "http://arxiv.org/schemas/atom"}


def arxiv_query_terms(query: str, keywords: list[str] | None = None) -> list[str]:
    if keywords:
        return [k for k in keywords if not CJK.search(k)][:5]
    tokens = [t.casefold() for t in re.findall(r"[A-Za-z][A-Za-z0-9\-]+", query or "")]
    return [t for t in dict.fromkeys(tokens) if t not in EN_STOP][:5]


def search_arxiv(query: str, *, limit: int = 10, since: int | None = None, until: int | None = None, keywords: list[str] | None = None, **_kw) -> list[dict]:
    terms = arxiv_query_terms(query, keywords)
    if not terms:
        return []
    search_expr = " AND ".join(f'all:"{term}"' if " " in term else f"all:{term}" for term in terms)
    params = {"search_query": search_expr, "start": 0, "max_results": min(20, max(limit, 8)), "sortBy": "relevance", "sortOrder": "descending"}
    with httpx.Client() as client:
        response = _get(client, "https://export.arxiv.org/api/query", params=params)
    try:
        root = ET.fromstring(response.content)
    except ET.ParseError as exc:
        raise SourceError("invalid_xml") from exc
    out = []
    for entry in root.findall("a:entry", ATOM):
        title = clean_text(" ".join(entry.findtext("a:title", "", ATOM).split()), 600)
        if not title or title.casefold() == "error":
            continue
        summary = clean_text(" ".join(entry.findtext("a:summary", "", ATOM).split()), 9000)
        published = entry.findtext("a:published", "", ATOM) or ""
        year = int(published[:4]) if published[:4].isdigit() else None
        if since and (year is None or year < since):
            continue
        if until and (year is None or year > until):
            continue
        authors = [clean_text(a.findtext("a:name", "", ATOM), 180) for a in entry.findall("a:author", ATOM)]
        authors = [a for a in authors if a]
        abs_url = entry.findtext("a:id", "", ATOM)
        arxiv_id = re.sub(r"v\d+$", "", abs_url.rsplit("/abs/", 1)[-1]) if "/abs/" in abs_url else ""
        pdf_url = ""
        for link in entry.findall("a:link", ATOM):
            if link.attrib.get("title") == "pdf" or link.attrib.get("type") == "application/pdf":
                pdf_url = clean_text(link.attrib.get("href") or "", 900)
                break
        if not pdf_url and arxiv_id:
            pdf_url = f"https://arxiv.org/pdf/{arxiv_id}"
        doi = clean_doi(entry.findtext("arxiv:doi", "", ATOM))
        journal_ref = clean_text(entry.findtext("arxiv:journal_ref", "", ATOM), 300)
        cats = [c.attrib.get("term", "") for c in entry.findall("a:category", ATOM)]
        venue = journal_ref or ("arXiv · " + ", ".join(c for c in cats[:2] if c) if cats else "arXiv")
        out.append(make_paper(
            title=title, abstract=summary, authors=authors, year=year, venue=venue, doi=doi,
            url=abs_url, pdf_url=pdf_url, fulltext_url=pdf_url, fulltext_kind="pdf",
            pmcid="", arxiv_id=arxiv_id, source="arxiv", source_id=arxiv_id, type="preprint",
            peer_reviewed=False, is_oa=True, oa_status="green", cited_by_count=None, language="en",
        ))
    return out[:limit]


# ---------------------------------------------------------------------------
# PubMed / Europe PMC
# ---------------------------------------------------------------------------
def search_pubmed(query: str, *, limit: int = 10, since: int | None = None, until: int | None = None, keywords: list[str] | None = None, **_kw) -> list[dict]:
    terms = [k for k in (keywords or arxiv_query_terms(query)) if not CJK.search(k)]
    if not terms:
        return []
    term_expr = " AND ".join(f'"{t}"' if " " in t else t for t in terms[:6])
    date_filter = ""
    if since or until:
        date_filter = f" AND (\"{since or 1900}/01/01\"[Date - Publication] : \"{until or 2100}/12/31\"[Date - Publication])"
    with httpx.Client() as client:
        search = _get(client, "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi", params={
            "db": "pubmed", "term": term_expr + date_filter, "retmode": "json", "retmax": min(15, max(limit, 8)), "sort": "relevance",
        })
        try:
            ids = ((search.json().get("esearchresult") or {}).get("idlist")) or []
        except ValueError as exc:
            raise SourceError("invalid_json") from exc
        ids = [i for i in ids if isinstance(i, str) and i.isdigit()]
        if not ids:
            return []
        fetched = _get(client, "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi", params={
            "db": "pubmed", "id": ",".join(ids), "rettype": "abstract", "retmode": "xml",
        })
    try:
        root = ET.fromstring(fetched.content)
    except ET.ParseError as exc:
        raise SourceError("invalid_xml") from exc
    out: list[dict] = []
    for article in root.findall(".//PubmedArticle"):
        try:
            medline = article.find("MedlineCitation")
            art = medline.find("Article")
            title = clean_text("".join(art.find("ArticleTitle").itertext()), 600)
            if not title:
                continue
            abstract_parts = []
            for node in art.findall("Abstract/AbstractText"):
                label = node.attrib.get("Label")
                text = clean_text("".join(node.itertext()), 4000)
                if text:
                    abstract_parts.append(f"{label}: {text}" if label else text)
            abstract = clean_text(" ".join(abstract_parts), 9000)
            authors = []
            for node in art.findall("AuthorList/Author"):
                coll = node.findtext("CollectiveName")
                if coll:
                    authors.append(clean_text(coll, 180))
                    continue
                last = clean_text(node.findtext("LastName") or "", 80)
                fore = clean_text(node.findtext("ForeName") or node.findtext("Initials") or "", 80)
                name = " ".join(x for x in (fore, last) if x)
                if name:
                    authors.append(name)
            journal = clean_text(art.findtext("Journal/Title") or art.findtext("Journal/ISOAbbreviation") or "", 300)
            year = None
            for path in ("Journal/JournalIssue/PubDate/Year", "Journal/JournalIssue/PubDate/MedlineDate", "ArticleDate/Year"):
                raw = art.findtext(path)
                if raw and re.search(r"(19|20)\d{2}", raw):
                    year = int(re.search(r"(19|20)\d{2}", raw).group(0))
                    break
            if since and (year is None or year < since):
                continue
            if until and (year is None or year > until):
                continue
            pmid = clean_text(medline.findtext("PMID") or "", 40)
            doi = ""
            pmcid = ""
            for aid in art.findall("ELocationID"):
                if aid.attrib.get("EIdType") == "doi":
                    doi = clean_doi(aid.text or "")
            for aid in article.findall("PubmedData/ArticleIdList/ArticleId"):
                kind = aid.attrib.get("IdType")
                if kind == "doi" and not doi:
                    doi = clean_doi(aid.text or "")
                elif kind == "pmc" and aid.text:
                    pmcid = clean_text(aid.text, 30)
            pub_types = [clean_text("".join(n.itertext()), 100).casefold() for n in art.findall("PublicationTypeList/PublicationType")]
            if any("retracted publication" in t or "retraction of publication" in t or "published erratum" in t for t in pub_types):
                continue
            is_review = any("review" in t for t in pub_types)
            paper_type = "review" if is_review else "journal-article"
            url = f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/" if pmid else ""
            out.append(make_paper(
                title=title, abstract=abstract, authors=authors, year=year, venue=journal, doi=doi, url=url,
                pdf_url="", fulltext_url=(f"https://www.ebi.ac.uk/europepmc/webservices/rest/{pmcid}/fullTextXML" if pmcid else ""),
                fulltext_kind="xml" if pmcid else "", pmcid=pmcid, source="pubmed", source_id=pmid, type=paper_type,
                peer_reviewed=True, is_oa=bool(pmcid), oa_status="green" if pmcid else "", cited_by_count=None,
                language=clean_text(art.findtext("Language") or "eng", 16),
            ))
        except (AttributeError, KeyError, TypeError, ValueError):
            continue
    return out[:limit]


# ---------------------------------------------------------------------------
# Offline fallback (only when every online source failed)
# ---------------------------------------------------------------------------
def search_offline(query: str, *, mock_file: Path, docs_dir: Path, limit: int = 10, **_kw) -> list[dict]:
    from app.v2.clarity import en_units, zh_units
    raw_units = zh_units(query) if CJK.search(query) else en_units(query)
    words = [u.casefold() for u in raw_units if len(u) >= 2]
    if not words:
        return []
    candidates: list[dict] = []
    try:
        items = json.loads(Path(mock_file).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        items = []
    for item in items:
        if not isinstance(item, dict):
            continue
        text = f"{item.get('title', '')} {item.get('content', '')}".casefold()
        hits = sum(1 for w in words if w in text)
        if hits == 0:
            continue
        candidates.append((hits, make_paper(
            title=item.get("title", ""), abstract=item.get("content", ""), url=item.get("url", ""),
            source="offline", source_id=item.get("url", ""), type="web-summary", peer_reviewed=False,
            is_oa=False, is_offline=True,
        )))
    docs = Path(docs_dir)
    if docs.is_dir():
        for path in sorted(docs.glob("*")):
            if path.suffix.lower() not in {".md", ".txt"}:
                continue
            try:
                lines = path.read_text(encoding="utf-8").splitlines()
            except (OSError, UnicodeError):
                continue
            title = lines[0].lstrip("# ").strip() if lines and lines[0].startswith("# ") else path.stem.replace("-", " ")
            for start in range(1, len(lines)):
                for end in range(min(len(lines), start + 10), start, -1):
                    chunk = " ".join(l.strip() for l in lines[start:end] if l.strip())
                    if len(chunk) < 80:
                        continue
                    low = chunk.casefold()
                    hits = sum(1 for w in words if w in low)
                    if hits:
                        candidates.append((hits, make_paper(
                            title=title, abstract=chunk, url="", venue=f"{path.name}:L{start + 1}",
                            source="offline", source_id=f"{path.name}:L{start + 1}", type="note",
                            peer_reviewed=False, is_oa=False, is_offline=True,
                        )))
                    break
    candidates.sort(key=lambda item: item[0], reverse=True)
    return [paper for _, paper in candidates[:limit]]


SOURCE_FUNCTIONS = {
    "openalex": search_openalex,
    "crossref": search_crossref,
    "arxiv": search_arxiv,
    "pubmed": search_pubmed,
}
