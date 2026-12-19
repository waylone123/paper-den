"""Topic aliases and evidence vocabulary for the offline corpus."""
from difflib import get_close_matches
from functools import lru_cache
import re

TOPICS = {
    "AI in education": (
        "ai in education", "ai and education", "ai for education", "educational ai", "ai tutors", "ai tutoring",
        "ai in schools", "ai tools in schools", "ai in the classroom", "ai in classrooms",
        "ai for teachers", "chatgpt in education", "chatgpt in schools",
        "artificial intelligence in education", "artificial intelligence in schools",
    ),
    "renewable energy": ("renewable energy", "renewables", "solar power", "wind power", "clean energy"),
    "cybersecurity": ("cybersecurity", "cyber security", "information security", "ransomware", "cyber risk"),
    "electric vehicles": ("electric vehicles", "electric vehicle", "electric cars", "electric car", "evs", "ev"),
    "remote work": ("remote work", "working from home", "work from home", "hybrid work", "telework", "telecommuting"),
    "blockchain": ("blockchain", "distributed ledger", "smart contracts", "smart contract"),
    "climate change": ("climate change", "global warming", "climate adaptation", "climate risks"),
    "healthcare AI": (
        "healthcare ai", "ai in healthcare", "medical ai", "clinical ai", "ai in medicine", "ai for healthcare",
        "ai in health care", "ai in hospitals", "ai for doctors", "artificial intelligence in healthcare",
    ),
    "personal finance": (
        "personal finance", "financial literacy", "wealth accumulation", "wealth building", "building wealth",
        "build wealth", "money management", "saving and investing", "saving money", "financial freedom",
        "how to be rich", "how to get rich", "get rich", "become wealthy", "how to become wealthy",
        "increase income", "increase my income", "increase your income", "increase their income",
        "income growth", "earning more", "earn more", "earn more money", "earn extra money", "save for retirement",
    ),
}

# Brand names resolve to the topic they belong to. They never prove that a
# particular attribute (price, charging speed, and so on) is covered.
BRAND_TOPICS = {
    "Tesla": ("tesla", "特斯拉"),
    "Nissan": ("nissan",),
    "Ford": ("ford",),
    "BYD": ("byd",),
}
BRAND_DEFAULT_TOPIC = {
    "Tesla": "electric vehicles",
    "Nissan": "electric vehicles",
    "Ford": "electric vehicles",
    "BYD": "electric vehicles",
}


def detect_brands(text: str) -> list[str]:
    lowered = text.casefold()
    return [brand for brand, aliases in BRAND_TOPICS.items() if any(alias in lowered for alias in aliases)]

FOCUS_TERMS = {
    "benefits": frozenset("benefit benefits advantage advantages improve improves improved reduce reduces reduced savings efficiency opportunity opportunities useful strength strengths upside upsides pros positive faster flexibility gains".split()),
    "risks": frozenset("risk risks cost costs costly limitation limitations challenge challenges disadvantage disadvantages drawback drawbacks tradeoff tradeoffs concern concerns downside downsides cons negative expensive higher shortage bias difficult barriers burden losses penalties friction downtime weakness weaknesses".split()),
}
BENEFIT_ANGLES = {"pros", "benefit", "benefits", "advantage", "advantages", "strengths"}
RISK_ANGLES = {"cons", "cost", "costs", "risk", "risks", "disadvantage", "disadvantages", "drawbacks", "weaknesses"}
QUERY_WORDS = {
    token for aliases in TOPICS.values() for alias in aliases for token in alias.split()
    if len(token) >= 6
} | {"advantage", "advantages", "disadvantage", "disadvantages", "benefits", "important"}
STOP_WORDS = frozenset(
    "a an and are as at be by can could do does for from had has have how i in is it its me of on or our should that the their them these this those to up use was we were what when where which who why will with would you your research overview evidence about impacts impact explain tell describe compare versus pros cons please more".split()
)

# Match longer terms first. Keep unknown words and constraints such as prices
# in the search so that a topical match cannot answer a more specific question.
TERMS = {
    "生成式人工智能": "generative AI", "生成式ai": "generative AI", "人工智能": "artificial intelligence",
    "大学生": "university students", "高中生": "high school students", "学生": "students",
    "孩子": "children", "儿童": "children", "独立思考": "independent thinking", "批判性思维": "critical thinking",
    "批判性思考": "critical thinking", "教育": "education", "学习成绩": "academic performance",
    "马来西亚": "Malaysia", "电动汽车": "electric vehicles", "电动车": "electric vehicles", "特斯拉": "Tesla",
    "个人理财": "personal finance", "理财": "personal finance", "财富积累": "wealth accumulation",
    "致富": "how to be rich", "变富": "how to be rich", "变得富有": "how to be rich",
    "收入": "income", "储蓄": "saving", "存钱": "saving",
    "睡眠质量": "sleep quality", "睡眠不足": "sleep deprivation", "睡眠": "sleep", "记忆力": "memory", "记忆": "memory",
    "社交媒体": "social media", "心理健康": "mental health",
    "车型": "models", "品牌": "brands", "车厂": "manufacturers", "价格": "price", "销量": "sales",
    "可再生能源": "renewable energy", "远程工作": "remote work", "气候变化": "climate change",
    "网络安全": "cybersecurity", "区块链": "blockchain", "医疗人工智能": "healthcare AI",
    "教育中的人工智能": "AI in education", "人工智能在教育中": "AI in education",
    "优点": "benefits", "好处": "benefits", "缺点": "drawbacks", "风险": "risks",
    "有什么": "what are", "有哪些": "what are", "是什么": "what is", "是不是": "is",
    "它们": "their", "它的": "its", "影响": "affect", "请问": "please",
}
TERM_PATTERN = re.compile("|".join(sorted(TERMS, key=len, reverse=True)), re.I)


def search_vocabulary(text: str) -> str:
    """Map familiar Chinese search phrases without modifying the saved user message."""
    if not re.search(r"[\u4e00-\u9fff]", text):
        return text
    mapped = TERM_PATTERN.sub(lambda match: f" {TERMS[match[0].casefold()]} ", text)
    mapped = re.sub(r"(?<!\S)(?:的|吗|呢|是|对|会|可以|了|和)(?=\s|[？。！]|$)", " ", mapped)
    return " ".join(mapped.strip(" ？。！").split()) or text


def words(value: str) -> set[str]:
    return set(re.findall(r"[^\W_]+", value.casefold()))


def keywords(value: str) -> set[str]:
    return {word for word in words(value) - STOP_WORDS if len(word) > 1}


@lru_cache(maxsize=512)
def correct_word(word: str) -> str:
    if len(word) < 6 or word in QUERY_WORDS:
        return word
    candidates = [term for term in QUERY_WORDS if term[:2] == word[:2] and abs(len(term) - len(word)) <= 1]
    matches = get_close_matches(word, candidates, n=2, cutoff=0.85)
    return matches[0] if len(matches) == 1 else word


def normalized_query(text: str) -> str:
    return " ".join(correct_word(word) for word in re.findall(r"[^\W_]+", text.casefold()))


def detect_topics(text: str) -> list[str]:
    normalized = normalized_query(text)
    spans = []
    for topic, aliases in TOPICS.items():
        positions = [match.start() for alias in aliases if (match := re.search(rf"\b{re.escape(alias)}\b", normalized))]
        if positions:
            spans.append((min(positions), topic))
    return [topic for _, topic in sorted(spans)]


def question_focus(text: str) -> str:
    tokens = set(normalized_query(text).split())
    paired_angles = tokens & BENEFIT_ANGLES and tokens & RISK_ANGLES and tokens & {"and", "or"}
    if tokens & {"compare", "versus", "vs", "tradeoffs", "tradeoff"} or paired_angles:
        return "comparison"
    if tokens & FOCUS_TERMS["risks"]:
        return "risks"
    if tokens & (FOCUS_TERMS["benefits"] | {"important", "importance", "matters"}):
        return "benefits"
    return "overview"
