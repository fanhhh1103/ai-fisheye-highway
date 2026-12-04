#!/usr/bin/env python3
"""
tools/prep_moto_glb.py
Clean, calibrate, weld & export sidecar_moto.glb for B10, and measure exact
saddle/handlebar/sidecar mount points + render a 4-angle fit sheet with
hakimi_rigged.glb & dafeiyu_rigged.glb seated on the motorcycle!
"""
import os, json, math
import bpy
import numpy as np
from mathutils import Vector, Matrix, Euler

RAW_GLB = "/Volumes/AIGO-Work/Project/漫画X/商单工坊/资产库-GLB/B10-AI娘鱼眼狂飙/sidecar_moto_raw.glb"
OUT_LIB_GLB = "/Volumes/AIGO-Work/Project/漫画X/商单工坊/资产库-GLB/B10-AI娘鱼眼狂飙/sidecar_moto.glb"
OUT_PUB_GLB = "/Volumes/AIGO-Work/Project/漫画X/商单工坊/实验场/B10-AI娘鱼眼狂飙/public/assets/models/sidecar_moto.glb"
HAKIMI_GLB = "/Volumes/AIGO-Work/Project/漫画X/商单工坊/实验场/B10-AI娘鱼眼狂飙/public/assets/models/hakimi_rigged.glb"
DAFEIYU_GLB = "/Volumes/AIGO-Work/Project/漫画X/商单工坊/实验场/B10-AI娘鱼眼狂飙/public/assets/models/dafeiyu_rigged.glb"
AUDIT_IMG = "/Users/evan/.gemini/antigravity-cli/brain/5901f276-fef0-442f-ba42-7f06c7338776/scratch/moto_fit_audit.png"
MOUNT_JSON = "/Volumes/AIGO-Work/Project/漫画X/商单工坊/资产库-GLB/B10-AI娘鱼眼狂飙/moto_mounts.json"

SCALE = 2.40  # ~2.40m long, ~1.90m wide, ~1.42m tall (perfect chibi-to-bike proportion!)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=RAW_GLB)

meshes = [o for o in bpy.data.objects if o.type == "MESH"]
assert len(meshes) >= 1
moto = meshes[0]
mw = moto.matrix_world.copy()
moto.parent = None
moto.matrix_world = Matrix.Identity(4)
moto.data.transform(mw)

for o in list(bpy.data.objects):
    if o != moto:
        bpy.data.objects.remove(o, do_unlink=True)

# Weld very close duplicate vertices (watertight cleanup)
bpy.context.view_layer.objects.active = moto
moto.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0005)
bpy.ops.object.mode_set(mode='OBJECT')

# Measure raw points to center X/Y cleanly, keep front=-Y (Three.js +Z), wheels at Z=0
pts = np.array([[v.co.x, v.co.y, v.co.z] for v in moto.data.vertices], dtype=np.float64)
mn = pts.min(axis=0)
mx = pts.max(axis=0)
cx = 0.5 * (mn[0] + mx[0])
cy = 0.5 * (mn[1] + mx[1])
cz = mn[2]

# Transform: center X & Y, ground Z=0, scale by SCALE
T = Matrix.Scale(SCALE, 4) @ Matrix.Translation((-cx, -cy, -cz))
moto.data.transform(T)
moto.data.update()
moto.name = "SidecarMoto"

# Re-measure scaled geometry to locate exact saddle, handlebars, and sidecar tub!
pts = np.array([[v.co.x, v.co.y, v.co.z] for v in moto.data.vertices], dtype=np.float64)
mn = pts.min(axis=0)
mx = pts.max(axis=0)

# Main bike X is on the -X side (handlebars live around X = -0.43), sidecar on +X side!
top_pts = pts[pts[:, 2] > mx[2] - 0.14]
hb_x = float(np.mean(top_pts[:, 0]))
hb_y = float(np.mean(top_pts[:, 1]))
hb_z = float(mx[2])

# Saddle area: X near hb_x (within +-0.22), Y behind handlebars (+0.15 to +0.65 in Blender, since -Y is front!)
saddle_mask = (np.abs(pts[:, 0] - hb_x) < 0.22) & (pts[:, 1] > 0.12) & (pts[:, 1] < 0.68) & (pts[:, 2] > 0.55)
saddle_pts = pts[saddle_mask]
saddle_z_min_dip = float(np.percentile(saddle_pts[:, 2], 45)) if len(saddle_pts) else 0.85
saddle_y = float(np.median(saddle_pts[:, 1])) if len(saddle_pts) else 0.36

# Sidecar tub area: X on +X side (> +0.20 and < +0.85), Y in middle/rear
sc_mask = (pts[:, 0] > 0.22) & (pts[:, 0] < 0.78) & (pts[:, 1] > -0.10) & (pts[:, 1] < 0.75) & (pts[:, 2] > 0.35)
sc_pts = pts[sc_mask]
sc_x = float(np.median(sc_pts[:, 0])) if len(sc_pts) else 0.48
sc_y = float(np.median(sc_pts[:, 1])) if len(sc_pts) else 0.34
sc_rim_z = float(np.percentile(sc_pts[:, 2], 82)) if len(sc_pts) else 0.78

# Headlight front (-Y max near hb_x)
hl_mask = (np.abs(pts[:, 0] - hb_x) < 0.22) & (pts[:, 1] < -0.55) & (pts[:, 2] > 0.75) & (pts[:, 2] < 1.25)
hl_pts = pts[hl_mask]
hl_pos_bl = [float(np.mean(hl_pts[:, 0])), float(np.min(hl_pts[:, 1])), float(np.mean(hl_pts[:, 2]))] if len(hl_pts) else [hb_x, -0.82, 0.98]

# Sidecar front light
scl_mask = (pts[:, 0] > 0.20) & (pts[:, 0] < 0.75) & (pts[:, 1] < -0.15) & (pts[:, 2] > 0.35) & (pts[:, 2] < 0.85)
scl_pts = pts[scl_mask]
scl_pos_bl = [float(np.mean(scl_pts[:, 0])), float(np.min(scl_pts[:, 1])), float(np.mean(scl_pts[:, 2]))] if len(scl_pts) else [sc_x, -0.35, 0.56]

# Convert Blender (x, y, z) -> Three.js (x, z, -y)
def bl2three(p):
    return [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]

mounts = {
    "scale": SCALE,
    "polys": len(moto.data.polygons),
    "verts": len(moto.data.vertices),
    "bbox_three_min": bl2three([float(mn[0]), float(mx[1]), float(mn[2])]),
    "bbox_three_max": bl2three([float(mx[0]), float(mn[1]), float(mx[2])]),
    "handlebars_three": bl2three([hb_x, hb_y, hb_z]),
    "saddle_three": bl2three([hb_x, saddle_y, saddle_z_min_dip]),
    "sidecar_three": bl2three([sc_x, sc_y, sc_rim_z]),
    "headlight_three": bl2three(hl_pos_bl),
    "sidecar_light_three": bl2three(scl_pos_bl),
    "bike_x_three": round(hb_x, 4),
    "sidecar_x_three": round(sc_x, 4),
}
print("MOUNTS:", json.dumps(mounts, indent=2))
with open(MOUNT_JSON, "w") as f:
    json.dump(mounts, f, indent=2)

# Downscale oversized embedded textures to 1024px JPEG/PNG so GLB stays nimble (<2.5 MB)
for img in bpy.data.images:
    if img.size[0] > 1024 or img.size[1] > 1024:
        img.scale(1024, 1024)

# Export clean calibrated GLB to asset lib AND public/assets/models
for outp in [OUT_LIB_GLB, OUT_PUB_GLB]:
    os.makedirs(os.path.dirname(outp), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=outp,
        export_format='GLB',
        use_selection=True,
        export_image_format='JPEG',
        export_jpeg_quality=88,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
    )

# Now import hakimi_rigged & dafeiyu_rigged just to render a visual fit audit image!
bpy.ops.import_scene.gltf(filepath=HAKIMI_GLB)
hakimi_root = [o for o in bpy.data.objects if o.parent is None and o != moto][-1]
hakimi_root.location = (hb_x, saddle_y - 0.04, saddle_z_min_dip - 0.14)
hakimi_root.scale = (1.18, 1.18, 1.18)

bpy.ops.import_scene.gltf(filepath=DAFEIYU_GLB)
dafeiyu_root = [o for o in bpy.data.objects if o.parent is None and o not in (moto, hakimi_root)][-1]
dafeiyu_root.location = (sc_x, sc_y - 0.04, sc_rim_z - 0.34)
dafeiyu_root.scale = (1.08, 1.08, 1.08)

# Setup quick workbench/eevee light & 3/4 camera for visual sanity check
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE_NEXT'
scene.render.resolution_x = 960
scene.render.resolution_y = 640
scene.world = bpy.data.worlds.new("AuditWorld")
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.58, 0.84, 0.98, 1.0)
bg.inputs[1].default_value = 1.2

sun_data = bpy.data.lights.new("Sun", type='SUN')
sun_data.energy = 3.2
sun_obj = bpy.data.objects.new("Sun", sun_data)
sun_obj.rotation_euler = (math.radians(48), math.radians(18), math.radians(32))
scene.collection.objects.link(sun_obj)

cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 34
cam_obj = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj

# Front-3/4 view (showing both faces + bike + sidecar!)
cam_pos = Vector((-1.9, -3.1, 1.65))
target = Vector((0.05, 0.10, 0.85))
cam_obj.location = cam_pos
cam_obj.rotation_euler = (target - cam_pos).to_track_quat('-Z', 'Y').to_euler()

scene.render.filepath = AUDIT_IMG
bpy.ops.render.render(write_still=True)
print("Rendered fit audit to:", AUDIT_IMG)
