"""Shared, JSON-friendly models and identifiers for Paper Den v2."""
from __future__ import annotations

import hashlib
import re
import unicodedata
from typing import Any

PAPER_TYPES = (
    "journal-article", "review", "conference", "preprint", "thesis",
    "book-chapter", "book", "report", "web-summary", "note", "other",
)
PEER_REVIEWED_TYPES = {"journal-article", "review", "conference"}
TYPE_LABELS = {
    "journal-article": ("Journal article", "期刊论文"),
    "review": ("Review", "综述"),
    "conference": ("Conference paper", "会议论文"),
    "preprint": ("Preprint", "预印本"),
    "thesis": ("Thesis", "学位论文"),
    "book-chapter": ("Book chapter", "书籍章节"),
    "book": ("Book", "图书"),
    "report": ("Report", "报告"),
    "web-summary": ("Offline web summary", "离线网页摘要"),
    "note": ("Offline note", "离线笔记"),
    "other": ("Other", "其他"),
}
SOURCE_LABELS = {
    "openalex": ("OpenAlex", "OpenAlex"),
    "crossref": ("Crossref", "Crossref"),
    "arxiv": ("arXiv", "arXiv"),
    "pubmed": ("PubMed", "PubMed"),
    "offline": ("Offline sample", "离线样例"),
}
SOURCE_RANK = {"openalex": 0, "crossref": 1, "pubmed": 2, "arxiv": 3, "offline": 9}


def clean_text(value: Any, limit: int = 12000) -> str:
    if not isinstance(value, str):
        return ""
    value = unicodedata.normalize("NFKC", value)
    value = re.sub(r"\s+", " ", value).strip()
    return value[:limit]


def clean_doi(value: Any) -> str:
    if not isinstance(value, str):
        return ""
    doi = value.strip()
    doi = re.sub(r"^https?://(dx\.)?doi\.org/", "", doi, flags=re.I)
    doi = re.sub(r"^doi:\s*", "", doi, flags=re.I)
    doi = doi.rstrip(".,; ")
    return doi.lower() if re.fullmatch(r"10\.\d{4,9}/\S+", doi, re.I) else ""


def normalize_title(title: str) -> str:
    value = unicodedata.normalize("NFKC", title or "").casefold()
    value = re.sub(r"<[^>]+>", " ", value)
    value = re.sub(r"[^\w\u4e00-\u9fff]+", " ", value)
    return " ".join(value.split())


def make_paper_id(doi: str = "", title: str = "", source: str = "", source_id: str = "") -> str:
    doi = clean_doi(doi)
    if doi:
        key = "doi:" + doi
    elif title:
        key = "title:" + normalize_title(title)
    else:
        key = f"src:{source}:{source_id}"
    return "p_" + hashlib.sha1(key.encode("utf-8")).hexdigest()[:16]


def make_paper(**values: Any) -> dict:
    """Return a complete Paper dict with stable defaults."""
    title = clean_text(values.get("title", ""), 700)
    doi = clean_doi(values.get("doi", ""))
    source = values.get("source") or "other"
    source_id = clean_text(values.get("source_id", ""), 200)
    abstract = clean_text(values.get("abstract", ""), 9000)
    authors = [clean_text(a, 180) for a in (values.get("authors") or []) if clean_text(a, 180)]
    year = values.get("year")
    if not (isinstance(year, int) and 1000 <= year <= 2200):
        year = None
    cited = values.get("cited_by_count")
    if not isinstance(cited, int) or cited < 0:
        cited = None
    paper_type = values.get("type") if values.get("type") in PAPER_TYPES else "other"
    peer = values.get("peer_reviewed")
    if peer is None and paper_type in PEER_REVIEWED_TYPES:
        peer = True
    if peer is None and paper_type in {"preprint", "thesis", "web-summary", "note"}:
        peer = False
    paper = {
        "id": values.get("id") or make_paper_id(doi=doi, title=title, source=source, source_id=source_id),
        "title": title,
        "abstract": abstract,
        "authors": authors,
        "year": year,
        "venue": clean_text(values.get("venue", ""), 300),
        "doi": doi,
        "url": values.get("url") or "",
        "pdf_url": values.get("pdf_url") or "",
        "fulltext_url": values.get("fulltext_url") or "",
        "fulltext_kind": values.get("fulltext_kind") or "",
        "pmcid": values.get("pmcid") or "",
        "arxiv_id": values.get("arxiv_id") or "",
        "source": source,
        "source_id": source_id,
        "type": paper_type,
        "peer_reviewed": peer,
        "is_oa": bool(values.get("is_oa")),
        "oa_status": values.get("oa_status") or "",
        "cited_by_count": cited,
        "language": values.get("language") or "",
        "why_matched": values.get("why_matched") or [],
        "relevance": values.get("relevance"),
        "is_offline": bool(values.get("is_offline")),
    }
    if not paper["url"] and doi:
        paper["url"] = "https://doi.org/" + doi
    if not paper["title"]:
        paper["title"] = "(Untitled record)"
    return paper


def merge_paper(primary: dict, secondary: dict) -> dict:
    """Fill gaps in a paper from a duplicate found in another source."""
    out = dict(primary)
    for key in ("abstract", "venue", "url", "pdf_url", "fulltext_url", "fulltext_kind", "pmcid", "arxiv_id", "doi", "language", "oa_status"):
        if not out.get(key) and secondary.get(key):
            out[key] = secondary[key]
    if not out.get("authors") and secondary.get("authors"):
        out["authors"] = secondary["authors"]
    if out.get("year") is None and secondary.get("year") is not None:
        out["year"] = secondary["year"]
    if out.get("cited_by_count") is None and secondary.get("cited_by_count") is not None:
        out["cited_by_count"] = secondary["cited_by_count"]
    out["is_oa"] = bool(out.get("is_oa") or secondary.get("is_oa"))
    out["peer_reviewed"] = bool(out.get("peer_reviewed")) if out.get("peer_reviewed") is not None else secondary.get("peer_reviewed")
    if out.get("type") in {"other", "web-summary"} and secondary.get("type") not in {None, "other"}:
        out["type"] = secondary["type"]
    return out
