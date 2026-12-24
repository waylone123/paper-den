# 环廊图书馆 · Paper Den

Start the Paper Den FastAPI app as described in README.md and open /#/library. The existing library controller in v2/library.js mounts /v7/ as a same-origin frame on demand. The host supplies library snapshots and the desk reports changes through events on the frame element. /#/library/list opens collection and backup tools without starting Three.js. /v7/ works on its own as well. Static hosting alone only supports the scene. desk.js and desk.css implement the in-room research desk over the same /api/v2 library, search, comparison and open-text endpoints as the main app. Unsubmitted drafts stay in memory for this tab.

plan.js describes the three floors, rooms, stair flights and routes in polar coordinates. hall.js batches geometry by material, including a procedural spine atlas, acrylic partitions and glazed skylights and views using sky.jpg and field.jpg. retro.js builds the 24 room installations, floor-specific glass galleries, and low-detail bookshelf faces. tour.js handles first-person movement, destination selection and depth-based contact shadows. The motion pass computes occlusion at the native depth-buffer resolution before scaling the finished image to the display. Run node tests/hall.cjs from the repository root.

The indoor hall batches visible instances of opaque architecture. Curtains and glass stay separate for depth sorting. Each room builds its furniture on first approach. Automatic quality scales moving frames and shading samples with recent frame times and restores full detail at rest. The guide stores the quality choice locally. The /v7/?read route loads the same desk without any 3D scripts.

look.js handles pointer lock, release on exit and mouse movement in previews that disallow locking. Run `node tests/look.cjs` for these input paths.

The index plates at the gallery entrance are generated locally from the six most recently saved papers. The host supplies no user text as HTML. Run `python -m pytest tests/v2/gallery_browser.py` with Playwright and Chromium installed for an isolated browser test of the desk, collection and list handoff.

## Bundled assets

- [Atrium Ripples](atrium-ripples.mp3) is an original instrumental generated with OpenAI Sound for Paper Den and edited into a 96-second loop. Run `node tests/music.cjs` to check playback controls.

- Three.js r160 (MIT) is distributed with [its license](three.LICENSE.txt).
- The sky in sky.jpg is adapted from [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy).
- The meadow in field.jpg is adapted from [Spruit Sunrise](https://polyhaven.com/a/spruit_sunrise).

Both panoramas are provided by [Poly Haven under CC0](https://polyhaven.com/license).
