import os

import bpy
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=os.path.abspath("app/static/v6/Library.blend"))
s = bpy.context.scene
c = s.camera
c.location = (0, -2.68, 4.25)
c.rotation_euler = Vector((0, 1, -0.44)).to_track_quat("-Z", "Y").to_euler()
c.data.lens = 19
s.render.resolution_x = 1440
s.render.resolution_y = 810
s.cycles.samples = 12
s.render.threads_mode = "FIXED"
s.render.threads = 2
s.render.filepath = "/tmp/elevated.png"
bpy.ops.render.render(write_still=True)
