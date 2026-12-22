# Sky Library assets

The following textures are cropped or resized versions of CC0 panoramas from [Poly Haven](https://polyhaven.com/license). All are bundled locally.

- [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy) supplies the sky in sky.jpg.
- [Spruit Sunrise](https://polyhaven.com/a/spruit_sunrise) supplies the meadow in field.jpg.
- [Modern Buildings 2](https://polyhaven.com/a/modern_buildings_2) supplies the reflection environment in studio.jpg.

Serve the parent directory over HTTP and open /v5/index.html. This standalone room reuses the Three.js distribution under v4. No application API calls are needed.

The original sofa in sofa.js was modeled in Blender 4.3 using tools/sofa.py. From the source root, run `blender -b -t 2 -P tools/sofa.py` to regenerate the mesh with its baked vertex occlusion. No Blender installation is needed to view the room. The window rays and glow are screen-space effects designed for the fixed view.
