# Paper Den: native liquid glass

This frontend enhancement uses Paper Den's own HTML, CSS and JavaScript.
No React, npm packages, external scripts or Python changes are required.

## Run

Start Paper Den from the current checkout as described in README.md.
Open http://127.0.0.1:8000/#/find. The library uses the same app and data.
The 3D engine loads on entry to the hall.

## What changes

- Shared buttons receive a glass highlight, curved edges and elastic pointer/press motion. Existing labels, colour states, focus and click handlers are retained.
- Home search, browsing controls, header actions and shelf navigation use a translucent surface. The original video has a lighter paper wash so the moving illustration is more visible.
- Orbit / Shelf / Grid has one sliding selection lens, using the existing selected tab and its actual dimensions. Changing language or viewport width moves the lens to the correct place.

## How optical refraction works

In supported Chromium browsers (such as desktop Chrome and Edge), the main
home controls use CSS `backdrop-filter` with a generated SVG filter.
The red and green channels of a small generated PNG encode the horizontal
and vertical offsets of a rounded rectangular lens. `feDisplacementMap` then
resamples the browser's live painted backdrop, bending the image near the
rim. That means it can distort the existing video or book art if visible
behind the control; there is no screenshot export, video copy, or render loop.
The control text and icons are not filtered.

This is a two-dimensional optical approximation, not a physically exact
ray-tracing engine. Browser compositing and backdrop boundaries determine
which pixels can be sampled. If SVG backdrop filters are unavailable (for
example in browsers that do not render the Chromium implementation), the
controls retain their translucent CSS blur, highlight and shadow. Reduced
motion uses blur rather than the displacement filter.

The maps are regenerated when a control changes size, rather than on
every video frame. The heavier displacement is limited to the key home
controls instead of every button in the search results.

## Files and tuning

- `app/static/v2/styles/liquid-glass.css`: colours, highlights, shadows,
  corner rounding, the animated layout lens and backdrop filter.
  Change `--lg-clear`, `--lg-field` and `--lg-tint` for transparency.
- `app/static/v2/liquid-glass.js`: creates per-control SVG displacement
  maps and tracks the layout selection and reflected highlight.
  Change the `shift` value in `updateOptic` to adjust refraction strength.
- `app/static/index.html`: loads both files in the main workspace.

For a manual visual check, open Home in Chrome or Edge, switch between
Orbit, Shelf and Grid, and look for the optical rim where animated scenery
passes behind a control. Check both themes and languages, then try
the search and My Shelf button as normal.
