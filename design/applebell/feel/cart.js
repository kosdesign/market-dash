import * as T from 'three'
import { HZ } from '../race.js'

const {sin,cos,PI,atan2,hypot,abs}=Math
const limit=(v,max)=>Math.max(-max,Math.min(max,v))
const wrap=a=>atan2(sin(a),cos(a))
const dt=1/HZ
const radius=.1271
export const cartBones=['Cart','WheelFrontL','WheelFrontR','WheelRearL','WheelRearR']

function spring(frequency,damping,max){
  let value=0,rate=0
  return {
    get value(){return value},
    kick(v){rate+=v},
    reset(){value=rate=0},
    step(goal){
      rate+=dt*(frequency**2*(limit(goal,max)-value)-2*damping*frequency*rate)
      value=limit(value+rate*dt,max)
      if(abs(value)===max)rate=0
    }
  }
}

// Groceries have different weight and restitution. The bag is in Three's
// Y-up frame, inside a Cart bone with Blender's Z-up local axes.
function grocery(mesh,sku){
  const home=mesh.position.clone(),tilt=mesh.rotation.z
  const mass=[.92,.71,1.28,.62,.84,1.17][sku]
  const side=spring(21/mass,.49,.054),forward=spring(19/mass,.48,.066)
  let height=0,rise=0,landed=false
  function kick(v){rise=Math.min(3.65,Math.max(rise,v/Math.sqrt(mass)))}
  function step(lateral,accel){
    if(!mesh.visible)return
    if(!landed){landed=true;kick(1.93)}
    side.step(-lateral*.0019)
    forward.step(-accel*.0017)
    rise-=dt*20
    height+=dt*rise
    if(height<=0){
      height=0
      rise=rise<-.83?-rise*.31/mass:0
    }
    mesh.position.set(home.x+side.value,home.y+height,home.z+forward.value)
    mesh.rotation.set(forward.value*4,0,tilt-side.value*4+Math.sign(home.x)*height)
  }
  return {kick,step,mesh}
}

// All four rigs share the original mint cart's wheel pivots. Read offsets
// from the bones so the inner and outer wheels follow their own arcs.
export function suspension(model){
  const cart=model.getObjectByName('Cart')
  const wheels=cartBones.slice(1).map(name=>{
    const bone=model.getObjectByName(name)
    const home=bone.position.clone()
    return {bone,home,front:home.y<0,spin:0,steer:0,
      x:home.x*model.scale.x,z:model.position.z-(cart.position.y+home.y)*model.scale.x}
  })
  const cargo=new Set()
  const roll=spring(17,.56,.126),pitch=spring(22,.48,.11),sway=spring(21,.36,.14)
  const lean=spring(13,.59,.165)
  let last=null,air=0,up=0,braking=false,tip=0
  function reset(){
    for(const spring of [roll,pitch,sway,lean])spring.reset()
    for(const w of wheels)w.spin=w.steer=0
    last=null
    air=up=tip=0
    braking=false
    cargo.clear()
  }
  function remember(p){
    if(!last)last={}
    last.x=p.x;last.z=p.z;last.yaw=p.yaw
    last.vx=p.vx;last.vz=p.vz
  }
  function jolt(p,nx,nz,strength){
    const x=nx*cos(p.yaw)-nz*sin(p.yaw)
    const z=nx*sin(p.yaw)+nz*cos(p.yaw)
    roll.kick(-x*4*strength)
    pitch.kick(-z*4*strength)
    sway.kick((x+.38*z)*4.2*strength)
    lean.kick(-x*3*strength)
    up=Math.max(up,1.68*strength)
    for(const item of cargo)item.kick(3.13*strength)
  }
  function step(p){
    if(!last)remember(p)
    const dx=p.x-last.x,dz=p.z-last.z
    const yaw=wrap(p.yaw-last.yaw)
    const mid=last.yaw+yaw/2
    const along=dx*sin(mid)+dz*cos(mid),across=dx*cos(mid)-dz*sin(mid)
    const chord=2*sin(yaw/2)
    for(const w of wheels){
      const forward=along-w.x*chord,side=across+w.z*chord
      // Swivelling casters can roll backwards instead of flipping on reversal.
      let steer=hypot(forward,side)>.001?atan2(side,forward):0
      if(abs(steer)>PI/2)steer-=Math.sign(steer)*PI
      w.steer+=.39*(limit(steer,w.front?.76:.29)-w.steer)
      w.spin=wrap(w.spin+(forward*cos(w.steer)+side*sin(w.steer))/(radius*model.scale.x))
    }
    const vx=p.vx-last.vx,vz=p.vz-last.vz
    const lateral=(vx*cos(mid)-vz*sin(mid))*HZ
    const accel=(vx*sin(mid)+vz*cos(mid))*HZ
    const speed=hypot(p.vx,p.vz)
    const brake=hypot(last.vx,last.vz)-speed
    if(!braking && brake>.92 && !p.frozen && !p.stun){
      const force=Math.min(brake/1.8,1)
      const sign=Math.sign(across)||Math.sign(last.vx)||1
      sway.kick(-sign*3.62*force)
      pitch.kick(2.24*force)
      for(const item of cargo)item.kick(1.85*force)
    }
    braking=brake>.18
    const turn=limit(yaw*HZ*speed,50)
    roll.step(-.003*lateral-.00136*turn)
    pitch.step(-.0025*accel)
    sway.step(-.0041*turn)
    lean.step(.0027*turn)
    tip=Math.max(0,tip-dt)
    if(air>0||up>0){
      up-=dt*16
      air=Math.max(0,air+dt*up)
      if(!air)up=0
    }
    for(const item of cargo){
      if(!item.mesh.parent)cargo.delete(item)
      else item.step(lateral,accel)
    }
    remember(p)
  }

  const axis=new T.Vector3(1,0,0),vertical=new T.Vector3(0,0,1)
  const inverse=new T.Quaternion(),q=new T.Quaternion()
  // Called after the animation mixer. The basket banks about its axle.
  // Counter-rotate the wheels and compensate suspension travel at each corner.
  function apply(){
    const kick=.41*Math.sin(PI*tip/.36)
    cart.position.z=.126+air+.359*sin(kick)
    cart.rotation.set(pitch.value-kick,roll.value,sway.value,'ZXY')
    inverse.copy(cart.quaternion).invert()
    for(const w of wheels){
      const b=w.bone
      b.position.copy(w.home).applyQuaternion(cart.quaternion)
      b.position.z=-w.home.y*sin(kick)
      b.position.applyQuaternion(inverse)
      b.quaternion.copy(inverse)
        .multiply(q.setFromAxisAngle(vertical,w.steer+sway.value))
        .multiply(q.setFromAxisAngle(axis,w.spin))
    }
    return lean.value
  }
  return {reset,remember,step,apply,jolt,wheelie(){tip=.36},add:(mesh,sku)=>cargo.add(grocery(mesh,sku))}
}
