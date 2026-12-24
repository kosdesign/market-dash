"""Run in Blender background mode on Applebell.blend."""
from pathlib import Path
import bpy

scene = bpy.context.scene
path = Path(bpy.data.filepath)
assert bpy.app.background and path.name == 'Applebell.blend'
out = path.parents[2] / 'output/applebell'
out.mkdir(parents=True, exist_ok=True)
assert abs(scene.camera.data.lens - 56.7) < 1e-4
bpy.ops.object.select_all(action='DESELECT')
for obj in scene.objects:
    if obj.name.startswith(('Pickup ', 'Apple scale', 'Checkout ', 'Bunny till ')):
        obj.select_set(True)
assert len(bpy.context.selected_objects) == 19
bpy.ops.export_scene.gltf(
    filepath=str(out / 'Market.glb'), use_selection=True, export_animations=False,
    export_materials='NONE', export_vertex_color='ACTIVE',
    export_active_vertex_color_when_no_material=True, export_texcoords=False,
    export_extras=True
)
# The fixed camera matches the perspective used by the realtime WebGL layer.
for c in scene.collection.children:
    if c.name.startswith(('05', '06', '09', '11', '12')):
        c.hide_render = True
scene.cycles.samples = 18
scene.render.filepath = str(out / 'Hall.png')
bpy.ops.render.render(write_still=True)
