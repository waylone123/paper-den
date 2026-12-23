# 云穹图书馆 · Paper Den

Serve app/static over HTTP and open /v7/. Run node tests/cloud-library.cjs from the repository root to verify the 90 ordered tours. The standalone HTML bundles the same runtime and assets for local use. No database, network service or login is required.

Drag to look. Use WASD, arrows or the touch stick. Pick a floor point for walking. 全馆导览 lists all ten stops. Escape, a drag or manual movement cancels a tour. 抵达 completes the current tour. 快速抵达 bypasses animation. Functions such as reading, search, train travel and notes are placeholders.

The Three.js scene is built at runtime. map.js defines accessible floors and paths. world.js generates the atrium, tree, book textures, wings, bridges, stars and reflection pass. view.js handles camera motion and interaction. The spiral stairs, distant stacks and satellite islands are scenery. Animated flights use the accessible ground plan with additional camera elevation. The garden, observatory and reading areas have distinct light and haze treatments. The v6 Blender file is the source of the furniture only.

Uses Three.js r160 (MIT license in ../v4/three.LICENSE.txt), Paper Den furniture buffers from ../v6 and derivatives of Kloofendal 48d Partly Cloudy by Poly Haven (CC0, https://polyhaven.com/a/kloofendal_48d_partly_cloudy) in ../v6/panorama.jpg and ../v5/sky.jpg.
