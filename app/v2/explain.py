"""Grounded quick reads, translation fallback and key-term explanations."""
from __future__ import annotations

import hashlib
import re
import threading
import time
import urllib.parse
from typing import Any

import httpx

from app.llm import LanguageModel, ModelUnavailable
from app.v2.clarity import CJK, ZH_EN_GLOSSARY, plan_query
from app.v2.fulltext import DIMENSIONS, evidence_for_paper, sections_from_plain_text
from app.v2.models import clean_text
from app.v2.sources import USER_AGENT

MYMEMORY_URL = "https://api.mymemory.translated.net/get"
WIKI_UA = USER_AGENT
_TRANSLATE_LOCK = threading.Lock()
_LAST_TRANSLATE_CALL = 0.0
_TRANSLATE_MIN_INTERVAL = 0.25

DIM_LABELS = {
    "zh": {"object": "研究对象", "methods": "研究方法", "results": "主要发现", "limitations": "局限", "abstract": "摘要要点", "fulltext": "原文要点"},
    "en": {"object": "Research object", "methods": "Methods", "results": "Main findings", "limitations": "Limitations", "abstract": "Abstract", "fulltext": "Full-text excerpt"},
}
NOTES = {
    "no_abstract": {"zh": "这篇论文目前没有可用的摘要或全文，只能作为书目线索。", "en": "No abstract or full text is available yet; treat this as a bibliographic lead only."},
    "untranslated": {"zh": "翻译服务暂时不可用，以下保留原文摘录，并已用中文标注字段。", "en": "Translation is temporarily unavailable, so the original excerpts are shown with field labels."},
    "partial": {"zh": "部分句子翻译服务未返回结果，未翻译的句子保留原文。", "en": "Some sentences could not be translated and are shown in the original language."},
    "missing": {"zh": "摘要未交代：{fields}。", "en": "Not reported in the abstract: {fields}."},
    "missing_fulltext": {"zh": "原文与摘要未交代：{fields}。", "en": "Not reported in the available text: {fields}."},
}


GLOSSARY: list[dict[str, str]] = [
    {"en": "randomized controlled trial", "zh": "随机对照试验", "definition_en": "A study design that randomly assigns participants to an intervention or control group so outcomes can be compared.", "definition_zh": "一种将参与者随机分配到干预组或对照组的实验设计，用来比较干预效果。"},
    {"en": "meta-analysis", "zh": "元分析", "definition_en": "A statistical method that combines results from multiple studies to estimate an overall effect.", "definition_zh": "一种统计方法，把多项研究的结果合并起来估计总体效应。"},
    {"en": "systematic review", "zh": "系统综述", "definition_en": "A structured review that searches for and appraises all relevant studies on a focused question.", "definition_zh": "围绕一个明确问题，系统检索并评价相关研究的综述方法。"},
    {"en": "literature review", "zh": "文献综述", "definition_en": "A summary and critical appraisal of existing research on a topic.", "definition_zh": "对某一主题已有研究进行梳理、比较和评价的写作或研究方法。"},
    {"en": "cohort study", "zh": "队列研究", "definition_en": "An observational study that follows a group of people over time to compare outcomes.", "definition_zh": "长期追踪同一组人群并比较结果的观察性研究。"},
    {"en": "cross-sectional study", "zh": "横断面研究", "definition_en": "A study that observes a population at one point in time rather than following it over time.", "definition_zh": "在某一时间点观察人群的研究，不进行长期追踪。"},
    {"en": "peer review", "zh": "同行评审", "definition_en": "Evaluation of a manuscript by independent experts before publication.", "definition_zh": "论文发表前由独立专家审读并评价其质量的过程。"},
    {"en": "preprint", "zh": "预印本", "definition_en": "A research paper shared publicly before formal peer review or publication.", "definition_zh": "在正式同行评审或发表之前公开分享的论文版本。"},
    {"en": "open access", "zh": "开放获取", "definition_en": "Research outputs made freely available online, often under a licence that allows reuse.", "definition_zh": "研究成果在网上免费公开，通常附带允许合理使用的许可协议。"},
    {"en": "sample size", "zh": "样本量", "definition_en": "The number of participants or observations included in a study.", "definition_zh": "一项研究纳入的参与者或观测数量。"},
    {"en": "control group", "zh": "对照组", "definition_en": "Participants who do not receive the intervention, used as a comparison baseline.", "definition_zh": "不接受干预的参与者组，用来作为比较基线。"},
    {"en": "statistical significance", "zh": "统计显著性", "definition_en": "A result unlikely to occur by chance under a stated statistical model; it does not by itself prove practical importance.", "definition_zh": "在既定统计模型下不太可能由随机波动造成的结果；它本身不等于实际重要性。"},
    {"en": "correlation", "zh": "相关性", "definition_en": "A statistical association between two variables; correlation alone does not establish causation.", "definition_zh": "两个变量之间的统计关联；仅有相关并不能证明因果关系。"},
    {"en": "regression analysis", "zh": "回归分析", "definition_en": "A family of statistical methods for estimating how one or more variables relate to an outcome.", "definition_zh": "用于估计一个或多个变量与结果之间关系的统计方法。"},
    {"en": "qualitative interview", "zh": "质性访谈", "definition_en": "In-depth, usually semi-structured interviews used to understand experiences and meanings.", "definition_zh": "通过深入、通常半结构化的访谈理解参与者的经验与意义。"},
    {"en": "critical thinking", "zh": "批判性思维", "definition_en": "The ability to evaluate evidence, question assumptions and reason carefully before judging.", "definition_zh": "评估证据、质疑假设并在判断前审慎推理的能力。"},
    {"en": "effect size", "zh": "效应量", "definition_en": "A quantitative measure of the strength of a phenomenon or intervention effect.", "definition_zh": "衡量某种现象或干预效果强度的量化指标。"},
]
GLOSSARY_INDEX: dict[str, dict] = {}
for _entry in GLOSSARY:
    GLOSSARY_INDEX[_entry["en"].casefold()] = _entry
    GLOSSARY_INDEX[_entry["zh"]] = _entry


def detect_text_language(text: str) -> str:
    zh = len(CJK.findall(text or ""))
    en = len(re.findall(r"[A-Za-z]", text or ""))
    return "zh" if zh >= 8 and zh * 2 >= en else "en"


def _hash(*parts: str) -> str:
    return hashlib.sha1("\x1f".join(parts).encode("utf-8")).hexdigest()


def _chunks(text: str, limit: int = 430) -> list[str]:
    text = clean_text(text, 4000)
    if len(text) <= limit:
        return [text] if text else []
    parts = re.split(r"(?<=[.!?。！？;；])\s*", text)
    out: list[str] = []
    buf = ""
    for part in parts:
        if not part:
            continue
        if len(buf) + len(part) + 1 > limit and buf:
            out.append(buf.strip())
            buf = ""
        if len(part) > limit:
            # hard split long unpunctuated spans
            for i in range(0, len(part), limit):
                out.append(part[i:i + limit].strip())
        else:
            buf = (buf + " " + part).strip()
    if buf:
        out.append(buf.strip())
    return [p for p in out if p]


def translate_with_mymemory(text: str, source_lang: str, target_lang: str, store) -> str | None:
    """Translate one short chunk with MyMemory, caching by content. Returns None on failure."""
    global _LAST_TRANSLATE_CALL
    text = clean_text(text, 1000)
    if not text:
        return ""
    if source_lang == target_lang:
        return text
    cache_key = "mm1:" + _hash(source_lang, target_lang, text)
    cached = store.cache_get("v2_translations", cache_key)
    if cached:
        return cached
    langpair = f"{'zh-CN' if source_lang == 'zh' else 'en'}|{'zh-CN' if target_lang == 'zh' else 'en'}"
    with _TRANSLATE_LOCK:
        wait = _TRANSLATE_MIN_INTERVAL - (time.monotonic() - _LAST_TRANSLATE_CALL)
        if wait > 0:
            time.sleep(min(wait, _TRANSLATE_MIN_INTERVAL))
        _LAST_TRANSLATE_CALL = time.monotonic()
    try:
        response = httpx.get(
            MYMEMORY_URL, params={"q": text, "langpair": langpair},
            headers={"User-Agent": WIKI_UA, "Accept": "application/json"}, timeout=httpx.Timeout(6.0, connect=3.0),
        )
        if response.status_code != 200:
            return None
        payload = response.json()
        if str(payload.get("responseStatus")) not in {"200", "None"} or payload.get("quotaFinished"):
            return None
        result = (((payload.get("responseData") or {}).get("translatedText")) or "").strip()
        if not result or "MYMEMORY WARNING" in result.upper() or "QUERY LENGTH LIMIT" in result.upper():
            return None
        if result.casefold() == text.casefold():
            return None
        store.cache_set("v2_translations", cache_key, result)
        return result
    except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError):
        return None


def _model_translate(sentences: list[str], source_lang: str, target_lang: str, model: LanguageModel | None) -> list[str] | None:
    if not model or not model.enabled or source_lang == target_lang or not sentences:
        return None
    try:
        out = model.json_object(
            "Translate each string into the target language. Keep names, numbers, citations and technical terms accurate. "
            "Do not add facts. Return a JSON object with a 'translations' array of the same length, in the same order.",
            {"source_language": source_lang, "target_language": target_lang, "strings": sentences},
        )
        values = out.get("translations")
        if not isinstance(values, list) or len(values) != len(sentences):
            raise ModelUnavailable
        if not all(isinstance(v, str) and v.strip() for v in values):
            raise ModelUnavailable
        return [v.strip() for v in values]
    except ModelUnavailable:
        return None


def translate_sentences(sentences: list[str], target_lang: str, store, model: LanguageModel | None = None) -> dict:
    """Translate sentences into target_lang. Returns {"values": [...], "translated": [bool], "provider": ...}."""
    values: list[str] = []
    translated: list[bool] = []
    provider_set: set[str] = set()
    source_langs = [detect_text_language(s) for s in sentences]
    pending_idx: list[int] = []
    pending_text: list[str] = []
    for i, sentence in enumerate(sentences):
        src = source_langs[i]
        if src == target_lang:
            values.append(sentence)
            translated.append(True)
            continue
        cache_key = "tr2:" + _hash(src, target_lang, clean_text(sentence, 2000))
        cached = store.cache_get("v2_translations", cache_key)
        if cached:
            values.append(cached)
            translated.append(True)
            provider_set.add("cache")
            continue
        values.append(sentence)
        translated.append(False)
        pending_idx.append(i)
        pending_text.append(sentence)
    if not pending_idx:
        provider = "none" if not provider_set else "cache"
        return {"values": values, "translated": translated, "provider": provider}
    # Group pending sentences that share a source language for an optional model batch.
    by_src: dict[str, list[int]] = {}
    for pos, idx in enumerate(pending_idx):
        by_src.setdefault(source_langs[idx], []).append(pos)
    remaining_positions: list[int] = []
    for src, positions in by_src.items():
        batch = [pending_text[p] for p in positions]
        model_values = _model_translate(batch, src, target_lang, model)
        if model_values is not None:
            for p, translated_text in zip(positions, model_values):
                i = pending_idx[p]
                values[i] = translated_text
                translated[i] = True
                store.cache_set("v2_translations", "tr2:" + _hash(src, target_lang, clean_text(sentences[i], 2000)), translated_text)
                provider_set.add("model")
        else:
            remaining_positions.extend(positions)
    for p in remaining_positions:
        i = pending_idx[p]
        src = source_langs[i]
        pieces = _chunks(sentences[i])
        out_parts: list[str] = []
        ok = True
        for piece in pieces:
            tr = translate_with_mymemory(piece, src, target_lang, store)
            if tr is None:
                ok = False
                break
            out_parts.append(tr)
        if ok and out_parts:
            joined = (" " if target_lang == "en" else "").join(out_parts)
            values[i] = joined
            translated[i] = True
            store.cache_set("v2_translations", "tr2:" + _hash(src, target_lang, clean_text(sentences[i], 2000)), joined)
            provider_set.add("mymemory")
    if not provider_set:
        provider = "none"
    elif provider_set == {"model"}:
        provider = "model"
    elif provider_set == {"mymemory"}:
        provider = "mymemory"
    else:
        provider = "mixed"
    return {"values": values, "translated": translated, "provider": provider}


def build_quick_read(paper: dict, *, target_lang: str, store, model: LanguageModel | None = None, fulltext_text: str = "") -> dict:
    target = "zh" if target_lang == "zh" else "en"
    sections = sections_from_plain_text(fulltext_text, plain=True) if fulltext_text else None
    evidence = evidence_for_paper(paper, fulltext_text=fulltext_text, fulltext_sections=sections)
    basis = "fulltext" if fulltext_text else ("abstract" if paper.get("abstract") else "none")
    parts_src: dict[str, tuple[str, str]] = {}
    for dim in DIMENSIONS:
        ev = evidence.get(dim) or {}
        if ev.get("available") and ev.get("text"):
            parts_src[dim] = (ev["text"], ev.get("location") or "Abstract")
    abstract = paper.get("abstract") or ""
    need_lead = len(parts_src) < 2
    lead_sentences: list[str] = []
    if need_lead and abstract:
        lead_sentences = [s for s in re.split(r"(?<=[.!?。！？])\s+", clean_text(abstract, 3000)) if len(s) >= 30][:3] or [clean_text(abstract, 700)]
    elif need_lead and fulltext_text and not parts_src:
        flat = re.sub(r"\s+", " ", fulltext_text)
        lead_sentences = [s for s in re.split(r"(?<=[.!?。！？])\s+", flat) if len(s) >= 40][:2]
    if not parts_src and not lead_sentences:
        return {
            "paper_id": paper.get("id"), "language": target, "mode": "empty", "summary": "",
            "parts": [], "missing": list(DIMENSIONS), "note": NOTES["no_abstract"][target],
            "source_basis": "none", "translation": "none", "evidence": evidence,
        }
    ordered = [d for d in DIMENSIONS if d in parts_src]
    raw_sentences: list[str] = []
    keys: list[str] = []
    locations: list[str] = []
    for dim in ordered:
        raw_sentences.append(parts_src[dim][0])
        keys.append(dim)
        locations.append(parts_src[dim][1])
    if lead_sentences:
        for s in lead_sentences[:2]:
            raw_sentences.append(s)
            keys.append("abstract" if basis == "abstract" else "fulltext")
            locations.append("Abstract" if basis == "abstract" else "Full text")
    tr = translate_sentences(raw_sentences, target, store, model)
    labels = DIM_LABELS[target]
    parts: list[dict] = []
    for raw, key, loc, value, ok in zip(raw_sentences, keys, locations, tr["values"], tr["translated"]):
        parts.append({
            "key": key, "label": labels.get(key, key), "text": value, "original": raw,
            "translated": bool(ok), "location": loc,
        })
    all_translated = all(p["translated"] for p in parts)
    any_translated = any(p["translated"] for p in parts)
    if all_translated:
        mode = "translated" if tr["provider"] in {"model", "mymemory", "mixed", "cache"} and any(detect_text_language(p["original"]) != target for p in parts) else "source"
        if mode == "translated":
            sep = "：" if target == "zh" else ": "
            summary = "\n".join(f"{p['label']}{sep}{p['text']}" for p in parts)
        else:
            sep = "：" if target == "zh" else ": "
            summary = "\n".join(f"{p['label']}{sep}{p['text']}" for p in parts)
    else:
        mode = "partial" if any_translated else "untranslated"
        sep = "：" if target == "zh" else ": "
        summary = "\n".join(f"{p['label']}{sep}{p['text']}" for p in parts)
    missing = [DIMENSIONS[i] for i in range(len(DIMENSIONS)) if DIMENSIONS[i] not in parts_src]
    note_parts: list[str] = []
    if mode == "untranslated":
        note_parts.append(NOTES["untranslated"][target])
    elif mode == "partial":
        note_parts.append(NOTES["partial"][target])
    if missing and parts_src:
        missing_labels = "、".join(DIM_LABELS[target][m] for m in missing) if target == "zh" else ", ".join(DIM_LABELS[target][m] for m in missing)
        template = NOTES["missing_fulltext"] if basis == "fulltext" else NOTES["missing"]
        note_parts.append(template[target].format(fields=missing_labels))
    return {
        "paper_id": paper.get("id"), "language": target, "mode": mode, "summary": summary, "parts": parts,
        "missing": missing, "note": " ".join(note_parts), "source_basis": basis,
        "translation": tr["provider"], "evidence": evidence,
    }


def _clean_definition(text: str, limit: int = 650) -> str:
    value = re.sub(r"\s+", " ", text or "").strip()
    sentences = re.split(r"(?<=[.!?。！？])\s+", value)
    out = ""
    for sentence in sentences:
        if not sentence:
            continue
        if len(out) + len(sentence) > limit and out:
            break
        out = (out + " " + sentence).strip()
    return out[:limit]


def lookup_glossary(term: str, language: str) -> dict | None:
    entry = GLOSSARY_INDEX.get(term.strip().casefold()) or GLOSSARY_INDEX.get(term.strip())
    if not entry:
        return None
    return {
        "term": entry["zh"] if language == "zh" else entry["en"],
        "definition": entry["definition_zh"] if language == "zh" else entry["definition_en"],
        "source_title": "Paper Den 研究方法词表" if language == "zh" else "Paper Den research glossary",
        "source_url": "", "provider": "glossary", "license": "Paper Den glossary",
    }


def lookup_wikipedia(term: str, language: str, store) -> dict | None:
    lang = "zh" if language == "zh" else "en"
    term = clean_text(term, 120)
    if not term:
        return None
    cache_key = f"wiki2:{lang}:{term.casefold()}"
    cached = store.cache_get("v2_terms", cache_key)
    if isinstance(cached, dict):
        if not cached.get("found"):
            return None
        return {**cached["value"], "term": term}
    result: dict | None = None
    try:
        term_low = _clean_definition(term).casefold().strip()
        with httpx.Client() as client:
            hits = []
            for sr in (f"intitle:{term}", term):
                search = client.get(
                    f"https://{lang}.wikipedia.org/w/api.php",
                    params={"action": "query", "list": "search", "srsearch": sr, "format": "json", "srlimit": 4, "srnamespace": 0},
                    headers={"User-Agent": WIKI_UA, "Accept": "application/json"}, timeout=httpx.Timeout(4.5, connect=2.5),
                )
                if search.status_code == 200:
                    hits = ((search.json().get("query") or {}).get("search")) or []
                if hits:
                    break
            for hit in hits:
                title = hit.get("title") if isinstance(hit, dict) else None
                if not isinstance(title, str) or not title.strip():
                    continue
                title_low = title.casefold().strip()
                # Reject unrelated search hits (e.g. a country article for "memory").
                if not (title_low in term_low or term_low in title_low or set(title_low.split()) & set(term_low.split())):
                    continue
                summary = client.get(
                    "https://" + lang + ".wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(title.replace(" ", "_"), safe=""),
                    headers={"User-Agent": WIKI_UA, "Accept": "application/json"}, timeout=httpx.Timeout(4.5, connect=2.5),
                )
                if summary.status_code != 200:
                    continue
                data = summary.json()
                extract = _clean_definition(data.get("extract") or "")
                if len(extract) < 24 or data.get("type") == "disambiguation":
                    continue
                if re.search(r"(may refer to|可以指|可以是指|是一个消歧义页)", extract, re.I):
                    continue
                url = ((data.get("content_urls") or {}).get("desktop") or {}).get("page") or f"https://{lang}.wikipedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"))
                result = {
                    "term": term, "definition": extract, "source_title": data.get("title") or title,
                    "source_url": url, "provider": f"wikipedia-{lang}", "license": "CC BY-SA 4.0",
                }
                break
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        result = None
    store.cache_set("v2_terms", cache_key, {"found": bool(result), "value": {k: v for k, v in (result or {}).items() if k != "term"}})
    return result


def explain_terms(terms: list[str], language: str, store, limit: int = 4) -> list[dict]:
    out: list[dict] = []
    seen: set[str] = set()
    lang = "zh" if language == "zh" else "en"
    for term in terms:
        term = clean_text(term, 80)
        if not term or term.casefold() in seen or len(out) >= limit:
            continue
        seen.add(term.casefold())
        found = lookup_glossary(term, lang)
        if found is None and lang == "zh":
            mapped = ZH_EN_GLOSSARY.get(term)
            if mapped:
                found = lookup_glossary(mapped, lang)
        if found is None:
            found = lookup_wikipedia(term, lang, store)
        if found is None and lang == "zh":
            mapped = ZH_EN_GLOSSARY.get(term)
            if mapped:
                found = lookup_wikipedia(mapped, "en", store)
                if found:
                    found["term"] = term
        if found and found.get("definition"):
            out.append(found)
    return out


def terms_for_query(raw_query: str, *, language: str | None = None, extra_terms: list[str] | None = None, store, limit: int = 4) -> list[dict]:
    """Extract 2-4 key terms from a question (and optional paper title) and explain them."""
    from app.v2.clarity import extract_display_terms, plan_query
    lang = language or detect_text_language(raw_query)
    planned = plan_query(raw_query, language=lang)
    terms: list[str] = []
    if planned.get("mode") == "search":
        terms = extract_display_terms(planned, limit=limit)
    else:
        # Use the original query's cleaned units for clarification-phase terms.
        from app.v2.clarity import en_units, zh_units
        units = zh_units(raw_query) if lang == "zh" else en_units(raw_query)
        terms = units[:limit]
    for t in extra_terms or []:
        if len(terms) >= limit:
            break
        if t and t.casefold() not in {x.casefold() for x in terms}:
            terms.append(t)
    return explain_terms(terms, lang, store, limit=limit)
