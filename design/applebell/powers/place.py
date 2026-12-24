"""Refresh the animated display in a background copy of Applebell.blend."""
import bpy
from pathlib import Path

scene=bpy.context.scene
assert bpy.app.background and scene.name=='Applebell Market'
out=Path(__file__).resolve().parent
name='13 • Power-ups'
if name in scene.collection.children:
    previous=scene.collection.children[name]
    for o in list(previous.objects):
        bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.collections.remove(previous)
with bpy.data.libraries.load(str(out/'Powers.blend'),link=False) as (src,dst):
    dst.collections=[name]
collection=dst.collections[0]
scene.collection.children.link(collection)
spots={'Speed':(7.31,13.1),'Shield':(18.68,11.09),'Thunder':(14,5.1),
       'Chicken':(6.22,7.62),'Spill':(22.18,7.3),'Ice':(14,15.65)}
for o in collection.objects:
    if o.parent:continue
    x,z=spots[o.name]
    o.location=(x,-z,.333)
    o.scale=(1.08,)*3
assert len([o for o in collection.objects if o.parent is None])==len(spots)
scene.frame_set(105)
bpy.context.view_layer.update()
bpy.context.preferences.filepaths.save_version=0
scene.render.filepath='//Applebell.png'
bpy.ops.wm.save_as_mainfile(filepath=str(out.parent/'Applebell.blend'),relative_remap=False,compress=True)
scene.cycles.samples=16
scene.render.filepath=str(out/'InMarket.png')
bpy.ops.render.render(write_still=True)
