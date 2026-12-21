# Paper Den v3.2 — Aero Library

Preview: start the existing FastAPI application and visit `/static/prototype/v3/index.html`. The original production routes are unchanged.

- Main workspace: flat rectangular glass controls, thinner clear-glass tint, square-edge refraction, calmer typography and lighter book shadows. Original illustrated volume assets and the paper interface remain.
- Library only: an original Frutiger Aero-inspired WebGL room, white porcelain, cyan glazing, green landscape, translucent shelves, window seating, a desk, and procedural water-light patterns. Other pages return to paper styling immediately.
- Guided mode: select Entrance, Bookshelf, Writing desk or Window seat. The perspective camera moves to the chosen station and exposes the relevant research actions.
- Explore mode: WASD / arrow keys to walk; drag the canvas to look. On-screen directional controls support touch. Collision checks approximate the main furniture and room boundary. Destinations remain clickable.
- List mode: accessible saved-paper list, no running 3D animation. Unsupported WebGL devices are offered the list directly.
- The room uses actual saved papers and the existing notebook. The preview currently contains two example papers and local storage. Live research/API and BYOK configuration remain prototype-only. The scene is stylized native WebGL geometry, not photorealistic; glass and water shading approximate optical behavior rather than physically tracing rays.
- JavaScript syntax was checked. Local browser rendering verification was blocked because Chromium's executable was missing; physical device compatibility and performance are still unverified.
