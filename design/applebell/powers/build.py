"""Blender 5.3 background build. Run from the game folder. See ../README.md."""
from pathlib import Path
from math import sin, cos, pi, tau, radians as rad, sqrt
from mathutils import Vector as V, Matrix as M, Euler
import bpy, bmesh, math, sys

assert bpy.app.background
out = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'Applebell • Power-ups'
scene.render.fps = 30
scene.frame_end = 73
scene.use_preview_range = True
scene.frame_preview_start, scene.frame_preview_end = 1,72
bpy.context.preferences.filepaths.save_version = 0
collection=bpy.data.collections.new('13 • Power-ups')
scene.collection.children.link(collection)

def rgb(hexcode):
    return tuple(((int(hexcode[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1.,)

def material(name, roughness, emission):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    tree=m.node_tree
    colors=tree.nodes.new('ShaderNodeVertexColor')
    colors.layer_name='Tint'
    colors.location=(-530,120)
    bs=tree.nodes['Principled BSDF']
    tree.links.new(colors.outputs['Color'],bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value=roughness
    bs.inputs['Specular IOR Level'].default_value=.35
    if emission:
        tree.links.new(colors.outputs['Color'],bs.inputs['Emission Color'])
        bs.inputs['Emission Strength'].default_value=emission
    return m

enamel=material('Sugar glaze',.32,0)
light=material('Sugar light',.27,.52)
B=M.Identity(4)
points,faces,tints=[],[],[]
def deposit(k,vs,fs,ns=None):
    offset=len(points)
    points.extend(B@V(v) for v in vs)
    faces.extend(tuple(offset+i for i in f) for f in fs)
    tints.extend([rgb(k)]*len(vs) if isinstance(k,str) else k)

def pivot(name,parent=None,at=(0,0,0),mat=enamel,flat=False):
    # Vertices are in model coordinates, with pivot offsets in parent space.
    mesh=None
    if points:
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata([p-V(at) for p in points],[],faces)
        mesh.update()
        mesh.materials.append(mat)
        attr=mesh.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
        attr.data.foreach_set('color',[c for color in tints for c in color])
        for f in mesh.polygons:f.use_smooth=not flat and len(f.vertices)<8
        points.clear()
        faces.clear()
        tints.clear()
    ob=bpy.data.objects.new(name,mesh)
    collection.objects.link(ob)
    ob.parent=parent
    ob.location=at
    if not mesh:ob.empty_display_size=.09
    return ob

def anim(o,fn):
    rest=o.location.copy()
    for i in range(0,73,2):
        pos,angles,scale=fn(tau*i/72)
        o.location=rest+V(pos)
        o.rotation_euler=Euler(tuple(rad(v) for v in angles))
        o.scale=scale
        for key in ('location','rotation_euler','scale'):
            o.keyframe_insert(data_path=key,frame=i+1)
    act=o.animation_data.action
    act.name=o.name+' • loop'
    for f in act.layers[0].strips[0].channelbag(o.animation_data.action_slot).fcurves:
        f.modifiers.new('CYCLES')
        for pt in f.keyframe_points:pt.interpolation='LINEAR'

# Rounded primitives, packed per moving part for the WebGL version.
def turn(c=(0,0,0),rot=(0,0,0),size=1):
    global B
    prev=B;B=B@M.Translation(c)@Euler(tuple(rad(a) for a in rot)).to_matrix().to_4x4()@M.Scale(size,4)
    return prev
cache={}
def box(c,s,k,r=.04,rot=(0,0,0),segs=3):
    global B
    r=min(r,min(s)*.499);q=(*s,r,segs)
    if q not in cache:
        bm=bmesh.new();bmesh.ops.create_cube(bm,size=1)
        for v in bm.verts:v.co=V([a*b for a,b in zip(v.co,s)])
        if r>0:bmesh.ops.bevel(bm,geom=list(bm.edges),offset=r,segments=segs,affect='EDGES',profile=.5)
        bm.normal_update();bm.verts.index_update()
        def normal(p):
            return V([math.copysign(max(0,abs(a)-b/2+r),a) for a,b in zip(p,s)]).normalized()
        cache[q]=([v.co.copy() for v in bm.verts],[tuple(v.index for v in f.verts) for f in bm.faces],[normal(v.co) for v in bm.verts])
        bm.free()
    old=turn(c,rot)
    deposit(k,*cache[q]);B=old
def grid(k,N,K,fn,cap=True):
    v=[fn(2*pi*i/N,j/K) for j in range(K+1) for i in range(N)]
    f=[(j*N+i,j*N+(i+1)%N,(j+1)*N+(i+1)%N,(j+1)*N+i) for j in range(K) for i in range(N)]
    if cap:f.extend([tuple(range(N))[::-1],tuple(range(N*K,N*(K+1)))])
    deposit(k,v,f)
def ball(c,s,k,rot=(0,0,0),N=14):
    global B
    old=turn(c,rot)
    if isinstance(s,(float,int)):s=(s,s,s)
    def fn(a,t):
        u=(t-.5)*(pi-.005);return s[0]*cos(a)*cos(u),s[1]*sin(a)*cos(u),s[2]*sin(u)
    grid(k,N,max(6,N//2),fn);B=old
def lathe(c,profile,k,rot=(0,0,0),N=20):
    global B
    old=turn(c,rot)
    def fn(a,t):
        r,h=profile[round(t*(len(profile)-1))];return r*cos(a),r*sin(a),h
    grid(k,N,len(profile)-1,fn);B=old
def cyl(c,r,h,k,rot=(0,0,0),b=.012,N=20):
    b=min(b,h*.35,r*.38)
    lathe(c,[(r-b,-h/2),(r-.24*b,-h/2+.24*b),(r,-h/2+b),(r,h/2-b),(r-.24*b,h/2-.24*b),(r-b,h/2)],k,rot,N)
def pipe(pts,r,k,N=8,close=False):
    pts=[V(a) for a in pts];vs=[];fs=[];ns=[]
    axis=None;L=len(pts)
    for j,v in enumerate(pts):
        d=(pts[(j+1)%L if close else min(j+1,L-1)]-pts[j-1 if close or j else 0]).normalized()
        if axis is None:axis=d.orthogonal().normalized()
        cross=d.cross(axis).normalized();axis=cross.cross(d).normalized()
        for i in range(N):
            n=cos(i*2*pi/N)*axis+sin(i*2*pi/N)*cross
            vs.append(v+n*(r[j] if isinstance(r,list) else r));ns.append(n)
            if j or close:fs.append(tuple(row*N+a for row,a in [((j-1)%L,i),((j-1)%L,(i+1)%N),(j,(i+1)%N),(j,i)]))
    if not close:fs.extend([tuple(range(N))[::-1],tuple(range((L-1)*N,L*N))])
    deposit(k,vs,fs,ns)


O=(0,0,0)
unit=(1,1,1)
white='FFFAE9'
cream='FFE0A3'
gold='FFAC12'
lemon='FFE04B'
red='FA3C38'
pink='FF6281'
ink='40202C'
roots=[]
def ring(r,z,width,k):
    pipe([(r*cos(i*pi/24),r*sin(i*pi/24),z) for i in range(48)],width,k,8,True)

def badge(shape,c,h,k,bevel=.025,scale=1,rot=0):
    # Side-on relief with a rolled edge. Shapes use x/z coordinates.
    # Round the corners in the face plane first, then roll the front/back lip.
    outline=[]
    for j,p in enumerate(shape):
        v=V(p)*scale
        prev=V(shape[j-1])*scale-v
        nxt=V(shape[(j+1)%len(shape)])*scale-v
        width=min(bevel*1.75,.48*prev.length,.48*nxt.length)
        for i in range(6):
            t=i/5
            outline.append(v+width*(prev.normalized()*(1-t)**2+nxt.normalized()*t*t))
    layers=[(.86,0),(.965,h*.10),(1,h*.32),(1,h*.68),(.965,h*.90),(.86,h)]
    rotation=Euler((0,rad(rot),0)).to_matrix()
    vertices=[V(c)+rotation@V((x*s,y,z*s)) for s,y in layers for x,z in outline]
    n=len(outline)
    polys=[(i+j*n,(i+1)%n+j*n,(i+1)%n+(j+1)*n,i+(j+1)*n) for j in range(5) for i in range(n)]
    polys.extend([tuple(reversed(range(n))),tuple(range(5*n,6*n))])
    bm=bmesh.new()
    verts=[bm.verts.new(v) for v in vertices]
    for poly in polys:bm.faces.new([verts[i] for i in poly])
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.verts.index_update()
    deposit(k,vertices,[tuple(v.index for v in f.verts) for f in bm.faces])
    bm.free()

def star(c,r,k=lemon,n=5,h=.074):
    badge([(sin(a*pi/n)*(1 if a%2==0 else .49),cos(a*pi/n)*(1 if a%2==0 else .49)) for a in range(n*2)],c,h,k,min(.034,r*.21),r)

def eyes(parent,x,y,z,spacing=.117,r=.046,angry=False):
    for s in (-1,1):
        x1=x+s*spacing
        ball((x1,y,z),(r,.62*r,1.21*r),ink,N=16)
        ball((x1-r*.24,y-r*.568,z+r*.38),.295*r,white,N=10)
        if angry:
            ball((x1,y-.01,z+r*1.12),(1.39*r,.023,.017),ink,(0,-s*28,0))
        ball((x+s*spacing*1.49,y+.012,z-r*1.19),(r,.017,r*.55),'FF7285')
    lids=pivot(parent.name+'Eyes',parent,(x,y,z))
    anim(lids,lambda t:(O,O,(1,1,1-.963*max(0,cos(t-1.58))**72)))

def pedestal(name,base,accent,offset):
    root=pivot(name)
    roots.append(root)
    cyl(O,.533,.124,base,b=.052,N=44)
    ring(.508,.028,.036,accent)
    cyl((0,0,.089),.512,.089,white,b=.035,N=48)
    cyl((0,0,.151),.485,.088,accent,b=.043,N=48)
    for i in range(12):
        a=i*pi/6
        ball((.424*cos(a),.424*sin(a),.124),(.088,.129,.067),accent,(0,0,i*30),12)
    pivot(name+'Stand',root)
    for s in (-1,1):
        star(O,.094 if s==1 else .066,white if s==1 else lemon,4,.036)
        glint=pivot(name+'Spark'+str(s+1),root,mat=light)
        glint.location=(s*.615,-.018,1.03 if s==1 else .52)
        anim(glint,lambda t:((0,0,.072*sin(2*t+s+offset)),(0,15*sin(3*t),0),(.82+.42*cos(3*t+offset+s),)*3))
    return root

def bounce(t,n=2,amp=.12,tilt=-16,roll=6,spin=12,phase=0):
    a=t*n+phase
    h=.5-.5*cos(a)
    u=.069*cos(a+.35)
    return (0,0,amp*h),(tilt+3*sin(a),roll*sin(t+phase),spin*sin(t-phase)),(1+u,1+u,1-u)

def speed():
    root=pedestal('Speed','147E49','83DA24',.4)
    shoe=pivot('SpeedShoe',root,(0,0,.75))
    anim(shoe,lambda t:bounce(t,3,.16,-13,10,16,.6))
    # Lime running shoe, white rocker sole, segmented tread and rolled ankle.
    box((0,0,-.163),(1.19,.51,.192),white,.094,(0,-7,0),6)
    for j in range(6):
        box((-.47+j*.188,0,-.299+j*.022),(.169,.49,.096),'156745',.038,(0,-7,0))
    ball((-.184,0,.005),(.412,.261,.285),'48BE29',N=26)
    ball((.214,0,.013),(.396,.27,.244),'9EEB12',N=28)
    ball((-.037,0,.17),(.176,.224,.224),'78DB1B',(0,-34,0),20)
    ball((-.312,0,.201),(.233,.225,.088),'C1FC36',N=22)
    ball((-.311,0,.231),(.18,.165,.072),'166940',N=20)
    for i in range(3):
        x=.007+i*.106
        pipe([(x+.018*sin(j*pi/12),-.21*cos(j*pi/12),.083+.206*sin(j*pi/12)-i*.021) for j in range(13)],.028,white)
    for s in (-1,1):
        badge([(-.38,.061),(-.255,.091),(-.046,-.032),(.175,.099),(.088,-.047),(-.073,-.126)],(0,-.288 if s==-1 else .205,0),.079,'19744B',.027)
        star((-.274,-.31 if s==-1 else .239,.032),.085,lemon)
    pipe([(-.49,0,.078),(-.594,0,.27),(-.531,0,.321),(-.427,0,.221)],.04,'147744')
    pivot('SpeedUpper',shoe)
    for s in (-1,1):
        for i in range(3):
            ball((-.673+i*.022,.125*s,.125-i*.095),(.25-.042*i,.091,.067),['FFEB55','CDFF35','7EE61F'][i],(0,28-i*22,0),18)
        wing=pivot('SpeedWing'+str(1+s),shoe,(-.462,s*.11,.006))
        anim(wing,lambda t:(O,(0,12*sin(6*t),s*(17+14*cos(6*t))),unit))

def shield():
    root=pedestal('Shield','15628A','47E2D1',1.3)
    shell=pivot('ShieldCrest',root,(0,0,.867))
    anim(shell,lambda t:bounce(t,2,.13,-18,4,17,2))
    outline=[(0,.57),(.268,.445),(.516,.393),(.506,-.024),(.414,-.215),(.265,-.395),(0,-.552),(-.265,-.395),(-.414,-.215),(-.506,-.024),(-.516,.393),(-.268,.445)]
    for k,sz,y,h in [('BB6418',1,.025,.174),('FFC43A',1,-.099,.216),('077D95',.848,-.156,.113),('2CDBD1',.765,-.181,.081)]:
        badge(outline,(0,y,0),h,k,.059,sz)
    for s in (-1,1):
        ball((.426*s,-.134,.323),.065,lemon)
        for j in range(4):
            ball(((.116+.063*j)*s,-.206,-.281+.073*j),(.034,.028,.068),lemon,(0,(-62+j*19)*s,0))
    star((0,-.224,.407),.171,lemon)
    pivot('ShieldFrame',shell)
    heart=[(0,-.224),(.183,-.046),(.23,.062),(.208,.151),(.117,.202),(.048,.187),(0,.132),(-.048,.187),(-.117,.202),(-.208,.151),(-.23,.062),(-.183,-.046)]
    badge(heart,(0,-.29,.056),.128,'FF4768',.043)
    ball((-.116,-.294,.18),(.043,.014,.022),'FFB5AF',(0,-35,0))
    gem=pivot('ShieldHeart',shell,(0,-.21,.056))
    anim(gem,lambda t:(O,O,(1+.174*max(0,sin(t*4))**4,)*3))

def bomb():
    root=pedestal('Spill','AD1F56','FF576E',1.9)
    body=pivot('SpillBomb',root,(0,0,.794))
    anim(body,lambda t:bounce(t,3,.066,-14,9,9,.8))
    ball(O,.476,'6F306F',N=34)
    cyl((0,0,.425),.166,.154,'EF4880',b=.028,N=24)
    ring(.148,.485,.03,'FF8979')
    ring(.459,-.092,.051,'FE507D')
    for i in range(14):
        a=tau*i/14
        ball((.496*cos(a),.496*sin(a),-.09),(.027,.045,.05),cream,(0,0,i*360/14),12)
    star((0,-.543,-.142),.203,lemon,5,.133)
    ball((-.263,-.302,.282),(.078,.02,.046),'D682D4',(-28,-35,-21))
    pivot('SpillOrb',body)
    eyes(body,0,-.433,.117,.152,.06,True)
    pipe([(0,0,.492),(.01,0,.606),(.104,0,.698),(.239,0,.712),(.354,0,.654)],.041,'733225',10)
    wick=pivot('SpillFuse',body,(0,0,.49))
    anim(wick,lambda t:(O,(0,9*cos(t*4),10*sin(4*t)),unit))
    star(O,.169,'FF8214',7)
    star((0,-.048,0),.109,lemon,5)
    flash=pivot('SpillFlame',wick,mat=light)
    flash.location=(.354,0,.164)
    anim(flash,lambda t:(O,(0,32*sin(5*t),0),(1+.15*sin(8*t),)*3))

def storm():
    root=pedestal('Thunder','54278E','B85CEA',2.6)
    cloud=pivot('ThunderCloud',root,(0,0,1.02))
    anim(cloud,lambda t:bounce(t,2,.125,-16,7,14,1.35))
    ball((0,.034,-.1),(.573,.274,.206),'7138AF',N=28)
    for s in (-1,1):
        ball((.317*s,0,.028),(.27,.263,.25),'B059D9',N=24)
    ball((-.04,.014,.149),(.327,.293,.344),'C47BED',N=28)
    ball((-.16,-.201,.317),(.074,.025,.035),'F2B8F7',(-37,-29,-18))
    pivot('ThunderPuffs',cloud)
    for s in (-1,1):
        ball((s*.28,-.259,.042),(.04,.024,.054),ink)
        ball((s*.28-.009,-.28,.064),.012,white)
        ball((s*.363,-.254,-.03),(.047,.016,.021),pink)
        ball((s*.276,-.26,.113),(.061,.018,.016),ink,(0,-s*28,0))
    pivot('ThunderFrown',cloud)
    lightning=[(.016,.19),(.237,.19),(.062,-.066),(.206,-.066),(-.14,-.536),(-.05,-.222),(-.224,-.222)]
    badge(lightning,(0,-.339,0),.132,'FA8B12',.04)
    badge(lightning,(0,-.396,0),.104,lemon,.031,.91)
    bolt=pivot('ThunderBolt',cloud,(0,-.322,.159),light)
    anim(bolt,lambda t:((0,0,.024*sin(t*5)),(0,7*sin(3*t),0),(1,1,1+.111*cos(t*4))))

def chicken():
    root=pedestal('Chicken','E36119','FFC22D',3.1)
    hen=pivot('ChickenRun',root,(0,0,.751))
    anim(hen,lambda t:((0,0,.085*(1-cos(8*t))),(4*sin(8*t)-6,6*cos(4*t),8*sin(t)),(1+.036*cos(8*t),1,1-.058*cos(8*t))))
    ball((0,0,-.014),(.421,.38,.388),'FFCC77',N=28)
    ball((0,-.099,-.051),(.366,.326,.318),cream,N=24)
    for j in (-1,0,1):
        ball((j*.127,.326,.157),(.109,.141,.219),'FFE5A8',(-28,32*j,0),16)
    pivot('ChickenBelly',hen)
    head=pivot('ChickenHead',hen,(0,-.07,.28))
    anim(head,lambda t:((0,-.044*sin(t*8),.022*sin(t*8-.72)),(-14+6*sin(t*8-.52),5*cos(4*t),13*sin(t)),unit))
    ball(O,(.382,.346,.325),'FFF0C7',N=32)
    for i in (-1,1):
        ball((i*.047,-.33,-.158),(.055,.052,.082),'EB3425',(0,-i*18,0))
    ball((0,-.349,-.037),(.105,.094,.069),'FF9D13',N=20)
    ball((0,-.406,-.079),(.076,.043,.043),'A8351A')
    ball((0,-.377,-.105),(.087,.065,.032),'FF8115')
    pivot('ChickenFace',head)
    eyes(head,0,-.315,.025,.138,.066,True)
    for i in range(3):
        ball((0,-.127+i*.133,.336),(.081,.102,.147-i*.018),red,(-23,0,0),18)
    comb=pivot('ChickenComb',head,(0,0,.267))
    anim(comb,lambda t:(O,(13*sin(8*t-.94),9*sin(t*4),0),unit))
    for s in (-1,1):
        for j in range(3):
            ball((s*(.38+j*.022),-.088+j*.076,-.033),(.114,.118,.202-.014*j),'FFDC92',(0,-s*27,0),16)
        wing=pivot('ChickenWing'+str(1+s),hen,(s*.323,-.03,.119))
        anim(wing,lambda t:(O,(s*30*sin(4*t),-s*(27+23*cos(8*t)),0),unit))
        ball((.158*s,-.038,-.401),(.127,.16,.071),'FF921B',N=16)
        for k in (-1,0,1):
            ball((.158*s+.065*k,-.16,-.417),(.044,.08,.047),'FFAF1E')
        leg=pivot('ChickenFoot'+str(1+s),hen,(s*.158,0,-.238))
        anim(leg,lambda t:((0,.14*s*cos(t*4),.07*max(0,s*sin(4*t))),(s*38*cos(4*t),0,0),unit))

def ice():
    root=pedestal('Ice','3463CA','82E4FF',4.1)
    ice=pivot('IceCrystal',root,(0,0,.821))
    anim(ice,lambda t:bounce(t,2,.132,-12,3,22,3.2))
    def crystal(c,size,angle):
        global B
        old=turn(c,(0,angle,0),size)
        def prism(a,t):
            r,z=[(.06,-.535),(.375,.218),(.30,.319),(.012,.579)][round(t*3)]
            return r*sin(a+pi/6),r*cos(a+pi/6)*.745,z
        grid([rgb(k) for k in ('3424C7','00BCFF','6FFBFF','EEFFFF') for i in range(6)],6,3,lambda a,t:prism(-a,t))
        B=old
    crystal(O,1.065,0)
    pivot('IceGem',ice,flat=True)
    for s in (-1,1):
        crystal((.39*s,0,-.244),.54,28*s)
        side=pivot('IceShard'+str(1+s),ice,(s*.262,0,-.473),flat=True)
        anim(side,lambda t:(O,(0,8*s*cos(4*t+s),0),(1,1,1+.093*cos(2*t+s))))
    for s in (-1,1):
        for i in range(3):
            ball((s*(.078+.138*i),-.036,-.465+.018*i),(.143,.179,.094),'D6F6FF')
    pivot('IceFrost',ice)
    for i in range(6):
        a=tau*i/6
        def flake(u,v):
            return u*cos(a)+v*sin(a),-.303,.03-u*sin(a)+v*cos(a)
        for p,q in [((0,0),(0,.289)),((0,.15),(-.082,.211)),((0,.15),(.082,.211))]:
            pipe([flake(*p),flake(*q)],.029,white)
            ball(flake(*q),.029,white,N=10)
    crest=pivot('IceFlake',ice,(0,-.257,.03),light)
    anim(crest,lambda t:(O,(0,60*(1-cos(t)),0),(1+.075*sin(t*3),1,1+.075*sin(t*3))))

if __name__=='__main__':
    for make in [speed,shield,bomb,storm,chicken,ice]:make()
    scene.frame_set(1)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=str(out/'Powers.glb'),export_format='GLB',use_selection=True,
        export_animations=True,export_animation_mode='SCENE',export_frame_range=True,export_force_sampling=True,
        export_materials='NONE',export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,
        export_texcoords=False)
    for i,o in enumerate(roots):
        o.location=((i%3-1)*2.12,2.03 if i<3 else -2.03,.062)
        o.rotation_euler.z=rad(-18 if i==0 else 6 if i%2 else -5)
    # Display case for the collection. No camera or scenery in the exported GLB.
    bpy.ops.mesh.primitive_plane_add(size=100)
    floor=bpy.context.object
    floor.name='Custard'
    mat=bpy.data.materials.new('Champagne')
    mat.use_nodes=True
    bs=mat.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value=rgb('FFF0CB')
    bs.inputs['Emission Color'].default_value=rgb('FFE3BF')
    bs.inputs['Emission Strength'].default_value=.35
    floor.data.materials.append(mat)
    scene.world=bpy.data.worlds.new('Studio')
    scene.world.color=(.45,.38,.35)
    def aim(o,at):
        o.rotation_euler=(V(at)-o.location).to_track_quat('-Z','Y').to_euler()
    for x,y,z,power,size,color in [(-4,-5,7,812,5,'FFEFDA'),(3,-2,5,447,5,'E1F6FF'),(1,3,5,665,4,'FFF2CF')]:
        bpy.ops.object.light_add(type='AREA',location=(x,y,z))
        lamp=bpy.context.object
        lamp.data.energy=power
        lamp.data.shape='DISK'
        lamp.data.size=size
        lamp.data.color=rgb(color)[:3]
        aim(lamp,(0,0,0))
    bpy.ops.object.camera_add(location=(0,-10,6.37))
    cam=scene.camera=bpy.context.object
    aim(cam,(0,0,.81))
    cam.data.type='ORTHO'
    cam.data.ortho_scale=7.12
    scene.render.engine='CYCLES'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=-.39
    scene.cycles.samples=24
    scene.cycles.use_denoising=True
    scene.render.resolution_x=1800
    scene.render.resolution_y=1220
    scene.render.resolution_percentage=100
    scene.render.filepath='//Powers.png'
    scene.frame_set(9)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            sp=area.spaces.active
            sp.shading.color_type='VERTEX'
            sp.overlay.show_overlays=False
            sp.region_3d.view_perspective='CAMERA'
            sp.camera=cam
            sp.region_3d.view_camera_zoom=8
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Powers.blend'),compress=True)
    if '--draft' in sys.argv:
        scene.cycles.samples=4
        scene.render.resolution_percentage=55
    bpy.ops.render.render(write_still=True)
