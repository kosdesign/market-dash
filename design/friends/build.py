"""Build the animated game model from a copy of mochi-mint.blend in background mode."""
import bpy, bmesh, math, sys
from pathlib import Path
from math import pi, sin, cos, exp, sqrt, radians as rad
from mathutils import Vector as V, Euler, Matrix as M
assert bpy.app.background and Path(bpy.data.filepath).name=='mochi-mint.blend'

who=sys.argv[-1]
cartName,hat,back={'Pip':('Tangerine','Tuft','Tail'),'Boba':('Sky','Goggles','Scarf'),'Miso':('Berry','Bow','Pom'),
 'Taro':('Grape','Tuft','Tail'),'Sunny':('Honey','Tuft','Tail')}[who]
out=Path(bpy.data.filepath).parents[1]/'friends'
out.mkdir(exist_ok=True)
scene=bpy.context.scene
scene.render.fps=30
objs=bpy.data.objects
head=objs['Head • tilt']
head.rotation_euler=(0,0,0)
sideNames={-1:'R',1:'L'}
sides=list(sideNames.items())
bpy.context.view_layer.update()
headCenter=head.location.copy()
def base(o): return o.name.split('.')[0]
def surface(x,z):
    w=max(.00001,1-min(1,abs(z/.513))**2.33)**.47
    radius=.558*w*(1-.155*z/.513)
    nose=.118*exp(-((x/.128)**2+((z+.066)/.077)**2)*1.3)+.034*exp(-((x/.19)**2+((z+.154)/.152)**2))
    return -.535*w*sqrt(max(0,1-(x/radius)**2))-nose
# Separate lids and pupils can deform about the surface of the cheeks.
facial={'Eyelid','Iris','Sclera','Pupil','Amber','Spark','Tongue','Open smile','Brow'}
eyes={'Pupil','Amber','Iris','Spark'}
keys=['Blink.L','Blink.R','Joy.L','Joy.R','LookLeft','LookRight','LookUp','LookDown','BrowRaise','Focus','Laugh','Amazed','Smile','Chill']
def morph(part,point,name):
    x,y,z=point-headCenter
    s=1 if x>0 else -1
    u=x-s*.283
    a=u/.148
    X,Z=x,z
    depth=surface(x,z)-y
    if part in {'Open smile','Tongue'}:
        if name=='Laugh':
            X=x*1.32; Z=-.216+(z+.198)*1.16
        elif name=='Amazed':
            X=x*.59; Z=-.208+(z+.198-.055*(x/.123)**2)*.82
            if part=='Tongue': depth=-.05
        elif name in ('Smile','Chill'):
            X=x*(.95 if name=='Smile' else .85)
            Z=-.193+(z+.198)*(.15 if name=='Smile' else .27)
            Z+=.045*(x/.123)**2 if name=='Smile' else .01*sin(x*75)-.021*(x/.123)**2
            if part=='Tongue': depth=-.028
        else:return point
    elif part=='Brow':
        if name=='BrowRaise': Z+=.033
        elif name=='Focus':Z+=s*u*.48-.055
        elif name=='Chill':Z-=s*u*.43+.012
        else:return point
    elif name.endswith('.'+sideNames[s]):
        if part=='Eyelid':
            X=s*.283+u*.84
            Z=(.058-.089*a*a if name.startswith('Joy') else -.045+.047*a*a)+.14*z
            depth=.022
        else:
            X=s*.283+u*.79
            Z=(.058-.089*(u/.158)**2 if name.startswith('Joy') else -.045+.047*(u/.158)**2)+.042*z
            depth={'Sclera':.006,'Iris':.009,'Amber':.011,'Pupil':.013,'Spark':.016}[part]
    elif name=='Focus':
        Z=.005+(z-.01)*.71+.055*a*s
    elif name.startswith('Look') and part in eyes:
        X+=.031*((name=='LookLeft')-(name=='LookRight'))
        Z+=.023*((name=='LookUp')-(name=='LookDown'))
        depth+=.004
    elif name=='Amazed':
        X=s*.283+u*(.78 if part in eyes else 1.02)
        Z=.012+(z-.012)*(.78 if part in eyes else 1.05)
    else:return point
    return headCenter+V((X,surface(X,Z)-depth,Z))
# Low-poly game topology, retaining denser geometry for the changing expressions.
original=[o for o in scene.objects if o.type=='MESH' and o.parent]
# Only the eye and mouth meshes, groceries and cart are shared with Mochi.
def shared(o):
    return ((o.parent == head and base(o) in facial)
            or o.parent.name.startswith('Caster')
            or o.parent.name in {'Apple', 'Baguette', 'Mint cart'})

sources = [o for o in original if shared(o)]
for o in sources:
    n=base(o)
    for md in list(o.modifiers):
        if md.type=='SUBSURF':
            if n in ['Golden crust','Apple skin','Rubber tire','Spindle','Inset','Button','Hubcap']:
                o.modifiers.remove(md)
            else:md.levels=1
    r=.26
    if n=='Golden crust':r=.105
    elif n in facial:r=.7 if n!='Spark' else .35
    elif n in ['Bumper rail','Rubber tire','Apple skin']:r=.35
    elif len(o.data.vertices)<75:r=.69
    md=o.modifiers.new('Game','DECIMATE');md.ratio=r;md.use_collapse_triangulate=True
dg=bpy.context.evaluated_depsgraph_get()
components={}
def add(meshName,bone,n,vs,fs,cs):
    verts,faces,colors,bones,parts=components.setdefault(meshName,([],[],[],{},[]))
    offset=len(verts)
    verts.extend(vs)
    faces.extend([tuple(offset+i for i in f) for f in fs])
    colors.extend(cs)
    bones.setdefault(bone,[]).extend(range(offset,len(verts)))
    parts.extend([n]*len(vs))
casters={}
for obj in sources:
    n=base(obj)
    ev=obj.evaluated_get(dg);mesh=ev.to_mesh()
    col=mesh.color_attributes.get('Tint')
    mat=mesh.materials[0]
    if not col:color=mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value[:]
    p=obj.parent
    if p == head:
        bone='Head'
        target=who+'_Face'
    elif p.name.startswith('Caster'):
        _,side,axle=p.name.split()
        bone='Wheel'+axle.title()+'.'+side
        casters[bone]=p.matrix_world.translation.copy()
        target=cartName+'_Cart'
    elif p.name in ['Apple','Baguette','Mint cart']:
        bone='Cart' if p.name=='Mint cart' else p.name
        target=cartName+'_Cart' if bone=='Cart' else bone+'_Prop'
    add(target,bone,n,[obj.matrix_world@v.co for v in mesh.vertices],[tuple(f.vertices) for f in mesh.polygons],
        [col.data[v.index].color[:] if col else color for v in mesh.vertices])
    ev.to_mesh_clear()
# A small arch stays expressive even in the overhead camera.
for side,_ in sides:
    verts=[];faces=[]
    for j in range(15):
        u=(j-7)/7
        for k in range(8):
            t=k*pi/4;r=.011*sqrt(max(.01,1-u*u))
            x=side*(.276+.078*u);z=.185+.016*(1-u*u)+r*sin(t)
            verts.append(headCenter+V((x,surface(x,z)-.005-r*cos(t),z)))
            if j:faces.append(tuple(j*8+a for a in (k-8,(k+1)%8-8,(k+1)%8,k))[::side])
    add(who+'_Face','Head','Brow',verts,faces,[(.105,.036,.008,1)]*len(verts))
pivots={name:objs[name].matrix_world.translation.copy() for name in ['Apple','Baguette','Snapback']}

# Surface builders work in the current local transform B. Each new part is
# bound to one bone, keeping the toy-like forms rigid across poses.

B=M.Identity(4)
def rgb(k):
    return tuple(((int(k[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1.,)
def tint(a,b,t):
    t=max(0,min(1,t))
    return tuple(x+(y-x)*t for x,y in zip(a,b))
def deposit(k,points,polys,ns=None):
    colors=[rgb(k)]*len(points) if isinstance(k,str) else k
    add(who+'_Body',partBone,'Fur',[B@V(p) for p in points],polys,colors)
def use(name):
    global partBone
    partBone=name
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


# Candy enamel. Preserve axles and cocoa rubber.
pip,boba,miso=(who==name for name in ('Pip','Boba','Miso'))
taro,sunny=who=='Taro',who=='Sunny'
accent,shade,light,ink={
 'Taro':('AD70F4','7940CC','E2BFFF','512081'),
 'Sunny':('FFBD18','E6870B','FFEB83','A44F10'),
 'Pip':('FF8826','DA521A','FFCC60','973717'),
 'Boba':('529DF9','2861C6','9DE3FF','21448F'),
 'Miso':('FF6799','D5376C','FFC3CF','982849')
}[who]
_,_,colors,_,parts=components[cartName+'_Cart']
for i,n in enumerate(parts):
    g=colors[i][1]
    if g>.1:colors[i]=rgb(light if g>.8 else accent if g>.6 else shade if g>.2 else ink)
cream='FFF1D8'
brown='743428'
blue='344578'
gold='FFB332'
rose='F44875'
fur='F96B26' if pip else blue if boba else 'FFB3BA'
paw=brown if pip else blue if boba else 'FFDDCA'
belly='FFE4BD' if pip else 'FFF5DC' if boba else 'F75780'
denim='41619D'
if taro:fur,paw,belly='A599BB','473855','7E53B8'
if sunny:fur,paw,belly='FFA03B',cream,'FFC026'
use('Head')
B=M.Translation(headCenter)
def cheek(a,t):
    q=(2*t-1)*.99996
    u=max(.00001,1-abs(q)**2.33)**.47
    x=.558*u*(1-.155*q)*sin(a)
    z=.513*q
    y=surface(x,z) if cos(a)>0 else -.535*u*cos(a)
    return x,y,z
def facepaint(pt):
    x,y,z=pt
    x=abs(x)
    color=rgb(fur)
    if y>0:return color
    if taro:
        mask=((x-.268)/.238)**2+((z+.009+.22*(x-.24))/.178)**2
        color=tint(color,rgb('594866'),.5+(1-mask)*5)
        color=tint(color,rgb(cream),.5+(1-(x/.31)**2-((z+.199)/.137)**2)*4)
    elif sunny:
        stripe=min((x/.045)**2+((z-.424)/.245)**2,((x-.139)/.042)**2+((z-.42)/.19)**2)
        color=tint(color,rgb('DF571B'),.5+(1-stripe)*4)
        color=tint(color,rgb(cream),.5+(1-(x/.388)**2-((z+.239)/.177)**2)*4)
    elif boba:
        mask=((x-.22)/.316)**2+((z+.077)/.376)**2
        color=tint(color,rgb('FFF7ED'),.5+(1-mask)*4.3)
    elif pip:
        patch=((x-.451)/.111)**2+((z+.155-(x-.45)*.86)/.136)**2
        mask=(x/.206)**2+((z+.185)/.208)**2
        color=tint(color,rgb('FFEDD3'),.5+(1-min(patch,mask))*2.65)
    else:
        mask=((x-.20)/.395)**2+((z+.29)/.218)**2
        color=tint(color,rgb('FFE6D3'),.5+(1-mask)*3)
    blush=exp(-((x-.334)/.091)**2-((z+.168)/.059)**2)
    return tint(color,rgb('FF6163' if pip else 'FF8496'),.87*blush)
N,K=176,78
grid([facepaint(cheek(2*pi*i/N,j/K)) for j in range(K+1) for i in range(N)],N,K,cheek)
if not boba:
    for s,_ in sides:
        ball((s*.052,-.603,-.084),(.078,.068,.054),cream,(0,15*s,0),20)
    ball((0,-.678,-.043),(.057,.034,.034),'55211D' if pip or taro else 'F45772',N=20)
    ball((-.02,-.709,-.032),(.013,.006,.008),'FFDFBC')
    if miso:
        for s,_ in sides:box((s*.018,-.632,-.146),(.035,.032,.051),'FFFDF6',.012,(36,0,0))
if boba:
    # The golden lower bill tracks the mouth on every expression.
    vs,fs=[],[]
    for j in range(49):
        a=j*pi/24
        for i in range(10):
            t=i*pi/5
            x=(.141+.023*cos(t))*sin(a)
            z=-.193+(.119+.022*cos(t))*cos(a)+.043*sin(a)**2
            vs.append(headCenter+V((x,surface(x,z)-.025-.026*sin(t),z)))
            if j:fs.append(tuple((j+d)*10+(i+k)%10 for d,k in [(0,0),(0,1),(-1,1),(-1,0)]))
    add(who+'_Face','Head','Open smile',vs,fs,[rgb('FF9820')]*len(vs))
    use('Bill')
    ball((0,-.642,-.079),(.133,.114,.063),'FFB123',(8,0,0),26)
    for s,_ in sides:
        ball((s*.04,-.714,-.035),(.009,.014,.008),'D86715')
if pip:
    for s,_ in sides:
        ball((s*.247,-.398,.231),(.089,.035,.039),cream,(0,17*s,30*s),20)
        for j in range(2):
            ball((s*(.498+j*.017),-.132,-.185+j*.074),(.105,.128,.062),cream,(0,-20*s,0),14)
B=M.Identity(4)
# Pear-shaped torso, sleeves aimed from shoulder to handle, wrists on the cart.
use('Chest')
ball((0,0,.683),(.35,.305,.415),belly,N=32)
use('Hips')
ball((0,.006,.502),(.318,.263,.25) if miso else (.358,.308,.285),denim if pip else fur if boba else cream,N=28)
if boba:
    ball((0,-.106,.567),(.331,.268,.35),belly,N=30)
    use('Chest')
    ball((0,.043,.739),(.371,.30,.345),blue,N=30)
for s,lr in sides:
    use('Leg.'+lr)
    ball((s*.178,0,.285),(.123,.132,.204),paw if not boba else gold,N=18)
    if pip:
        ball((s*.178,0,.362),(.16,.174,.184),denim,N=18)
        cyl((s*.178,0,.284),.165,.077,'7C91C7',b=.028,N=22)
    use('Foot.'+lr)
    x=s*.178
    ball((x,-.069,.101),(.141,.198,.091 if boba else .108),gold if boba else paw,N=22)
    for j in range(-1,2):
        ball((x+j*.073,-.224+.022*abs(j),.078),(.066,.096 if boba else .072,.065),
            'FFAA24' if boba else 'FFADAA' if miso else '773425',N=16)
    use('Arm.'+lr)
    ball((s*.313,-.364,.892),(.132 if not boba else .151,.325,.128),paw,(-15,0,s*3),22)
    if not boba:
        ball((s*.304,-.186,.85),(.161,.168,.167),belly,N=20)
        cyl((s*.311,-.288,.875),.154,.065,cream if pip else 'FF9FB2',(75,0,0),.022)
    use('Grip.'+lr)
    ball((s*.333,-.616,1.004),(.124,.133,.106),paw,N=20)
    for j in range(-1,2):
        ball((s*.333+j*.057,-.693,1.006-.012*abs(j)),(.043,.064,.075),paw,(20,0,0))
    ball((s*.242,-.626,1.002),(.055,.074,.061),paw)
use('Chest')
if pip:
    ball((0,-.066,.568),(.355,.298,.276),denim,N=26)
    box((0,-.337,.649),(.379,.057,.289),denim,.028)
    box((0,-.365,.604),(.216,.034,.143),'6385BA',.017)
    for s,_ in sides:
        pipe([(s*x,y,z) for x,y,z in [(.152,-.359,.738),(.19,-.278,.874),(.205,-.15,.962),(.204,.07,.982),(.182,.227,.868),(.156,.269,.626)]],.045,denim,12)
        ball((s*.148,-.382,.742),(.043,.021,.043),gold,N=18)
        ball((s*.326,-.129,.562),.034,gold)
    for j in range(7):ball(((j-3)*.03,-.382,.652),(.01,.004,.005),'FFD591',N=8)
    # Rounded triangular ears. Recessed inner pads stay parented to each ear.
    for s,lr in sides:
        use('Ear.'+lr)
        old=turn((s*.365,-.046,1.871),(0,19*s,27*s))
        for y,rx,rz,k in [(0,.191,.274,cream),(-.063,.145,.221,'9F3E28'),(-.11,.093,.134,'F8875D')]:
            def ear(a,t):
                h=sin((t-.5)*3.136)
                w=sqrt(1-h*h)*(1-.48*h)
                return rx*cos(a)*w,y+rx*.64*sin(a)*w,h*rz
            grid(k,26,16,ear)
        B=old
    use(hat)
    for j in range(3):
        ball((.044*(j-1),-.133,2.021),(.045,.073,.093),fur,(0,58-j*13,0))
    use(back)
    pivots['Shell']=V((0,.2,.516))
    def tail(t):
        return (-.389*sin(2.28*t),.16+1.164*sin(1.675*t),.518+.807*(1-cos(1.675*t)))
    N=58
    pts=[tail(j/N) for j in range(N+1)]
    radii=[(.138+.215*sin((j/N)**1.45*pi*.67))*sqrt(max(.0003,1-(j/N)**7)) for j in range(N+1)]
    pipe(pts,radii,[rgb(('9E3921','FA7022')[int(j/8)%2]) for j in range(N+1) for i in range(24)],24)
if boba:
    # Leather band wrapped over the crown. Nested rims and two lens glints.
    use(hat)
    pivots['Snapback']=V((0,-.069,1.883))
    old=turn((0,-.068,1.606),(-30,0,0))
    for z,r,k in [(0,.062,'7A422D'),(.041,.017,'C07940'),(-.041,.017,'C07940')]:
        pipe([(.555*cos(a*pi/30),(.498+.084*sin(a*pi/30))*sin(a*pi/30),z) for a in range(60)],r,k,10,True)
    B=old
    for s,lr in sides:
        old=turn((s*.213,-.362,1.915),(49,0,24*s))
        for z,r,h,k in [(0,.202,.102,'713931'),(.052,.177,.074,'E89448'),(.083,.155,.039,'FFCB69'),(.108,.135,.033,'553339')]:
            cyl((0,0,z),r,h,k,b=.022,N=34)
        ball((0,0,.119),(.121,.121,.034),'4182A7',N=24)
        ball((-.042,.045,.15),(.024,.052,.007),'CCF9FC',(0,0,-37),16)
        ball((.033,.082,.144),(.012,.014,.008),'FFF6E9')
        box((s*.184,.003,.007),(.106,.134,.084),'E49A4E',.024)
        B=old
    box((0,-.493,1.924),(.116,.095,.084),'AD612D',.037)
    use('Chest')
    for z,r,k in [(.988,.305,'F3A12D'),(1.044,.313,'FFD75A')]:
        pipe([(r*cos(a*pi/22),r*sin(a*pi/22),z-.03*cos(a*pi/22)) for a in range(44)],.085,k,12,True)
    ball((-.208,.266,1),.123,gold)
    pipe([(-.356,-.033,.617),(-.292,-.201,.582),(-.22,-.304,.59),(.064,-.378,.744),(.18,-.307,.847),(.269,-.201,.981)],.032,'A15229')
    old=turn((-.349,-.012,.552),(0,-10,-63))
    box((0,0,0),(.322,.144,.263),'A85428',.062)
    box((0,-.042,.046),(.328,.114,.151),'D37833',.053)
    ball((0,-.104,.022),(.043,.022,.043),gold)
    B=old
    pivots['Shell']=V((-.18,.26,.982))
    for j,n in enumerate((back,'Streamer')):
        use(n)
        old=turn(pivots['Shell'],(-20*j-6,0,20-25*j))
        for y,k in [(.31,'FFBE38'),(.535,'FFF0A2'),(.596,'FFCF43')]:
            box((0,y,0),(.186,.525 if y==.31 else .062,.071),k,.032)
        for u in range(-2,3):ball((u*.034,.644,0),(.019,.062,.024),'FFE282')
        B=old
if miso:
    # Satin bell skirt with a fluted hem and scalloped edge.
    use('Hips')
    def skirt(a,t):
        r=.413-.101*t+.021*cos(a*16)*(1-t)
        return r*cos(a),.92*r*sin(a),.348+.318*t+.012*cos(16*a)
    grid(rose,96,6,skirt)
    for j in range(24):
        a=j*pi/12
        ball((.399*cos(a),.372*sin(a),.346),(.061,.076,.046),'FF97AD',(0,0,j*15),12)
    use('Chest')
    for j in range(14):
        a=j*pi/7
        ball((.266*cos(a),.255*sin(a),.918),(.112,.094,.057),cream,(0,23,j*180/7))
    for j in range(2):ball((0,-.297,.813-.09*j),.028,gold)
    pipe([(-.364,.043,.559),(-.321,-.174,.604),(-.259,-.254,.659),(-.03,-.324,.786),(.191,-.274,.923),(.243,-.102,.981)],.024,'AF425C')
    use('Purse')
    old=turn((-.364,-.109,.512),(-10,-12,-53))
    box((0,0,0),(.297,.131,.295),'EC8390',.06)
    box((0,-.038,.009),(.285,.124,.262),'FFF2E6',.058)
    pipe([(-.058,-.101,-.08),(-.019,-.107,-.029),(.019,-.113,.022),(.037,-.114,.048)],[.008,.032,.052,.041],'FF8720',14)
    for j in range(3):ball((.036+.02*j,-.112,.074),(.017,.022,.042),'73AA39',(0,j*32-23,0))
    B=old
    use(back)
    pivots['Shell']=V((0,.316,.507))
    ball((0,.405,.54),.162,'FFF6EB',N=20)
    for s,lr in sides:
        use('Ear.'+lr)
        old=turn((s*.325,.009,1.889),(0,0,s*17))
        # Fold the ear over the crown and taper its rounded tip.
        for k,size in [(fur,1),('FF828D',.64)]:
            def lop(a,t):
                t=.5-.5*cos(pi*t)
                h=t if size==1 else .05+.90*t
                x=.528*h
                z=.53*sin(h*3.12)*.475-.626*h*h
                theta=math.atan2(.785*cos(h*3.12)-1.252*h,.528)
                w=.182*(.66+.55*h)*max(.00004,1-(2*t-1)**4)**.46
                u=w*cos(a)*size
                return s*(x+u*sin(theta)),s*w*.67*sin(a)*size-(0 if size==1 else .065),z-u*cos(theta)
            grid(k,24,52,lop)
        B=old
    use(hat)
    pivots['Snapback']=V((-.098,-.383,1.966))
    old=turn(pivots['Snapback'],(-13,-11,-12))
    for s,_ in sides:
        ball((s*.139,0,.018),(.162,.101,.139),'EA3361',(0,-s*21,0),24)
        ball((s*.103,-.078,.03),(.065,.014,.022),'B71949',(0,-s*14,0),16)
    box((0,-.058,0),(.135,.135,.152),'FF6686',.051)
    B=old


if taro or sunny:
    for s,lr in sides:
        use('Ear.'+lr)
        old=turn((s*.39,-.035,1.884),(0,s*20,s*24))
        if taro:
            ball((0,0,0),(.199,.115,.195),paw,N=24)
            ball((0,-.049,0),(.161,.093,.158),cream,N=24)
            ball((0,-.09,0),(.114,.063,.115),'EF88A4',N=22)
        else:
            for y,rx,rz,k in [(0,.191,.274,fur),(-.063,.145,.221,cream),(-.11,.093,.134,'FA8665')]:
                def ear(a,t):
                    h=sin((t-.5)*3.136)
                    w=sqrt(1-h*h)*(1-.55*h)
                    return rx*cos(a)*w,y+rx*.64*sin(a)*w,h*rz
                grid(k,26,16,ear)
        B=old
    use(hat)
    pivots['Snapback']=V((0,-.2,1.985)) if taro else V((.252,-.336,1.94))
    old=turn(pivots['Snapback'],(-23,0,0))
    if taro:
        for x,z,k in [(-.076,.046,accent),(.076,.046,'9859DB'),(0,-.065,shade)]:
            ball((x,0,z),.093,k,N=20)
            ball((x-.028,-.085,z+.029),.017,'FFE9FF')
        ball((.069,0,.166),(.115,.045,.048),'85DE54',(0,-29,0))
        ball((-.026,0,.149),(.023,.024,.074),'568F39',(0,-24,0))
    else:
        for i in range(9):
            a=i*2*pi/9
            ball((.113*sin(a),0,.113*cos(a)),(.048,.043,.08),'FFEB47',(0,i*40,0))
        ball((0,-.041,0),(.092,.059,.092),'BA5619',N=22)
        ball((-.028,-.097,.025),.018,cream)
    B=old
    use('Chest')
    pipe([(.31*cos(a*pi/22),.31*sin(a*pi/22),.97) for a in range(44)],.079,accent if taro else 'EB493A',12,True)
    ball((0,-.389,.884),.083,gold,N=18)
    ball((0,-.468,.877),.023,brown)
    use(back)
    pivots['Shell']=V((0,.2,.516))
    N=58
    if taro:
        pts=[(-.389*sin(2.28*t),.16+1.164*sin(1.675*t),.518+.807*(1-cos(1.675*t))) for t in [j/N for j in range(N+1)]]
        radii=[(.138+.215*sin((j/N)**1.45*pi*.67))*sqrt(max(.0003,1-(j/N)**7)) for j in range(N+1)]
        pipe(pts,radii,[rgb((paw,fur)[int(j/9)%2]) for j in range(N+1) for i in range(24)],24)
    else:
        pts=[(.49*sin(3.91*t),.16+.94*sin(1.71*t),.518+.96*(1-cos(3.07*t))/2) for t in [j/N for j in range(N+1)]]
        pipe(pts,.105,[rgb(cream if j>48 else ('DF571B',fur)[int(j/7)%2]) for j in range(N+1) for i in range(18)],18)
        ball(pts[-1],.106,cream,N=18)

# Replace the source model in memory, leaving the studio and camera intact.
for o in list(scene.objects):
    if o.type=='EMPTY' or o in original:bpy.data.objects.remove(o,do_unlink=True)
for c in list(scene.collection.children):
    if not c.objects:bpy.data.collections.remove(c)
def collection(name):
    c=bpy.data.collections.new(name);scene.collection.children.link(c);return c
cast=collection(f'01 | {who}  •  Pose & face')
prop=collection(f'02 | {cartName}  •  Cart & groceries')
def make(name,data,coll):
    o=objs.new(name,data);coll.objects.link(o);return o
arm=bpy.data.armatures.new(who+'_Rig')
rig=make(who+'_Rig',arm,cast)
bpy.context.view_layer.objects.active=rig
rig.select_set(True);rig.show_in_front=True
arm.display_type='BBONE'
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,parent,pt,tip=None):
    b=arm.edit_bones.new(name);b.head=pt;b.tail=tip if tip is not None else V(pt)+V((0,.155,0))
    if parent:b.parent=arm.edit_bones[parent]
    b.bbone_x=b.bbone_z=.018
bone('Root',None,(0,0,0),(0,.41,0))
bone('Hips','Root',(0,0,.426))
bone('Chest','Hips',(0,0,.655))
bone('Head','Chest',(0,-.035,1.041))
bone(hat,'Head',pivots['Snapback'])
bone(back,'Chest',pivots['Shell'])
bone('Cart','Root',(0,-1.303,.126))
for n in ['Apple','Baguette']:bone(n,'Cart',pivots[n])
for n,pt in casters.items():bone(n,'Cart',pt)
for side,lr in sides:
    hand=(side*.333,-.651,.973)
    ankle=(side*.178,-.022,.151)
    bone('Grip.'+lr,'Cart',hand)
    bone('Arm.'+lr,'Chest',(side*.30,-.117,.827),hand)
    bone('Foot.'+lr,'Root',ankle)
    bone('Leg.'+lr,'Hips',(side*.178,0,.426),ankle)
extra=[]
if boba:
    bone('Bill','Head',headCenter+V((0,-.631,-.074)));extra.append('Bill')
    bone('Streamer','Chest',pivots['Shell']);extra.append('Streamer')
else:
    for side,lr in sides:
        bone('Ear.'+lr,'Head',(side*.325,.009,1.889) if miso else (side*.365,-.046,1.817))
        extra.append('Ear.'+lr)
if miso:
    bone('Purse','Chest',(-.32,-.174,.604));extra.append('Purse')
bpy.ops.object.mode_set(mode='OBJECT')
for group,names,palette in [
    ('Body',['Root','Hips','Chest','Head',back,hat,*extra],'THEME03'),
    ('Cart',['Cart','Apple','Baguette',*casters],'THEME04'),
    ('Hands & Feet',[a+'.'+lr for a in ('Grip','Foot') for _,lr in sides],'THEME02'),
    ('Stretch',[a+'.'+lr for a in ('Arm','Leg') for _,lr in sides],'THEME08')
]:
    layer=arm.collections.new(group)
    for name in names:
        b=arm.bones[name];layer.assign(b);b.color.palette=palette
for _,lr in sides:
    for limb,end in [('Arm','Grip'),('Leg','Foot')]:
        b=rig.pose.bones[limb+'.'+lr]
        c=b.constraints.new('STRETCH_TO')
        c.name='Follow '+end;c.target=rig;c.subtarget=end+'.'+lr
        c.volume='NO_VOLUME';c.rest_length=b.bone.length
mats={}
for name,(verts,faces,colors,bones,parts) in components.items():
    d=bpy.data.meshes.new(name)
    d.from_pydata(verts,[],faces);d.update()
    for poly in d.polygons:poly.use_smooth=True
    typ='Face' if name==who+'_Face' else 'Body' if name==who+'_Body' else 'Toy'
    ob=make(name,d,cast if typ!='Toy' else prop)
    ob.parent=rig
    for n,indices in bones.items():ob.vertex_groups.new(name=n).add(indices,1,'REPLACE')
    attr=d.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
    for i,color in enumerate(colors): attr.data[i].color=color
    if typ not in mats:
        m=bpy.data.materials.new(who+' '+typ);m.use_nodes=True
        nt=m.node_tree;vc=nt.nodes.new('ShaderNodeVertexColor');vc.layer_name='Tint';vc.location=(-540,160)
        bs=nt.nodes.get('Principled BSDF')
        bs.inputs['Roughness'].default_value={'Toy':.36,'Body':.62,'Face':.38}[typ]
        bs.inputs['Specular IOR Level'].default_value=.29
        nt.links.new(vc.outputs['Color'],bs.inputs['Base Color']);mats[typ]=m
    d.materials.append(mats[typ])
    if typ=='Face':
        face=ob
        ob.shape_key_add(name='Basis')
        for key in keys:
            k=ob.shape_key_add(name=key,from_mix=False)
            for i,(part,pos) in enumerate(zip(parts,verts)):k.data[i].co=morph(part,pos,key)
    mod=ob.modifiers.new(who,'ARMATURE');mod.object=rig
sk=face.data.shape_keys

# Motion, in frames at 30 Hz. Each segment includes its end pose.
clips=[('Idle',90),('Run',60),('TurnLeft',45),('TurnRight',45),('Dash',30),('Pickup',30),
       ('Hit',36),('Stunned',48),('Frozen',48),('Jump',36),('Checkout',45),('Celebrate',90)]
def clamp(x):return min(1,max(0,x))
def smooth(x):
    x=clamp(x)
    return x*x*(3-2*x)
def window(t,a,b,c,d):return smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c)))
def peak(t,a,w):return exp(-((t-a)/w)**2)
def arc(t,a,b):
    x=clamp((t-a)/(b-a))
    return 4*x*(1-x)
def rad3(x,y,z):return tuple(map(rad,(x,y,z)))
def control(name,loc=(0,0,0),rot=(0,0,0),scale=(1,1,1)):
    b=rig.pose.bones[name]
    b.location=loc;b.rotation_quaternion=Euler(rad3(*rot)).to_quaternion();b.scale=scale
feet={}
for _,lr in sides:
    coords=components[who+'_Body']
    feet[lr]=[coords[0][i]-arm.bones['Foot.'+lr].head_local for i in coords[3]['Foot.'+lr]]
def pose(clip,f,length):
    t=f/length; w=t*2*pi
    facevals={n:0 for n in keys}
    def blink(v):
        facevals['Blink.L']=facevals['Blink.R']=v
    def happy(v):
        facevals['Joy.L']=facevals['Joy.R']=v
    def gaze(x=0,z=0):
        facevals['LookLeft']=clamp(x);facevals['LookRight']=clamp(-x)
        facevals['LookUp']=clamp(z);facevals['LookDown']=clamp(-z)
    run=clip in ('Run','TurnLeft','TurnRight')
    steps=length/15 if run else 0
    phase=t*steps
    p=phase*2*pi
    yaw=roll=tilt=turn=shift=push=air=sway=lift=cartTilt=cartYaw=cartY=cartZ=0
    bread=apple=wag=reach=cheer=wink=bob=squash=0
    spin=steps*360
    # An anticipatory weight shift precedes each big action.
    if clip=='Idle':
        bob=.019*sin(2*w)
        sway=.033*sin(w);roll=-5*sin(w);tilt=2*sin(2*w-.4)
        wag=3*sin(2*w+.4)
        look=window(t,.09,.21,.31,.51)-.88*window(t,.52,.63,.76,.93)
        yaw=16*look
        blink(window(f,10,12,13,15)+window(f,64,66,67,70))
        gaze(.92*look,.34*sin(w))
        facevals['Smile']=.9*window(t,.06,.22,.55,.75)
        facevals['BrowRaise']=.64*window(t,.61,.68,.79,.95)
    if run or clip in ('Dash','Pickup'):
        dash=window(t,.08,.28,.72,.98) if clip=='Dash' else 0
        if clip in ('Dash','Pickup'):
            phase=(3 if clip=='Dash' else 2)*t-.085*sin(w) if clip=='Dash' else 2*t
            p=phase*2*pi
            spin=1080 if clip=='Dash' else 720
        if clip.startswith('Turn'):
            direction=1 if clip=='TurnLeft' else -1
            turn=direction*window(t,.11,.37,.62,.96)
            look=direction*window(t,.018,.21,.61,.87)
            yaw=24*look;roll=10*turn
            cartYaw=4*turn
            gaze(.96*look,.27*abs(turn))
            blink(window(f,34,36,37,39))
        if clip=='Run':
            blink(window(f,18,20,21,23))
            facevals['Laugh']=.51*(.5-.5*cos(w))
            yaw=-6*sin(w)
        stride=cos(2*p+.68)
        bob=.041-.054*stride+.025*dash
        sway=.034*sin(p)+.052*turn
        roll+=3.5*sin(p-.4)
        push=4+10*dash
        tilt=-.8+3*sin(2*p-.46)-6*dash;wag=-4.2*sin(2*p-.88)-6*dash
        shift=.034*dash
        apple=.026*max(0,-cos(2*p-.36));bread=.019*max(0,-cos(2*p-1.2))
        if clip=='Dash':
            squash=.14*peak(t,.14,.095)+.12*peak(t,.83,.056)
            facevals['Focus']=.81*dash
            facevals['Smile']=dash*.98
            bread+=.075*peak(t,.8,.12);apple+=.055*peak(t,.83,.11)
            cartTilt=-3*peak(t,.24,.095)
        if clip=='Pickup':
            apple+=.42*arc(t,.07,.59)+.085*arc(t,.59,.83)
            yaw-=12*window(t,.03,.24,.56,.87)
            tilt-=10*peak(t,.3,.18)
            gaze(0,.93*peak(t,.29,.16))
            facevals['Amazed']=.95*peak(t,.27,.148)
            happy(window(t,.56,.67,.8,.95))
            facevals['Laugh']=window(t,.54,.68,.82,1)
    if clip=='Hit':
        shock=peak(t,.265,.149)
        shift=.067*shock;push=-11*shock+8*peak(t,.57,.11)
        tilt=-11*shock;roll=12*sin(w*2)*sin(w/2)**2
        cartY=.067*peak(t,.215,.1);cartTilt=5*peak(t,.22,.088)
        cartZ=.044*arc(t,.14,.37)
        bread=.256*arc(t,.18,.61)+.068*arc(t,.61,.88)
        apple=.186*arc(t,.14,.59)+.04*arc(t,.59,.79)
        lift=.127*arc(t,.14,.52);squash=.12*peak(t,.565,.08)
        wag=-13*peak(t,.34,.14)+7*peak(t,.61,.14)
        blink(window(t,.04,.09,.135,.18)+window(t,.56,.6,.64,.69))
        facevals['Amazed']=window(t,.15,.24,.53,.85)
        facevals['BrowRaise']=shock
    if clip=='Stunned':
        yaw=15*sin(w*2);roll=16*cos(2*w);tilt=9*sin(2*w)
        sway=.09*sin(2*w);bob=.022*cos(w*4);wag=7*sin(w*2-.85)
        facevals['Amazed']=.93
        facevals['BrowRaise']=.55+.45*sin(w*2)
        gaze(.92*sin(w*3),.73*cos(w*3))
        blink(window(f,9,10,12,13)+window(f,35,36,38,39))
    if clip=='Frozen':
        cold=.74+.26*cos(2*w)
        yaw=5*cold*sin(8*w);roll=2.6*sin(8*w-.3);sway=.024*sin(8*w)
        bob=.012*cos(8*w);push=5;squash=.057;tilt=5+3*cos(4*w)
        facevals['Chill']=1
        blink(window(t,.19,.25,.72,.79))
        wag=3.6*cos(w*8)
    if clip=='Jump':
        air=.52*arc(t,.2,.74)
        squash=.136*peak(t,.14,.064)+.164*peak(t,.77,.063)
        cartTilt=-8*sin((t-.18)*2*pi)*window(t,.13,.23,.66,.78)
        cartZ=air
        spin=720
        tilt=-13*peak(t,.31,.119)+18*peak(t,.655,.13)
        wag=10*sin(w)*sin(w*.5)
        apple=.122*arc(t,.38,.81);bread=.095*arc(t,.4,.83)
        blink(window(t,.08,.13,.16,.23)+window(t,.69,.74,.79,.865))
        facevals['Amazed']=window(t,.19,.28,.59,.74)
        gaze(0,-.85*peak(t,.63,.1))
        facevals['BrowRaise']=window(t,.15,.25,.55,.68)
    if clip=='Checkout':
        tilt=18*peak(t,.21,.12)-11*peak(t,.61,.14)+7*peak(t,.8,.053)
        yaw=-16*window(t,.31,.52,.7,.99)
        wink=window(t,.56,.63,.73,.81)
        facevals['Joy.R']=wink
        facevals['Laugh']=window(t,.31,.53,.76,.98)
        gaze(0,-.82*peak(t,.17,.1))
        lift=.135*arc(t,.35,.73)
        squash=.09*peak(t,.288,.065)+.075*peak(t,.762,.053)
        apple=.083*arc(t,.21,.5);bread=.073*arc(t,.35,.62)
        wag=-6*peak(t,.61,.11)
    if clip=='Celebrate':
        lift=.455*arc(f,10,32)+.31*arc(f,40,58)
        squash=.146*peak(f,8,2.9)+.13*peak(f,34,3)+.118*peak(f,59,2.7)
        cheer=window(f,7,16,51,63)
        reach=window(f,6,15,74,86)
        wink=window(f,62,67,74,80)
        yaw=-22*window(f,41,58,76,90);roll=11*sin(2*w)*reach-10*wink
        tilt=-7*cheer+5*sin(3*w)*reach
        wag=8*sin(3*w-.8)*reach
        happy(window(f,11,16,26,33)+window(f,41,46,54,60))
        facevals['Joy.R']+=wink
        facevals['Laugh']=window(f,9,15,53,62)+.67*wink
        facevals['BrowRaise']=.7*window(f,33,36,38,42)
        blink(window(f,4,6,7,10))
    for lr in ('L','R'):
        closed=facevals['Joy.'+lr]+facevals['Blink.'+lr]
        if closed:
            for key in ('LookLeft','LookRight','LookUp','LookDown'):
                facevals[key]*=1-clamp(closed)
    gait=run or clip in ('Dash','Pickup')
    follow=sin(2*p-1.08) if gait else sin(2*w-.3)
    spring=wag+14*(lift+air)-42*squash
    if boba:
        sway+=.023*sin(p);roll+=4*sin(p)
        if clip=='Idle':roll+=4*sin(2*w)
    elif miso:
        bob+=.023*(1-cos(2*p))
    elif taro:
        roll+=5*sin(p)
    elif sunny:
        yaw+=5*sin(p)
        bob+=.016*(1-cos(2*p))
    elif pip:
        yaw+=4*sin(p)
    control('Root')
    cartZ=max(cartZ,.359*abs(sin(rad(cartTilt))))
    control('Cart',(0,cartY,cartZ),rot=(cartTilt,0,cartYaw))
    for name in casters:control(name,rot=(-spin*t,0,0))
    pickup=1-smooth(t/.54) if clip=='Pickup' else 0
    control('Apple',(-.586*pickup,-.245*pickup,apple+.199*pickup),rot=(apple*88,-apple*36,0))
    control('Baguette',(0,0,bread),rot=(bread*43,bread*45,0))
    control('Hips',(sway,shift,bob+lift+air-squash*.52),rot=(0,1.4*math.sin(p),3.2*sin(p)))
    control('Chest',rot=(push,6*turn,2.1*sin(p+.2) if steps else 0),scale=(1+squash*.44,1+squash*.44,1-squash))
    control('Head',rot=(-10+tilt-push*.62,roll,yaw))
    control(hat,rot=(spring*(.24 if boba else .62),roll*.19+.24*spring,0))
    if boba:
        shut=facevals['Smile']+facevals['Chill']
        control('Bill',(0,.038*shut,-.064*shut-.016*facevals['Amazed']))
        control(back,rot=(spring+9*follow+push,6*sin(w),6*sin(w)+turn*15))
        control('Streamer',rot=(spring+12*sin(2*(p if gait else w)-2.5)+push,5*sin(w),7*cos(w)+turn*12))
    else:
        if miso:
            control('Purse',rot=(8*sin(p)+.6*spring,3*follow,0))
            control(back,(0,0,-.4*bob),rot=(-1.2*spring,0,13*sin(w)))
        else:
            control(back,rot=(6*follow+spring,7*sin(w),13*sin(w)+8*sin(p)+14*turn))
        for s,lr in sides:
            twitch=peak(t,.33+.028*s,.025)-peak(t,.39+.028*s,.023) if clip=='Idle' else 0
            flop=spring+(7 if gait else 3)*follow+10*twitch
            control('Ear.'+lr,rot=(.58*flop+push*.6,-s*flop*(.83 if miso else .52)-.35*roll,s*3*sin(w)))
    for side,lr in sides:
        wave=wink*side if clip=='Celebrate' and side==-1 else 0
        control('Grip.'+lr,(side*(.339*reach+.041*wave-.084*wave*sin(f*.77) if side==-1 else .339*reach),.477*reach,.322*reach+.25*cheer-.085*wave),
            rot=(-68*reach,side*(46*reach+28*wave),side*9*reach))
        # Feet stay flat through the planted phase, then lift and curl on the return.
        dy=angle=height=0
        if run or clip in ('Dash','Pickup'):
            u=(phase+(.5 if side==1 else 0))%1
            stride=.284+.042*dash
            if u<.42:
                dy=(u/.42*2-1)*stride
                angle=-16*(1-smooth(u/.11))+28*smooth((u-.24)/.18)
            else:
                a=(u-.42)/.58
                dy=stride*cos(pi*a)+.08*sin(2*pi*a)
                height=(.154+.056*dash)*sin(pi*a)**1.32
                angle=28+22*sin(pi*2*a)-44*smooth(a)
        if clip=='Jump' or lift:
            q=clamp(air*2+lift*2.8)
            angle=q*(38 if side>0 else -45)
            dy=side*.225*q
            height=lift+air+.045*q
        rot=Euler(rad3(angle,0,0)).to_matrix()
        footZ=-min((rot@v).z for v in feet[lr])
        control('Foot.'+lr,(0,dy,height+footZ-.151),rot=(angle,0,0))
    for k,v in facevals.items():sk.key_blocks[k].value=clamp(v)

def store_action(owner,name,start):
    data=owner.animation_data
    action=data.action;slot=data.action_slot
    action.name=who+'.'+name+('.Face' if owner==sk else '.Body')
    for curve in action.layers[0].strips[0].channelbag(slot).fcurves:
        for pt in curve.keyframe_points:pt.interpolation='LINEAR'
    data.action=None
    track=data.nla_tracks.new()
    track.name=name
    strip=track.strips.new(name,start,action)
    strip.action_slot=slot
    strip.extrapolation='NOTHING'
    strip.name=name
start=1
for name,length in clips:
    scene.timeline_markers.new(name,frame=start)
    for f in range(length+1):
        pose(name,f,length)
        for b in rig.pose.bones:
            if b.name.startswith(('Arm.','Leg.')):continue
            for path in ('rotation_quaternion','location','scale'):
                b.keyframe_insert(data_path=path,frame=f+1,group=b.name)
        for k in keys:sk.key_blocks[k].keyframe_insert(data_path='value',frame=f+1,group='Expression')
    for owner in (rig,sk):store_action(owner,name,start)
    start+=length+1
scene.frame_end=start-1
scene.frame_set(1)
bpy.context.view_layer.update()
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.shading.color_type='VERTEX'
        space.shading.show_cavity=False
        space.overlay.show_overlays=False
        space.region_3d.view_rotation=Euler((rad(75),0,rad(-48))).to_quaternion()
        space.region_3d.view_distance=4.9
        space.region_3d.view_location=(0,-.55,1.15)
scene.camera.location=(-5,-5.6,2.99)
scene.camera.rotation_euler=(V((0,-.54,1.23))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.ortho_scale=4.14
bpy.context.preferences.filepaths.save_version=0
scene.render.filepath='//'+who+'-motion-'
scene.name=who+' • '+cartName
bpy.ops.wm.save_as_mainfile(filepath=str(out/(who+'.blend')),compress=True)
for o in [*cast.objects,*prop.objects]:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(out/(who+'.glb')),export_format='GLB',use_selection=True,
    export_animations=True,export_animation_mode='NLA_TRACKS',
    export_anim_slide_to_zero=True,export_merge_animation='NLA_TRACK',
    export_morph_normal=False,export_force_sampling=True,export_skins=True,export_optimize_animation_size=True)
