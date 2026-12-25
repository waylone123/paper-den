"""Static delivery checks for the v2 browser-only pieces (no Python runtime needed to read them)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STATIC = ROOT / "app" / "static"
V2 = STATIC / "v2"


def read(name: str, base: Path = STATIC) -> str:
    return (base / name).read_text(encoding="utf-8")


def test_home_uses_a_local_looping_video_with_a_poster_and_reduced_motion_fallback():
    html = read("index.html")
    video = html.split('id="hero-video"', 1)[1].split("</video>", 1)[0]
    assert 'autoplay muted loop playsinline' in video
    assert 'poster="/static/v2/media/den-hero-poster.webp"' in video
    assert '<source src="/static/v2/media/den-hero.mp4" type="video/mp4">' in video
    assert "http" not in video
    for asset in ("den-hero.mp4", "den-hero-poster.webp"):
        path = V2 / "media" / asset
        assert path.is_file() and path.stat().st_size > (5_000 if asset.endswith(".webp") else 50_000)
        magic = path.read_bytes()[:12]
        assert magic[4:8] == b"ftyp" or (magic[:4] == b"RIFF" and magic[8:12] == b"WEBP")
    base_css = read("styles/base.css", V2)
    assert "prefers-reduced-motion: reduce" in base_css
    home_js = read("home.js", V2)
    assert "PD.reducedMotion.matches" in home_js and "video.pause()" in home_js


def test_shell_exposes_the_confirmed_v2_navigation_language_theme_and_workspace_views():
    html = read("index.html")
    for needle in ('data-nav="find"', 'data-nav="compare"', 'data-nav="library"', 'id="lang-toggle"',
                   'id="theme-toggle"', 'class="box nav-link pref-link"', 'id="myshelf-pill"', 'id="hero-video"',
                   'id="book-stage"', 'id="hero-input"', 'id="hero-chips"', 'id="layout-switch"',
                   'id="focus-overlay"', 'id="sheet-overlay"', 'id="view-find"', 'id="view-compare"',
                   'id="view-library"', 'id="view-preferences"', 'id="companion"', 'id="cursor-ring"'):
        assert needle in html, needle
    # All scripts are local, ordered, and there is no legacy Ask/Papers switch or external asset host.
    scripts = [line.split('src="', 1)[1].split('"', 1)[0] for line in html.splitlines() if "<script" in line and 'src="' in line]
    assert scripts == ["/static/v7/research.js", "/static/v2/core.js", "/static/v2/home.js", "/static/v2/views.js", "/static/v2/companions.js", "/static/v2/library.js", "/static/v2/liquid-glass.js", "/static/v2/app.js"]
    assert "fonts.googleapis" not in html and "images.higgs" not in html and "cdn." not in html
    assert "Ask a question" not in html and 'data-mode="ask"' not in html


def test_interface_strings_cover_both_languages_and_actions_follow_the_documented_split():
    core = read("core.js", V2)
    assert '"nav.finder": "Find papers"' in core and '"nav.finder": "找论文"' in core
    assert '"nav.compare": "Compare"' in core and '"nav.compare": "对读"' in core
    assert '"nav.library": "Library"' in core and '"nav.library": "图书馆"' in core
    assert '"nav.prefs": "Preferences"' in core and '"nav.prefs": "偏好"' in core
    assert "den-v2-lang" in core and "den-v2-theme" in core
    # Server-side replies are documented to follow the question language; the client sends the question's own language.
    views = read("views.js", V2)
    app = read("app.js", V2)
    for clue in ("quick-read", "renderCompare", "renderLibrary", "renderPreferences", "openPaper", "loadQuickRead"):
        assert clue in views
    assert "langchange" in app and "PD.searchStream" in app and "/search/stream" in core
    assert "refreshLanguage" in read("home.js", V2) or "refreshLanguage" in app


def test_explanation_and_source_copy_never_pretend_to_have_read_missing_text():
    views = read("views.js", V2)
    core = read("core.js", V2)
    for key in ("ev.notReported", "ev.noSource", "fulltext.noAccess", "compare.missingAbstract", "compare.missingNoText"):
        assert f'"{key}"' in core, key
    assert "Paper Den index plate" in core and "not the publisher" in core.lower()
    explain = (ROOT / "app" / "v2" / "explain.py").read_text(encoding="utf-8")
    assert "翻译服务暂时不可用" in explain and "Abstract" in explain


def test_browser_errors_are_friendly_and_never_leak_raw_parse_or_stack_text():
    core = read("core.js", V2)
    app = read("app.js", V2)
    for code in ("service_unavailable", "network_error", "stream_error", "bad_response", "internal_error"):
        assert code in core or code in app
    assert "temporarily unavailable" in core.lower()
    assert "connection was interrupted" in core.lower()
    assert "Unexpected token" not in core and "JSON.parse(error" not in core
    assert "interrupted" in app.lower() or "stream" in app.lower()


def test_companions_are_original_local_svg_roles_wired_to_real_events_and_can_be_hidden():
    comp = read("companions.js", V2)
    for animal in ("Dog", "Gecko", "Ray", "Silkworm", "Magpie"):
        assert f"{animal}:" in comp
    for role in ("listen", "sources", "locate", "compare"):
        assert role in comp
    assert '"hidden"' in comp and "30000" in comp and 'comp.mode' in comp or "c.mode === \"hidden\"" in comp
    assert "gecko-perch" in comp or "gecko" in comp.lower()
    assert "pet-bm" in comp and "setBookmarks" in comp
    views = read("views.js", V2)
    assert "bindGeckoSelection" in views and "drawCompareThread" in views
    # No external images or remote pet assets: everything is inline SVG in the local script.
    assert "http://" not in comp and "https://" not in comp and "<img" not in comp


def test_all_fonts_and_media_are_self_hosted_with_no_runtime_external_requests():
    base_css = read("styles/base.css", V2)
    home_css = read("styles/home.css", V2)
    views_css = read("styles/views.css", V2)
    combined = base_css + home_css + views_css
    assert "@font-face" in base_css and "/static/v2/fonts/" in base_css
    assert "fonts.googleapis" not in combined and "fonts.gstatic" not in combined and "url(http" not in combined
    for font in ("newsreader-latin.woff2", "intertight-600-latin.woff2", "notoserifsc-logo.woff2", "notosanssc-ui.woff2"):
        assert font in base_css
        assert (V2 / "fonts" / font).stat().st_size > 1_000
    for script in ("home.js",):
        js = read(script, V2)
        assert "images.higgs" not in js and "unsplash" not in js
    # Only the static files referenced by the v2 shell are needed by the new UI; old v1 assets are archived.
    assert 'href="/static/v2/styles/base.css"' in read("index.html")
