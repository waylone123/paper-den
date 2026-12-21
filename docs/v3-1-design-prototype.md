# Paper Den v3.1 — Folio Room

This branch extends the v3 Liquid Glass interaction prototype; the production app at the existing routes is unchanged.

Preview: run the existing FastAPI app and open /static/prototype/v3/index.html. The original hand-drawn volumes and background artwork are reused.

- Orbit: arc-length-sampled superellipse, damped spring poses, draggable books with release inertia, hinged covers.
- Wave shelf: a rising diagonal arrangement with pointer-based wave lift. Grid and field collection room remain available.
- Library: tangible saved books in a reading room, alongside the original list/reading notes view.
- Notebook: editable pages, source-linked draggable evidence, page navigation, and a knowledge map of actual links, with local browser storage.
- Adaptive pointer: contextual labels, optional ink particles, native mode, and reduced-motion/touch fallbacks.
- Optics: inherited v3 renderer (CSS, SVG backdrop where supported, and WebGL2 lens sampling the original background artwork). Not full ray-traced scene optics.

The preview retains its two example papers and static AI synthesis; it does not send credentials, call live research/AI APIs, or alter original application storage. The library is a CSS scene, not a navigable 3D world. Browser-specific performance and visual compatibility require review.
