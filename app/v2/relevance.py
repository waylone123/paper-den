"""Relevance scoring that requires the requested concepts, not just shared words."""
from __future__ import annotations

import math
import re
import unicodedata
from typing import Any

from app.v2.clarity import CJK, stem_en
from app.v2.models import SOURCE_RANK, merge_paper, normalize_title

TOKEN_RE = re.compile(r"[a-z0-9]+", re.I)


def _norm_text(value: str) -> str:
    value = unicodedata.normalize("NFKC", value or "").casefold()
    value = re.sub(r"[\-_/]+", " ", value)
    value = re.sub(r"[^\w\u4e00-\u9fff]+", " ", value)
    return " ".join(value.split())


def _norm_variant(variant: str) -> str:
    return _norm_text(variant)


def _paper_index(paper: dict) -> dict:
    title = _norm_text(paper.get("title", ""))
    abstract = _norm_text(paper.get("abstract", ""))
    title_tokens = {stem_en(tok) for tok in TOKEN_RE.findall(title)} | set(TOKEN_RE.findall(title))
    body_tokens = title_tokens | {stem_en(tok) for tok in TOKEN_RE.findall(abstract)} | set(TOKEN_RE.findall(abstract))
    return {
        "title": title, "abstract": abstract, "title_tokens": title_tokens, "tokens": body_tokens,
        "full": f" {title} {abstract} ".strip(),
        "title_full": f" {title} ",
    }


def _match_variant(variant: str, index: dict) -> tuple[bool, bool]:
    """Return (matched_body, matched_title)."""
    norm = _norm_variant(variant)
    if not norm:
        return False, False
    if CJK.search(norm) or " " in norm:
        needle = f" {norm} "
        return needle in index["full"], needle in index["title_full"]
    stem = stem_en(norm)
    matched = norm in index["tokens"] or stem in index["tokens"]
    title_hit = norm in index["title_tokens"] or stem in index["title_tokens"]
    return matched, title_hit


def evaluate_papers(candidates: list[dict], spec: dict, sort: str = "relevance") -> tuple[list[dict], dict]:
    """Filter candidates against anchors and coverage; attach relevance and why_matched."""
    papers = dedupe_papers(candidates)
    groups: list[list[str]] = spec.get("groups") or []
    anchor_count = int(spec.get("anchor_count") or 0)
    min_ratio = float(spec.get("min_ratio") or 0.75)
    min_groups = int(spec.get("min_groups") or 1)
    resolved = _norm_text(spec.get("resolved_query", ""))
    query_terms = {stem_en(t) for t in TOKEN_RE.findall(resolved) if len(t) > 1}
    stats = {"evaluated": len(papers), "kept": 0, "rejected": {"missing_anchor": 0, "low_coverage": 0, "no_title_evidence": 0}}
    kept: list[dict] = []
    for paper in papers:
        idx = _paper_index(paper)
        if not groups:
            continue
        matched: list[bool] = []
        title_hits = 0
        for gi, group in enumerate(groups):
            hit_body = False
            hit_title = False
            for variant in group:
                b, t = _match_variant(variant, idx)
                hit_body = hit_body or b
                hit_title = hit_title or t
            matched.append(hit_body)
            title_hits += int(hit_title)
        anchor_ok = all(matched[:anchor_count]) if anchor_count else all(matched)
        if not anchor_ok:
            stats["rejected"]["missing_anchor"] += 1
            continue
        matched_count = sum(matched)
        ratio = matched_count / max(1, len(groups))
        if ratio + 1e-9 < min_ratio or matched_count < min_groups:
            stats["rejected"]["low_coverage"] += 1
            continue
        if title_hits == 0 and ratio < 0.85:
            stats["rejected"]["no_title_evidence"] += 1
            continue
        title_ratio = sum(1 for g in groups if any(_match_variant(v, {"full": idx["title_full"], "title_full": idx["title_full"], "tokens": idx["title_tokens"], "title_tokens": idx["title_tokens"]})[0] for v in g)) / max(1, len(groups))
        phrase_bonus = 0.08 if len(resolved.split()) >= 2 and f" {resolved} " in idx["full"] else 0.0
        phrase_title_bonus = 0.06 if len(resolved.split()) >= 2 and f" {resolved} " in idx["title_full"] else 0.0
        exact_terms = {stem_en(t) for t in TOKEN_RE.findall(idx["title"] + " " + idx["abstract"]) if len(t) > 1}
        extra_overlap = len(query_terms & exact_terms) / max(1, len(query_terms)) if query_terms else 0.0
        cited = paper.get("cited_by_count")
        cite_bonus = min(0.05, math.log1p(cited) / 100.0) if isinstance(cited, int) and cited > 0 else 0.0
        relevance = 0.58 * ratio + 0.17 * title_ratio + 0.10 * extra_overlap + phrase_bonus + phrase_title_bonus + cite_bonus
        if all(matched):
            relevance += 0.03
        paper = dict(paper)
        paper["relevance"] = round(max(0.0, min(1.0, relevance)), 3)
        why: list[str] = []
        resolved_padded = f" {resolved} "
        for gi, group in enumerate(groups):
            if matched[gi]:
                label = next((v for v in group if f" {_norm_variant(v)} " in resolved_padded), group[0])
                if label not in why:
                    why.append(label)
        paper["why_matched"] = why[:5]
        paper["_matched_count"] = matched_count
        paper["_matched_total"] = len(groups)
        kept.append(paper)
    stats["kept"] = len(kept)
    kept.sort(key=lambda p: (p["relevance"], p.get("_matched_count", 0), p.get("year") or 0), reverse=True)
    if sort == "newest":
        kept.sort(key=lambda p: (p.get("year") is not None, p.get("year") or 0, p["relevance"]), reverse=True)
    elif sort == "cited":
        kept.sort(key=lambda p: (p.get("cited_by_count") is not None, p.get("cited_by_count") or 0, p["relevance"]), reverse=True)
    for p in kept:
        p.pop("_matched_count", None)
        p.pop("_matched_total", None)
    return kept, stats


def dedupe_papers(papers: list[dict]) -> list[dict]:
    """Merge duplicates by DOI or normalized title, preferring richer/higher-ranked records."""
    buckets: dict[str, list[dict]] = {}
    order: list[str] = []
    for paper in papers:
        doi = paper.get("doi") or ""
        norm_title = normalize_title(paper.get("title", ""))
        key = ("doi:" + doi) if doi else ("title:" + norm_title) if len(norm_title) >= 8 else ("id:" + str(paper.get("source")) + ":" + str(paper.get("source_id") or paper.get("id")))
        # Also merge if a title matches an existing DOI-bucket entry
        if key not in buckets and norm_title and len(norm_title) >= 8:
            for existing_key in order:
                existing = buckets[existing_key][0]
                if normalize_title(existing.get("title", "")) == norm_title:
                    key = existing_key
                    break
        if key not in buckets:
            buckets[key] = []
            order.append(key)
        buckets[key].append(paper)
    merged: list[dict] = []
    for key in order:
        rows = buckets[key]
        rows.sort(key=lambda p: (
            len(p.get("abstract") or "") > 0,
            bool(p.get("pdf_url") or p.get("pmcid") or p.get("arxiv_id") or p.get("fulltext_url")),
            -SOURCE_RANK.get(p.get("source"), 9),
            len(p.get("abstract") or ""),
        ), reverse=True)
        base = dict(rows[0])
        for other in rows[1:]:
            if other.get("source") == base.get("source"):
                continue
            base = merge_paper(base, other)
        merged.append(base)
    return merged


def fallback_query(spec: dict) -> str:
    """A shorter, still-scoped query for the single retry attempt."""
    groups = spec.get("groups") or []
    anchors = groups[: max(1, int(spec.get("anchor_count") or 1))]
    chosen = []
    for g in anchors:
        if not g:
            continue
        ascii_variant = next((v for v in g if not CJK.search(v)), None)
        chosen.append(ascii_variant or g[0])
    return " ".join(chosen)


def english_terms(spec: dict, limit: int = 6) -> list[str]:
    """Extract English search terms from a query spec (used by arXiv/PubMed)."""
    groups = spec.get("groups") or []
    terms: list[str] = []
    for group in groups:
        candidates = group
        if spec.get("language") == "zh":
            # Prefer an ASCII / mapped English variant when available.
            eng = [v for v in group if not CJK.search(v)]
            candidates = eng or group
        pick = None
        for v in candidates:
            if not CJK.search(v):
                pick = _norm_variant(v)
                break
        if pick and pick not in terms:
            terms.append(pick)
        if len(terms) >= limit:
            break
    return terms
