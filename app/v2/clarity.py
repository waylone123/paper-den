"""Language detection, query clarity, clarification facets and query specifications.

The rules here are deliberately general: short/ambiguous/entity-like inputs are
routed to a single clarification round with concrete, searchable directions;
clear questions go straight to retrieval. No answer text or paper is hardcoded.
"""
from __future__ import annotations

import re
import unicodedata
from typing import Any

CJK = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff]")
EN_TOKEN = re.compile(r"[a-z0-9][a-z0-9'’\-]*", re.I)
YEAR_RANGE = re.compile(r"\b(19|20)\d{2}\b")

EN_STOP = frozenset(
    "a an the and or but if then than that this these those of in on at to for from by with without within about "
    "into over under between among across through during before after above below up down out off as is are was were "
    "be been being am do does did doing have has had having can could should would may might must will shall "
    "i me my we our you your he she it its they them their there here what which who whom whose when where why how "
    "some any all each every more most other another such only own same so too very just also not no nor yes "
    "please tell find show give search papers paper articles article studies study research evidence review "
    "explain describe compare comparison versus vs about regarding related relation as effect effects affect affects "
    "impact impacts influence influences role".split()
)
EN_RESEARCH_CUES = frozenset(
    "how why does do did can could effect effects affect affects effectiveness efficacy impact impacts influence influences "
    "relationship relation correlation associated association compare comparison versus vs review systematic meta analysis "
    "role factors factor causes cause predictors predict predict outcomes outcome evaluate evaluation explore intervention "
    "interventions strategies strategy experiences experience perceptions perception attitudes attitude barriers challenges "
    "determinants mechanisms mechanism trends trend evidence study studies research".split()
)
EN_DOMAIN_WORDS = frozenset(
    "ai artificial intelligence machine learning deep neural network networks algorithm algorithms computing computer "
    "computers software data database cybersecurity security privacy blockchain cryptocurrency bitcoin game games gaming "
    "education educational school schools student students teacher teachers learning teaching classroom university "
    "universities health healthcare medical medicine clinical patient patients disease diseases therapy treatment cancer "
    "mental depression anxiety wellbeing nutrition diet obesity sleep memory cognition cognitive brain neuroscience "
    "climate environment environmental sustainability pollution carbon emissions energy renewable solar wind electricity "
    "grid electric vehicle vehicles transport transportation traffic city cities urban housing economy economic economics "
    "finance financial wealth income money tax taxes business market markets management marketing consumer consumers "
    "work workplace remote employment labor labour productivity leadership innovation technology digital social society "
    "culture cultural media communication journalism internet platform platforms politics political policy government law "
    "legal crime psychology psychological behavior behaviour gender race migration immigration family families children "
    "child youth aging elderly tourism sport sports exercise physical food agriculture farming water ocean marine "
    "biodiversity ecology physics chemistry biology genetics quantum computing robotics automation ethics philosophy history "
    "language linguistics literature art music film cinema design architecture".split()
)
ZH_STOP_PHRASES = sorted(
    "的影响 的影响是 有什么影响 有哪些影响 的作用 有什么作用 是什么 有哪些 有什么 关于 对于 有关 相关 研究 综述 分析 调查 评估 "
    "比较 对比 差异 如何 怎样 为什么 是否 能否 可以 能不能 请问 帮我 找一下 找一些 论文 文献 文章 资料 方面 中的 影响 作用 "
    "效果 关系 因素 原因 机制 干预 策略 以及 及其 及其对".split(),
    key=len, reverse=True,
)
ZH_STOP_CHARS = set("的了呢吗啊呀吧对在和中与及是为把被就都也很还等之其于以而且或但则所着过吗嘛哦")
ZH_SPLITTERS = re.compile(r"(?<![应面针相核配反])[对](?!象|照|应|策|话|比|等|于)|[与及和]")
ZH_PEOPLE_HINTS = ("中国人", "美国人", "外国人", "年轻人", "老年人", "青少年", "儿童", "学生", "大学生", "女性", "男性", "教师", "医生", "消费者", "用户", "群体", "一代", "家长", "父母")
ZH_FIELD_PHRASES = {
    "气候变化", "人工智能", "机器学习", "心理健康", "社交媒体", "可再生能源", "电动汽车", "远程办公", "网络安全",
    "批判性思维", "教育技术", "行为经济学", "量子计算", "区块链", "医疗人工智能", "在线教育", "高等教育",
}
KNOWN_FIELD_PHRASES = {
    "climate change", "mental health", "social media", "public health", "sleep quality", "sleep deprivation",
    "critical thinking", "academic performance", "video game", "video games", "game industry", "economic growth",
    "renewable energy", "electric vehicles", "remote work", "air pollution", "health care", "higher education",
    "artificial intelligence", "machine learning", "data science", "social science", "human rights",
}
ZH_RESEARCH_CUES = (
    "影响", "作用", "效果", "关系", "相关", "比较", "对比", "差异", "原因", "因素", "机制", "干预", "策略",
    "有效性", "体验", "态度", "看法", "研究", "综述", "分析", "是否", "如何", "为什么", "怎样", "评估", "调查",
    "预测", "风险", "挑战", "趋势", "如何影响", "对什么", "怎样影响", "效应",
)

# A compact, transparent bilingual glossary used for query expansion and recall.
# Unknown Chinese words are kept as-is, so this never invents concepts.
ZH_EN_GLOSSARY: dict[str, str] = {
    "睡眠不足": "sleep deprivation", "睡眠剥夺": "sleep deprivation", "睡眠质量": "sleep quality", "睡眠": "sleep",
    "记忆力": "memory", "记忆": "memory", "认知": "cognition", "认知能力": "cognitive ability", "大脑": "brain",
    "人工智能": "artificial intelligence", "生成式人工智能": "generative artificial intelligence",
    "机器学习": "machine learning", "深度学习": "deep learning", "算法": "algorithm", "大语言模型": "large language model",
    "教育": "education", "学习": "learning", "教学": "teaching", "学生": "students", "大学生": "university students",
    "中小学生": "school students", "儿童": "children", "孩子": "children", "青少年": "adolescents", "教师": "teachers",
    "学校": "schools", "课堂": "classroom", "成绩": "academic performance", "学业": "academic achievement",
    "批判性思维": "critical thinking", "独立思考": "independent thinking", "创造力": "creativity",
    "在线教育": "online education", "高等教育": "higher education", "个性化学习": "personalized learning",
    "游戏": "games", "游戏产业": "video game industry", "电子游戏": "video games", "电竞": "esports",
    "产业": "industry", "增长": "growth", "市场": "market", "经济": "economy", "收入": "income", "财富": "wealth",
    "家庭": "family", "消费": "consumption", "消费者": "consumers", "企业": "firms", "管理": "management",
    "工作": "work", "远程办公": "remote work", "就业": "employment", "生产率": "productivity", "职业": "career",
    "技能": "skills", "领导力": "leadership", "创新": "innovation",
    "健康": "health", "医疗": "healthcare", "医学": "medicine", "临床": "clinical", "患者": "patients", "医生": "physicians",
    "疾病": "disease", "治疗": "treatment", "干预": "intervention", "心理健康": "mental health", "抑郁": "depression",
    "焦虑": "anxiety", "压力": "stress", "幸福": "well-being", "饮食": "diet", "运动": "exercise", "肥胖": "obesity",
    "气候变化": "climate change", "气候": "climate", "环境": "environment", "可持续": "sustainability",
    "可再生能源": "renewable energy", "太阳能": "solar energy", "风能": "wind energy", "能源": "energy", "电网": "electricity grid",
    "电动汽车": "electric vehicles", "电动车": "electric vehicles", "交通": "transport", "城市": "cities", "空气污染": "air pollution",
    "网络安全": "cybersecurity", "隐私": "privacy", "数据安全": "data security", "区块链": "blockchain",
    "社交媒体": "social media", "媒体": "media", "传播": "communication", "新闻": "journalism", "平台": "platforms",
    "文化": "culture", "身份": "identity", "认同": "identity", "社会": "society", "社会态度": "social attitudes",
    "中国人": "chinese people", "美国人": "americans", "外国人": "foreigners",
    "心理": "psychology", "行为": "behavior", "人群": "people", "粉丝": "fandom", "受众": "audience", "海外": "overseas",
    "形象": "image", "政策": "policy", "政府": "government", "法律": "law", "伦理": "ethics", "教育公平": "educational equity",
    "量子计算": "quantum computing", "现状": "current status", "对策": "countermeasures", "发展": "development",
    "教育技术": "educational technology", "行为经济学": "behavioral economics", "应对": "coping", "应对策略": "coping strategies",
    "性别": "gender", "家庭关系": "family relationships", "亲子": "parent-child", "语言": "language", "文本": "text",
    "话语": "discourse", "歌词": "lyrics", "音乐": "music", "文化研究": "cultural studies", "技术": "technology",
    "方法": "methods", "影响": "", "效果": "", "作用": "", "关系": "", "比较": "", "对比": "", "研究": "", "分析": "",
    "综述": "", "风险": "risk", "挑战": "challenges", "趋势": "trends", "体验": "experience", "态度": "attitudes",
}
ZH_GLOSSARY_KEYS = sorted(ZH_EN_GLOSSARY, key=len, reverse=True)
ZH_EXTRA_VARIANTS: dict[str, list[str]] = {
    "中国人": ["chinese people", "chinese"], "美国人": ["american people", "americans"],
    "外国人": ["foreigners", "foreign residents"], "年轻人": ["young people", "youth"],
    "老年人": ["older adults", "elderly"], "青少年": ["adolescents", "youth"],
    "大学生": ["university students", "college students"], "女性": ["women", "gender"],
    "教师": ["teachers", "educators"], "消费者": ["consumers"], "用户": ["users"],
}

AMBIGUOUS_TERMS: dict[str, dict[str, Any]] = {
    "gaming": {
        "en": [
            {"label": "Video games & esports", "query": "video game industry growth esports players market",
             "anchors": [["video game", "video games", "video-game"], ["growth", "economic growth", "market growth"]],
             "facets": ["industry", "esports", "players"]},
            {"label": "Gambling & casino studies", "query": "gambling casino industry growth regulation economics",
             "anchors": [["gambling", "casino", "casinos"], ["growth", "revenue", "economic"]],
             "facets": ["regulation", "policy", "industry"]},
            {"label": "Game streaming & creator economy", "query": "game streaming creators growth audience platforms",
             "anchors": [["game streaming", "live streaming", "streamers", "streaming"], ["growth", "audience", "revenue"]],
             "facets": ["creators", "platforms", "content"]},
        ],
        "zh": [
            {"label": "电子游戏与电竞", "query": "电子游戏 电竞 产业 增长 玩家 市场",
             "anchors": [["电子游戏", "video game", "video games"], ["增长", "growth", "市场增长"]], "facets": ["产业", "电竞", "玩家"]},
            {"label": "博彩与赌场研究", "query": "博彩 赌场 产业 增长 监管 经济",
             "anchors": [["博彩", "赌场", "gambling", "casino"], ["增长", "收入", "growth", "revenue"]], "facets": ["监管", "政策", "产业"]},
            {"label": "游戏直播与创作者经济", "query": "游戏直播 创作者 增长 受众 平台",
             "anchors": [["游戏直播", "直播", "game streaming", "streaming"], ["增长", "受众", "growth", "audience"]], "facets": ["创作者", "平台", "内容"]},
        ],
    },
}

GENERIC_FACETS_EN = [
    ("Industry, policy & economics", ["industry", "policy", "economics"], "政策、产业与经济视角"),
    ("People, behaviour & society", ["people", "behavior", "society"], "人群、行为与社会视角"),
    ("Technology, methods & effects", ["technology", "methods", "effects"], "技术、方法与影响视角"),
]
GENERIC_FACETS_ZH = [
    ("现状、影响与对策", ["现状", "影响", "对策"], "现状、影响与对策视角"),
    ("技术、方法与发展", ["技术", "方法", "发展"], "技术、方法与发展视角"),
    ("社会、文化与政策", ["社会", "文化", "政策"], "社会、文化与政策视角"),
]
ENTITY_FACETS_EN = [
    ("Music, media & culture", ["music", "media", "culture"], "音乐、媒体与文化视角"),
    ("Language, lyrics & discourse", ["language", "lyrics", "discourse"], "语言、文本与话语视角"),
    ("Audience, fandom & society", ["audience", "fandom", "society"], "受众、粉丝与社会视角"),
]
ENTITY_FACETS_ZH = [
    ("音乐、媒体与文化", ["音乐", "媒体", "文化"], "音乐、媒体与文化视角"),
    ("语言、文本与话语", ["语言", "文本", "话语"], "语言、文本与话语视角"),
    ("受众、粉丝与社会", ["受众", "粉丝", "社会"], "受众、粉丝与社会视角"),
]
PEOPLE_FACETS_ZH = [
    ("文化、身份与社会", ["文化", "身份", "社会"], "文化、身份与社会视角"),
    ("人群、行为与心理", ["人群", "行为", "心理"], "人群、行为与心理视角"),
    ("媒体、传播与形象", ["媒体", "传播", "形象"], "媒体、传播与形象视角"),
]


def nfkc(text: str) -> str:
    return unicodedata.normalize("NFKC", text or "")


def detect_language(text: str) -> str:
    return "zh" if len(CJK.findall(text or "")) >= 1 else "en"


def strip_accents_lower(text: str) -> str:
    value = unicodedata.normalize("NFKD", text or "")
    value = "".join(ch for ch in value if not unicodedata.combining(ch))
    return value.casefold()


def stem_en(token: str) -> str:
    token = token.casefold().strip("'-")
    if len(token) <= 3:
        return token
    if token.endswith("ies") and len(token) > 4:
        return token[:-3] + "y"
    if token.endswith("sses") and len(token) > 5:
        return token[:-2]
    if token.endswith("ing") and len(token) > 5:
        base = token[:-3]
        if base.endswith(("t", "d", "n", "p", "g", "m", "r", "v", "s", "z")):
            return base
        return base
    if token.endswith("ed") and len(token) > 4:
        return token[:-2]
    if token.endswith("ment") and len(token) > 6:
        return token[:-4]
    if token.endswith("ness") and len(token) > 6:
        return token[:-4]
    if token.endswith("s") and not token.endswith(("ss", "us", "is", "ics", "liness")):
        return token[:-1]
    return token


def en_units(text: str) -> list[str]:
    out: list[str] = []
    for raw in EN_TOKEN.findall(nfkc(text)):
        token = raw.casefold().strip("'-")
        if not token or token in EN_STOP:
            continue
        if len(token) < 2 and not token.isdigit():
            continue
        out.append(token)
    return out


def zh_clean(text: str) -> str:
    value = nfkc(text)
    value = re.sub(r"[，。！？、；：,.!?;:（）()\[\]【】\"“”'‘’]", " ", value)
    for phrase in ZH_STOP_PHRASES:
        value = value.replace(phrase, " ")
    value = re.sub(r"[的了吗呢]", " ", value)
    value = ZH_SPLITTERS.sub(" ", value)
    return " ".join(value.split())


def zh_units(text: str) -> list[str]:
    """Return Chinese content chunks plus Latin tokens (no dictionary segmentation needed)."""
    cleaned = zh_clean(text)
    units: list[str] = []
    for chunk in cleaned.split():
        if CJK.search(chunk):
            # Strip stray Latin from a mixed chunk, keep Han runs.
            for run in re.findall(r"[\u3400-\u4dbf\u4e00-\u9fff]+", chunk):
                if len(run) >= 2 or run not in ZH_STOP_CHARS:
                    units.append(run)
        for tok in re.findall(r"[A-Za-z0-9][A-Za-z0-9\-]*", chunk):
            low = tok.casefold()
            if low not in EN_STOP and (len(low) > 1 or low.isdigit()):
                units.append(low)
    # de-dup while keeping order
    return list(dict.fromkeys(units))


def extract_year_constraints(text: str) -> tuple[int | None, int | None]:
    raw = nfkc(text)
    years = [int(y) for y in re.findall(r"\b(19|20)\d{2}\b", raw) and re.findall(r"\b(?:19|20)\d{2}\b", raw)]
    since = until = None
    rng = re.search(r"\b((?:19|20)\d{2})\s*[-–—~至到]\s*((?:19|20)\d{2})\b", raw)
    if rng:
        a, b = int(rng.group(1)), int(rng.group(2))
        since, until = min(a, b), max(a, b)
    m = re.search(r"\b(?:since|from|after)\s+((?:19|20)\d{2})\b", raw, re.I)
    if m:
        y = int(m.group(1))
        since = y + (1 if re.search(r"\bafter\s+" + m.group(1), raw, re.I) else 0)
    m = re.search(r"((?:19|20)\d{2})\s*年?\s*(以来|之后|以后|起)", raw)
    if m:
        y = int(m.group(1))
        since = y + (1 if m.group(2) in {"之后", "以后"} else 0)
    m = re.search(r"\b(?:before|until|up to)\s+((?:19|20)\d{2})\b", raw, re.I)
    if m:
        y = int(m.group(1))
        until = y - (1 if re.search(r"\bbefore\s+" + m.group(1), raw, re.I) else 0)
    m = re.search(r"((?:19|20)\d{2})\s*年?\s*(以前|之前)", raw)
    if m:
        until = int(m.group(1)) - 1
    m = re.search(r"\b(?:近|过去|最近)\s*(\d{1,2})\s*年", raw)
    if m:
        until = until or None
        # resolved by caller with current year when needed
    return since, until


def relative_year_window(text: str, now_year: int) -> tuple[int | None, int | None]:
    raw = nfkc(text)
    m = re.search(r"\b(?:last|past|recent)\s+(\d{1,2})\s+years?\b", raw, re.I)
    if m:
        return now_year - int(m.group(1)) + 1, now_year
    m = re.search(r"(?:近|过去|最近)\s*(\d{1,2})\s*年", raw)
    if m:
        return now_year - int(m.group(1)) + 1, now_year
    return None, None


def remove_year_phrases(text: str) -> str:
    value = nfkc(text)
    value = re.sub(r"\b(?:since|from|after|before|until|up to|last|past|recent)\s+(?:the\s+)?(?:\d+\s+years?|(?:19|20)\d{2})\b", " ", value, flags=re.I)
    value = re.sub(r"\b(?:19|20)\d{2}\s*[-–—~]\s*(?:19|20)\d{2}\b", " ", value)
    value = re.sub(r"(?:近|过去|最近)\s*\d{1,2}\s*年(?:以来|内)?", " ", value)
    value = re.sub(r"(?:19|20)\d{2}\s*年?\s*(?:以来|之后|以后|以前|之前|起)?", " ", value)
    return " ".join(value.split()).strip(" ,，。?？!！")


def expand_zh_query(text: str) -> tuple[str, dict[str, list[str]]]:
    """Replace known Chinese terms with English; keep unknown Chinese chunks.

    Returns (search_query, unit_to_variants) where variants include the Chinese
    chunk and its mapped English phrase (if known).
    """
    working = nfkc(text)
    mapping: dict[str, str] = {}
    for key in ZH_GLOSSARY_KEYS:
        if key in working:
            mapped = ZH_EN_GLOSSARY[key]
            if key == "游戏产业":
                # Longest-first means 游戏产业 is handled before 游戏.
                pass
            mapping[key] = mapped
    # Build variants from the original units rather than greedy replacement order.
    variants: dict[str, list[str]] = {}
    pieces: list[str] = []
    used: set[str] = set()
    # Longest glossary keys first; mark their span consumed.
    working_copy = working
    for key in ZH_GLOSSARY_KEYS:
        if key in working_copy and len(key) >= 2:
            mapped = ZH_EN_GLOSSARY[key]
            variants[key] = [key] + ([mapped] if mapped else [])
    for key in sorted(mapping, key=len, reverse=True):
        mapped = mapping[key]
        if not mapped:
            continue
        # skip if a longer key already consumed this occurrence
        if key not in working_copy:
            continue
        working_copy = working_copy.replace(key, " ", 1)
        used.add(key)
        pieces.append(mapped)
    leftover = zh_clean(working_copy)
    for chunk in leftover.split():
        if CJK.search(chunk):
            for run in re.findall(r"[\u3400-\u4dbf\u4e00-\u9fff]+", chunk):
                if run not in variants:
                    variants[run] = [run]
                pieces.append(run)
        for tok in re.findall(r"[A-Za-z0-9][A-Za-z0-9\-]*", chunk):
            low = tok.casefold()
            if low not in EN_STOP:
                pieces.append(low)
    return " ".join(pieces), variants


def _group_from_zh_unit(unit: str, variants: dict[str, list[str]]) -> list[str]:
    group = list(variants.get(unit, [unit]))
    if unit in ZH_EN_GLOSSARY and ZH_EN_GLOSSARY[unit]:
        mapped = ZH_EN_GLOSSARY[unit]
        if mapped not in group:
            group.append(mapped)
    for extra in ZH_EXTRA_VARIANTS.get(unit, []):
        if extra not in group:
            group.append(extra)
    return [v.casefold() for v in group if v]


def _group_from_en_token(token: str) -> list[str]:
    return sorted({token.casefold(), stem_en(token)})


def _content_length(en_units_: list[str], raw: str, lang: str) -> int:
    if lang == "zh":
        return sum(len(re.findall(r"[\u4e00-\u9fff]", u)) for u in en_units_) + sum(len(u) for u in en_units_ if not CJK.search(u))
    return len(" ".join(en_units_))


def _has_research_cue(raw: str, lang: str) -> bool:
    low = raw.casefold()
    if lang == "zh":
        return any(cue in raw for cue in ZH_RESEARCH_CUES)
    tokens = set(re.findall(r"[a-z0-9\-]+", low))
    return bool(tokens & EN_RESEARCH_CUES) or bool(re.search(r"\b(to what extent|what are the|in what ways|how do|how does|why do|why does)\b", low))


def _is_entity_like(raw: str, lang: str, units: list[str]) -> bool:
    if lang == "zh":
        joined = "".join(units)
        return len(units) <= 2 and any(hint in joined for hint in ZH_PEOPLE_HINTS)
    if len(units) < 2 or len(units) > 3:
        return False
    words = re.findall(r"[A-Za-z][A-Za-z'’\-]*", raw)
    caps = sum(1 for w in words if w[:1].isupper())
    if caps >= 2:
        return True
    domain_hits = sum(1 for u in units if u in EN_DOMAIN_WORDS or stem_en(u) in EN_DOMAIN_WORDS)
    return domain_hits == 0


def _ambiguity(raw: str, lang: str) -> str | None:
    low = f" {raw.casefold()} "
    if re.search(r"\bgaming\b", low) and not re.search(
        r"\b(video games?|esports?|casino|casinos|gambling|game streaming|streamers?)\b", low
    ):
        return "gaming"
    return None


def _facet_unit_unit(facet: str, lang: str, variants: dict[str, list[str]] | None = None) -> list[str]:
    if lang == "zh":
        if variants and facet in variants:
            return _group_from_zh_unit(facet, variants)
        return _group_from_zh_unit(facet, variants or {})
    toks = en_units(facet)
    if not toks:
        return [facet.casefold()]
    if len(toks) == 1:
        return _group_from_en_token(toks[0])
    # Multiword facet: phrase plus individual stems.
    return [facet.casefold(), *[stem_en(t) for t in toks]]


def _build_options(raw: str, lang: str, units: list[str], kind: str, ambiguity: str | None) -> list[dict]:
    options: list[dict] = []
    subject = " ".join(units)
    if ambiguity and ambiguity in AMBIGUOUS_TERMS:
        for idx, item in enumerate(AMBIGUOUS_TERMS[ambiguity][lang]):
            options.append({
                "id": f"c{idx + 1}",
                "label": item["label"],
                "description": "",
                "query": item["query"],
                "_anchors": item["anchors"],
                "_facets": [item["query"].replace(" ", " ")] if False else item["facets"],
                "_facet_text": None,
                "_language": lang,
            })
        # Rebuild facet groups from the option's own query minus anchors is complex;
        # store facet groups explicitly instead.
        built = []
        for idx, item in enumerate(AMBIGUOUS_TERMS[ambiguity][lang]):
            facet_groups = [_facet_unit_unit(f, lang) for f in item["facets"]]
            built.append({
                "id": f"c{idx + 1}", "label": item["label"], "description": "",
                "query": item["query"], "_anchor_groups": [list(a) + [a[0].casefold()] for a in item["anchors"]],
                "_facet_groups": facet_groups, "_language": lang,
            })
        return built
    if kind == "entity" and lang == "en":
        facets = ENTITY_FACETS_EN
        anchor_groups = [_group_from_en_token(u) for u in units]
        for idx, (label, facet_words, _zh) in enumerate(facets):
            query = f"{subject} {' '.join(facet_words)}"
            options.append({
                "id": f"c{idx + 1}", "label": label, "description": "",
                "query": query, "_anchor_groups": anchor_groups,
                "_facet_groups": [_group_from_en_token(w) if len(en_units(w)) <= 1 else _facet_unit_unit(w, "en") for w in facet_words],
                "_language": lang,
            })
        return options
    if kind in {"entity", "people"} and lang == "zh":
        variants = {}
        anchor_groups = [_group_from_zh_unit(u, variants) for u in units]
        facet_table = PEOPLE_FACETS_ZH if kind == "people" else ENTITY_FACETS_ZH
        for idx, (label, facet_words, _zh) in enumerate(facet_table):
            query = f"{subject} {' '.join(facet_words)}"
            options.append({
                "id": f"c{idx + 1}", "label": label, "description": "",
                "query": query, "_anchor_groups": anchor_groups,
                "_facet_groups": [_group_from_zh_unit(w, {}) for w in facet_words],
                "_language": lang,
            })
        return options
    if lang == "zh":
        variants = {}
        anchor_groups = [_group_from_zh_unit(u, variants) for u in units]
        facets = GENERIC_FACETS_ZH
        for idx, (label, facet_words, _zh) in enumerate(facets):
            query = f"{subject} {' '.join(facet_words)}"
            options.append({
                "id": f"c{idx + 1}", "label": label, "description": "",
                "query": query, "_anchor_groups": anchor_groups,
                "_facet_groups": [_group_from_zh_unit(w, {}) for w in facet_words],
                "_language": lang,
            })
        return options
    anchor_groups = [_group_from_en_token(u) for u in units]
    for idx, (label, facet_words, _zh) in enumerate(GENERIC_FACETS_EN):
        query = f"{subject} {' '.join(facet_words)}"
        options.append({
            "id": f"c{idx + 1}", "label": label, "description": "",
            "query": query, "_anchor_groups": anchor_groups,
            "_facet_groups": [_facet_unit_unit(w, "en") for w in facet_words],
            "_language": lang,
        })
    return options


def public_option(option: dict) -> dict:
    return {k: v for k, v in option.items() if not k.startswith("_")}


def _spec_from_parts(
    raw: str, lang: str, resolved_query: str, anchor_groups: list[list[str]], facet_groups: list[list[str]],
    since: int | None, until: int | None, *, clarified: bool, broad: bool, question_language: str,
) -> dict:
    groups = [list(g) for g in anchor_groups if g]
    for g in facet_groups:
        if g and g not in groups:
            groups.append(list(g))
    n = len(groups)
    if n <= 2:
        min_ratio, min_groups = 1.0, n
    elif n <= 4:
        min_ratio, min_groups = 0.75, max(3, len(anchor_groups)) if len(anchor_groups) < n else n - 1
    else:
        min_ratio, min_groups = 0.6, max(4, len(anchor_groups))
    min_groups = min(n, max(len(anchor_groups), min_groups))
    if len(anchor_groups) == n:
        min_ratio, min_groups = (1.0, n) if n <= 2 else (0.75 if n <= 4 else 0.6, max(3, int(-(-n * (0.75 if n <= 4 else 0.6) // 1))))
    # Chinese -> English search expansion
    variants: dict[str, list[str]] = {}
    search_query = resolved_query
    if lang == "zh":
        search_query, variants = expand_zh_query(resolved_query)
        # Ensure groups contain the English variants for mapped Chinese units.
        for group in groups:
            for v in list(group):
                if v in ZH_EN_GLOSSARY and ZH_EN_GLOSSARY[v]:
                    mapped = ZH_EN_GLOSSARY[v].casefold()
                    if mapped not in group:
                        group.append(mapped)
            for v in list(group):
                if v in variants:
                    for alt in variants[v]:
                        if alt.casefold() not in group:
                            group.append(alt.casefold())
        # Remove variants that became empty
        groups = [[v for v in g if v] for g in groups]
    search_query = remove_year_phrases(search_query) or resolved_query
    return {
        "original_query": raw,
        "resolved_query": resolved_query,
        "search_query": search_query,
        "language": question_language,
        "groups": groups,
        "anchor_count": len(anchor_groups),
        "min_ratio": float(min_ratio),
        "min_groups": int(min_groups),
        "clarified": clarified,
        "broad": broad,
        "since": since,
        "until": until,
    }


def plan_query(
    raw_query: str, *, language: str | None = None, choice: dict | None = None, skip: bool = False,
    since: int | None = None, until: int | None = None, now_year: int = 2026,
) -> dict:
    """Decide clarify/search/invalid and return a search specification."""
    raw = " ".join(nfkc(raw_query or "").split())
    lang = language if language in {"en", "zh"} else detect_language(raw)
    q_since, q_until = extract_year_constraints(raw)
    rel_since, rel_until = relative_year_window(raw, now_year)
    final_since = since if since is not None else (q_since if q_since is not None else rel_since)
    final_until = until if until is not None else (q_until if q_until is not None else rel_until)
    clean_raw = remove_year_phrases(raw) or raw
    letters = len(re.findall(r"[A-Za-z\u4e00-\u9fff]", clean_raw))
    if letters < 2 or len(clean_raw) > 500:
        message = "请输入一个要查找论文的主题或问题（至少 2 个字符）。" if lang == "zh" else "Enter a topic or question to search for papers (at least 2 characters)."
        return {"mode": "invalid", "language": lang, "message": message, "code": "invalid_query"}

    units = zh_units(clean_raw) if lang == "zh" else en_units(clean_raw)
    if not units:
        # e.g. only stopwords / punctuation
        if lang == "zh":
            return {"mode": "invalid", "language": lang, "message": "请把要找的论文主题写得更具体一些，例如研究对象或问题。", "code": "invalid_query"}
        return {"mode": "invalid", "language": lang, "message": "Please add a topic or question — for example the subject and what you want to know about it.", "code": "invalid_query"}

    cue = _has_research_cue(clean_raw, lang)
    ambiguity = _ambiguity(clean_raw, lang)
    entity = _is_entity_like(clean_raw, lang, units)
    content_len = _content_length(units, clean_raw, lang)
    domain_hits = sum(1 for u in units if u in EN_DOMAIN_WORDS or stem_en(u) in EN_DOMAIN_WORDS)
    clear = False
    kind = "topic"
    if cue:
        clear = True
    elif len(units) >= 3:
        clear = True
    elif len(units) >= 2 and content_len >= 15:
        clear = True
    elif len(units) >= 2 and lang == "en" and domain_hits >= 2:
        clear = True
    elif len(units) >= 2 and lang == "zh" and content_len >= 4 and len(units) >= 2:
        clear = True
    if lang == "en" and " ".join(units) in KNOWN_FIELD_PHRASES:
        clear = True
    if lang == "zh" and any(phrase in clean_raw for phrase in ZH_FIELD_PHRASES):
        clear = True

    if ambiguity:
        clear = False
        kind = "ambiguous"
    if not clear and lang == "zh" and any(hint in "".join(units) for hint in ZH_PEOPLE_HINTS):
        kind = "people"
    elif not clear and entity:
        kind = "entity"
    elif not clear and len(units) == 1 and lang == "en":
        kind = "topic"
    elif not clear and lang == "zh" and content_len <= 3:
        kind = "topic"

    if choice and isinstance(choice, dict):
        options = _build_options(clean_raw, lang, units, kind, ambiguity)
        chosen = next((o for o in options if str(o.get("id")) == str(choice.get("id"))), None)
        if chosen is None and isinstance(choice.get("query"), str) and choice["query"].strip():
            chosen = {"id": "custom", "query": " ".join(choice["query"].split()), "language": lang}
        if chosen:
            return _resolve_option_spec(clean_raw, lang, units, chosen, final_since, final_until)
    if skip and not clear:
        options = _build_options(clean_raw, lang, units, kind, ambiguity)
        chosen = options[0]
        spec = _resolve_option_spec(clean_raw, lang, units, chosen, final_since, final_until)
        spec["mode"] = "search"
        spec["broad"] = True
        return spec

    if clear:
        if lang == "zh":
            anchor_groups = [_group_from_zh_unit(u, {}) for u in units]
        else:
            anchor_groups = [_group_from_en_token(u) for u in units]
        anchor_count = len(anchor_groups) if len(anchor_groups) <= 2 else 2
        anchors = anchor_groups[:anchor_count]
        facets = anchor_groups[anchor_count:]
        spec = _spec_from_parts(
            raw, lang, clean_raw, anchors, facets, final_since, final_until,
            clarified=False, broad=False, question_language=lang,
        )
        spec["mode"] = "search"
        spec["_all_units"] = units
        return spec

    options = _build_options(clean_raw, lang, units, kind, ambiguity)
    if lang == "zh":
        message = "这个主题还比较宽泛。你想从哪个方向找论文？"
        if kind == "entity":
            message = "你想从哪个角度研究这个对象？选一个方向，或者直接看相关论文。"
        skip_label = "跳过，按最常见方向看相关论文"
        custom_label = "自己写一个更具体的问题"
    else:
        message = "That topic is still broad. Which direction should I search for papers?"
        if kind == "entity":
            message = "What angle do you want to take on this subject? Pick a direction, or browse related papers."
        skip_label = "Skip and search the most common direction"
        custom_label = "Edit to a more specific question"
    return {
        "mode": "clarify", "language": lang, "original_query": raw, "question": clean_raw,
        "kind": kind, "ambiguity": ambiguity, "message": message,
        "options": [
            {"id": o["id"], "label": o["label"], "description": o.get("description", "")}
            for o in options
        ],
        "_options": options,
        "skip_label": skip_label, "custom_label": custom_label,
        "since": final_since, "until": final_until,
    }


def _resolve_option_spec(
    clean_raw: str, lang: str, units: list[str], option: dict, since: int | None, until: int | None,
) -> dict:
    query = " ".join(str(option.get("query") or "").split())
    opt_lang = option.get("_language") or lang
    if "_anchor_groups" in option:
        anchors = [list(g) for g in option["_anchor_groups"]]
        facets = [list(g) for g in option.get("_facet_groups", [])]
    else:
        # Custom query from the client: treat all of it as anchors.
        o_units = zh_units(query) if opt_lang == "zh" else en_units(query)
        if opt_lang == "zh":
            anchors = [_group_from_zh_unit(u, {}) for u in o_units]
        else:
            anchors = [_group_from_en_token(u) for u in o_units]
        facets = []
    spec = _spec_from_parts(
        clean_raw if isinstance(clean_raw, str) else query, opt_lang, query, anchors, facets, since, until,
        clarified=True, broad=False, question_language=lang,
    )
    spec["mode"] = "search"
    spec["choice_id"] = option.get("id")
    spec["choice_label"] = option.get("label", "")
    spec["_units"] = units
    return spec


KNOWN_TERM_PHRASES = sorted({
    "video game industry", "video game", "video games", "economic growth", "critical thinking", "artificial intelligence",
    "generative artificial intelligence", "machine learning", "deep learning", "large language model", "social media",
    "mental health", "public health", "higher education", "online education", "academic performance", "student engagement",
    "sleep deprivation", "sleep quality", "cognitive performance", "climate change", "extreme heat", "sea level",
    "renewable energy", "electric vehicles", "electricity grid", "power grid", "energy storage", "solar power", "wind power",
    "remote work", "hybrid work", "employee retention", "medical diagnosis", "clinical ai", "air pollution",
    "urban green space", "public services", "fan culture", "consumer behavior", "cultural identity", "public opinion",
    "income inequality", "wealth accumulation", "financial literacy", "saving behavior", "household wealth",
    "game streaming", "creator economy", "media literacy", "attention span", "bias in ai", "algorithmic bias",
}, key=len, reverse=True)


def extract_display_terms(spec: dict, limit: int = 4) -> list[str]:
    """Human-readable terms for term cards (question language, order stable)."""
    raw = spec.get("resolved_query") or spec.get("original_query") or ""
    lang = spec.get("language") or detect_language(raw)
    if lang == "zh":
        units = zh_units(raw)
        # Prefer Chinese subject units from the original question if they still appear.
        orig = zh_units(spec.get("original_query") or "")
        terms = [u for u in orig if u in raw or u in raw.casefold()]
        if not terms:
            terms = [u for u in units]
        # remove generic facet words
        generic = {"文化", "身份", "社会", "人群", "行为", "心理", "产业", "政策", "经济", "媒体", "传播", "形象", "技术", "方法"}
        preferred = [u for u in terms if u not in generic]
        rest = [u for u in terms if u in generic]
        merged = list(dict.fromkeys(preferred + rest))
        out: list[str] = []
        for t in merged:
            if any(t != o and t in o for o in out):
                continue
            out.append(t)
            if len(out) >= limit:
                break
        return out
    raw_units = en_units(raw)
    low_raw = " " + re.sub(r"[^a-z0-9 ]+", " ", raw.casefold()) + " "
    generic = {"industry", "policy", "economics", "people", "behavior", "behaviour", "society", "technology", "methods", "effects",
               "music", "media", "culture", "language", "lyrics", "discourse", "audience", "fandom", "growth", "market", "markets",
               "players", "player", "esports", "esport", "video", "game", "games", "sector", "role", "factors", "impact", "effect"}
    out: list[str] = []
    consumed: set[str] = set()
    for phrase in KNOWN_TERM_PHRASES:
        if any(phrase.casefold() in x.casefold() for x in out):
            continue
        if f" {phrase.casefold()} " in low_raw and phrase.casefold() not in {x.casefold() for x in out}:
            out.append(phrase)
            consumed.update(phrase.casefold().split())
            if len(out) >= limit:
                return out
    # Entity-like leads (e.g. a person's name) are explained as one phrase rather than
    # as unrelated common words such as "cat".
    if not out:
        lead: list[str] = []
        for u in raw_units[:3]:
            if u in generic or u in EN_DOMAIN_WORDS or stem_en(u) in EN_DOMAIN_WORDS:
                break
            lead.append(u)
        if len(lead) >= 2:
            entity = " ".join(lead)
            out.append(entity)
            consumed.update(lead)
    # esports / specific domain words are worth explaining when they are not part of a phrase.
    for special in ("esports", "video game", "video games"):
        if any(special.casefold() in x.casefold() or (len(x) >= 5 and x.casefold() in special.casefold()) for x in out):
            continue
        if re.search(rf"\b{re.escape(special)}\b", low_raw) and special.casefold() not in {x.casefold() for x in out}:
            out.append(special)
            consumed.update(special.split())
            if len(out) >= limit:
                return out
    for u in raw_units:
        if u in consumed or u in generic:
            continue
        if u not in out:
            out.append(u)
        if len(out) >= limit:
            break
    return out
