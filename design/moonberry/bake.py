"""Export visible action pieces in game coordinates and render the fixed-camera plate."""
import bpy as b
from mathutils import Matrix, Vector
from pathlib import Path
import json,sys
s=b.context.scene
assert b.app.background and Path(b.data.filepath).name=='Moonberry-Motion.blend'
out=Path(b.data.filepath).parents[2]/'output/moonberry'
out.mkdir(exist_ok=True,parents=True)
s.frame_set(1)
O=b.data.objects
deps=b.context.evaluated_depsgraph_get()
parts=[]
offset=Vector((14,-10.73,.25))
layout=[]
def piece(name,group,pivot):
    # Batch each rigid piece into one vertex-coloured draw call.
    verts=[];faces=[];colors=[];smooth=[]
    for node in group:
        if node.type not in ('MESH','CURVE'):continue
        node.hide_render=True
        ob=node.evaluated_get(deps)
        geo=ob.to_mesh()
        n=len(verts)
        verts.extend(ob.matrix_world@v.co-pivot for v in geo.vertices)
        if geo.color_attributes.active_color:
            attr=geo.color_attributes.active_color
            if attr.domain=='POINT':
                colors.extend(c.color[:] for c in attr.data)
            else:
                table=[(1,1,1,1)]*len(geo.vertices)
                for l in geo.loops:table[l.vertex_index]=attr.data[l.index].color[:]
                colors.extend(table)
        else:
            colors.extend([node.active_material.diffuse_color[:]]*len(geo.vertices))
        faces.extend([i+n for i in f.vertices] for f in geo.polygons)
        smooth.extend(f.use_smooth for f in geo.polygons)
        ob.to_mesh_clear()
    mesh=b.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.polygons.foreach_set('use_smooth',smooth)
    attr=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
    attr.data.foreach_set('color',[v for c in colors for v in c])
    mesh.color_attributes.active_color=attr
    o=O.new(name,mesh)
    s.collection.objects.link(o)
    o.location=pivot+offset
    o.hide_render=True
    parts.append(o)
    return o
def world(o):return o.matrix_world.translation.copy()
for o in list(s.objects):
    if o.name.startswith('Pickup '):
        i=int(o.name[7:9])
        center=world(o)
        # Skewer handles sit off-centre on the discs.
        if o['product']==2:center.x+=.265
        center.z=0
        layout.append([i,round(center.x+14,4),round(10.73-center.y,4),o['product']])
        for child in o.children:child.hide_render=True
        if i%3==1:
            food=[c for c in o.children if not c.name.startswith(('Sparkle','Steam'))]
            piece('Snack'+str(o['product']),food,center+Vector((0,0,.77)))
    if o.name.startswith(('Firefly','Steam','Sparkle')):o.hide_render=True
    if o.name.startswith('Pendant'):
        isStar=any(c.type=='CURVE' for c in o.children)
        piece(('LanternStar' if isStar else 'LanternPeach')+str(len(parts)),o.children,world(o))
    if o.name.startswith('Display •') and o.location.z>3:
        piece('Sign'+str(len(parts)),o.children,world(o))
    if o.name.startswith('Bunny') and o.type=='EMPTY':
        piece('Clerk'+o.name[-1],o.children_recursive,world(o))
moon=O['Crescent']
eyes=[o for o in moon.children if o.type=='MESH' and o.active_material.name.endswith('471f39')]
for i,o in enumerate(eyes):piece('Eye'+str(i),[o],world(o))
piece('Moon',[o for o in moon.children if o not in eyes],world(moon))
for name,target in [('Berry','Blueberry • hop'),('Wheel','Ferris wheel')]:
    o=O[target]
    # Some distant backdrop pieces share the wheel parent in the art file.
    members=[c for c in o.children if name!='Wheel' or c.location.length<3]
    piece(name,members,world(o))
for o in b.data.collections['14 • Shoppers'].objects:o.hide_render=True
assert len(layout)==18
Path(b.data.filepath).with_name('stock.json').write_text(json.dumps([v[1:] for v in sorted(layout)],indent=2)+'\n')
b.ops.object.select_all(action='DESELECT')
for o in parts:o.select_set(True)
b.ops.export_scene.gltf(filepath=str(out/'Festival.glb'),use_selection=True,export_animations=False,export_materials='NONE',export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,export_texcoords=False)
if '--mesh' not in sys.argv:
    s.cycles.samples=18
    s.render.filepath=str(out/'Plaza.png')
    b.ops.render.render(write_still=True)
