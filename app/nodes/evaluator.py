"""Check relevance, minimum evidence, and the perspectives requested."""
from app.state import ResearchState
from app.tools.summarizer import enough_evidence, planned_notes


def evaluate(state: ResearchState) -> dict:
    candidates = state.get("retrieved_sources", [])
    if state.get("search_mode") == "papers":
        # Catalog entries have already passed title, link, year and relevance checks.
        usable = len(candidates)
        return {
            "sufficient": bool(usable),
            "evaluation": {
                "candidates": usable, "usable": usable,
                "reason": "catalog_matches" if usable else "no_candidates",
            },
        }
    plan = state["research_plan"]
    groups = planned_notes(candidates, state["user_input"], state["research_topic"], plan)
    usable = sum(len(notes) for _, notes in groups)
    sufficient = enough_evidence(groups, plan)
    if sufficient:
        reason = "supported"
    elif not candidates:
        reason = "no_candidates"
    elif usable == 0:
        reason = "candidates_irrelevant"
    else:
        reason = "partial_evidence"
    return {
        "sufficient": sufficient,
        "evaluation": {
            "candidates": len(candidates), "usable": usable, "reason": reason,
            "scope": plan.get("scope", []),
        },
    }
