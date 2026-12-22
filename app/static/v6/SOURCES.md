# Glass reading room

Serve app/static over HTTP and open /v6/. The standalone scene uses the local Three.js r160 build, with no calls to the paper database or application APIs.

In 点击 mode, select a zone label or its objects to pan and zoom. In 行走 mode, tap the floor to move, or select a station to approach it. Tap again to redirect. Escape cancels travel or closes a panel. On narrow screens, swipe the room horizontally. The glass panels are placeholders.

The room has two Cycles camera projections on the same mesh batches. Guided transitions animate the camera frustum within the eye-level projection. Walking uses a higher fixed projection with cached scene depth on WebGL 2. The student and dolphin are real-time meshes. Lighting and glass reflections are baked for these views. Free camera rotation is not supported. A device without working WebGL shows a static preview.

Run node tests/library-routes.cjs to check the layout and routes. Update paths.js if the furniture moves.

The source scene was modeled with Blender 5.1. Open Library.blend with its packed images. To regenerate the geometry, use the source root and run the command below in a shell with Blender 5.1 and OpenImageDenoise support.

    DENOISE=1 W=1440 SPP=18 EXPORT=1 SHOT=/tmp/atrium.png blender -b -t 2 -P tools/atrium.py

Convert the generated PNG to daylight.jpg at JPEG quality 96. The sky lighting panorama (light.jpg) and the cropped sky used on the displays (../v5/sky.jpg) are derivatives of [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy) from Poly Haven, licensed [CC0](https://polyhaven.com/license).

The curved glass partitions, transparent seat shell, shelving, desk, window panels, pendants and thin-film bubbles use separate refractive surfaces. Tinted shadow transmission and the water-light patterns are artistic approximations. The latter use warped Voronoi distance fields on the ceiling and floor. The compositing graph adds a subtle glow around bright sources.

Run blender -b -t 2 -P tools/walk_view.py from the same root and convert /tmp/elevated.png to walk.jpg at quality 95 for the walking view.
