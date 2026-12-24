"""Optional Chromium test. Run pytest tests/v2/gallery_browser.py with Playwright installed."""
from shutil import which

from fastapi.testclient import TestClient
from playwright.sync_api import expect, sync_playwright

from app.main import create_app
from test_v2_api import fake_sources  # noqa: F401


def test_gallery_roundtrip(settings, fake_sources):
    """Serve the real app in memory with an isolated database and no external requests."""
    with TestClient(create_app(settings)) as client, sync_playwright() as pw:
        result = client.post("/api/v2/search", json={"query": "睡眠不足对记忆力的影响"}).json()
        paper = result["results"][0]
        client.post("/api/v2/library", json={"paper_id": paper["id"]}).raise_for_status()
        client.post("/api/v2/collections", json={"name": "Memory"}).raise_for_status()
        browser = pw.chromium.launch(executable_path=which("chromium"), args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width": 800, "height": 550}, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))

        def serve(route):
            req = route.request
            if not req.url.startswith("http://testserver/"):
                return route.abort()
            answer = client.request(req.method, req.url, content=req.post_data_buffer,
                                    headers={"content-type": req.headers.get("content-type", "")})
            route.fulfill(status=answer.status_code, content_type=answer.headers["content-type"], body=answer.content)

        page.route("**/*", serve)
        page.goto("http://testserver/#/library/list")
        page.locator(".lib-note").fill("carried draft")
        assert not page.locator("#den-gallery").count()
        page.locator("[data-lib-gallery]").click()
        frame = page.frame_locator("#den-gallery")
        note = frame.locator(".editor textarea")
        expect(note).to_have_value("carried draft", timeout=45000)
        note.fill("saved in the gallery")
        frame.locator(".editor input").fill("research, memory")
        frame.locator(".editor select").select_option(label="Memory")
        frame.locator(".editor button").click()
        frame.get_by_text("笔记已保存", exact=True).wait_for()
        frame.get_by_text("管理资料库", exact=True).click()
        expect(page.locator(".lib-note")).to_have_value("saved in the gallery")
        expect(page.locator("[data-lib-col] option:checked")).to_have_text("Memory")
        saved = client.get("/api/v2/library").json()["papers"]
        assert len(saved) == 1 and saved[0]["tags"] == ["research", "memory"]
        page.locator(".modes [data-action=gallery]").click()
        frame.locator(".close").click()
        frame.locator("#look").wait_for()
        page.keyboard.press("f")
        frame.locator("#sight").wait_for()
        page.keyboard.press("Escape")
        expect(frame.locator("#sight")).to_be_hidden()
        assert not errors
        browser.close()
