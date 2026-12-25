"""Run in Blender with Moonberry-Motion.blend, including the unrendered wrap frame."""
import bpy
from math import pi
from mathutils import Vector

s=bpy.context.scene
assert (s.frame_start,s.frame_end,s.render.fps)==(1,180,30)
objs=s.objects
cast=[o for o in objs if o.type=='ARMATURE']
pickups=[o for o in objs if o.name.startswith('Pickup ')]
assert len(cast)==6 and len(pickups)==18
for prefix,n in [('Steam',15),('Firefly',46),('Pendant',60),('Sparkle',18)]:
 assert len([o for o in objs if o.name.startswith(prefix)])==n
wheel=objs['Ferris wheel']
def values(frame):
 s.frame_set(frame)
 d={}
 for o in objs:
  if o.animation_data or o.type=='ARMATURE':
   d[o.name]=tuple(e for row in o.matrix_world for e in row)
  if o.type=='LIGHT':d[o.name+' power']=(o.data.energy,)
  if o.type=='ARMATURE':
   for bone in o.pose.bones:d[o.name+bone.name]=tuple(e for row in bone.matrix for e in row)
  if o.type=='MESH' and o.data.shape_keys:
   d[o.name+' keys']=tuple(k.value for k in o.data.shape_keys.key_blocks)
 # The wheel rotates four spokes, preserving alternating gondola colors.
 d['wheel symmetry']=(wheel.rotation_euler.y,)
 return d
a=values(1)
b=values(181)
assert abs(b.pop('wheel symmetry')[0]-a.pop('wheel symmetry')[0]-4*pi/7)<.0001
diff={k:max(abs(x-y) for x,y in zip(v,b[k])) for k,v in a.items() if k!=wheel.name}
print('Wrap error',sorted(diff.items(),key=lambda p:-p[1])[:8])
assert max(diff.values())<.001
heights={o.name:[] for o in pickups}
expressions={o.name:[] for o in cast}
for frame in range(1,181,5):
 s.frame_set(frame)
 for o in pickups:heights[o.name].append(o.location.z)
 for o in cast:
  face=objs[o.name.replace('_Rig','_Face')]
  expressions[o.name].append(face.data.shape_keys.key_blocks['Laugh'].value)
assert all(max(v)-min(v)>.24 for v in heights.values())
assert all(max(v)>.7 and min(v)<.1 for v in expressions.values())
print('Verified six performances, eighteen pickups, festival effects and loop.')
