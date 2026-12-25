"""Build an editable six-second loop from Moonberry.blend in Blender 5.3."""
import bpy as b
from math import sin, cos, pi, tau, exp, radians
from mathutils import Vector
from pathlib import Path
import random,sys
s=b.context.scene
folder=Path(b.data.filepath).parent
assert b.app.background and Path(b.data.filepath).name=='Moonberry.blend'
s.frame_start=1
N=180
s.frame_end=N
s.render.fps=30
s.frame_set(1)
O=b.data.objects
C=b.data.collections
fx=C.new('16 • Moonlight & steam')
s.collection.children.link(fx)
rng=random.Random(713)
def link(name,data,p,parent=None):
 o=O.new(name,data)
 fx.objects.link(o)
 o.parent=parent;o.location=p
 o.empty_display_size=.12
 return o
def hinge(name,p,children):
 parent=link(name,None,p)
 for o in children:
  assert not o.parent
  o.parent=parent;o.location-=Vector(p)
 return parent
def keys(o,prop,func,step=5):
 for f in range(0,N+1,step):
  setattr(o,prop,func(f*tau/N))
  o.keyframe_insert(data_path=prop,frame=f+1)
def pose(o,offset=None,angles=None,stretch=None,step=5):
 for attr,fn in [('location',offset),('rotation_euler',angles),('scale',stretch)]:
  if not fn:continue
  start=Vector(getattr(o,attr))
  keys(o,attr,lambda t:start*Vector(fn(t)) if attr=='scale' else start+Vector(fn(t)),step)
def pulse(t,phase,n=2):
 return (.5-.5*cos(t*n+phase))**2
def blink(o,phase):
 def eyelid(t):
  u=t/tau
  w=max(exp(-((min(abs(u-q),1-abs(u-q)))/.013)**2) for q in (phase,phase+.46,phase+.517))
  return (1+.12*w,1,1-.92*w)
 pose(o,stretch=eyelid,step=1)
# A travelling cheer, using the original paired face and armature actions.
for j,who in enumerate(['Mochi','Pip','Boba','Taro','Miso','Sunny']):
 for owner in [O[who+'_Rig'],O[who+'_Face'].data.shape_keys]:
  tracks=owner.animation_data.nla_tracks
  for tr in tracks:tr.mute=True
  row=tracks.new();row.name='Night parade'
  for k in range(4):
   name=['Idle','Celebrate'][k%2]
   source=tracks[name].strips[0]
   strip=row.strips.new(name,1-(95-j*30)%180+90*k,source.action)
   strip.action_slot=source.action_slot
   strip.extrapolation='NOTHING'
# Remove static speed puffs in the parked preview.
for o in C['14 • Shoppers'].objects:
 if not o.parent and o.type=='MESH':o.hide_render=True;o.hide_set(True)
# Preserve the original 240-frame cashier performances at the new loop length.
for o in C['13 • Checkout'].objects:
 if not o.animation_data:continue
 act=o.animation_data.action
 if not act:continue
 for layer in act.layers:
  for strip in layer.strips:
   for bag in strip.channelbags:
    for curve in bag.fcurves:
     for pt in curve.keyframe_points:
      pt.co.x=1+(pt.co.x-1)*N/240
     curve.update()
garden=C['02 • Moonberry garden']
moon=O['Crescent']
pose(moon,lambda t:(0,0,.115*pulse(t,0,3)),lambda t:(.045*cos(3*t),.11*sin(2*t),.09*sin(t)))
for m in [moon,O['Crescent.001']]:
 for o in m.children:
  if o.type=='MESH' and o.active_material.name.endswith('471f39'):blink(o,.16 if m==moon else .38)
fruit=[o for o in garden.objects if o.type=='MESH' and o.location.z>2.8]
assert len(fruit)==3
berry=hinge('Blueberry • hop',(.62,-.12,3.07),fruit)
def hop(t):return pulse(t,-.43,3)
pose(berry,lambda t:(.09*sin(2*t),0,.63*hop(t)),lambda t:(.08*cos(3*t),.26*sin(3*t-.4),0),
     lambda t:(1.1-.15*hop(t),1, .87+.24*hop(t)),3)
for j,o in enumerate([o for o in fruit if o.location.z>.4]):
 pose(o,angles=lambda t:(0,.26*sin(6*t+j*pi),0))
for j,o in enumerate([o for o in garden.objects if o.name.startswith('Sugar star')]):
 pose(o,stretch=lambda t:(1+.29*pulse(t,-j*tau/18),)*3)
for o in [x for x in O if x.name.startswith('Pickup ') or (x.name.startswith('Display •') and x.location.z>3)]:
 phase=.48*o.location.x+o['product']*.91
 hero=o.name.startswith('Display')
 height=.135 if hero else .29
 pose(o,lambda t:(0,0,height*pulse(t,phase,3)),lambda t:(.058*sin(3*t+phase),.11*sin(3*t+phase),.135*sin(2*t+phase)),
      lambda t:(1+.046*cos(3*t+phase),1,1-.066*cos(3*t+phase)))
 if hero:
  for eye in o.children:
   if eye.type=='MESH' and eye.active_material.name.endswith('471f39') and eye.location.z>.4:blink(eye,.06+.035*o['product'])
# Individual pendulums anchored at their cord, including the cap and fastener.
walk=C['10 • Lantern walk']
lamps=[o for o in walk.objects if o.name.startswith('disc') and abs(o.scale.x-.03)<.001]
assert len(lamps)==60
for stem in lamps:
 x,y,z=stem.location
 cluster=[o for o in walk.objects if abs(o.location.x-x)<.001 and abs(o.location.y-y)<.001 and abs(o.location.z-z)<.63]
 pivot=hinge('Pendant',(x,y,z+.105),cluster)
 phase=.45*x-.31*y
 pose(pivot,angles=lambda t:(.13*cos(2*t+phase),.27*sin(3*t+phase)+.082*sin(t+phase),.11*cos(t+phase)))
# Four spokes per loop. The wheel has fourteen spokes and alternating lights.
wheel=O['Ferris wheel']
keys(wheel,'rotation_euler',lambda t:(0,t*4/14,0),1)
for o in s.objects:
 if o.type!='LIGHT' or o.data.type!='POINT':continue
 x,y,z=o.location
 base=o.data.energy
 keys(o.data,'energy',lambda t:base*(1+.21*sin(2*t+.66*x+y)+.075*cos(5*t+y)),10)
def shimmer(o,phase):
 o.data=o.data.copy()
 m=o.active_material.copy();o.active_material=m
 node=m.node_tree.nodes.get('Principled BSDF').inputs['Emission Strength']
 keys(node,'default_value',lambda t:.55+5.4*pulse(t,phase,6),3)
for j,o in enumerate(o for o in C['12 • Express lane'].objects if o.type=='CURVE'):
 shimmer(o,-j*tau/3)
# Translucent rolling puffs above each hot bun.
def luminous(name,c,power,opacity=1):
 m=b.data.materials.new(name);m.use_nodes=True
 tree=m.node_tree;nodes=tree.nodes;nodes.clear()
 emit=nodes.new('ShaderNodeEmission');emit.inputs[0].default_value=(*c,1);emit.inputs[1].default_value=power
 result=emit.outputs[0]
 if opacity<1:
  mix=nodes.new('ShaderNodeMixShader')
  mix.inputs[0].default_value=opacity
  tree.links.new(nodes.new('ShaderNodeBsdfTransparent').outputs[0],mix.inputs[1])
  tree.links.new(result,mix.inputs[2]);result=mix.outputs[0]
 tree.links.new(result,nodes.new('ShaderNodeOutputMaterial').inputs[0])
 return m
def effect(name,p,mesh,material,parent=None):
 o=link(name,mesh,p,parent)
 o.material_slots[0].link='OBJECT';o.active_material=material
 o.visible_shadow=False;o.visible_diffuse=False;o.visible_glossy=False
 return o
vapor=luminous('Rice steam',(1,.94,.84),2.1,.32)
glint=luminous('Sugar light',(1,.75,.24),4)
star=next(o for o in garden.objects if o.name.startswith('Sugar star'))
for bun in [o for o in O if o.name.startswith('Pickup ') and o['product']==1]:
 for i in range(5):
  o=effect('Steam',(0,0,0),fruit[0].data,vapor,bun)
  phase=i/5+bun.location.x*.071
  def age(t):return (t*3/tau+phase)%1
  def vapor_size(t):
   r=.125*sin(pi*age(t))**.68
   return (r,r,1.4*r)
  keys(o,'location',lambda t:(.117*sin(8*age(t)),0,.78+.95*age(t)),1)
  keys(o,'scale',vapor_size,1)
# Fireflies trace tiny orbits around the garden and both side streets.
for j in range(46):
 t0=rng.random()*tau
 if j<14:x,y,z=2.15*cos(t0),2.15*sin(t0),rng.uniform(1.2,2.42)
 else:x,y,z=rng.choice([-1,1])*rng.uniform(10,13),rng.uniform(-6.2,7),rng.uniform(1.6,3.45)
 o=effect('Firefly',(x,y,z),fruit[0].data,glint)
 pose(o,lambda t:(.33*cos(2*t+t0),.23*sin(2*t+t0),.35*sin(3*t+t0)),stretch=lambda t:(.012+.045*pulse(t,5*t0,3),)*3)
for j in range(18):
 pickup=next(o for o in O if o.name.startswith('Pickup %02d'%j))
 o=effect('Sparkle',(0,0,0),star.data,glint,pickup)
 o.rotation_euler.x=radians(56)
 keys(o,'location',lambda t:(.58*cos(3*t+j),.53*sin(3*t+j),.8+.27*sin(3*t+j)),3)
 keys(o,'scale',lambda t:(.58*pulse(t,j*1.43,3)**3+.001,)*3,3)
s.frame_set(1)
s.render.use_persistent_data=True
s.render.filepath='//frames/Moonberry-'
s.cycles.samples=12
s.cycles.use_animated_seed=False
s.cycles.max_bounces=2
b.context.preferences.filepaths.save_version=0
b.ops.wm.save_as_mainfile(filepath=str(folder/'Moonberry-Motion.blend'),compress=True)
