"""Checkpoint-safe state shared by the LangGraph nodes."""
from typing import Annotated, Any, Literal, TypedDict

from langchain_core.messages import AnyMessage
from langgraph.graph.message import add_messages


class Problem(TypedDict, total=False):
    code: str
    message: str
    options: list[dict[str, str]]


class Publication(TypedDict, total=False):
    year: int
    authors: list[str]
    doi: str
    journal: str
    abstract: str
    correction: str


class Source(Publication):
    title: str
    url: str | None
    reference: str | None
    tool: Literal["web_search", "document_retrieval", "openalex", "crossref"]
    origin: str
    snippet: str
    content: str
    score: float


class PaperOptions(TypedDict, total=False):
    since: int


class ResearchPlan(PaperOptions):
    questions: list[str]
    tools: list[str]
    queries: list[str]
    focus: Literal["overview", "benefits", "risks", "comparison"]
    needs_both: bool
    scope: list[str]


class ResearchMemory(PaperOptions):
    topic: str
    question: str
    sources: list[Source]


class ResearchState(TypedDict, total=False):
    user_input: str
    search_mode: Literal["answer", "papers"]
    citation_lookup: list[dict]
    messages: Annotated[list[AnyMessage], add_messages]
    current_topic: str
    research_topic: str
    memory: ResearchMemory
    intent: Literal["new_research", "follow_up", "ambiguous", "conversation", "invalid"]
    research_plan: ResearchPlan
    tool_results: dict[str, list[Source]]
    retrieved_sources: list[Source]
    retry_count: int
    error: Problem | None
    final_answer: str
    trace: list[dict[str, Any]]
    warnings: list[str]
    sufficient: bool
    reuse_evidence: bool
    last_research_failed: bool
    attempted_topic: str
    evaluation: dict[str, Any]
