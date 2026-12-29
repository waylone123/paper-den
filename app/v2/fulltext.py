"""Open-access full-text retrieval and four-dimension evidence extraction."""
from __future__ import annotations

import io
import ipaddress
import re
import socket
import time
import xml.etree.ElementTree as ET
from typing import Any
from urllib.parse import urljoin, urlsplit

import httpx

from app.v2.models import clean_text
from app.v2.sources import USER_AGENT

MAX_BYTES = 8 * 1024 * 1024
MAX_SECONDS = 8.0
MAX_REDIRECTS = 3
MAX_CHARS = 80000

DIMENSIONS = ("object", "methods", "results", "limitations")
DIM_CUES = {
    "object": [
        r"\bparticipants?\b", r"\brespondents?\b", r"\bsample\b", r"\bpopulation\b", r"\bsubjects?\b",
        r"\bdata (?:were |was )?(?:collected|drawn|obtained|from)\b", r"\b(?:we|authors?) (?:recruited|surveyed|interviewed|sampled)\b",
        r"\b(?:students|children|patients|adults|workers|employees|users|firms|households|articles|papers|studies)\b.{0,40}\b(?:were|participated|included|from)\b",
        r"研究对象", r"样本", r"参与者", r"受访者", r"调查对象", r"数据来自", r"以.{1,20}为(?:研究)?对象",
    ],
    "methods": [
        r"\bmethods?\b", r"\bmethodolog", r"\brandomi[sz]ed\b", r"\brandomly (?:assigned|allocated|allocated)\b", r"\b(?:controlled )?trial\b", r"\bsurvey\b", r"\bexperiment\b",
        r"\binterview", r"\bfocus group", r"\bquestionnaire", r"\bregression\b", r"\bcontent analysis\b", r"\bsystematic review\b",
        r"\bmeta-analy", r"\bwe (?:used|conducted|analy[sz]ed|collected|measured|employed)\b", r"\bdata (?:were|was) analy[sz]ed\b",
        r"研究方法", r"方法", r"采用", r"随机", r"问卷", r"实验", r"访谈", r"焦点小组", r"回归", r"内容分析", r"元分析", r"系统综述",
    ],
    "results": [
        r"\bresults?\b", r"\bfindings?\b", r"\bwe found\b", r"\b(?:found|showed|show|indicate[sd]?|reveal(?:ed|s)?|demonstrate[sd]?)\b",
        r"\b(?:observed|associated|correlated)\b", r"\b(?:significant(?:ly)?|increased|decreased|reduced|improved|higher|lower)\b",
        r"研究结果", r"结果", r"发现", r"表明", r"显示", r"显著", r"提高", r"降低", r"相关", r"正相关", r"负相关",
    ],
    "limitations": [
        r"\blimitations?\b", r"\bcaveat\b", r"\bcannot (?:establish|be generalized|generalize|determine|infer)\b", r"\bmay not\b",
        r"\bfuture (?:research|studies|work)\b", r"\bgenerali[sz](?:e|able|ability)\b", r"\bsmall sample\b", r"\bbias(?:es|ed)?\b",
        r"\b(?:caution|not be generalized|does not prove|do not prove)\b",
        r"局限", r"不足", r"不能", r"无法", r"未来研究", r"推广", r"样本量小", r"偏差", r"谨慎",
    ],
}
DIM_HEADINGS = {
    "object": re.compile(r"participants?|sample|subjects?|data(?:base)?|研究对象|样本|数据", re.I),
    "methods": re.compile(r"methods?|methodology|design|procedure|materials?|方法|设计|程序", re.I),
    "results": re.compile(r"results?|findings?|outcomes?|结果|发现", re.I),
    "limitations": re.compile(r"limitations?|caveats?|weakness|局限|不足", re.I),
}
SENT_SPLIT = re.compile(r"(?<=[.!?。！？])\s+|\n+")
HEADING_RE = re.compile(
    r"^(abstract|introduction|background|literature review|methods?|methodology|materials and methods|study design|"
    r"participants|data and methods|results?|findings?|discussion|limitations?|conclusions?|references|"
    r"摘要|引言|文献综述|研究方法|方法|研究对象|结果|讨论|局限|结论|参考文献)$", re.I,
)


def split_sentences(text: str) -> list[str]:
    out = []
    for part in SENT_SPLIT.split(clean_text(text, 120000)):
        part = part.strip(" -•\t")
        if len(part) >= 25:
            out.append(part)
    return out


def _match_cues(sentence: str, dim: str) -> int:
    low = sentence.casefold()
    hits = 0
    for pattern in DIM_CUES[dim]:
        if re.search(pattern, low, re.I):
            hits += 1
    return hits


def extract_evidence_from_sections(sections: list[tuple[str, str]], *, has_abstract: bool = True,
                                   has_fulltext: bool = False) -> dict[str, dict]:
    """Pick the strongest sentence per dimension, recording its location."""
    sentences: list[tuple[str, str]] = []
    for title, text in sections:
        if title.casefold().strip() == "abstract":
            label = "Abstract"
        elif has_fulltext:
            label = "Full text" if (not title or title.strip().lower() == "full text") else f"Full text · {title}"
        else:
            label = "Abstract"
        for sentence in split_sentences(text):
            sentences.append((label, sentence))
    evidence: dict[str, dict] = {}
    used: dict[str, set[str]] = {d: set() for d in DIMENSIONS}
    for dim in DIMENSIONS:
        scored: list[tuple[float, int, str, str]] = []
        for idx, (label, sentence) in enumerate(sentences):
            cue_hits = _match_cues(sentence, dim)
            if cue_hits == 0:
                continue
            section_bonus = 0.0
            if label == "Abstract":
                section_bonus = 0.35
            elif label.startswith("Full text") and "·" in label and DIM_HEADINGS[dim].search(label.split("·", 1)[1]):
                section_bonus = 1.15
            length_pen = 0.15 if len(sentence) > 420 else 0.0
            repeat_pen = 0.2 if sentence in used[dim] else 0.0
            score = cue_hits + section_bonus - length_pen - repeat_pen
            scored.append((score, -idx, label, sentence))
        if not scored:
            evidence[dim] = {
                "text": "", "location": "", "available": False,
                "reason": "no_source" if not sentences else "not_reported",
            }
            continue
        scored.sort(key=lambda x: (x[0], x[1]), reverse=True)
        _, _, label, sentence = scored[0]
        used[dim].add(sentence)
        evidence[dim] = {"text": sentence, "location": label, "available": True, "reason": ""}
    return evidence


def evidence_for_paper(paper: dict, fulltext_text: str = "", fulltext_sections: list[tuple[str, str]] | None = None) -> dict[str, dict]:
    abstract = paper.get("abstract") or ""
    sections: list[tuple[str, str]] = []
    if abstract:
        sections.append(("Abstract", abstract))
    if fulltext_sections:
        sections.extend(fulltext_sections)
    elif fulltext_text:
        sections.extend(sections_from_plain_text(fulltext_text, plain=True))
    return extract_evidence_from_sections(sections, has_abstract=bool(abstract), has_fulltext=bool(fulltext_text or fulltext_sections))


def sections_from_plain_text(text: str, *, plain: bool = False) -> list[tuple[str, str]]:
    """Split a PDF/plain text into heading-based sections when headings are recognizable."""
    if plain:
        return [("Full text", clean_text(text, MAX_CHARS))]
    lines = [re.sub(r"\s+", " ", l).strip() for l in (text or "").splitlines()]
    sections: list[tuple[str, str]] = []
    current_title = "Full text"
    buffer: list[str] = []
    for line in lines:
        if not line:
            continue
        cleaned_heading = line.strip(" .:：").casefold()
        heading_parts = [p.strip(" .:：") for p in re.split(r"\s*›\s*", line)]
        heading_like = any(HEADING_RE.match(p.casefold()) for p in heading_parts if p)
        if len(line) <= 90 and (heading_like or HEADING_RE.match(cleaned_heading) or re.match(r"^(\d+\.?\s*)(introduction|methods?|results?|discussion|conclusions?|limitations?)$", cleaned_heading)):
            if buffer:
                sections.append((current_title, " ".join(buffer)))
                buffer = []
            current_title = " › ".join(p.strip(" .:：") for p in heading_parts if p) or line.strip(" .:：")
            continue
        buffer.append(line)
    if buffer:
        sections.append((current_title, " ".join(buffer)))
    merged: list[tuple[str, str]] = []
    for title, body in sections:
        body = clean_text(body, 20000)
        if len(body) >= 40:
            merged.append((title, body))
    return merged or [("Full text", clean_text(text, MAX_CHARS))]


def sections_from_xml(xml_bytes: bytes) -> list[tuple[str, str]]:
    """Extract JATS/PMC XML sections as (section path, text)."""
    try:
        root = ET.fromstring(xml_bytes)
    except ET.ParseError:
        return []

    def local(tag: str) -> str:
        return tag.rsplit("}", 1)[-1].lower()

    def node_text(node: ET.Element) -> str:
        return clean_text(" ".join("".join(node.itertext()).split()), 20000)

    sections: list[tuple[str, str]] = []

    def walk(node: ET.Element, path: list[str]) -> None:
        for child in list(node):
            tag = local(child.tag)
            if tag == "sec":
                title_node = next((c for c in list(child) if local(c.tag) == "title"), None)
                title = clean_text("".join(title_node.itertext()), 120) if title_node is not None else ""
                walk(child, path + ([title] if title else []))
            elif tag in {"p", "disp-quote", "list-item"}:
                # Skip paragraphs that only contain nested lists already visited
                text = node_text(child)
                if len(text) >= 60:
                    sections.append((" › ".join(path) if path else "Full text", text))
            elif tag in {"table-wrap", "fig", "ref-list", "back"}:
                continue
            else:
                walk(child, path)

    body = next((node for node in root.iter() if local(node.tag) == "body"), None)
    if body is not None:
        walk(body, [])
    return sections


def _url_is_safe(url: str) -> tuple[bool, str]:
    try:
        parts = urlsplit(url)
    except ValueError:
        return False, "invalid_url"
    if parts.scheme not in {"http", "https"} or not parts.hostname:
        return False, "invalid_url"
    host = parts.hostname
    if host.lower() in {"localhost", "localhost.localdomain"} or host.lower().endswith(".local"):
        return False, "blocked_url"
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            return False, "blocked_url"
        return True, ""
    except ValueError:
        pass
    try:
        infos = socket.getaddrinfo(host, parts.port or (443 if parts.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
    except OSError:
        return True, ""  # Let the HTTP client report a normal connection failure.
    for info in infos:
        try:
            ip = ipaddress.ip_address(info[4][0])
        except ValueError:
            continue
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            return False, "blocked_url"
    return True, ""


def _fetch_limited(url: str, *, max_bytes: int = MAX_BYTES, max_seconds: float = MAX_SECONDS, trusted_only: bool = False) -> tuple[bytes, str, str]:
    """Fetch bytes with manual redirects, wall-clock and size limits. Returns (body, content_type, final_url)."""
    current = url
    started = time.monotonic()
    with httpx.Client(follow_redirects=False) as client:
        for _hop in range(MAX_REDIRECTS + 1):
            if trusted_only and (urlsplit(current).scheme != "https" or urlsplit(current).hostname not in {
                "arxiv.org", "export.arxiv.org", "www.ebi.ac.uk", "europepmc.org",
                "pmc.ncbi.nlm.nih.gov", "www.ncbi.nlm.nih.gov",
            } or urlsplit(current).port not in (None, 443)):
                raise ValueError("public_source_not_supported")
            ok, reason = _url_is_safe(current)
            if not ok:
                raise ValueError(reason)
            remaining = max_seconds - (time.monotonic() - started)
            if remaining <= 0.2:
                raise TimeoutError("timeout")
            try:
                with client.stream("GET", current, headers={"User-Agent": USER_AGENT, "Accept": "*/*"},
                                   timeout=httpx.Timeout(remaining, connect=min(3.0, remaining))) as response:
                    if response.status_code in {301, 302, 303, 307, 308}:
                        location = response.headers.get("location")
                        if not location:
                            raise httpx.HTTPError("missing redirect")
                        current = urljoin(current, location)
                        continue
                    if response.status_code >= 400:
                        raise httpx.HTTPStatusError("http error", request=response.request, response=response)
                    chunks: list[bytes] = []
                    total = 0
                    for chunk in response.iter_bytes():
                        total += len(chunk)
                        if total > max_bytes:
                            raise OverflowError("too_large")
                        if time.monotonic() - started > max_seconds:
                            raise TimeoutError("timeout")
                        chunks.append(chunk)
                    return b"".join(chunks), response.headers.get("content-type", "").lower(), current
            except (httpx.TimeoutException, TimeoutError) as exc:
                raise TimeoutError("timeout") from exc
            except httpx.HTTPStatusError as exc:
                raise RuntimeError(f"http_{exc.response.status_code}") from exc
            except httpx.HTTPError as exc:
                raise RuntimeError("fetch_failed") from exc
    raise RuntimeError("too_many_redirects")


def _pdf_to_sections(data: bytes) -> list[tuple[str, str]]:
    try:
        from pypdf import PdfReader
    except ImportError as exc:
        raise ValueError("pdf_parser_missing") from exc
    try:
        reader = PdfReader(io.BytesIO(data))
    except Exception as exc:
        raise ValueError("invalid_pdf") from exc
    texts: list[str] = []
    for page in reader.pages[:35]:
        try:
            texts.append(page.extract_text() or "")
        except Exception:
            continue
    joined = "\n".join(texts)
    if len(joined.strip()) < 120:
        raise ValueError("empty_pdf_text")
    return sections_from_plain_text(joined[:MAX_CHARS])


def fetch_open_access_text(paper: dict, *, trusted_only: bool = False) -> dict:
    """Attempt to fetch and parse the open-access full text for a paper."""
    kind = paper.get("fulltext_kind") or ""
    url = paper.get("fulltext_url") or ""
    pmcid = paper.get("pmcid") or ""
    if kind == "xml" and pmcid and not url:
        url = f"https://www.ebi.ac.uk/europepmc/webservices/rest/{pmcid}/fullTextXML"
    if not url and paper.get("pdf_url"):
        url, kind = paper["pdf_url"], "pdf"
    if not url:
        return {"status": "unavailable", "error": "no_open_access", "url": "", "text": "", "sections": []}
    if kind not in {"pdf", "xml"}:
        if url.lower().split("?")[0].endswith(".pdf"):
            kind = "pdf"
        elif "fulltextxml" in url.lower() or url.lower().split("?")[0].endswith(".xml"):
            kind = "xml"
        else:
            return {"status": "unavailable", "error": "unsupported_fulltext", "url": url, "text": "", "sections": []}
    try:
        data, content_type, final_url = _fetch_limited(url, trusted_only=trusted_only) if trusted_only else _fetch_limited(url)
    except ValueError as exc:
        return {"status": "error", "error": str(exc) or "blocked_url", "url": url, "text": "", "sections": []}
    except TimeoutError:
        return {"status": "error", "error": "timeout", "url": url, "text": "", "sections": []}
    except OverflowError:
        return {"status": "error", "error": "too_large", "url": url, "text": "", "sections": []}
    except RuntimeError as exc:
        return {"status": "error", "error": str(exc) or "fetch_failed", "url": url, "text": "", "sections": []}
    try:
        if kind == "xml" or "xml" in content_type:
            sections = sections_from_xml(data)
            if not sections:
                return {"status": "error", "error": "invalid_xml", "url": final_url, "text": "", "sections": []}
        elif kind == "pdf" or "pdf" in content_type:
            if data[:5] != b"%PDF-":
                return {"status": "error", "error": "not_pdf", "url": final_url, "text": "", "sections": []}
            sections = _pdf_to_sections(data)
        else:
            return {"status": "error", "error": "unsupported_type", "url": final_url, "text": "", "sections": []}
    except ValueError as exc:
        return {"status": "error", "error": str(exc) or "parse_failed", "url": final_url, "text": "", "sections": []}
    if not sections:
        return {"status": "error", "error": "empty_fulltext", "url": final_url, "text": "", "sections": []}
    text = "\n".join(f"{clean_text(title, 120)}\n{clean_text(body, 20000)}" for title, body in sections)[:MAX_CHARS]
    return {"status": "ok", "error": "", "url": final_url, "text": text, "sections": sections}


def parse_evidence_for_stored(paper: dict, fulltext_text: str = "", store=None) -> dict[str, dict]:
    sections = None
    if fulltext_text:
        sections = sections_from_plain_text(fulltext_text, plain=True)
    return evidence_for_paper(paper, fulltext_text=fulltext_text, fulltext_sections=sections)
