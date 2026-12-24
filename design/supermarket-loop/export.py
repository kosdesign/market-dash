"""Export visible market meshes plus three static stand-ins for the camera study."""
from pathlib import Path
import bpy

scene = bpy.context.scene
assert bpy.app.background and Path(bpy.data.filepath).name == 'Crossroads.blend'
out = Path(bpy.data.filepath).parents[2] / 'output' / 'crossroads'
out.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action='DESELECT')
for obj in scene.objects:
    if obj.type not in ('MESH', 'EMPTY') or obj.users_collection[0].name.startswith('09'):
        continue
    if obj.name.startswith(('Player marker', 'Local player halo')):
        continue
    obj.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=str(out / 'Market.glb'), use_selection=True, export_animations=False,
    export_materials='NONE', export_vertex_color='ACTIVE',
    export_active_vertex_color_when_no_material=True, export_texcoords=False
)
