# 云穹图书馆 · Paper Den

Serve app/static over HTTP and open /v7/. Run node tests/cloud-library.cjs from the repository root to verify the 90 ordered tours, both sides of each row and the terrace return. The standalone HTML bundles the same runtime and assets for local use. No database, network service or login is required.

Drag to look. Use WASD, arrows or the touch stick. Pick a floor point for walking. 全馆导览 lists all ten stops. Escape, a drag or manual movement cancels a tour. 抵达 completes the current tour. 快速抵达 bypasses animation. Functions such as reading, search, train travel and notes are placeholders.

The Three.js scene is built at runtime. map.js defines accessible floors and paths. world.js generates the atrium, tree, book textures, wings, bridges, stars and reflection pass. view.js handles camera motion and interaction. All 35 paired shelf rows are reachable. The stepped terraces, suspended stairs, sky doorways and satellite islands are scenery. Use 显示区域标记 in the guide to show the in-world labels. The winding aisle uses bend() for both the mesh and the navigation grid. The row selector and 星环露台 in 全馆导览 let visitors travel to any numbered aisle or to the end of the gallery. Ambient movement pauses in hidden tabs and respects reduced motion. Animated flights use the accessible ground plan with additional camera elevation. The garden, observatory and reading areas have distinct light and haze treatments. The v6 Blender file is the source of the furniture only.

Uses Three.js r160 (MIT license in ../v4/three.LICENSE.txt), Paper Den furniture buffers from ../v6 and derivatives of Kloofendal 48d Partly Cloudy by Poly Haven (CC0, https://polyhaven.com/a/kloofendal_48d_partly_cloudy) in ../v6/panorama.jpg and ../v5/sky.jpg.
