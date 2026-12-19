"""Turn workflow failures into a readable, checkpointed chat response."""
from langchain_core.messages import AIMessage

from app.state import ResearchState
from app.topics import detect_brands, detect_topics


def handle_error(state: ResearchState, *, live_search: bool) -> dict:
    error = state.get("error")
    if error is None:
        topic = state.get("research_topic", "")
        evaluation = state.get("evaluation", {})
        candidates = evaluation.get("candidates", len(state.get("retrieved_sources", [])))
        message = "I couldn’t find enough relevant evidence for this question."
        if state.get("search_mode") == "papers":
            message = f"No matching papers found for “{topic}”. Try fewer keywords, an English translation, or an earlier year."
        elif not live_search and not detect_topics(topic) and not detect_brands(topic):
            message += " The offline library has limited coverage. Try Papers for a wider online search."
        elif candidates and evaluation.get("usable", 0) == 0:
            if candidates == 1:
                message = (
                    f"I found 1 candidate source about {topic}, but it doesn’t establish "
                    "that detail you asked about."
                )
            else:
                message = (
                    f"I found {candidates} candidate sources about {topic}, but they don’t establish "
                    "that detail you asked about."
                )
            if not live_search:
                message += " Try Papers for a wider online search, or add a source that addresses it."
        elif state["research_plan"].get("scope"):
            message += f" The sources I found don’t establish that detail about {topic}. Try a related question or add a source that addresses it."
        else:
            message += " Try rephrasing the question or adding a source that addresses it."
        if state.get("current_topic") and state["current_topic"] != topic:
            message += f" You can still ask a follow-up about {state['current_topic']}."
        error = {"code": "no_results", "message": message}
    answer = error["message"]
    metadata = {
        "sources": [], "topic": state.get("current_topic", ""), "warnings": state.get("warnings", []),
        "error": error,
    }
    return {"error": error, "final_answer": answer, "messages": [AIMessage(content=answer, additional_kwargs=metadata)]}
