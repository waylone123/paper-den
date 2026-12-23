"""Bundle the Three.js library and its local assets. Run from the project root."""
import base64
import json
from pathlib import Path
import sys
from zipfile import ZipFile, ZIP_DEFLATED

out = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
root = Path("app/static")
scene = root / "v7"
assets = root / "v6"
files = {"surface":assets/"surface.bin","sky":assets/"panorama.jpg",
         "mesh":assets/"interior.bin","display":root/"v5/sky.jpg"}
data = {k: ("data:image/jpeg;base64," if p.suffix==".jpg" else "") +
        base64.b64encode(p.read_bytes()).decode() for k,p in files.items()}
data["layout"] = json.loads((assets/"layout.json").read_text())
html = (scene/"index.html").read_text()
for name in ["../v4/three.min.js","map.js","world.js","view.js"]:
    code = (scene/name).read_text()
    if name=="view.js":
        code="window.roomFiles="+json.dumps(data)+";\n"+code
    html=html.replace(f'<script src="{name}"></script>',"<script>"+code.replace("</script>",r"<\/script>")+"</script>")
assert "<script src=" not in html
license_path = root/"v4/three.LICENSE.txt"
(out/"Cloud-Library.html").write_text("<!--"+license_path.read_text()+(scene/"SOURCES.md").read_text()+"-->\n"+html)
with ZipFile(out/"Cloud-Library.zip","w",ZIP_DEFLATED) as z:
    for path in [*scene.iterdir(),*files.values(),assets/"layout.json",root/"v4/three.min.js",license_path,
                 Path("tests/cloud-library.cjs"),Path("tools/package_cloud_library.py")]:
        z.write(path)
