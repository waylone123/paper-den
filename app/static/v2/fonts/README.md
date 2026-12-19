# Self-hosted fonts (Paper Den v2)

All fonts in this folder are served locally from `/static/v2/fonts/`. The application makes **no runtime requests** to Google Fonts or any CDN. They are used under the SIL Open Font License 1.1; the full license texts are in `licenses/`.

| Family | Files | Use | Source |
|---|---|---|---|
| Newsreader | `newsreader-latin.woff2`, `newsreader-italic-latin.woff2` | English headlines, paper titles, serif body/quick reads, italic bylines | Google Fonts (Production Type), SIL OFL 1.1 |
| Inter Tight | `intertight-500-latin.woff2`, `intertight-600-latin.woff2`, `intertight-700-latin.woff2` | Labels, buttons, navigation, badges, numerals | Google Fonts (The Inter Project Authors), SIL OFL 1.1 |
| Noto Serif SC | `notoserifsc-logo.woff2` | Chinese wordmark “论文手账” (4-character subset) | Google Fonts, SIL OFL 1.1 |
| Noto Sans SC | `notosanssc-ui.woff2` | Chinese interface and body text (single UI subset of the characters used by the app) | Google Fonts (Adobe/Google), SIL OFL 1.1 |

License files: `licenses/newsreader-OFL.txt`, `licenses/intertight-OFL.txt`, `licenses/notoserifsc-OFL.txt`, `licenses/notosanssc-OFL.txt` (fetched from `https://github.com/google/fonts/tree/main/ofl`).

## Rebuilding

`scripts/build_v2_fonts.py` is a build-time helper (not needed at runtime):

```bash
python scripts/build_v2_fonts.py --check              # report character coverage; no network
python scripts/build_v2_fonts.py --out .tmp-fonts-test # fetch subsets into another folder
```

- Text for the Latin subset covers printable ASCII plus common Latin punctuation and accents.
- The logo subset is generated from `论文手账`.
- **Noto Sans SC:** Google Fonts ignores `text=` when the query is very long, so the script requests the collected UI characters in 70-character chunks (`notosanssc-ui-01.woff2` …) and writes `notosanssc-ui.css` with matching `unicode-range` rules. The repository ships a single merged `notosanssc-ui.woff2` referenced by `styles/base.css`. If you rebuild the CJK font, either merge the chunks with a WOFF2/font tool or replace the single `@font-face` rule in `base.css` with the generated chunk rules (using `/static/v2/fonts/…` paths).
- Character coverage is collected from `app/static/index.html`, `app/static/v2/*.js`, `app/static/v2/styles/*.css`, and Python strings in `app/v2/**/*.py` (which supply server-authored Chinese replies such as quick-read labels and field names). After adding new Chinese UI copy, re-run the script/rebuild so new glyphs are included; missing glyphs otherwise fall back to the system CJK font via the CSS stack (`"PingFang SC", "Microsoft YaHei", "Songti SC", "SimSun"`).
