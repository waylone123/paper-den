"""Build Markdown findings exclusively from retrieved, numbered evidence."""
import re

from langchain_core.messages import AIMessage

from app.literature import abstract_excerpt
from app.llm import FALLBACK_WARNING, LanguageModel, ModelUnavailable
from app.relevance import concept_terms
from app.state import ResearchState, Source
from app.tools.summarizer import planned_notes, summarize

LIMITATION = re.compile(
    r"\b(?:cannot establish|cannot be generalized|do(?:es)? not (?:prove|guarantee)|"
    r"not a guarantee|specific classroom|observational|uncertain|depends on|depend on|"
    r"should not be exposed|generalizing\b.{0,60}\bdepends)\b",
    re.I,
)


def limitations(selected: list[Source], passages: dict[int, list[str]]) -> list[tuple[str, int]]:
    """Quote caveats already present in cited evidence; never invent a caveat."""
    cited = {sentence for values in passages.values() for sentence in values}
    found: list[tuple[str, int]] = []
    seen_sources: set[int] = set()
    for number, source in enumerate(selected, 1):
        if number in seen_sources:
            continue
        for sentence in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])|\n+", source.get("content", "")):
            sentence = sentence.strip()
            if sentence in cited or not 55 <= len(sentence) <= 460:
                continue
            if LIMITATION.search(sentence):
                found.append((sentence, number))
                seen_sources.add(number)
                break
        if len(found) == 2:
            break
    return found


def markdown_text(value: str) -> str:
    # Escape Markdown control characters from query and evidence. The browser also renders via text nodes.
    return re.sub(r"([\\`*_{}\[\]<>])", r"\\\1", value)


def citation(source: Source) -> dict:
    return {key: value for key, value in source.items() if key != "content"}


def references(state: ResearchState) -> dict:
    """Show a catalog result or saved citation without inventing findings from a title."""
    lookup = bool(state.get("citation_lookup"))
    sources = state["citation_lookup"] if lookup else [citation(s) for s in state["retrieved_sources"]]
    topic = state["research_topic"]
    if lookup:
        heading = state["final_answer"]
    else:
        since = state["research_plan"].get("since")
        heading = f"Papers on **{markdown_text(topic)}**" + (f" since {since}" if since else "")
    lines = [heading, ""]
    excerpts = []
    for number, source in enumerate(sources, 1):
        year = f" ({source['year']})" if source.get("year") else ""
        lines.append(f"- {markdown_text(source['title'])}{year} [{number}]")
        authors = source.get("authors") or []
        author_text = ", ".join(authors[:3]) + (f" +{len(authors) - 3} more" if len(authors) > 3 else "") if authors else ""
        details = [part for part in (
            f"Authors: {author_text}" if author_text else "",
            source.get("journal", ""),
            f"DOI: {source['doi']}" if source.get("doi") else "",
        ) if part]
        if details:
            lines.append(" · ".join(markdown_text(part) for part in details))
        if not lookup:
            matched = sorted(concept_terms(source["title"] + " " + source.get("abstract", "")) & concept_terms(topic))
            if matched:
                lines.append("Why it matched: " + markdown_text(", ".join(matched[:5])))
            if not source.get("abstract"):
                lines.append("Bibliographic record only — no abstract was available, so its findings were not assessed.")
            if len(excerpts) < 2:
                excerpt = abstract_excerpt(source.get("abstract", ""), topic)
                if excerpt:
                    excerpts.append(f"- “{markdown_text(excerpt)}” [{number}]")
        if lookup:
            if not source.get("doi") and "doi" in state["user_input"].lower():
                lines.append("No DOI is listed for this source.")
            preview = abstract_excerpt(source.get("abstract", ""), topic) or source.get("snippet")
            if preview:
                lines.append(markdown_text(preview))
    if excerpts:
        lines.extend(["", "## Abstract excerpts", *excerpts])
    answer = "\n".join(lines)
    metadata = {"sources": sources, "topic": topic, "warnings": state["warnings"], "error": None, "lookup": lookup}
    update = {"final_answer": answer, "messages": [AIMessage(content=answer, additional_kwargs=metadata)]}
    if not lookup:
        update["current_topic"] = topic
        update["memory"] = {"topic": topic, "question": state["user_input"], "sources": state["retrieved_sources"]}
        if state["research_plan"].get("since"):
            update["memory"]["since"] = state["research_plan"]["since"]
    return update


def respond(state: ResearchState, model: LanguageModel) -> dict:
    if state["intent"] == "conversation":
        answer = state["final_answer"]
        metadata = {"sources": [], "topic": state["current_topic"], "warnings": [], "error": None}
        return {"messages": [AIMessage(content=answer, additional_kwargs=metadata)]}

    if state.get("citation_lookup") or state.get("search_mode") == "papers":
        return references(state)

    topic = state["research_topic"]
    question = state["user_input"]
    plan = state["research_plan"]
    sources = state["retrieved_sources"]
    selected: list[Source] = []
    citation_numbers: dict[tuple[str, str | None, str | None], int] = {}
    warnings = list(state.get("warnings", []))
    groups = planned_notes(sources, question, topic, plan)
    # The model can order preselected findings. Only literal evidence and programmatic citations are rendered.
    orderings = [list(range(len(notes))) for _, notes in groups]
    if model.enabled and FALLBACK_WARNING not in warnings:
        try:
            payload = [
                {"heading": heading, "findings": [sentence for _, sentence in notes]}
                for heading, notes in groups
            ]
            output = model.json_object(
                "Given the question and groups of quotes, rank each group's quotes by usefulness. "
                "Return a JSON object with 'orderings', one zero-based index list per group. Include each index exactly once.",
                {"question": question, "groups": payload},
            )
            proposed = output.get("orderings")
            if not isinstance(proposed, list) or len(proposed) != len(orderings):
                raise ModelUnavailable
            for expected, group in zip(orderings, proposed):
                if not isinstance(group, list) or any(type(index) is not int for index in group) or sorted(group) != expected:
                    raise ModelUnavailable
            orderings = proposed
        except ModelUnavailable:
            if FALLBACK_WARNING not in warnings:
                warnings.append(FALLBACK_WARNING)

    passages: dict[int, list[str]] = {}
    sections: list[tuple[str | None, list[tuple[str, int]]]] = []
    for (heading, notes), indices in zip(groups, orderings):
        items = []
        for index in indices:
            source, sentence = notes[index]
            identity = (source["tool"], source["url"], source["reference"])
            if identity not in citation_numbers:
                selected.append(source)
                citation_numbers[identity] = len(selected)
            number = citation_numbers[identity]
            passages.setdefault(number, []).append(sentence)
            items.append((sentence, number))
        sections.append((heading, items))

    first = next((item for _, items in sections for item in items), None)
    if state.get("reuse_evidence"):
        body = ["Using the sources from this conversation."]
    else:
        body = [f"Here’s what the retrieved evidence says about **{markdown_text(topic)}**."]
    if first:
        # Answer first, then show the findings and their numbered evidence.
        body.extend(["", f"**In short:** {markdown_text(first[0])} [{first[1]}]"])
    body.extend(["", "## Key Findings"])
    for heading, items in sections:
        if heading:
            body.extend(["", f"### {heading}"])
        for sentence, number in items:
            body.append(f"- {markdown_text(sentence)} [{number}]")
    caveats = limitations(selected, passages)
    if caveats:
        body.extend(["", "## What this evidence does—and doesn’t—show"])
        for sentence, number in caveats:
            body.append(f"{markdown_text(sentence)} [{number}]")

    answer = "\n".join(body)
    caveat_map: dict[int, list[str]] = {}
    for sentence, number in caveats:
        caveat_map.setdefault(number, []).append(sentence)
    citations = [
        {**citation(source), "passages": passages[index], "limitations": caveat_map.get(index, [])}
        for index, source in enumerate(selected, 1)
    ]
    metadata = {"sources": citations, "topic": topic, "warnings": warnings, "error": None}
    previous = state["memory"]
    prior_sources = previous["sources"] if previous["topic"] == topic else []
    memory = {"topic": topic, "question": question, "sources": summarize([*sources, *prior_sources])[:24]}
    return {
        "final_answer": answer, "warnings": warnings, "current_topic": topic, "memory": memory,
        "messages": [AIMessage(content=answer, additional_kwargs=metadata)],
    }
