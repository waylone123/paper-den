"""Give anonymous visitors an isolated conversation namespace in public mode."""
import hmac
import re
import secrets

from starlette.datastructures import MutableHeaders
from starlette.requests import HTTPConnection
from starlette.responses import Response
from starlette.types import ASGIApp, Message, Receive, Scope, Send

COOKIE_NAME = "__Host-research-desk"
COOKIE_AGE_SECONDS = 7 * 24 * 60 * 60


class PublicAccessMiddleware:
    """Sign a random visitor ID and keep it inside the server and browser cookie."""

    def __init__(self, app: ASGIApp, secret: str):
        self.app = app
        self.secret = secret.encode()

    def signature(self, visitor: str) -> str:
        return hmac.digest(self.secret, visitor.encode("ascii"), "sha256").hex()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or not (scope["path"] == "/" or scope["path"].startswith("/api/")):
            await self.app(scope, receive, send)
            return

        cookie = HTTPConnection(scope).cookies.get(COOKIE_NAME, "")
        visitor, _, signature = cookie.partition(".")
        valid = bool(re.fullmatch(r"[0-9a-f]{32}\.[0-9a-f]{64}", cookie)) and hmac.compare_digest(
            signature, self.signature(visitor)
        )
        cookie_header = None
        if not valid:
            visitor = secrets.token_hex(16)
            response = Response()
            response.set_cookie(
                COOKIE_NAME, f"{visitor}.{self.signature(visitor)}", max_age=COOKIE_AGE_SECONDS,
                secure=True, httponly=True, samesite="lax",
            )
            cookie_header = response.headers["set-cookie"]
        scope["research_namespace"] = visitor + ":"

        async def send_private(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["cache-control"] = "private, no-store, no-transform"
                if cookie_header is not None:
                    headers.append("set-cookie", cookie_header)
            await send(message)

        await self.app(scope, receive, send_private)
