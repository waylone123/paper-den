"""Normalize question details independently of the broad topic and answer angle."""
import re
from collections.abc import Iterable

from app.topics import STOP_WORDS, TOPICS, normalized_query

# Collapse equivalent search concepts without treating every word about a topic as evidence.
CONCEPTS = {
    "brand": ("brand", "brands", "manufacturer", "manufacturers", "automakers", "automaker", "car makers", "car maker"),
    "student": (
        "children", "childrens", "child", "kids", "kid", "pupil", "pupils", "schoolchildren", "schoolchild",
        "school kids", "young people", "young learners", "student", "students", "learner", "learners",
        "adolescent", "adolescents",
    ),
    "reasoning": (
        "critical thinking skills", "critical-thinking skills", "critical thinking", "thinking skills",
        "problem-solving skills", "problem solving skills", "critical reasoning", "reasoning skills",
        "independent thinking skills", "independent thinking", "independent learning", "independent problem solving",
        "problem solving", "problem-solving", "analytical thinking", "self-regulated learning", "metacognition",
        "think independently", "thinking independently", "think for themselves", "thinking for themselves",
        "think critically", "thinking critically", "ability to think for themselves", "ability to think",
        "reason independently", "reasoning independently", "learn independently", "learning independently",
        "solve problems independently", "solving problems independently", "independent thought",
        "recalling and applying concepts independently", "cognitive skills", "cognition", "reasoning", "thinking", "think",
    ),
    "development": ("cognitive development", "brain development", "neurodevelopment", "long-term development"),
    "grid": ("electricity grid", "electricity grids", "power grid", "power grids", "power system", "power systems", "electricity system", "electricity systems", "grid", "grids"),
    "charging": (
        "charging station", "charging stations", "charge point", "charge points", "fast charging", "charging speed",
        "supercharger", "superchargers", "charging", "charger", "chargers", "recharge", "charge", "charges",
    ),
    "price": ("how much", "sticker price", "purchase price", "prices", "price", "pricing", "msrp", "affordability", "affordable"),
    "budget": ("budgeting", "budgets", "budget"),
    "saving": ("emergency savings", "emergency fund", "savings", "saving", "save", "saved"),
    "investing": ("long-term investing", "index funds", "index fund", "investments", "investment", "investing", "invest", "diversified portfolio"),
    "income": ("income", "earnings", "salary", "wages"),
    "skill": ("skills", "skill"),
    "privacy": ("data protection", "privacy"),
    "airquality": ("air pollution", "air quality", "exhaust pollution"),
    "intrusion": ("hacker", "hackers", "unauthorized access", "account compromise", "compromised account", "account takeover"),
}
FORM_TO_CONCEPT = {form: concept for concept, forms in CONCEPTS.items() for form in forms}
CONCEPT_PATTERN = re.compile(
    r"\b(?:" + "|".join(map(re.escape, sorted(FORM_TO_CONCEPT, key=len, reverse=True))) + r")\b"
)
# Product and organisation names are subjects, not extra requested details. A
# brand mention is resolved to its topic by the planner before scope is built.
SUBJECT_ENTITIES = (
    "tesla", "nissan", "ford", "byd", "model 3", "model y", "model s", "model x",
    "mustang mach-e", "mach-e", "leaf", "supercharger", "autopilot",
)
ENTITY_PATTERN = re.compile(r"\b(?:" + "|".join(map(re.escape, sorted(SUBJECT_ENTITIES, key=len, reverse=True))) + r")\b")
QUESTION_FILLER = frozenset(
    "affect affects affecting effect effects influence influences impact impact on using usage used works work working "
    "benefit advantage disadvantage risk cost limitation drawback challenge downside upside pro con strength weakness tradeoff tradeoffs "
    "good bad better best improve improving improved improvement positive negative main key actual specifically example examples "
    "learn of explain show some list name "
    "help give want need know difference versus vs followup former latter same question consider topic "
    "possible much often ever also then there any something general do did why biggest further deeper "
    "important importance matter happen happening change changes changing alter alters stop stops stopping "
    "harm harms hurt hurts make makes cause causes lead leads shape shapes support supports boost boosts "
    "weaken weakens weakening strengthen strengthens reduce reduces reducing increase increases increasing "
    "someone somebody people way ways quick quickly say says saying according through via toward towards among amongst ability abilities".split()
)


def normalized(text: str) -> str:
    # Treat curly apostrophes and possessives consistently so "children’s",
    # "children's" and "childrens" reach the same concept.
    value = text.casefold().replace("’", "'").replace("‘", "'")
    value = re.sub(r"'s\b", "", value)
    value = re.sub(r"s'(?=\s|$)", "s", value)
    return " ".join(re.findall(r"[^\W_]+", value))


def singular(word: str) -> str:
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 4 and word.endswith(("sses", "ches", "shes", "xes", "zes")):
        return word[:-2]
    if len(word) > 3 and word.endswith("s") and not word.endswith(("ss", "us", "is", "ics")):
        return word[:-1]
    return word


def concept_terms(text: str) -> set[str]:
    value = CONCEPT_PATTERN.sub(lambda match: FORM_TO_CONCEPT[match[0]], normalized(text))
    return {singular(word) for word in value.split() if word not in STOP_WORDS and (len(word) > 1 or word.isdigit())}


def question_scope(question: str, topics: Iterable[str] = ()) -> list[str]:
    """Keep requested outcomes or constraints after removing the named subject and question framing."""
    text = normalized_query(question)
    text = re.sub(r"^(what|which) (models?|brands?) (?:does|do) (.+) (?:make|offer|sell)$", r"\2 \3", text)
    text = re.sub(r"^how (?:do|can|should) (?:i|we|you) (?:make|build|create|train|develop)\b", " ", text)
    text = re.sub(r"\bto (?:make|build|create|train|develop)\b", " ", text)
    text = re.sub(r"^(?:please )?(?:make|build|create|train|develop)\b", " ", text)
    topics = tuple(topics)
    for topic in topics:
        aliases = TOPICS.get(topic, (normalized(topic),))
        for alias in sorted(aliases, key=len, reverse=True):
            text = re.sub(rf"\b{re.escape(alias)}\b", " ", text)

    filler = QUESTION_FILLER
    if "cybersecurity" in topics:
        # The bundled overview already studies cybersecurity in a business setting.
        filler = filler | {"business"}
    if set(topics) & {"AI in education", "healthcare AI", "AI"}:
        filler = filler | {"ai", "artificial", "intelligence"}

    text = ENTITY_PATTERN.sub(" ", text)
    return sorted(concept_terms(text) - filler)
