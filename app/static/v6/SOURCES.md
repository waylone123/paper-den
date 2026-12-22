# Glass reading room

Serve app/static over HTTP and open /v6/. The page reuses the local Three.js r160 build and loads six mesh batches, their camera settings and a Cycles projection. No API or paper database is accessed.

The room has a single fixed eye point. Its view-dependent color, refraction and lighting come from the Cycles render projected onto the geometry. The same frame is a fallback for devices without working WebGL. A moving view would require a separate lighting and material setup. The desktop and mobile layouts preserve the whole 16:9 composition.

The source scene was modeled with Blender 5.1. Open Library.blend with its packed images. To regenerate the geometry, use the source root and run the command below in a shell with Blender 5.1 and OpenImageDenoise support.

    DENOISE=1 W=1440 SPP=18 EXPORT=1 SHOT=/tmp/atrium.png blender -b -t 2 -P tools/atrium.py

Convert the generated PNG to daylight.jpg at JPEG quality 96. The sky lighting panorama (light.jpg) and the cropped sky used on the displays (../v5/sky.jpg) are derivatives of [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy) from Poly Haven, licensed [CC0](https://polyhaven.com/license).

The curved glass partitions, transparent seat shell, shelving, desk, window panels, pendants and thin-film bubbles use separate refractive surfaces. Tinted shadow transmission and the water-light patterns are artistic approximations. The latter use warped Voronoi distance fields on the ceiling and floor. The compositing graph adds a subtle glow around bright sources.
