"""Blender 5.3 background builder. Run with --python build.py -- preview or final."""
import bpy as b, bmesh, math, random, sys
from math import pi,cos,sin,radians as R
from pathlib import Path
from mathutils import Vector, Matrix
out=Path(__file__).resolve().parent
random.seed(14)
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.world=b.data.worlds.new("Indigo hour")
s.world.use_nodes=True
bg=s.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(.27,.24,.62,1)
bg.inputs[1].default_value=.4
def section(name):
 global col,root
 col=b.data.collections.new(name)
 s.collection.children.link(col)
 root=None
def obj(name,data,p,parent=False):
 o=b.data.objects.new(name,data)
 col.objects.link(o)
 o.parent=root if parent is False else parent
 o.location=p
 return o
def group(name,p=(0,0,0),yaw=0,scale=1):
 o=obj(name,None,p);o.empty_display_size=.18
 o.rotation_euler.z=R(yaw);o.scale=(scale,)*3
 return o
def color(h):
 return tuple((int(h[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
mats={}
def mat(h):
 if h not in mats:
  hex,_,glow=h.partition(':')
  m=b.data.materials.new('Moonberry • '+h);m.use_nodes=True
  sh=m.node_tree.nodes.get('Principled BSDF')
  m.diffuse_color=sh.inputs['Base Color'].default_value=color(hex)
  sh.inputs['Roughness'].default_value=.36
  if hex=='ffbf00':
   sh.inputs['Base Color'].default_value=(.67,.397,.001,1)
   sh.inputs['Specular IOR Level'].default_value=.16
  if glow:
   sh.inputs['Emission Color'].default_value=color(hex)
   sh.inputs['Emission Strength'].default_value=float(glow)
  mats[h]=m
 return mats[h]
cache={}
def shape(kind,p,d,c,r=0,rot=(0,0,0),name=''):
 key=(kind,d if kind=='box' else None,c,r)
 if key not in cache:
  mesh=b.data.meshes.new(kind+' '+c);bm=bmesh.new()
  if kind=='box':
   bmesh.ops.create_cube(bm,size=1)
   bmesh.ops.scale(bm,vec=d,verts=list(bm.verts))
   if r:bmesh.ops.bevel(bm,geom=list(bm.edges),offset=min(r,min(d)*.48),segments=4,affect='EDGES',profile=.5)
  elif kind=='orb':bmesh.ops.create_uvsphere(bm,u_segments=24,v_segments=14,radius=1)
  elif kind=='disc':
   bmesh.ops.create_cone(bm,cap_ends=True,segments=48,radius1=1,radius2=r or 1,depth=1)
  for f in bm.faces:f.smooth=kind=='orb' or (kind=='disc' and len(f.verts)==4) or (kind=='box' and max(map(abs,f.normal))<.99)
  bm.to_mesh(mesh);bm.free();mesh.materials.append(mat(c));cache[key]=mesh
 o=obj(name or kind,cache[key],p)
 if kind!='box':o.scale=d
 o.rotation_euler=tuple(map(R,rot))
 return o
def box(p,d,c,r=.07,rot=(0,0,0),name=''):return shape('box',p,d,c,r,rot,name)
def ball(p,d,c,name=''):return shape('orb',p,(d,)*3 if isinstance(d,(float,int)) else d,c,name=name)
def disc(p,a,h,c,t=1,rot=(0,0,0)):return shape('disc',p,(a,a,h),c,t,rot)
def line(pts,r,c,loop=False,name='Trim'):
 cu=b.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.bevel_depth=r;cu.bevel_resolution=3;cu.use_fill_caps=True
 sp=cu.splines.new('POLY');sp.points.add(len(pts)-1)
 for a,p in zip(sp.points,pts):a.co=(*p,1)
 sp.use_cyclic_u=loop;cu.materials.append(mat(c))
 return obj(name,cu,(0,0,0))
def ring(p,a,r,c,vertical=False):
 x,y,z=p
 return line([(x+a*cos(i*pi/48),y+(0 if vertical else a*sin(i*pi/48)),z+(a*sin(i*pi/48) if vertical else 0)) for i in range(96)],r,c,True)
def solid(name,p,pts,depth,r,c):
 cu=b.data.curves.new(name,'CURVE');cu.dimensions='2D';cu.fill_mode='BOTH';cu.extrude=depth;cu.bevel_depth=r;cu.bevel_resolution=4
 sp=cu.splines.new('POLY');sp.points.add(len(pts)-1)
 for a,(x,z) in zip(sp.points,pts):a.co=(x,z,0,1)
 sp.use_cyclic_u=True;cu.materials.append(mat(c));o=obj(name,cu,p);o.rotation_euler.x=pi/2
 return o
def star(p,a,c,flat=False):
 o=solid('Sugar star',p,[(sin(i*pi/5)*a*(.83 if i%2==0 else .48),cos(i*pi/5)*a*(.83 if i%2==0 else .48)) for i in range(10)],a*.06,a*.12,c)
 if flat:o.rotation_euler.x=0
 return o
def light(p,power,c,size=1,area=False):
 data=b.data.lights.new('Softbox' if area else 'Lantern','AREA' if area else 'POINT')
 data.energy=power;data.color=color(c)[:3]
 if area:data.shape='DISK';data.size=size
 else:data.shadow_soft_size=size
 return obj(data.name,data,p)
def face(x,y,z,a):
 for i in [-1,1]:
  ball((x+i*.35*a,y,z),(.068*a,.055*a,.094*a),dark)
  ball((x+i*.52*a,y+.028*a,z-.13*a),(.108*a,.055*a,.061*a),pink)
 line([(x+.12*a*cos(i*pi/14),y-.04*a,z-.05*a-.105*a*sin(i*pi/14)) for i in range(15)],a*.033,dark)
cream='fff1c9';gold='ffb22d';glow='ffcb4b:3';mint='29c8ad';pink='ff688a';dark='471f39';wood='ae5437';navy='322164';milk='fffbec';leaf='52b849'
def flower(x,y,z,c,a=.12):
 for i in range(5):ball((x+a*cos(i*1.257),y+a*sin(i*1.257),z),a*.84,c)
 ball((x,y,z+a*.5),a*.68,'ffbc21')
def planter(x,y,w):
 box((x,y,.33),(w,1,.66),wood,.17);box((x,y,.61),(w+.1,1.09,.18),gold)
 for j in range(int(w*4)):
  u=x+random.uniform(-w*.45,w*.45);v=y+random.uniform(-.28,.28)
  ball((u,v,.78),.32,random.choice([leaf,'137e64','98ce42']))
  flower(u,v-.1,1.04,random.choice([pink,cream,'dd83ff']),.109)
def berry(p,a):
 x,y,z=p
 ball(p,(a,a,.94*a),'6944cd')
 for i in (-1,1):ball((x+i*a*.32,y,z+.88*a),(.48*a,.18*a,.21*a),leaf).rotation_euler.y=-i*.43
def moon(p,a):
 global root
 old=root;root=group('Crescent',p,0,a)
 # The concave edge is a smaller circle offset toward the upper right.
 pts=[(cos(R(94+i*262/90)),sin(R(94+i*262/90))) for i in range(91)]
 pts+=[(.69+.765*cos(R(-70-i*130/55)),.69+.765*sin(R(-70-i*130/55))) for i in range(56)]
 solid('Honey moon',(0,0,0),pts,.14,.115,'ffbf00:0.62')
 face(-.457,-.26,-.25,.89)
 root=old
section('01 • Lavender plaza')
box((0,0,-.56),(34,24,.85),navy)
for j in range(-10,14):
 for i in range(-10,11):
  box((i*1.62+.81*(j%2),j*1.08,-.097),(1.616,1.076,.19),random.choice(['8772a8','9577a8','997cb1','9379a9','997fb1']),.028,name='Paver')
section('02 • Moonberry garden')
disc((0,0,.024),3.34,.05,'8c64aa')
disc((0,0,.059),2.64,.035,'ebac88')
for a in [2.66,3.32]:ring((0,0,.065),a,.031,'ffcb68:0.4')
for i in range(18):star((3*cos(i*pi/9),3*sin(i*pi/9),.104),.24,'ffcf50:0.7',True)
disc((0,0,.26),2.42,.45,'c48793');ring((0,0,.47),2.29,.143,cream);disc((0,0,.51),2.21,.25,'359244')
for i in range(38):
 t=i*pi/19;x=1.92*cos(t);y=1.92*sin(t)
 ball((x,y,.69),.32,random.choice([leaf,'168755','94ca29']))
 if i%3:flower(x,y,.97,random.choice([cream,pink,'b79aff','ffb639']),.137)
disc((0,0,.77),1.42,.36,gold);ring((0,0,.9),1.36,.055,glow)
moon((-.03,0,2.37),1.41);berry((.62,-.12,3.07),.69)
for i in [-1,1]:
 disc((i*1.74,0,1.23),.049,1.25,wood);star((i*1.74,0,1.88),.31,glow)
light((-.55,-1.2,2.4),36,'ffaf21',1.2)
foods=['Bubble tea','Steamed bun','Glazed skewer','Cotton candy','Mango sticky rice','Star waffle']
def food(k,p,a=1,hero=False,yaw=0,role='Display'):
 global root
 old=root;root=group(role+' • '+foods[k],p,yaw,a);root['product']=k
 if k==0:
  disc((0,0,.45),.31,.85,'f693b7',1.28)
  ring((0,0,.86),.395,.041,milk);disc((0,0,.89),.43,.065,cream)
  disc((.07,0,1.11),.068,.55,'b343d9',1,(0,16,0))
  for i in range(13):
   t=2*pi*i/13;ball((.312*cos(t),.312*sin(t),.14+.12*(i%2)),.061,dark)
  if hero:face(0,-.368,.57,.56)
 elif k==1:
  ball((0,0,.37),(.52,.49,.385),milk)
  for i in range(9):
   t=i*2*pi/9
   ball((.198*cos(t),.198*sin(t),.605),(.108,.107,.232),cream).rotation_euler=(.56*sin(t),-.56*cos(t),0)
  ball((0,0,.78),(.113,.12,.075),cream)
  if hero:face(0,-.487,.416,.65)
 elif k==2:
  disc((0,0,.69),.031,1.39,cream)
  for i in range(3):
   z=.45+i*.339;ball((0,0,z),(.25,.242,.217),'df5714')
   for j in [-1,1]:
    line([(.214*cos(t),.22*sin(t),z+.078*j+.032*cos(t)) for t in [m*pi/16 for m in range(32)]],.029,'ffcd75',True)
  root.rotation_euler.y=.43 if not hero else 1.15
 elif k==3:
  disc((0,0,.3),.039,.6,cream)
  for x,z,c in [(-.24,.68,'66caff'),(.21,.64,'85ceff'),(0,.83,'c18aff'),(-.26,.97,'ff98d6'),(.24,.99,'ff79bc'),(0,1.18,'ffabe4')]:
   ball((x,0,z),(.324,.367,.31),c)
  if hero:face(0,-.366,.86,.62)
 elif k==4:
  disc((0,0,.077),.51,.152,'f8b32a',1.17)
  ring((0,0,.15),.562,.041,cream)
  ball((0,0,.161),(.53,.5,.067),'6bac34')
  ball((.18,-.055,.31),(.291,.316,.219),milk)
  for i in range(16):
   t=i*2.399;r=.225*(i/16)**.5
   ball((.18+r*cos(t),-.055+r*sin(t),.522-r*r*1.41),(.043,.028,.02),gold if i%4==1 else cream)
  for i in range(4):box((-.24,-.31+.187*i,.301),(.317,.175,.234),'ffad08',.076,(0,-20,0))
  if hero:root.rotation_euler.x=.42
 else:
  star((0,0,.56),.66,'dc7219')
  star((0,-.054,.56),.576,'ffb737')
  for j in [-1,0,1]:
   for i in [-1,0,1]:box((j*.147,-.157,.56+i*.147),(.107,.038,.105),'b95816',.016)
  berry((.37,-.16,.154),.156)
  ball((-.32,-.09,.125),(.174,.163,.124),cream)
  root.rotation_euler.x=-.31
 root=old
def stall(k,x,y,angle,w):
 global root
 section('0%d • '%(k+3)+foods[k])
 root=group('Kiosk • '+foods[k],(x,y,0),angle)
 c=['ad59e6','fb425e','ff7833','529bfa','ffbc16','9350eb'][k]
 box((0,.2,.62),(w,1.95,1.2),wood,.14)
 for i in range(9):
  box(((i-4)*w/9,-.795,.64),(w/9-.035,.09,.92),'d97e42',.035)
 box((0,0,1.19),(w+.14,2.2,.17),cream)
 box((0,.88,1.86),(w,.17,1.68),wood)
 for i in [-1,1]:
  box((i*(w*.5-.19),-.67,1.94),(.17,.18,1.75),wood)
  ball((i*(w*.5-.19),-.7,2.4),(.135,.135,.19),glow)
 for i in range(-4,5):
  u=i*(w+.38)/9;d=(w+.38)/9;t=c if i%2==0 else cream
  box((u,0,3.04),(d+.012,2.87,.22),t,.078,(21,0,0))
  box((u,-1.31,2.45),(d+.008,.21,.45),t,.102)
  ball((u,-1.31,2.268),(d*.5,.103,.146),t)
 for i in range(-2,3):
  u=i*w*.157
  box((u,-.411,1.388),(w*.147,.86,.229),'e6954a')
  food(k,(u,-.55,1.508),.51)
 box((0,.7,2.28),(w*.85,.4,.078),glow)
 light((0,-1.33,2.03),81,'ffad56',1.4)
 if k==2:
  for i in range(2):food(k,(-1.96+i*2.02,-.26,3.37),1.94,True)
 else:food(k,(0,-.18,3.36),[1.99,2.49,1,1.86,2.25,2.01][k],True,-angle*.54)
 for i in range(3):
  X=(i-1)*(1.69 if k in [1,2] else 1.45);Y=-2.39 if k in [1,2] else -3.19
  disc((X,Y,.069),.594,.126,'c47b32')
  disc((X,Y,.14),.548,.04,'ffdc87')
  ring((X,Y,.163),.527,.039,'ffbe22:5')
  food(k,(X-(.265 if k==2 else 0),Y,.305),.88,False,-angle*.66,'Pickup %02d'%(k*3+i))
  light((X,Y,.4),22,'ffac31',.48)
 root=None
for args in [(0,-13.28,2.78,77,5.65),(1,-7.38,8.37,0,6.32),(2,7.38,8.37,0,6.32),(3,13.28,2.78,-77,5.65),(4,-12.45,-4.59,64,5.32),(5,12.45,-4.59,-64,5.32)]:stall(*args)
section('09 • Festival gate')
for i in [-1,1]:
 box((i*2.65,9.3,1.91),(.58,.68,3.8),navy,.19)
 for z in [.4,3.57]:box((i*2.65,9.3,z),(.78,.84,.37),gold,.094)
 planter(i*3.54,8.85,1.33)
 light((i*2.32,8.45,2.6),138,'ff9933')
 for z in [1.42,2.44]:ball((i*2.64,8.86,z),(.234,.22,.32),'ff983e:2')
box((0,9.23,4.27),(6.97,.71,2.18),gold,.35)
box((0,9.17,4.27),(6.86,.78,2.07),navy,.36)
font=next((b.data.fonts.load(f) for f in ['/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf','/System/Library/Fonts/Supplemental/Arial Bold.ttf'] if Path(f).exists()),None)
def label(txt,p,size,c):
 data=b.data.curves.new(txt,'FONT');data.body=txt
 if font:data.font=font
 data.align_x='CENTER';data.align_y='CENTER';data.size=size
 data.extrude=.042;data.bevel_depth=.016;data.materials.append(mat(c))
 o=obj(txt,data,p);o.rotation_euler.x=R(70)
label('Moonberry',(0,8.69,4.71),1.19,'fff3bc:0.76')
label('N I G H T   M A R K E T',(0,8.68,3.85),.491,'ffbe4e:1')
moon((0,9.03,5.8),.56)
for i in [-1,1]:star((i*3.04,8.72,4.21),.184,glow)
section('10 • Lantern walk')
def garland(p,q,n,dip):
 def at(t):return (p[0]*(1-t)+q[0]*t,p[1]*(1-t)+q[1]*t,p[2]*(1-t)+q[2]*t-4*dip*t*(1-t))
 line([at(i/64) for i in range(65)],.033,dark)
 for j in range(n):
  x,y,z=at((j+.5)/n);disc((x,y,z-.105),.03,.21,wood)
  if j%2:star((x,y,z-.394),.29,glow)
  else:
   ball((x,y,z-.43),(.228,.23,.28),'ff7448:2.3')
   for h in [.173,.68]:disc((x,y,z-h),.102,.07,gold)
for i in [-1,1]:
 garland((i*3.1,9.21,5.18),(i*15.44,9.8,6.03),13,.67)
 garland((i*15.44,9.8,6.03),(i*14.9,-2,4.55),9,.83)
 garland((i*6.86,-9.1,1.57),(i*13.4,-9.1,2.11),8,.48)
 for x,y,h in [(6.86,-9.1,1.57),(15.44,9.8,6.03),(12.7,-1.28,2.49),(10.87,6.62,3.34)]:
  disc((i*x,y,h*.5),.101,h,navy);disc((i*x,y,.33),.226,.66,wood)
  ball((i*x,y,h),(.265,.265,.36),glow)
  for t in [-.34,.34]:disc((i*x,y,h+t),.222,.091,navy)
  light((i*x,y,h),52,'ffab3f',.56)
 planter(i*10.83,7.74,1.6);planter(i*12.73,-1.43,1.73)
 for x in [2.52,7.94,9.68,11.47]:planter(i*x,-9.1,1.67)
box((0,-10.34,.355),(32,.23,.72),navy)
box((0,-10.34,.764),(32,.294,.158),gold)
section('11 • Dusk skyline')
for i in range(66):
 x=random.uniform(-20,20);y=random.uniform(11,15)
 if abs(x)>2.5:ball((x,y,.82),(1.54,1.63,random.uniform(1.85,3.58)),random.choice(['184465','246067','2f3472','21767b']))
for i in range(115):
 ball((random.uniform(-23,23),18,random.uniform(-4,7)),random.uniform(.013,.046),'ffddb1:4')
box((0,21,0),(68,.4,36),'412893:0.72')
root=group('Ferris wheel',(9.89,14.9,1.52))
for a in [2.61,2.36,.56]:ring((0,0,0),a,.049,'e963c1:2',True)
for j in range(14):
 u=cos(j*pi/7);v=sin(j*pi/7)
 line([(0,0,0),(2.63*u,0,2.63*v)],.033,'ff9885:1')
 ball((2.64*u,0,2.64*v),.18,glow if j%2 else 'ff62b9:3')
for j in range(3):
 for i in [-1,1]:
  x=i*(1.44-j*.29); y=11.01+j*1.45
  box((x,y,1.03),(1.06,1.53,2.06),wood)
  box((x,y,2.07),(1.13,1.68,.29),pink)
  for k in range(3):ball((x+(k-1)*.48,y-.855,1.65),(.148,.145,.227),glow)
  light((x,y-1.02,1.14),101,'ff9832',.54)
for side in [-1,1]:
 for j in range(21):
  x=side*random.uniform(3.6,16.2);y=random.uniform(9.76,11.95)
  ball((x,y,random.uniform(1.2,2.62)),random.uniform(.61,1.29),random.choice(['234661','186769','214a55','436090']))
 for j in range(22):
  x=side*random.uniform(3.6,14.52);y=random.uniform(9.39,9.68)
  ball((x,y,random.uniform(1.62,3.03)),random.uniform(.026,.056),glow)
section('12 • Express lane')
box((8.24,.11,.02),(2.14,1.09,.032),'388ca8')
for i in range(3):
 x=7.63+i*.575
 line([(x,-.222,.062),(x+.294,.11,.062),(x,.442,.062)],.084,'35fafa:3')
light((8.24,.11,.41),42,'22efff')
def append(path,fn):
 with b.data.libraries.load(str(out.parent/path),link=False) as (src,dst):
  dst.objects=[n for n in src.objects if fn(n)]
 for o in dst.objects:col.objects.link(o)
 return dst.objects
section('13 • Checkout')
for j,o in enumerate(append('applebell/Applebell.blend',lambda n:n.startswith('Bunny till '))):
 o.location=((j-1)*4.95,-8.43,.011)
for o in append('applebell/Applebell.blend',lambda n:n.startswith(('Bunny1','Bunny2','Bunny3','Bell1','Bell2','Bell3'))):
 if not o.parent:
  off=round((o.location.x-14)/5.07)
  g=group('Cashier',(-14-off*.12,12.34,-.15))
  o.parent=g
section('14 • Shoppers')
for who,x,y,angle in [('Mochi',-3.91,-4.97,30),('Pip',-7.59,-1.88,33),('Boba',-5.37,1.43,26),('Taro',4.52,1.82,25),('Miso',4.06,-2.52,24),('Sunny',7.32,-4.62,-13)]:
 path='mochi-mint/animated/Mochi-Animated.blend' if who=='Mochi' else 'friends/'+who+'.blend'
 items=append(path,lambda n:n.startswith(who+'_') or n.endswith(('_Prop','_Cart')))
 rig=next(o for o in items if o.type=='ARMATURE')
 rig.location=(x,y,.012);rig.rotation_euler.z=R(angle)
 rig.scale=(1.15,)*3
 for j in range(3):ball((x-math.copysign(.58+j*.254,angle),y+.31+j*.132,.172+j*.067),.127-.024*j,milk)
s.frame_set(99)
s.frame_end=151;s.render.fps=30
s.frame_start=92
for o in col.objects:
 if o.type=='ARMATURE':o.hide_render=False

section('15 • Lighting')
for pos,target,pwr,tint,a in [((-7,-8,14),(0,0,0),2210,'ffdfc5',10),((8,-3,12),(0,0,0),1410,'eadbff',9),((0,9,11),(0,0,0),2060,'ffacc4',8),((0,-13,6),(0,0,1),910,'ffeac7',8)]:
 l=light(pos,pwr,tint,a,True);l.rotation_euler=(Vector(target)-l.location).to_track_quat('-Z','Y').to_euler()
def camera(name,p,t,lens):
 cam=obj(name,b.data.cameras.new(name),p)
 cam.data.lens=lens;cam.rotation_euler=(Vector(t)-cam.location).to_track_quat('-Z','Y').to_euler()
 return cam
s.camera=camera('Moonberry • Gameplay',(0,-36,24.7),(0,0,1.26),50.3)
s.render.engine='CYCLES';s.cycles.samples=5;s.cycles.max_bounces=3
s.cycles.use_denoising=True;s.render.resolution_x=960;s.render.resolution_y=540
s.render.resolution_percentage=100;s.render.image_settings.file_format='PNG'
s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Very High Contrast'
tree=b.data.node_groups.new('Lantern haze','CompositorNodeTree')
s.compositing_node_group=tree
tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
src=tree.nodes.new('CompositorNodeRLayers')
blur=tree.nodes.new('CompositorNodeGlare');blur.inputs['Type'].default_value='Fog Glow'
blur.inputs['Threshold'].default_value=1.6
blur.inputs['Strength'].default_value=.36
blur.inputs['Size'].default_value=.34
dest=tree.nodes.new('NodeGroupOutput')
tree.links.new(src.outputs[0],blur.inputs[0]);tree.links.new(blur.outputs[0],dest.inputs[0])
s.render.filepath=str(out/'Preview.png')
# Outline the lettering so the saved scene can be opened without system fonts.
def outline():
 b.context.view_layer.update()
 for ob in list(s.objects):
  if ob.type=='FONT':
   mesh=b.data.meshes.new_from_object(ob.evaluated_get(b.context.evaluated_depsgraph_get()))
   sign=obj(ob.name+' • lettering',mesh,ob.location,ob.parent)
   sign.rotation_euler=ob.rotation_euler
   b.data.objects.remove(ob,do_unlink=True)
 for cu in list(b.data.curves):
  if cu.users==0 and isinstance(cu,b.types.TextCurve):b.data.curves.remove(cu)
outline()
if 'goods' in sys.argv:
 for layer in list(s.collection.children):s.collection.children.unlink(layer)
 section('01 • Products')
 for k in range(6):
  x=(k%3-1)*3.12; y=0 if k>=3 else 3.87;z=0 if k>=3 else 1.08
  root=group(foods[k],(x,y,z))
  disc((0,0,.112),1.21,.23,navy)
  disc((0,0,.245),1.18,.043,'825cb2')
  ring((0,0,.25),1.135,.023,'ffbc47:2')
  food(k,(-.39 if k==2 else 0,0,.32),[1.33,1.64,1.48,1.39,1.62,1.59][k],False,12 if k not in [2,5] else -9,'Product')
  box((0,-1.17,.165),(2.48,.095,.386),navy,.045,( -20,0,0))
  label(foods[k],(0,-1.25,.193),.246,cream)
  root=None
 section('02 • Studio')
 box((0,0,-.186),(55,45,.37),'463074')
 for p,target,pwr,tint in [((-4,-3,7),(0,1,0),640,'ffefde'),((4,1,6),(0,2,0),345,'ffe2ff'),((0,7,5),(0,1,0),610,'ffb4c6')]:
  l=light(p,pwr,tint,5,True);l.rotation_euler=(Vector(target)-l.location).to_track_quat('-Z','Y').to_euler()
 s.camera=camera('Merchandise',(0,-15,10.9),(0,1.95,1.29),52)
 s.camera.data.type='ORTHO';s.camera.data.ortho_scale=9.57
 s.render.resolution_x=1440;s.render.resolution_y=900;s.cycles.samples=14
 s.render.filepath='//Goods.png'
 outline()
if 'final' in sys.argv:
 s.render.resolution_x=1920;s.render.resolution_y=1080;s.cycles.samples=18
 s.render.filepath='//Moonberry.png'
if 'goods' in sys.argv or 'final' in sys.argv:
 for area in b.context.screen.areas:
  if area.type=='VIEW_3D':
   v=area.spaces.active;v.overlay.show_overlays=False;v.region_3d.view_perspective='CAMERA';v.shading.color_type='MATERIAL'
 b.context.preferences.filepaths.save_version=0
 b.data.orphans_purge(do_recursive=True)
 b.ops.wm.save_as_mainfile(filepath=str(out/('Goods.blend' if 'goods' in sys.argv else 'Moonberry.blend')),compress=True)
b.ops.render.render(write_still=True)
