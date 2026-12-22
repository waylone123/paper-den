"""Run blender -b -t 2 -P tools/sofa.py to rebuild the Three.js sofa mesh."""
import bpy, math, random, base64, struct
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path

random.seed(52)
parts = []
bpy.ops.wm.read_factory_settings(use_empty=True)

def bolster(kind, angle, span, radius, height, depth, thickness, bevel):
    bpy.ops.mesh.primitive_cube_add()
    obj = bpy.context.object
    obj.dimensions = (span * radius, depth, thickness)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    edge = obj.modifiers.new('Rolled edge','BEVEL')
    edge.width = bevel
    edge.segments = 4
    smooth = obj.modifiers.new('Upholstery','SUBSURF')
    smooth.levels = 3 if span > 1 else 1
    dg = bpy.context.evaluated_depsgraph_get()
    geo = obj.evaluated_get(dg).to_mesh()
    points = []
    for v in geo.vertices:
        x,y,z = v.co
        u = x / (span*radius/2)
        t = angle + x / radius
        if kind == 'seat':
            z += .046 * (1-u*u) * (1-(2*y/depth)**2)
            z += .009 * math.sin(57*x+2*y)*abs(u)**6
        if kind == 'pillow':
            y += z*.23 - .052*(1-u*u)*(1-(2*z/thickness)**2)
            y += .006*math.cos(32*x+6*z)*abs(u)**4
        if kind == 'back':
            y += .096*z
        r = radius+y
        points.append(Vector((-r*math.sin(t),height+z,-r*math.cos(t))))
    geo.calc_loop_triangles()
    faces = [tuple(reversed(f.vertices)) for f in geo.loop_triangles]
    parts.append((kind,points,faces))
    bpy.data.objects.remove(obj,do_unlink=True)

bolster('base',.39,2.13,2.18,.31,1.65,.38,.14)
bolster('back',.39,2.13,2.79,1.09,.49,1.51,.22)
for i in range(-2,3):
    a = .39+i*.425
    bolster('seat',a,.424,1.965,.652,1.32,.435,.135)
    bolster('pillow',a,.371,2.379,1.344,.392,.586,.19)

allpoints,faces=[],[]
for _,pts,fs in parts:
    faces.extend(tuple(len(allpoints)+k for k in f) for f in fs)
    allpoints.extend(pts)
tree=BVHTree.FromPolygons(allpoints,faces,all_triangles=True)
rays=[]
for i in range(36):
    z=2*(i+.5)/36-1
    r=math.sqrt(1-z*z)
    rays.append(Vector((r*math.sin(2.4*i),r*math.cos(2.4*i),z)))
out=bytearray()
for name,pts,fs in parts:
    normals=[Vector((0,0,0)) for p in pts]
    for a,b,c in fs:
        n=(pts[b]-pts[a]).cross(pts[c]-pts[a]).normalized()
        for k in (a,b,c):
            normals[k]+=n
    out.extend(struct.pack('<BHH',int(name=='pillow'),len(pts),len(fs)))
    for p,n in zip(pts,normals):
        n.normalize()
        occ=0
        for ray in rays:
            weight=ray.dot(n)
            if weight<=0: continue
            dist=tree.ray_cast(p+n*.003,ray,.48)[3]
            if dist is not None:
                occ+=weight*(1-dist/.48)
        out.extend(struct.pack('<hhhB',*(round(v*8000) for v in p),int(255*max(.29,1-occ*.091))))
    for f in fs:
        out.extend(struct.pack('<HHH',*f))
target=Path(__file__).resolve().parents[1]/'app/static/v5/sofa.js'
target.write_text('// Blender mesh with baked ambient occlusion. See tools/sofa.py.\nconst sofaData="'+base64.b64encode(out).decode()+'";\n')
print(len(allpoints),len(faces))
