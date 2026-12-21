# Paper Den v3 — interactive design prototype

This is a review prototype for the Paper × Liquid Glass redesign, separate from the
working Paper Den v2 application and its existing home page. All controls are
native HTML, CSS and JavaScript. No new package or server route is required.

## Open locally

On a local copy of the repository run:

    git fetch origin
    git switch prototype/v3-liquid-glass
    .\start.bat

Then visit http://127.0.0.1:8000/static/prototype/v3/index.html.
The original v2 page is still at http://127.0.0.1:8000/.

## Review the design

- Home: search, Spotlight (press / or Ctrl+K), AI Research, adaptive floating
  navigation, moving original hand-drawn video, all ten existing field volumes.
- Select Orbit, Shelf, Grid or Room. Drag Orbit/Shelf to turn it; select a book
  for prompts. Room is a CSS 3D shelf concept rather than a free-roaming world.
- Research is a functional front-end demonstration with two real paper records,
  paper detail, a static evidence-grounded synthesis, and follow-up capture.
  The sample query is AI tutoring and learning. It does not run live search
  or model inference.
- Compare the two sample papers, save/remove them in the library, and add notes.
- Preferences: Liquid Glass / Classic, Auto / Light / Dark, time-based ambient
  lighting, English / 中文, and Auto / Low / Medium / High / Ultra.
- BYOK configuration is a front-end mock. It never accepts API keys or calls
  providers. Remember API Key is a preview of the planned opt-in backend setting.
- Preferences, sample saved paper IDs and sample notes are stored in a dedicated
  browser-local preview key; they do not modify v2 data or user credentials.

## Rendering

Low uses CSS frost and a translucent surface. Medium uses size-matched SVG
displacement maps on supported Chromium backdrop filters. High/Ultra render
rounded-lens video sampling with a single shared WebGL2 context (Ultra adds
stronger curvature, colour dispersion and pixel resolution), with SVG for
surfaces that need the painted DOM behind them. The WebGL video lens does not
capture arbitrary DOM pixels, and its appearance differs from full 3D ray tracing.
The compositor's actual backdrop is available to the SVG path only where supported.
The prototype limits live GL to a few home controls, caps drawing near 30 FPS,
and falls back when WebGL is unavailable. Auto estimates a starting tier based on
support and hardware concurrency and downshifts after repeated slow frames.
Reduced-motion uses CSS and pauses the moving video.

The original video/poster and cover motifs are reused from the user's v2 project.
Classic is a preview style in the new shell; the original full v2 layout is
still available from the root application. The original feature branch and
backup remain intact.

## Preview paper sources

- Kestin et al., Scientific Reports (2025): https://doi.org/10.1038/s41598-025-97652-6
- Lehmann et al., arXiv (2024 preprint): https://arxiv.org/abs/2409.09047

The summaries and comparison are short paraphrases of their abstracts; scope
notes are explicitly limited to the study contexts.

No production API or migration is included. Browser visual/compatibility and
performance testing are still pending.
