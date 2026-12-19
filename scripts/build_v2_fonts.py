"""Build the self-hosted WOFF2 fonts used by the Paper Den v2 interface.

This is a *build-time* helper, not a runtime dependency. It asks Google Fonts for
small, text-subsetted WOFF2 files and writes them into ``app/static/v2/fonts``.
The app itself never requests Google Fonts at runtime.

Usage (from the repository root):
    python scripts/build_v2_fonts.py            # rebuild fonts in place
    python scripts/build_v2_fonts.py --out DIR  # try a rebuild into another folder
    python scripts/build_v2_fonts.py --check    # print what would be collected

The OFL license texts for all four families live in
``app/static/v2/fonts/licenses/`` and were fetched from
https://github.com/google/fonts/tree/main/ofl .
"""
from __future__ import annotations

import argparse
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STATIC = ROOT / "app" / "static"
OUT_DEFAULT = STATIC / "v2" / "fonts"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")

LATIN_TEXT = (
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
    " .,:;!?()[]{}'\"“”‘’–—·&@#%+-=/_*<>|~^\\"
    "àáâãäåæçèéêëìíîïñòóôõöøùúûüýÿ"
)
LOGO_TEXT = "论文手账"
CJK_RE = re.compile(r"[\u3400-\u9fff\uf900-\ufaff\u3000-\u303f\uff00-\uffef]")


def collect_ui_text() -> str:
    """Gather every character that the interface can display (UI copy lives in static + v2 Python replies)."""
    chars: set[str] = set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz .,:;!?()[]'\"“”‘’–—·&@#%+-=/_*…")
    files = [STATIC / "index.html"]
    for pattern in ("v2/*.js", "v2/styles/*.css", "v2/*.py"):
        files.extend(sorted((STATIC).glob(pattern)))
    root_v2 = ROOT / "app" / "v2"
    for pattern in ("*.py", "nodes/*.py"):
        files.extend(sorted(root_v2.glob(pattern)))
    for path in files:
        if not path.is_file():
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for ch in text:
            if CJK_RE.match(ch) or ch.isascii() and 32 <= ord(ch) < 127:
                chars.add(ch)
    return "".join(sorted(chars))


def fetch_css(family: str, weights: str, text: str, italic: bool = False) -> str:
    family_q = family  # urlencode turns spaces into "+" for the CSS2 family parameter
    ital = "ital," if italic else ""
    query = urllib.parse.urlencode({"family": f"{family_q}:{weights}", "display": "swap", "text": text})
    url = f"https://fonts.googleapis.com/css2?{query}"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read().decode("utf-8")


def woff2_urls(css: str) -> list[str]:
    return re.findall(r"url\((https://fonts\.gstatic\.com/[^)]+)\)", css)


def download(url: str, dest: Path) -> int:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = resp.read()
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return len(data)


def build(out: Path, check_only: bool = False) -> None:
    ui_text = collect_ui_text()
    latin = "".join(dict.fromkeys(LATIN_TEXT + " " + LOGO_TEXT))
    print(f"UI characters collected: {len(ui_text)} (CJK {sum(1 for c in ui_text if CJK_RE.match(c))})")
    jobs = [
        ("Newsreader normal (latin)", "Newsreader", "opsz,wght@6..72,400", latin, "newsreader-latin.woff2", 0),
        ("Newsreader italic (latin)", "Newsreader", "ital,opsz,wght@1,6..72,400", latin, "newsreader-italic-latin.woff2", 0),
        ("Inter Tight 500 (latin)", "Inter Tight", "wght@500", latin, "intertight-500-latin.woff2", 0),
        ("Inter Tight 600 (latin)", "Inter Tight", "wght@600", latin, "intertight-600-latin.woff2", 0),
        ("Inter Tight 700 (latin)", "Inter Tight", "wght@700", latin, "intertight-700-latin.woff2", 0),
        ("Noto Serif SC 700 (logo chars)", "Noto Serif SC", "wght@700", LOGO_TEXT, "notoserifsc-logo.woff2", 0),
    ]
    for label, family, weights, text, filename, index in jobs:
        if check_only:
            print(f"[check] {label}: text={len(text)} chars -> {filename}")
            continue
        css = fetch_css(family, weights, text)
        urls = woff2_urls(css)
        if not urls:
            raise SystemExit(f"No WOFF2 URL returned for {label}. Google Fonts CSS was:\n{css[:400]}")
        size = download(urls[index], out / filename)
        print(f"built {filename}: {size} bytes ({label})")

    # Google Fonts drops the text= subset when the query string is too long (a full CJK UI set).
    # Request Noto Sans SC in small chunks instead and emit a stylesheet with unicode-range rules.
    # The repository ships a single merged subset for base.css; these chunks are the reproducible
    # source files for rebuilding it.
    chunks = [ui_text[i:i + 70] for i in range(0, len(ui_text), 70)]
    if check_only:
        print(f"[check] Noto Sans SC 400 UI subset: {len(ui_text)} chars -> {len(chunks)} chunk files + notosanssc-ui.css")
        return
    rules = ["/* Generated by scripts/build_v2_fonts.py: Noto Sans SC 400, one WOFF2 per text chunk. */"]
    for number, chunk in enumerate(chunks, 1):
        css = fetch_css("Noto Sans SC", "wght@400", chunk)
        urls = woff2_urls(css)
        if len(urls) != 1:
            raise SystemExit(f"Expected one WOFF2 for Noto Sans SC chunk {number}, got {len(urls)}")
        filename = f"notosanssc-ui-{number:02d}.woff2"
        size = download(urls[0], out / filename)
        print(f"built {filename}: {size} bytes ({len(chunk)} chars)")
        ranges = ", ".join(f"U+{ord(ch):04X}" for ch in sorted(set(chunk)) if ch.strip())
        rules.append(
            f'@font-face {{ font-family: "Noto Sans SC"; src: url("/static/v2/fonts/{filename}") format("woff2"); '
            f'font-weight: 400; font-style: normal; font-display: swap; unicode-range: {ranges}; }}'
        )
    (out / "notosanssc-ui.css").write_text("\n".join(rules) + "\n", encoding="utf-8")
    print(f"built notosanssc-ui.css ({len(chunks)} chunk rules)")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", type=Path, default=OUT_DEFAULT, help="output directory")
    parser.add_argument("--check", action="store_true", help="only report character collection; no network")
    args = parser.parse_args(argv)
    build(args.out, check_only=args.check)
    return 0


if __name__ == "__main__":
    sys.exit(main())
