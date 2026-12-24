"""Build the standalone Applebell impact library with Blender 5.3 in background mode."""
import bpy, sys
from math import pi, sin, cos, tau
from pathlib import Path
from mathutils import Vector as V
out=Path(__file__).resolve().parent
sys.dont_write_bytecode=True
sys.path.insert(0,str(out.parent/'powers'))
from build import (scene,collection,anim,pivot,ball,box,pipe,badge,star,grid,ring,
                   O,unit,light,rgb,white,lemon,ink,cream)
scene.name='Applebell • Special effects'
collection.name='14 • Impact'
blue='51D8FF'
frost='F2FFFF'
blush='FF6086'

def drift(o,a=1):
    anim(o,lambda t:((0,0,.066*sin(3*t)),(0,5*sin(t*2),9*cos(2*t)),(1+.043*sin(a*t),)*3))

cloud=pivot('Nimbus')
ball((0,.03,-.053),(.99,.489,.33),'643699',N=28)
for x,z,r,k in [(-.691,.058,.402,'9656CE'),(.684,.06,.419,'904DD5'),(.25,.244,.497,'A555E0'),(-.234,.31,.551,'B466ED')]:
    ball((x,0,z),(r,r*.89,r),k,N=22)
ball((-.384,-.357,.62),(.128,.04,.07),'E7A6FF',(-30,-22,-16))
for s in [-1,1]:
    ball((s*.395,-.455,.076),(.091,.053,.121),ink)
    ball((s*.395-.021,-.501,.112),.026,white)
    ball((s*.386,-.475,.225),(.168,.041,.045),ink,(0,-s*29,0))
    ball((s*.575,-.426,-.029),(.105,.05,.048),blush)
    star((s*.899,-.284,.353),.135,lemon,4)
pipe([(-.113,-.486,-.072),(0,-.501,-.023),(.113,-.486,-.072)],.029,ink)
drift(pivot('NimbusFace',cloud),4)

bolt=pivot('Fork')
path=[(-.199,1.52),(.316,1.52),(-.159,.428),(.46,.574),(-.268,-1.52),(.002,-.004),(-.545,-.135)]
for y,k,size in [(0,'FF841A',1.16),(-.09,'FFE52C',1.05),(-.174,'FFFFF4',.84)]:
    badge(path,(0,y,0),.085,k,.014,size)
for s in (-1,1):
    pipe([(0,0,.9*s),(.52*s,0,.74*s),(.69*s,.05,.93*s),(1.14*s,.06,.28*s)],
         [.075,.079,.058,.01],'FFF35D')
    star((.761*s,0,.26*s),.17,white,4)
anim(pivot('ForkGlow',bolt,mat=light),lambda t:(O,(0,4*sin(7*t),0),(1+.14*cos(8*t),1,1)))

# Soft corners catch light in the game shader. Branching fissures sit just
# above the candy shell so they can appear in stages before the break.
shell=pivot('CandyIce')
box(O,(2,2,2),'6CE1FF',.268,segs=7)
pivot('IceWindow',shell,flat=True)
for i in range(4):
    a=i*pi/2
    def side(x,z,d=1.012):
        return (x*cos(a)+d*sin(a),x*sin(a)-d*cos(a),z)
    for s in (-1,1):
        pipe([side(s*.758,z,.998) for z in (-.674,0,.671)],.018,'8AEEFF')
        pipe([side(x,.769,.998) for x in (-.691,0,.691)],.023,frost)
        ball(side(s*.53,-.77,.986),(.214,.087,.096),frost,(0,0,i*90))
        for j in range(3):
            ball(side(s*(.44+.118*j),.749,1),(.095,.051,.08+.071*(j%2)),frost)
    pipe([side(-.68,.314),side(-.46,.618)],[.027,.018],white)
    pipe([side(-.676,.163),side(-.589,.288)],.019,white)
    pipe([side(x,-.789,.995) for x in (-.71,0,.71)],.033,'19C5FD')
    for j in range(6):
        b=j*pi/3
        def fl(u,v):
            return side(.443+u*sin(b)+v*cos(b),-.468+u*cos(b)-v*sin(b),1.023)
        for u,v in [(.19,0),(.14,-.053),(.14,.053)]:
            pipe([fl(0 if not v else .079,0),fl(u,v)],.014,frost,6)
pivot('IceTrim',shell,mat=light)
for j,line in enumerate([
    [(-.32,.79),(-.14,.51),(-.25,.411),(.026,.11)],
    [(.73,-.29),(.427,-.242),(.344,-.071),(.026,.11)],
    [(.026,.11),(-.113,-.1),(.016,-.251),(-.303,-.76)]
]):
    for i in range(4):
        a=i*pi/2
        pipe([side(x,z,1.026) for x,z in line],[.016,.019,.014,.006],white,6)
        x,z=line[1]
        pipe([side(x,z,1.023),side(x-.24,z+.053,1.023)],[.014,.002],white,6)
    o=pivot('Fissure'+str(j),shell,mat=light)
    # The engine uses the same three meshes on its own status clock.
    for f,v in [(1,.0001),(42+j*6,.0001),(43+j*6,1),(70,1),(73,.0001)]:
        o.scale=(v,)*3
        o.keyframe_insert(data_path='scale',frame=f)
for i in range(5):
    pipe([(-.64+i*.242,-.81,1.001),(-.713+i*.242,-.68,1.001)],.016,white,6)
pivot('IceGleam',shell,mat=light)
for i in range(4):
    a=i*pi/2
    pipe([side(.68,.795,.999),side(.68,.645,.999)],[.069,.009],white)
pivot('IceDrips',shell,mat=light)

def crystal(a,t):
    r,z=[(.066,-.5),(.306,.059),(.259,.279),(.014,.622)][round(t*3)]
    return (r*cos(a),r*sin(a),z)
grid([rgb(k) for k in ['146BF0','21B6FF','71E8FF',frost] for i in range(6)],6,3,crystal)
pivot('Icicle',flat=True)
for i in range(6):
    a=i*pi/3
    def pt(x,z):return (x*cos(a)+z*sin(a),0,z*cos(a)-x*sin(a))
    for x1,z1,x2,z2 in [(0,0,0,.5),(0,.26,-.142,.401),(0,.26,.142,.401)]:
        pipe([pt(x1,z1),pt(x2,z2)],.032,frost)
        ball(pt(x2,z2),.034,white,N=8)
pivot('Snowlace',mat=light)

heart=pivot('Charm')
curve=[(.063*sin(tau*i/52)**3*16,.063*(13*cos(tau*i/52)-5*cos(tau*i/26)-2*cos(3*tau*i/52)-cos(tau*i/13))+ .097) for i in range(52)]
for i,(k,f) in enumerate([('09BAC8',1.12),('FFFBC3',.992),('FFB617',.93),('FF3F7A',.765)]):
    badge(curve,(0,-i*.087,0),.108,k,.035,f)
ball((-.353,-.291,.311),(.135,.04,.074),'FFCED8',(0,-28,0))
star((.347,-.339,.251),.179,white,4)
anim(pivot('CharmBeat',heart),lambda t:(O,(0,4*sin(3*t),0),(1+.1*cos(4*t),)*3))
shell2=pivot('Aegis')
ball(O,1,'53FFE2',N=48)
pivot('Dome',shell2)
for i in range(6):
    a=tau*i/6
    star((.929*cos(a),-.29,.929*sin(a)),.104,lemon if i%2 else frost,4)
anim(pivot('HaloStars',shell2,mat=light),lambda t:(O,(0,60*sin(t),0),unit))

for i in range(7):
    a=i*tau/7
    ball((.35*cos(a),.12*sin(a*3),.318*sin(a)),(.33,.355,.321+.04*cos(a)),'FFF6DC',N=14)
ball((0,-.08,0),.42,white)
pivot('Puff')
for i in range(5):
    z=-.25+i*.136
    for s in (-1,1):
        ball((s*(.079-.008*i),0,z),(.081,.048,.186),'FFF0BC' if s==1 else 'FFFDEE',(0,s*32,0),12)
pipe([(0,-.044,-.551),(0,-.054,.384)],[.025,.006],'FFA535')
pivot('Plume')
bang=pivot('Pop')
for j,k in enumerate(['FF4A2D','FFAE14','FFF57C']):
    badge([(cos(i*pi/11)*(1 if i%2 else .516),sin(i*pi/11)*(1 if i%2 else .516)) for i in range(22)],(0,-j*.061,0),.078,k,.014,1-j*.163)
anim(pivot('PopRays',bang,mat=light),lambda t:(O,(0,6*cos(2*t),0),(1+.091*cos(6*t),)*3))
for y,r,k in [(0,.195,white),(-.068,.133,'FF4022')]:
    box((0,y,.15),(2*r,.12,.689),k,r=.058)
    ball((0,y*1.5,-.414),r,k)
pivot('Alert',mat=light)

scene.frame_set(1)
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(out/'Impact.glb'),export_format='GLB',use_selection=True,
    export_animations=True,export_animation_mode='SCENE',export_frame_range=True,export_force_sampling=True,
    export_materials='NONE',export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,export_texcoords=False)
# Arrange a lit turntable after export, keeping GLB pivots at the origin.
spots={'Nimbus':(-1.65,1,2.32),'Fork':(-1.48,.85,1.13),'CandyIce':(-4.53,.62,1.27),
    'Snowlace':(-4.45,-.54,1.34),'Icicle':(-3.3,-.11,.63),'Charm':(1.22,-.41,1.49),
    'Aegis':(1.22,.62,1.4),'Pop':(4,.85,1.66),'Plume':(5.22,.42,1.48),
    'Puff':(4.07,.38,.58),'Alert':(4.03,.53,1.71)}
for o in collection.objects:
    if o.parent:continue
    o.location=spots[o.name]
    o.scale=({'Aegis':1.19,'Charm':.74,'CandyIce':1.12,'Fork':.67,'Pop':1.19}.get(o.name,1),)*3
for n in ['IceWindow','Dome']:
    o=bpy.data.objects[n]
    m=o.data.materials[0].copy()
    m.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.48
    o.data.materials[0]=m
bpy.ops.mesh.primitive_plane_add(size=100)
floor=bpy.context.object
m=bpy.data.materials.new('Lavender')
m.use_nodes=True
m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=rgb('594070')
floor.data.materials.append(m)
scene.world=bpy.data.worlds.new('Studio')
scene.world.color=(.48,.44,.6)
for x,y,z in [(-4,-4,8),(4,2,7)]:
    bpy.ops.object.light_add(type='AREA',location=(x,y,z))
    lamp=bpy.context.object
    lamp.data.energy=1400
    lamp.data.size=5
    lamp.rotation_euler=(-lamp.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(0,-16,6.4))
cam=scene.camera=bpy.context.object
cam.rotation_euler=(V((0,.32,1.46))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO'
cam.data.ortho_scale=12.7
scene.render.engine='CYCLES'
scene.cycles.samples=14
scene.cycles.use_denoising=True
scene.render.resolution_x,scene.render.resolution_y=1640,610
scene.render.resolution_percentage=100
scene.view_settings.look='AgX - Medium High Contrast'
scene.frame_set(58)
scene.render.filepath='//Impact.png'
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.shading.color_type='VERTEX'
        space.overlay.show_overlays=False
        space.region_3d.view_perspective='CAMERA'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Impact.blend'),compress=True)
bpy.ops.render.render(write_still=True)
