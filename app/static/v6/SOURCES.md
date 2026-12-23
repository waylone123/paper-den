# Glass reading room

Serve app/static over HTTP and open /v6/. The standalone scene uses the local Three.js r160 build, with no calls to the paper database or application APIs.

第一人称 opens at eye height with a freely movable Three.js camera. Drag to look, use WASD to move or the arrow keys to turn and tilt. Touch users can move with the left stick while looking with a second finger. Click the floor to walk, or select a station. Press Escape to cancel a path or close a panel. The glass panels are placeholders.

The live view uses vertex ambient occlusion exported from the Blender scene, a shadow map, environment-mapped transparent surfaces and a low-resolution ground reflection. Glass and reflection effects are approximations. The back wall includes three additional sky panels visible when turning around. The dolphin follows the route behind the viewer. Switching to 俯视 outside its visible floor area returns the student to the overview starting point.

All three cameras use the expanded room in live.js. 点击 pans and zooms from a fixed viewpoint. 俯视 caches the elevated color and depth on WebGL2 and adds depth-tested visitors. Both support horizontal swipe on narrow screens. The extended floor, high canopy, planet, orbital rings, floating conservatories and bridges are runtime additions. The original Blender file and walk.jpg depict the base room. WebGL failure falls back to a still image.

Run node tests/library-routes.cjs to check the layout and routes. Update paths.js if the furniture moves.

The source scene was modeled with Blender 5.1. Open Library.blend with its packed images. To regenerate the geometry, use the source root and run the command below in a shell with Blender 5.1 and OpenImageDenoise support.

    DENOISE=1 W=1440 SPP=18 EXPORT=1 SHOT=/tmp/atrium.png blender -b -t 2 -P tools/atrium.py

For the current daylight.jpg fallback, capture the first-person WebGL view at 1280 × 720 with nav, #pins, #hint and #stick hidden. The Blender PNG shows the original room. The sky lighting panorama (light.jpg) and the cropped sky used on the displays (../v5/sky.jpg) are derivatives of [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy) from Poly Haven, licensed [CC0](https://polyhaven.com/license).

The curved glass partitions, transparent seat shell, shelving, desk, window panels, pendants and thin-film bubbles use separate refractive surfaces. Tinted shadow transmission and the water-light patterns are artistic approximations. The latter use warped Voronoi distance fields on the ceiling and floor. The compositing graph adds a subtle glow around bright sources.

Run blender -b -t 2 -P tools/walk_view.py from the same root and convert /tmp/elevated.png to walk.jpg at quality 95 to regenerate the archived walking view.

After regenerating Library.blend, run blender -b -P tools/room_mesh.py from the project root. This regenerates the material-sorted interior.bin, layout.json and matching surface.bin. The lighter live environment panorama.jpg is a 1280px wide copy of light.jpg.
