"""Isolate the entire v2 desk for anonymous public visitors."""
from dataclasses import replace
from pathlib import Path

import anyio
from starlette.responses import JSONResponse

from app.v2.service import V2Service


class PublicV2Middleware:
    def __init__(self, app, settings):
        self.app = app
        self.settings = settings

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "")
        if scope["type"] != "http" or not path.startswith("/api/v2/") or path in ("/api/v2/health", "/api/v2/graph"):
            return await self.app(scope, receive, send)
        if not scope.get("research_cookie_valid"):
            return await JSONResponse({
                "message": "Please open Paper Den directly if embedded browser storage is blocked.",
                "error": {"code": "session_required", "message": "Open Paper Den directly and reload. 请直接打开 Paper Den 后重试。"},
            }, status_code=403)(scope, receive, send)
        if scope["method"] == "POST" and (path.endswith(("/search", "/search/stream", "/terms", "/fulltext", "/quick-read", "/library/import", "/studio/ask"))):
            delay = scope["app"].state.runtime.reserve_public_turn(scope["research_namespace"])
            if delay:
                return await JSONResponse({"error": {"code": "rate_limited", "message": "Public demo limit reached. Please try again later. 公共演示使用量已达上限。"}}, status_code=429, headers={"Retry-After": str(delay)})(scope, receive, send)
        if scope["method"] in ("POST", "PATCH", "PUT"):
            # Prevent large anonymous uploads, including chunked requests.
            body = bytearray()
            while True:
                message = await receive()
                if message["type"] == "http.disconnect":
                    return
                body.extend(message.get("body", b""))
                if len(body) > 2 * 1024 * 1024:
                    return await JSONResponse({"error": {"code": "body_too_large", "message": "Import size limit is 2 MB."}}, status_code=413)(scope, receive, send)
                if not message.get("more_body"):
                    break
            original_receive = receive
            sent = False
            async def replay():
                nonlocal sent
                if not sent:
                    sent = True
                    return {"type": "http.request", "body": bytes(body), "more_body": False}
                return await original_receive()
            receive = replay
        visitor = scope["research_namespace"].removesuffix(":")
        # Namespace is a verified, random hex string from PublicAccessMiddleware.
        directory = self.settings.state_db.parent / "visitors"
        config = replace(self.settings, state_db=Path(directory) / (visitor + ".db"))
        service = await anyio.to_thread.run_sync(V2Service, config)
        scope["paperden_v2"] = service
        try:
            await self.app(scope, receive, send)
        finally:
            service.close()
