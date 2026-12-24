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
        page.goto("http://testserver/#/find")
        page.locator("#layout-switch [data-layout=shelf]").click()
        expect(page.locator("#hero-search")).to_have_css("border-radius", "999px")
        expect(page.locator("#layout-switch [data-layout=shelf]")).to_have_attribute("aria-selected", "true")
        caption = page.locator("#shelf-caption")
        expect(caption).to_have_attribute("data-vol", "0")
        page.mouse.move(580, 270)
        page.mouse.down()
        page.mouse.move(445, 270, steps=6)
        page.mouse.up()
        expect(caption).not_to_have_attribute("data-vol", "0")
        page.locator("#lang-toggle").click()
        expect(page.locator("#book-stage .cover-title").first).to_have_text("AI 与学习")
        page.goto("http://testserver/#/library/list")
        page.locator(".lib-note").fill("carried draft")
        assert not page.locator("#den-gallery").count()
        page.locator("[data-lib-gallery]").click()
        frame = page.frame_locator("#den-gallery")
        note = frame.locator(".editor textarea")
        expect(note).to_have_value("carried draft", timeout=45000)
        track = frame.locator("#atrium-track")
        expect(track).to_have_js_property("paused", True)
        frame.locator(".desk-music button").click()
        expect(track).to_have_js_property("paused", False)
        expect(track).to_have_js_property("readyState", 4)
        frame.locator(".desk-music input").fill("52")
        expect(track).to_have_js_property("volume", 0.52)
        note.fill("saved in the gallery")
        frame.locator(".editor input").fill("research, memory")
        frame.get_by_label("论文分组").select_option(label="Memory")
        frame.get_by_text("保存笔记", exact=True).click()
        frame.get_by_text("笔记已保存", exact=True).wait_for()
        frame.get_by_text("管理资料库", exact=True).click()
        expect(track).to_have_js_property("paused", True)
        expect(page.locator(".lib-note")).to_have_value("saved in the gallery")
        expect(page.locator("[data-lib-col] option:checked")).to_have_text("Memory")
        saved = client.get("/api/v2/library").json()["papers"]
        assert len(saved) == 1 and saved[0]["tags"] == ["research", "memory"]
        page.locator(".modes [data-action=gallery]").click()
        frame.locator(".close").click()
        frame.locator("#look").wait_for()
        expect(frame.locator("#music-volume")).to_have_value("52")
        frame.locator("#music").click()
        expect(track).to_have_js_property("paused", False)
        frame.locator("#shelf").click()
        expect(track).to_have_js_property("paused", True)
        page.locator(".modes [data-action=gallery]").click()
        expect(page.locator("#den-gallery")).to_be_focused()
        page.keyboard.press("f")
        frame.locator("#sight").wait_for()
        page.keyboard.press("Escape")
        expect(frame.locator("#sight")).to_be_hidden()
        assert not errors
        browser.close()
