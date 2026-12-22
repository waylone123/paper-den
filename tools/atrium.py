"""Blender 5.1: blender -b -t 2 -P tools/atrium.py"""

import math
import os
import random
from math import cos, pi, sin
from pathlib import Path

import bpy as B
from mathutils import Vector as V

B.ops.wm.read_factory_settings(use_empty=True)
D = B.data
C = B.context
S = C.scene
root = Path(__file__).resolve().parents[1] / "app/static"
out = root / "v6"
R = random.Random(19)
rand = R.random
S.render.engine = "CYCLES"
S.cycles.samples = int(os.getenv("SPP", "4"))
S.cycles.use_denoising = bool(os.getenv("DENOISE"))
S.cycles.max_bounces = 8
S.cycles.diffuse_bounces = 3
S.cycles.glossy_bounces = 3
S.cycles.sample_clamp_indirect = 6
S.render.resolution_x = int(os.getenv("W", "800"))
S.render.resolution_y = round(S.render.resolution_x * 9 / 16)
S.render.resolution_percentage = 100
S.view_settings.view_transform = "AgX"
S.view_settings.look = "AgX - Medium High Contrast"
S.view_settings.exposure = 0
S.world = D.worlds.new("June")
S.world.use_nodes = True
W = S.world.node_tree
env = W.nodes.new("ShaderNodeTexEnvironment")
env.image = D.images.load(str(out / "light.jpg"))
bg = W.nodes["Background"]
W.links.new(env.outputs[0], bg.inputs[0])
bg.inputs[1].default_value = 0.58
zone = "Architecture"


def obj(name, data, p):
    o = D.objects.new(zone + " " + name, data)
    C.collection.objects.link(o)
    o.location = p
    return o


def mat(name, h, r=0.35, metal=0, trans=0, emit=0, noise=0, pic=None):
    m = D.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    a = b.inputs
    col = tuple((int(h[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (1,)
    a["Base Color"].default_value = col
    m.diffuse_color = col
    for k, v in [
        ("Roughness", r),
        ("Metallic", metal),
        ("Transmission Weight", trans),
        ("Emission Strength", emit),
        ("Emission Color", col),
    ]:
        a[k].default_value = v
    if noise:
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = noise
        nt.links.new(nt.nodes.new("ShaderNodeTexCoord").outputs["Object"], n.inputs[0])
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.26
        bump.inputs["Distance"].default_value = 0.003
        nt.links.new(n.outputs[0], bump.inputs["Height"])
        nt.links.new(bump.outputs[0], a["Normal"])
    if pic:
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = D.images.load(str(pic), check_existing=True)
        nt.links.new(n.outputs[0], a["Emission Color"])
        nt.links.new(n.outputs[0], a["Base Color"])
    return m


white = mat("Porcelain", "f2faf9", 0.23)
plaster = mat("Plaster", "e8f6f1", 0.48, noise=52)
sea = mat("Lagoon", "128aa5", 0.18, 0.38)
silver = mat("Polished steel", "dbe7ea", 0.13, 0.94)
ink = mat("Midnight", "102637", 0.24, 0.3)
metal = mat("Pearl", "cedddc", 0.24, 0.54)
glass = mat("Crystal", "cbf9ff", 0.045, 0, 1)
mint = mat("Apple glass", "aff863", 0.11, 0, 0.73)
led = mat("Cove", "ecffff", 0.3, emit=4)
lime = mat("Citron", "a9cb44", 0.55, noise=170)
blue = mat("Marine", "1251a4", 0.37, noise=125)
sky = mat("Skylight", "ffffff", 0.23, emit=1.15, pic=root / "v5/sky.jpg")


def finish(o, m):
    o.name = zone + " " + m.name
    o.data.materials.append(m)
    return o


def geom(verts, faces, m, p=(0, 0, 0), smooth=True):
    d = D.meshes.new(m.name)
    d.from_pydata(verts, [], faces)
    d.update()
    for f in d.polygons:
        f.use_smooth = smooth
    return finish(obj(m.name, d, p), m)


def box(m, p, s, r=0.025, ang=0):
    x, y, z = [v / 2 for v in s]
    o = geom(
        [(i * x, j * y, k * z) for k in (-1, 1) for j in (-1, 1) for i in (-1, 1)],
        [
            (0, 2, 3, 1),
            (4, 5, 7, 6),
            (0, 1, 5, 4),
            (2, 6, 7, 3),
            (0, 4, 6, 2),
            (1, 3, 7, 5),
        ],
        m,
        p,
    )
    if r:
        b = o.modifiers.new("Edge", "BEVEL")
        b.width = min(r, min(s) * 0.495)
        b.segments = 6 if r > 0.04 else 3
        b.harden_normals = True
        o.modifiers.new("Surface", "WEIGHTED_NORMAL")
    o.rotation_euler.z = ang
    return o


def ball(m, p, r):
    B.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, location=p)
    o = C.object
    o.scale = r
    for f in o.data.polygons:
        f.use_smooth = True
    return finish(o, m)


def pipe(m, a, b, r, r2=None):
    v = V(b) - V(a)
    B.ops.mesh.primitive_cone_add(
        vertices=32,
        radius1=r,
        radius2=r if r2 == None else r2,
        depth=v.length,
        location=V(a) + v / 2,
    )
    o = C.object
    o.rotation_euler = v.to_track_quat("Z", "Y").to_euler()
    for f in o.data.polygons:
        f.use_smooth = len(f.vertices) == 4
    return finish(o, m)


def ring(m, p, r, t):
    B.ops.mesh.primitive_torus_add(
        major_segments=96, minor_segments=10, major_radius=r, minor_radius=t, location=p
    )
    return finish(C.object, m)


def light(kind, p, d, energy, col=(1, 1, 1), size=3):
    l = D.lights.new(kind, kind)
    l.energy = energy
    l.color = col
    if kind == "AREA":
        l.shape = "DISK"
        l.size = size
    else:
        l.angle = 0.031
    o = obj(kind, l, p)
    o.rotation_euler = V(d).to_track_quat("-Z", "Y").to_euler()


cam = obj("Camera", D.cameras.new("Interior"), (0.34, -1.59, 1.74))
cam.data.lens = 18
cam.data.clip_end = 200
cam.rotation_euler = V((-0.075, 1, 0.005)).to_track_quat("-Z", "Y").to_euler()
S.camera = cam
light("SUN", (5, 8, 9), (-1, -0.43, -0.48), 7.4, (1, 0.92, 0.76))
light("AREA", (0, 5, 4.62), (0, 0, -1), 90, (0.64, 0.92, 1), 4)
light("AREA", (-1, -3, 3.1), (0, 1, -0.16), 85, (0.74, 0.91, 1), 6)
# window walls
floor = mat("Resin", "dbecee", 0.068)
box(floor, (0, 4, -0.12), (15, 17, 0.24))
box(plaster, (-6.42, 4, 2.4), (0.36, 17, 5.3), 0.16)
box(plaster, (0, -4, 2.4), (13, 0.3, 5))
for z, h in [(0.13, 0.26), (4.51, 0.42)]:
    box(white, (0, 11, z), (13, 0.38, h), 0.08)
    box(white, (6.3, 4, z), (0.38, 14, h), 0.08)
for x in [-6, -3.6, -1.2, 1.2, 3.6, 6.1]:
    box(metal, (x, 10.92, 2.3), (0.085, 0.19, 4.52))
for y in [0, 2.8, 5.6, 8.4]:
    box(metal, (6.23, y, 2.3), (0.16, 0.072, 4.6))
# skylight
ceiling = box(white, (0, 4, 4.97), (14, 17, 0.66), 0)
hole = pipe(white, (0, 6.35, 4), (0, 6.35, 6), 2.54)
hole.scale.y = 1.25
b = ceiling.modifiers.new("Oculus", "BOOLEAN")
b.object = hole
b.operation = "DIFFERENCE"
hole.hide_render = True
hole.hide_set(True)
b = ceiling.modifiers.new("Reveal", "BEVEL")
b.width = 0.11
b.segments = 6
ceiling.modifiers.new("Normals", "WEIGHTED_NORMAL")
ring(led, (0, 6.35, 4.653), 2.7, 0.026).scale.y = 1.25
for x, y, z, r in [
    (-2.9, 5.3, 3.56, 1.03),
    (-2.4, 5.67, 3.31, 0.62),
    (3.82, 7.4, 3.55, 0.84),
]:
    ring(sea, (x, y, z), r, 0.026)
    ring(led, (x, y, z - 0.028), r, 0.013)
    for i in range(3):
        a = 2 * pi * i / 3
        u = x + r * cos(a)
        v = y + r * sin(a)
        pipe(metal, (u, v, z), (u, v, 4.7), 0.004)
# meadow and geodesic atriums
zone = "Meadow"
grass = mat("Grass", "8abf3c", 0.86, noise=9)
box(grass, (0, 10, -0.39), (170, 170, 0.55))
for x, y, z, r in [
    (-10, 26, -4.7, 7),
    (13, 33, -6, 8),
    (24, 7, -4.8, 6.6),
    (0, 47, -5, 7),
]:
    ball(grass, (x, y, z), (r * 2.3, r * 1.88, r))
green = mat("Verdant canopy", "298e79", 0.18, 0.28)
for x, y, z, r in [(-12, 33, 0, 8.1), (26, 30, -1, 9)]:
    B.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=(x, y, z))
    o = finish(C.object, white)
    w = o.modifiers.new("Exoskeleton", "WIREFRAME")
    w.thickness = 0.41
    b = o.modifiers.new("Soft junction", "SUBSURF")
    b.render_levels = 2
    ball(green, (x, y, z), (r * 0.95,) * 3)
for x, y, h in [(3, 31, 7.65), (10, 42, 7), (-3, 47, 7)]:
    pipe(white, (x, y, 0), (x, y, h), 0.19, 0.075)
    for j in range(3):
        a = j * 2 * pi / 3 + x
        blade = ball(
            white,
            (x + 1.58 * sin(a), y - 0.125, h + 1.58 * cos(a)),
            (0.115, 0.068, 1.63),
        )
        blade.rotation_euler.y = a
# library
zone = "Search"
box(white, (-5.912, 6.9, 0.53), (0.9, 7.32, 1.04), 0.16)
box(sea, (-5.97, 6.9, 0.095), (0.97, 7.18, 0.135))
box(sea, (-6.14, 5.355, 2.41), (0.22, 3.94, 2.34), 0.105)
box(sky, (-5.995, 5.355, 2.41), (0.09, 3.8, 2.2), 0.044)
books = [
    mat("Cloth", h)
    for h in ["16567c", "e9e0c2", "80b669", "f4f1e3", "124c63", "499898", "4275ae"]
]
box(ink, (-6.16, 8.94, 2.36), (0.18, 3.04, 2.94))
for j in range(6):
    z = 1.07 + 0.54 * j
    box(white, (-5.93, 8.94, z), (0.62, 3.08, 0.057))
    if j == 5:
        break
    box(led, (-5.9, 8.94, z + 0.495), (0.04, 2.93, 0.012), 0.004)
    for i in range(29):
        if i in (9, 10, 20):
            continue
        h = 0.27 + 0.15 * rand()
        box(
            R.choice(books),
            (-5.879, 7.62 + i * 0.094, z + 0.03 + h / 2),
            (0.29, 0.082, h),
            0.006,
        )
for y in (7.41, 8.55, 9.54, 10.47):
    box(white, (-5.92, y, 2.405), (0.64, 0.059, 2.74))
# workstation
zone = "Notes"
box(mat("Weave", "6cafb1", 0.9, noise=193), (3.85, 7.32, 0.014), (3.92, 3.54, 0.028))
box(glass, (3.93, 7.95, 0.84), (3.32, 1.18, 0.067))
for x in (2.66, 5.2):
    pipe(silver, (x, 7.95, 0.05), (x, 7.95, 0.818), 0.058)
    pipe(silver, (x, 7.95, 0.03), (x, 7.95, 0.064), 0.33)
box(ink, (3.87, 8, 1.53), (1.56, 0.096, 0.918), 0.041)
box(sky, (3.87, 7.948, 1.54), (1.5, 0.013, 0.835), 0.005)
pipe(silver, (3.87, 8, 0.88), (3.87, 8, 1.24), 0.05)
pipe(metal, (3.87, 8, 0.875), (3.87, 8, 0.9), 0.24)
box(white, (3.88, 7.59, 0.889), (0.85, 0.237, 0.03))
ball(white, (4.52, 7.63, 0.916), (0.072, 0.105, 0.046))
for x in (2.81, 4.95):
    box(white, (x, 8, 1.072), (0.212, 0.234, 0.392), 0.061)
    ball(ink, (x, 7.884, 1.094), (0.072, 0.018, 0.072))
pipe(silver, (3.9, 6.71, 0.103), (3.9, 6.71, 0.5), 0.048)
for i in range(5):
    a = i * pi * 0.4
    p = (3.9 + 0.39 * sin(a), 6.71 + 0.39 * cos(a), 0.095)
    pipe(silver, (3.9, 6.71, 0.18), p, 0.023)
    ball(ink, p, (0.047, 0.045, 0.062))
box(mint, (3.9, 6.71, 0.53), (0.81, 0.73, 0.103), 0.05)
box(mint, (3.9, 6.374, 0.872), (0.804, 0.085, 0.728), 0.04).rotation_euler.x = 0.21
# lounge
zone = "Reading"
rug = mat("Moss wool", "a6c95d", 0.89, noise=197)
ball(rug, (-1.18, 4.95, 0.008), (3.37, 2.18, 0.024))
for i in range(-2, 3):
    a = 0.59 + i * 0.355

    def pos(r, h, a=a):
        return (-0.81 - r * sin(a), 3.53 + r * cos(a), h)

    for m, r, h, w, d, t, b in [
        (lime, 2.38, 0.25, 0.93, 1.15, 0.38, 0.106),
        (lime, 2.27, 0.513, 0.883, 0.904, 0.252, 0.109),
        (lime, 2.82, 0.707, 1.001, 0.287, 0.866, 0.116),
        (blue, 2.586, 0.872, 0.73, 0.236, 0.418, 0.117),
    ]:
        o = box(m, pos(r, h), (w, d, t), b, a)
        if m == lime and h == 0.25:
            for rr in (2.02, 2.74):
                pipe(silver, pos(rr, 0.023), pos(rr, 0.087), 0.054)
        if m == blue:
            o.rotation_euler.x = -0.19
for z in [0.13, 0.462]:
    o = pipe(glass, (-1.02, 4.18, z), (-1.02, 4.18, z + 0.046), 1.04)
    o.scale.y = 0.54
for x in [-1.67, -0.37]:
    ball(glass, (x, 4.18, 0.318), (0.228, 0.22, 0.154))
box(blue, (-1.36, 4.19, 0.527), (0.52, 0.341, 0.039), 0.009, -0.12)
pipe(glass, (-0.75, 4.19, 0.514), (-0.75, 4.19, 0.746), 0.087)
# egg
pipe(silver, (1.25, 4.76, 0.02), (1.25, 4.76, 0.092), 0.44, 0.24)
pipe(silver, (1.25, 4.76, 0.081), (1.25, 4.76, 0.51), 0.066)
for r, m in [(1, white), (0.966, blue)]:
    vs = []
    fs = []
    for i in range(25):
        a = 0.0001 + i * 1.852 / 24
        for j in range(64):
            b = 2 * pi * j / 64
            vs.append(
                (
                    r * 0.69 * sin(a) * cos(b),
                    r * 0.62 * cos(a),
                    r * 0.839 * sin(a) * sin(b),
                )
            )
            k = i * 64 + j
            l = i * 64 + (j + 1) % 64
            if i:
                fs.append((k, l, l - 64, k - 64) if r == 1 else (k - 64, l - 64, l, k))
    o = geom(vs, fs, m, (1.25, 4.76, 1.08))
    o.rotation_euler = (-0.51, 0, -0.93)
    if r == 1:
        o.modifiers.new("Rim", "SOLIDIFY").thickness = 0.032
ball(blue, (1.03, 4.64, 0.603), (0.54, 0.5, 0.145))
zone = "Botanical"
leaves = [
    mat("Leaf", c, 0.37) for c in ("578437", "426930", "79ac47", "226b45", "439d63")
]


def palm(x, y, scale):
    def p(a, b, c):
        return V((x + a * scale, y + b * scale, c * scale))

    pipe(white, p(0, 0, 0.015), p(0, 0, 0.6), 0.259 * scale, 0.36 * scale)
    ring(white, p(0, 0, 0.6), 0.341 * scale, 0.022 * scale)
    pipe(ink, p(0, 0, 0.594), p(0, 0, 0.598), 0.325 * scale)
    for k in range(23):
        a = 2.4 * k
        r = 0.24 + rand() * 0.55
        h = 1.79 - r + rand() * 0.48
        ax = V((cos(a), sin(a), 0))
        side = V((-sin(a), cos(a), 0))

        def stem(t, h=h, r=r, ax=ax):
            return p(0, 0, 0.56 + h * t - 0.68 * r * t**3) + scale * ax * (
                r * t * t + 0.06
            )

        m = R.choice(leaves)
        pipe(m, stem(0), stem(0.48), 0.012 * scale, 0.008 * scale)
        vs = []
        fs = []
        for i in range(16):
            t = 0.48 + 0.52 * i / 15
            u = i / 15
            w = 0.134 * sin(pi * u) ** 0.75 * (1.25 - u * 0.5)
            for j in range(-2, 3):
                vs.append(
                    stem(t)
                    + scale
                    * (
                        side * w * j * 0.5
                        + V((0, 0, w * (0.23 * abs(j) + 0.08 * sin(i * 2))))
                    )
                )
                n = len(vs) - 1
                if i and j > -2:
                    fs.append((n - 6, n - 5, n, n - 1))
        geom(vs, fs, m)


palm(-4.92, 9.76, 1.27)
palm(5.6, 9.74, 1.12)
palm(5.69, 5.98, 0.87)
palm(-5.01, 5.95, 0.87)
zone = "Reading"
for i in (-1, 1):
    a = 0.59 + i * 0.919
    box(
        lime,
        (-0.81 - 2.35 * sin(a), 3.53 + 2.35 * cos(a), 0.52),
        (0.17, 1.18, 0.69),
        0.077,
        a,
    )
# suspended blown glass
for x, y, z, r in [
    (2.95, 6.95, 2.32, 0.212),
    (3.36, 7, 2.68, 0.325),
    (3.69, 7.06, 3.07, 0.097),
    (-3.31, 5.45, 2.52, 0.103),
    (-3.55, 5.5, 2.87, 0.18),
]:
    o = ball(glass, (x, y, z), (r,) * 3)
    o.modifiers.new("Film", "SOLIDIFY").thickness = 0.003
# outdoor meadow
zone = "Meadow"
for i in range(1600):
    x = R.uniform(-13, 13)
    y = R.uniform(13, 28)
    vsz = 7**2 * (1 - ((x + 10) / 16.1) ** 2 - ((y - 26) / 13.16) ** 2)
    if vsz < 23:
        continue
    z = -4.7 + math.sqrt(vsz)
    # Flower heads
    size = rand() * 0.039 + 0.013
    if i % 4 == 0:
        geom(
            [(x - size, y, z), (x, y, z + size), (x + size, y, z), (x, y, z - size)],
            [(0, 1, 2, 3)],
            white,
        )
# Use face coordinates so the screens show the cloud panorama at the window's exposure.
for o in list(S.objects):
    if o.type == "MESH" and o.data.materials and o.data.materials[0] == sky:
        uv = o.data.uv_layers.new()
        for loop in o.data.loops:
            v = o.data.vertices[loop.vertex_index].co
            a = 1 if o.location.x < 0 else 0
            uv.data[loop.index].uv = (
                0.5 + v[a] / o.dimensions[a],
                0.5 + v.z / o.dimensions.z,
            )
# Additional books and lighting trim
zone = "Search"
for j in range(3):
    for k in range(3):
        box(
            R.choice(books),
            (-5.89, 4.88 + 0.73 * j, 1.085 + 0.064 * k),
            (0.39, 0.5, 0.061),
            0.005,
            rand() * 0.22,
        )
box(led, (-5.442, 6.88, 0.19), (0.014, 7.06, 0.016), 0.005)
zone = "Meadow"
# Horizon haze
lp = W.nodes.new("ShaderNodeLightPath")
skybg = W.nodes.new("ShaderNodeBackground")
mix = W.nodes.new("ShaderNodeMixShader")
hue = W.nodes.new("ShaderNodeHueSaturation")
hue.inputs["Saturation"].default_value = 1.27
W.links.new(env.outputs[0], hue.inputs["Color"])
W.links.new(hue.outputs[0], skybg.inputs[0])
skybg.inputs[1].default_value = 2.15
W.links.new(lp.outputs["Is Camera Ray"], mix.inputs[0])
W.links.new(bg.outputs[0], mix.inputs[1])
W.links.new(skybg.outputs[0], mix.inputs[2])
W.links.new(mix.outputs[0], W.nodes["World Output"].inputs[0])
# Contact detailing at the foot of each mullion.
zone = "Architecture"
for x in [-6, -3.6, -1.2, 1.2, 3.6, 6.1]:
    box(silver, (x, 10.92, 0.31), (0.098, 0.203, 0.094), 0.006)
for y in (6.1, 6.62, 7.14):
    box(white, (-5.955, y, 1.35), (0.06, 0.012, 0.46), 0.004)
S.cycles.use_adaptive_sampling = True
S.cycles.adaptive_threshold = 0.065
S.render.threads_mode = "FIXED"
S.render.threads = 2
# Export full editable scene and position-only batches for fixed-view camera mapping.
if os.getenv("EXPORT"):
    import array
    import json

    B.ops.file.pack_all()
    B.ops.wm.save_as_mainfile(filepath=str(out / "Library.blend"), compress=True)
    graph = C.evaluated_depsgraph_get()
    batches = {}
    for item in S.objects:
        if item.type != "MESH" or item.hide_render:
            continue
        ev = item.evaluated_get(graph)
        geo = ev.to_mesh()
        geo.calc_loop_triangles()
        vertices, indices = batches.setdefault(
            item.name.split(" ")[0], (array.array("f"), array.array("I"))
        )
        n = len(vertices) // 3
        for v in geo.vertices:
            a, b, c = ev.matrix_world @ v.co
            vertices.extend((a, c, -b))
        for tri in geo.loop_triangles:
            indices.extend(n + i for i in tri.vertices)
        ev.to_mesh_clear()
    cfg = {
        "eye": [cam.location.x, cam.location.z, -cam.location.y],
        "direction": [
            cam.rotation_euler.to_matrix()[i][2] * k
            for i, k in [(0, -1), (2, -1), (1, 1)]
        ],
        "focal": cam.data.lens,
        "groups": [],
    }
    with (out / "interior.bin").open("wb") as file:
        for name, (verts, tris) in batches.items():
            cfg["groups"].append([name, len(verts), len(tris)])
            verts.tofile(file)
            tris.tofile(file)
    (out / "layout.json").write_text(json.dumps(cfg))
S.render.filepath = os.getenv("SHOT", "/tmp/draft.png")
B.ops.render.render(write_still=True)
