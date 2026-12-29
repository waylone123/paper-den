"""Give anonymous visitors an isolated conversation namespace in public mode."""
import hmac
import re
import secrets

from starlette.datastructures import MutableHeaders
from starlette.requests import HTTPConnection
from starlette.responses import Response, JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

COOKIE_NAME = "__Host-research-desk"
EMBED_COOKIE_NAME = "__Host-paper-den-embed"
COOKIE_AGE_SECONDS = 7 * 24 * 60 * 60


class PublicAccessMiddleware:
    """Sign a random visitor ID and keep it inside the server and browser cookie."""

    def __init__(self, app: ASGIApp, secret: str):
        self.app = app
        self.secret = secret.encode()

    def signature(self, visitor: str) -> str:
        return hmac.digest(self.secret, visitor.encode("ascii"), "sha256").hex()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or not (scope["path"] in ("/", "/portfolio", "/v7", "/v7/", "/v7/index.html") or scope["path"].startswith("/api/")):
            await self.app(scope, receive, send)
            return

        if scope["path"] in ("/api/health", "/api/v2/health", "/api/v2/graph"):
            return await self.app(scope, receive, send)
        conn = HTTPConnection(scope)
        # Reject cross-site mutating requests, including form submissions.
        if scope["method"] not in ("GET", "HEAD", "OPTIONS"):
            origin = conn.headers.get("origin")
            if conn.headers.get("sec-fetch-site") == "cross-site" or (origin and origin != f"{conn.url.scheme}://{conn.url.netloc}"):
                return await JSONResponse({"error": {"code": "origin_denied", "message": "Cross-site request blocked."}}, status_code=403)(scope, receive, send)

        visitor = ""
        for name in (COOKIE_NAME, EMBED_COOKIE_NAME):
            cookie = conn.cookies.get(name, "")
            candidate, _, signature = cookie.partition(".")
            if re.fullmatch(r"[0-9a-f]{32}\.[0-9a-f]{64}", cookie) and hmac.compare_digest(signature, self.signature(candidate)):
                visitor = candidate
                break
        scope["research_cookie_valid"] = bool(visitor)
        cookie_headers = []
        if not visitor:
            visitor = secrets.token_hex(16)
            response = Response()
            value = f"{visitor}.{self.signature(visitor)}"
            response.set_cookie(COOKIE_NAME, value, max_age=COOKIE_AGE_SECONDS, secure=True, httponly=True, samesite="lax")
            cookie_headers.append(response.headers["set-cookie"])
            embed = Response()
            embed.set_cookie(EMBED_COOKIE_NAME, value, max_age=COOKIE_AGE_SECONDS, secure=True, httponly=True, samesite="none")
            cookie_headers.append(embed.headers["set-cookie"] + "; Partitioned")
        scope["research_namespace"] = visitor + ":"

        async def send_private(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["cache-control"] = "private, no-store, no-transform"
                for cookie_header in cookie_headers:
                    headers.append("set-cookie", cookie_header)
            await send(message)

        await self.app(scope, receive, send_private)
