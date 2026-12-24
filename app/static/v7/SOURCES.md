# 环廊图书馆 · Paper Den

Start the Paper Den FastAPI app as described in README.md and open /#/library. The existing library controller in v4/library.js mounts /v7/ as a same-origin frame on demand. The host supplies library snapshots and the desk reports changes through events on the frame element. /#/library/list and /#/library/classic remain separate modes. /v7/ works on its own as well. Static hosting alone only supports the scene. desk.js and desk.css implement the in-room research desk over the same /api/v2 library, search, comparison and open-text endpoints as the main app. Unsubmitted drafts stay in memory for this tab.

plan.js describes the three floors, rooms, stair flights and routes in polar coordinates. hall.js batches geometry by material, including a procedural spine atlas, acrylic partitions and glazed skylights and views using ../v5/sky.jpg and ../v5/field.jpg (see ../v5/SOURCES.md for the CC0 credits). retro.js builds the 24 room installations, floor-specific glass galleries, and low-detail bookshelf faces. tour.js handles first-person movement, destination selection and depth-based contact shadows. The motion pass computes occlusion at the native depth-buffer resolution before scaling the finished image to the display. Run node tests/hall.cjs from the repository root. The former landscape is still available via the guide.

The indoor hall batches visible instances of opaque architecture. Curtains and glass stay separate for depth sorting. Each room builds its furniture on first approach. Automatic quality scales moving frames and shading samples with recent frame times and restores full detail at rest. The guide stores the quality choice locally. The /v7/?read route loads the same desk without any 3D scripts.

look.js handles pointer lock, release on exit and mouse movement in previews that disallow locking. Run `node tests/look.cjs` for these input paths.

The index plates at the gallery entrance are generated locally from the six most recently saved papers. The host supplies no user text as HTML. Run `python -m pytest tests/v2/gallery_browser.py` with Playwright and Chromium installed for an isolated browser test of the desk, collection and list handoff.

## 云穹图书馆

Serve app/static over HTTP and open /v7/?tide. Run node tests/cloud-library.cjs from the repository root to verify the 110 ordered tours, the sky gate ascent, both sides of each row and the terrace return. No database, network service or login is required.

Drag to look. Use WASD, arrows or the touch stick. Pick a floor point for walking. 全馆导览 lists all eleven stops. Escape, a drag or manual movement cancels a tour. 抵达 completes the current tour. 快速抵达 bypasses animation. Functions such as reading, search, train travel and notes are placeholders.

The Three.js scene is built at runtime. map.js defines accessible floors and paths. world.js generates the atrium, tree, book textures, wings, bridges, stars and reflection pass. view.js handles camera motion and interaction. All 35 paired shelf rows are reachable. The new starting point is 潮汐书庭. Tap its sky doorway or the home icon to walk up to a cached view of the atrium and cross the threshold. The pale stones lead back to the terrace and winding stacks. The interior's suspended stairs, high doorways and distant islands remain scenery. Use 显示区域标记 in the guide to show the in-world labels. The winding aisle uses bend() for both the mesh and the navigation grid. The row selector and 星环露台 in 全馆导览 let visitors travel to any numbered aisle or to the end of the gallery. Ambient movement pauses in hidden tabs and respects reduced motion. Animated flights use the accessible ground plan with additional camera elevation. The garden, observatory and reading areas have distinct light and haze treatments. The v6 Blender file is the source of the furniture only.

Uses Three.js r160 (MIT license in ../v4/three.LICENSE.txt), Paper Den furniture buffers from ../v6 and derivatives of Kloofendal 48d Partly Cloudy by Poly Haven (CC0, https://polyhaven.com/a/kloofendal_48d_partly_cloudy) in ../v6/panorama.jpg and ../v5/sky.jpg.
