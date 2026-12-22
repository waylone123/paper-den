"""Export real-time surface batches and ambient occlusion from Library.blend."""

import array
import json
import math
import struct
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[1] / "app/static/v6"
bpy.ops.wm.open_mainfile(filepath=str(root / "Library.blend"))
cfg = json.loads((root / "layout.json").read_text())
graph = bpy.context.evaluated_depsgraph_get()
batches = {}
verts = []
faces = []
for obj in bpy.context.scene.objects:
    if obj.type != "MESH" or obj.hide_render:
        continue
    ev = obj.evaluated_get(graph)
    g = ev.to_mesh()
    g.calc_loop_triangles()
    m = g.materials[0]
    b = m.node_tree.nodes.get("Principled BSDF").inputs
    key = (
        m.name,
        tuple(round(c ** (1 / 2.2) * 255) for c in m.diffuse_color[:3]),
        round(b["Roughness"].default_value, 3),
        round(b["Metallic"].default_value, 3),
    )
    v, n, t = batches.setdefault(obj.name.split()[0], {}).setdefault(key, ([], [], []))
    offset = len(v)
    world = ev.matrix_world
    normal = world.to_3x3().inverted().transposed()
    points = [world @ u.co for u in g.vertices]
    v.extend(points)
    n.extend((normal @ u.normal).normalized() for u in g.vertices)
    t.extend(offset + i for tri in g.loop_triangles for i in tri.vertices)
    if b["Transmission Weight"].default_value < 0.5:
        start = len(verts)
        faces.extend(tuple(start + i for i in tri.vertices) for tri in g.loop_triangles)
        verts.extend(points)
    ev.to_mesh_clear()
tree = BVHTree.FromPolygons(verts, faces, all_triangles=True)
rays = []
for i in range(20):
    z = (i + 0.5) / 10 - 1
    r = math.sqrt(1 - z * z)
    rays.append(Vector((r * math.cos(i * 2.4), r * math.sin(i * 2.4), z)))
cfg["groups"] = []
cfg["surfaces"] = {}
with (
    (root / "interior.bin").open("wb") as geo,
    (root / "surface.bin").open("wb") as attr,
):
    for zone, parts in batches.items():
        indices = array.array("I")
        positions = array.array("f")
        cfg["surfaces"][zone] = []
        for (name, color, rough, metal), (v, n, t) in parts.items():
            cfg["surfaces"][zone].append(
                [
                    name,
                    color,
                    rough,
                    metal,
                    len(positions) // 3,
                    len(v),
                    len(indices),
                    len(t),
                ]
            )
            base = len(positions) // 3
            indices.extend(base + i for i in t)
            for p, norm in zip(v, n):
                positions.extend((p.x, p.z, -p.y))
                occlusion = 0
                if zone != "Meadow" and name not in (
                    "Resin",
                    "Pool light",
                    "Water glints",
                    "Skylight",
                    "Cove",
                ):
                    for ray in rays:
                        weight = norm.dot(ray)
                        if weight <= 0:
                            continue
                        d = tree.ray_cast(p + norm * 0.003, ray, 0.66)[3]
                        if d is not None:
                            occlusion += weight * (1 - d / 0.66)
                attr.write(
                    struct.pack(
                        "bbbB",
                        *(round(k * 127) for k in (norm.x, norm.z, -norm.y)),
                        round(255 * max(0.31, 1 - occlusion * 0.143)),
                    )
                )
        positions.tofile(geo)
        indices.tofile(geo)
        cfg["groups"].append([zone, len(positions), len(indices)])
(root / "layout.json").write_text(json.dumps(cfg, indent=1) + "\n")
print(sorted({k[0] for parts in batches.values() for k in parts}))
