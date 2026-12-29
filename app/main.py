"""FastAPI routes and a Fetch-compatible Server-Sent Events stream."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
import json
import logging
from typing import Annotated, Literal

from fastapi import FastAPI, Path, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from starlette.exceptions import HTTPException

from app.config import ROOT, Settings
from app.public_access import PublicAccessMiddleware
from app.public_v2 import PublicV2Middleware
from app.runtime import ResearchRuntime
from app.v2.routes import router as v2_router
from app.v2.service import V2Service

LOGGER = logging.getLogger(__name__)
STATIC = ROOT / "app/static"
THREAD_PATTERN = r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$"
ThreadId = Annotated[str, StringConstraints(pattern=THREAD_PATTERN)]
ThreadPath = Annotated[str, Path(pattern=THREAD_PATTERN)]

INTERNAL_ERROR = {"code": "internal_error", "message": "Something went wrong while saving or running this research. Please try again."}


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    thread_id: ThreadId
    message: Annotated[str, StringConstraints(max_length=2000)]
    search_mode: Literal["answer", "papers"] = "answer"


class EvidenceRef(BaseModel):
    message_id: str = Field(min_length=1, max_length=200)
    index: int = Field(ge=0)
    key: str = Field(min_length=1, max_length=8192)


class DeskRequest(BaseModel):
    a: EvidenceRef | None = None
    b: EvidenceRef | None = None
    position: EvidenceRef | None = None
    clips: list[EvidenceRef] = Field(default_factory=list, max_length=100)
    dimension: Literal["Measures", "Methods", "Findings", "Limitations"] = "Measures"
    note: str = Field(default="", max_length=1000)


class RenameRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


def error_payload(error: dict) -> dict:
    return {"answer": error["message"], "sources": [], "topic": "", "trace": [], "warnings": [], "error": error}


def pack_sse(event: dict) -> str:
    return f"event: {event['type']}\ndata: {json.dumps(event, ensure_ascii=False)}\n\n"


def research_namespace(request: Request) -> str:
    return request.scope.get("research_namespace", "")


def research_limit(request: Request) -> JSONResponse | None:
    namespace = research_namespace(request)
    if not namespace:
        return None
    retry_after = request.app.state.runtime.reserve_public_turn(namespace)
    if not retry_after:
        return None
    return JSONResponse(
        error_payload({"code": "rate_limited", "message": "The demo’s research limit was reached. Please try again later."}),
        status_code=429, headers={"Retry-After": str(retry_after)},
    )


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    if settings.public_mode:
        if len(settings.session_secret) < 32:
            raise ValueError("Public mode requires a random RESEARCH_SESSION_SECRET with at least 32 characters.")
        if min(settings.public_browser_turns, settings.public_daily_turns) < 1:
            raise ValueError("Public research turn limits must be positive integers.")

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        v2 = V2Service(settings)
        try:
            with ResearchRuntime(settings) as runtime, ThreadPoolExecutor(max_workers=4) as workers:
                application.state.runtime = runtime
                application.state.workers = workers
                application.state.v2 = v2
                yield
        finally:
            v2.close()

    application = FastAPI(title="Paper Den", version="2.0.0", lifespan=lifespan)
    if settings.public_mode:
        application.add_middleware(PublicV2Middleware, settings=settings)
        application.add_middleware(PublicAccessMiddleware, secret=settings.session_secret)
    application.mount("/static", StaticFiles(directory=STATIC), name="static")
    application.mount("/v7", StaticFiles(directory=STATIC / "v7", html=True), name="v7")

    # Old bookmarks lead into the same workspace, without loading an older renderer.
    @application.get("/v4/", include_in_schema=False)
    @application.get("/v5/", include_in_schema=False)
    @application.get("/v6/", include_in_schema=False)
    @application.get("/v4/index.html", include_in_schema=False)
    @application.get("/v5/index.html", include_in_schema=False)
    @application.get("/v6/index.html", include_in_schema=False)
    async def library_bookmark():
        return RedirectResponse("/#/library", status_code=308)

    application.include_router(v2_router)

    def v2_error(code: str, message: str) -> dict:
        return {"status": "error", "error": {"code": code, "message": message}, "message": message, "results": [], "trace": [], "warnings": []}

    @application.exception_handler(RequestValidationError)
    async def invalid_request(_request: Request, _exc: RequestValidationError):
        if _request.url.path.startswith("/api/v2"):
            return JSONResponse(v2_error("validation_error", "请求内容不符合要求，请检查问题或筛选条件。"), status_code=422)
        return JSONResponse(error_payload({
            "code": "validation_error",
            "message": "Check the request fields. Thread IDs may contain letters, numbers, dashes and underscores.",
        }), status_code=422)

    @application.exception_handler(HTTPException)
    async def http_error(_request: Request, exc: HTTPException):
        message = {404: "The requested item could not be found.", 405: "That method is unavailable for this endpoint."}
        if _request.url.path.startswith("/api/v2"):
            return JSONResponse(v2_error(f"http_{exc.status_code}", message.get(exc.status_code, "The request could not be completed.")), status_code=exc.status_code, headers=exc.headers)
        return JSONResponse(
            error_payload({"code": f"http_{exc.status_code}", "message": message.get(exc.status_code, "The request could not be completed.")}),
            status_code=exc.status_code, headers=exc.headers,
        )

    @application.exception_handler(Exception)
    async def unexpected_error(_request: Request, exc: Exception):
        LOGGER.error("Research request failed", exc_info=exc)
        if _request.url.path.startswith("/api/v2"):
            return JSONResponse(v2_error("service_unavailable", "服务暂时不可用，请稍后重试；你的问题不会被清空。"), status_code=503)
        return JSONResponse(error_payload(INTERNAL_ERROR), status_code=503)

    @application.get("/", include_in_schema=False)
    def index():
        return FileResponse(STATIC / "index.html")

    @application.get("/portfolio", include_in_schema=False)
    def portfolio():
        return FileResponse(STATIC / "portfolio.html")

    @application.get("/example", include_in_schema=False)
    def example():
        return RedirectResponse("/", status_code=308)

    @application.put("/api/threads/{thread_id}/desk")
    def save_desk(thread_id: ThreadPath, body: DeskRequest, request: Request):
        if not request.app.state.runtime.save_desk(research_namespace(request) + thread_id, body.model_dump()):
            return JSONResponse(error_payload({"code": "stale_source",
                "message": "These sources could not be matched to this session. Reopen the session and select them again."}),
                status_code=409)
        return {"saved": True}

    @application.post("/api/chat")
    def chat(body: ChatRequest, request: Request):
        limited = research_limit(request)
        if limited is not None:
            return limited
        return request.app.state.runtime.turn(research_namespace(request) + body.thread_id, body.message,
                                              search_mode=body.search_mode)

    @application.post("/api/chat/stream")
    async def stream(body: ChatRequest, request: Request):
        runtime = request.app.state.runtime
        namespace = research_namespace(request)
        if namespace:
            limited = await asyncio.to_thread(research_limit, request)
            if limited is not None:
                return limited
        loop = asyncio.get_running_loop()
        queue: asyncio.Queue = asyncio.Queue()
        closed = asyncio.Event()

        def publish(event: dict):
            if not loop.is_closed():
                loop.call_soon_threadsafe(lambda: None if closed.is_set() else queue.put_nowait(event))

        def run():
            try:
                runtime.turn(namespace + body.thread_id, body.message, publish, search_mode=body.search_mode)
            except Exception:
                LOGGER.exception("Research stream failed")
                publish({"type": "done", **error_payload(INTERNAL_ERROR)})

        async def generate():
            loop.run_in_executor(request.app.state.workers, run)
            try:
                while True:
                    try:
                        event = await asyncio.wait_for(queue.get(), 12)
                    except asyncio.TimeoutError:
                        yield ": keepalive\n\n"
                        continue
                    yield pack_sse(event)
                    if event["type"] == "done":
                        break
            finally:
                # A disconnected client can reconnect to the completed, checkpointed turn.
                closed.set()

        return StreamingResponse(generate(), media_type="text/event-stream", headers={
            "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no",
        })

    @application.get("/api/history/{thread_id}")
    def history(thread_id: ThreadPath, request: Request):
        result = request.app.state.runtime.history(research_namespace(request) + thread_id)
        return {**result, "thread_id": thread_id}

    @application.get("/api/threads")
    def threads(request: Request):
        return {"threads": request.app.state.runtime.threads(research_namespace(request))}

    @application.patch("/api/threads/{thread_id}")
    def rename(thread_id: ThreadPath, body: RenameRequest, request: Request):
        if not request.app.state.runtime.rename(research_namespace(request) + thread_id, body.title):
            raise HTTPException(status_code=404)
        return {"id": thread_id, "title": body.title}

    @application.delete("/api/threads/{thread_id}")
    def delete(thread_id: ThreadPath, request: Request):
        request.app.state.runtime.delete(research_namespace(request) + thread_id)
        return {"deleted": thread_id}

    @application.get("/api/graph")
    def graph(request: Request):
        return {"mermaid": request.app.state.runtime.graph.get_graph().draw_mermaid()}

    @application.get("/api/health")
    def health():
        return {"status": "ok", "mode": settings.mode, "search": "tavily" if settings.tavily_key else "mock"}

    return application


app = create_app()
