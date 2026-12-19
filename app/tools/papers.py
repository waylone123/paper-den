"""Keyless publication search. A catalog hit is a reading suggestion, not a finding."""
from html import unescape
import re
from urllib.parse import quote

import httpx

from app.relevance import concept_terms
from app.state import Source


def clean(value) -> str:
    if not isinstance(value, str):
        return ""
    return " ".join(unescape(re.sub(r"<[^>]+>", " ", value)).split())


def unpack_abstract(index) -> str:
    """OpenAlex supplies word positions. Never join across missing positions."""
    if not isinstance(index, dict):
        return ""
    tokens = {}
    for word, positions in index.items():
        if not isinstance(positions, list):
            continue
        for position in positions:
            if type(position) is int and 0 <= position < 1500:
                tokens[position] = word
    return " ".join(tokens.get(position, "…") for position in range(max(tokens, default=-1) + 1))


def publication(item: dict, provider: str, query: str, since: int | None) -> Source | None:
    # A reviewer's report may repeat every keyword in a paper's title while
    # pointing to a different DOI. Exclude it and other editorial records.
    if item.get("type") in {"peer-review", "review-report", "peer-review-report", "erratum", "paratext"}:
        return None
    if provider == "openalex":
        if item.get("is_retracted"):
            return None
        title = clean(item.get("title"))
        year = item.get("publication_year")
        doi = clean(item.get("doi")).removeprefix("https://doi.org/")
        authors = [entry["author"]["display_name"] for entry in item.get("authorships", [])]
        journal = ((item.get("primary_location") or {}).get("source") or {}).get("display_name")
        abstract = unpack_abstract(item.get("abstract_inverted_index"))
        url = item.get("id", "")
        if not re.fullmatch(r"https://openalex.org/W\d+", url):
            url = ""
    else:
        if item.get("update-to") or any(u.get("type") == "retraction" for u in item.get("updated-by", [])):
            return None
        title = clean(item["title"][0])
        year = item.get("issued", {}).get("date-parts", [[None]])[0][0]
        doi = clean(item.get("DOI"))
        authors = [author.get("name") or " ".join(filter(None, (author.get("given"), author.get("family"))))
                   for author in item.get("author", [])]
        journal = (item.get("container-title") or [""])[0]
        abstract = item.get("abstract")
        url = ""

    if not title or re.match(r"^(correction (for|to)|retraction[: ]|retracted[: ]|peer review #\d+ of )", title, re.I):
        return None
    if since and (type(year) is not int or year < since):
        return None
    if re.fullmatch(r"10\.\d{4,9}/\S+", doi, re.I):
        url = "https://doi.org/" + quote(doi.lower(), safe="/:().-")
    else:
        doi = ""
    if not url:
        return None
    abstract = clean(abstract)[:8000]
    # Both catalogs can return loosely related hits. Require overlap in visible text.
    terms = concept_terms(query)
    visible_terms = concept_terms(title + " " + abstract)
    # Personal-finance requests must contain financial evidence. Generic "rich"
    # or "personal" overlap cannot establish that a record is about wealth.
    if "finance" in query.lower().split() and not re.search(
        r"\b(wealth|financial|finance|income|saving[s]?|household|investment|economic)\b",
        title + " " + abstract, re.I,
    ):
        return None
    matched = terms & visible_terms
    if not matched or len(matched) < max(min(len(terms), 2), len(terms) * 0.5):
        return None
    score = (0.7 * len(matched) + 0.2 * len(terms & concept_terms(title))) / len(terms)
    score += 0.1 if abstract else 0
    source = Source(title=title, url=url, reference=None, tool=provider, origin=provider,
                    content=abstract or title, snippet=abstract[:300], score=round(score, 3),
                    authors=[clean(a) for a in authors[:50] if clean(a)], journal=clean(journal),
                    abstract=abstract, doi=doi)
    if type(year) is int:
        source["year"] = year
    for update in item.get("updated-by", []):
        if update.get("type") == "correction" and update.get("DOI"):
            source["correction"] = clean(update["DOI"])
    return source


def search_papers(query: str, *, provider: str, since: int | None = None) -> list[Source]:
    if provider == "openalex":
        endpoint = "https://api.openalex.org/works"
        params = {"search": query, "per_page": 12, "select": (
            "id,title,doi,publication_year,authorships,primary_location,abstract_inverted_index,type,is_retracted"
        )}
        if since:
            params["filter"] = f"from_publication_date:{since}-01-01"
    else:
        endpoint = "https://api.crossref.org/works"
        params = {"query.bibliographic": query, "rows": 12}
        if since:
            params["filter"] = f"from-pub-date:{since}-01-01"
    response = httpx.get(endpoint, params=params, timeout=8.0)
    response.raise_for_status()
    payload = response.json()
    rows = payload["results"] if provider == "openalex" else payload["message"]["items"]
    if not isinstance(rows, list):
        raise ValueError("Invalid catalog response")
    results = []
    for row in rows:
        try:
            entry = publication(row, provider, query, since)
        except (AttributeError, IndexError, KeyError, TypeError, ValueError):
            continue
        if entry:
            results.append(entry)
    return results
