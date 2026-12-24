import * as T from 'three'
import { starGeometry } from '../motion.js'

const gold=0xffbc14, lemon=0xfff27a, white=0xffffff
const candy=[0xf74a68,0x03daa5,0x4abaff,0xffba14,0xba72ff]
const ice=[0x39cdff,0x9fffff,white]
const {sin,cos,PI}=Math
const clamp=t=>Math.max(0,Math.min(1,t))
const star=new T.Shape()
for(let i=0;i<10;i++){
  const r=i%2?.49:1, a=PI*(.5+i/5)
  star[i?'lineTo':'moveTo'](r*cos(a),r*sin(a))
}
star.closePath()
export const fivePoint=new T.ExtrudeGeometry(star,{depth:.16,bevelSegments:2,bevelSize:.075,bevelThickness:.075})

// Keep draw calls bounded even when all three rivals thaw on the same frame.
// This local PRNG never consumes randomness from the simulation.
export function effects(scene,preview=false){
  let seed=99
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const geo={puff:new T.SphereGeometry(1,9,7),star:fivePoint,spark:starGeometry(),
    shard:new T.OctahedronGeometry(1),ribbon:new T.BoxGeometry(1,1,1),trail:new T.CapsuleGeometry(1,1,3,6)}
  const paint=new T.MeshBasicMaterial({toneMapped:false})
  const shine=new T.MeshPhongMaterial({flatShading:true,shininess:65})
  const batches={}
  for(const [kind,g] of Object.entries(geo)){
    const batch=new T.InstancedMesh(g,kind==='shard'?shine:paint,160)
    batch.count=0
    batch.frustumCulled=false
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(batch)
    batches[kind]=batch
  }
  const parts=[],temp=new T.Object3D(),color=new T.Color()
  function spawn(type,tint,x,y,z,vx,vy,vz,r,life,gravity,yaw=0){
    if(parts.length<440)parts.push({type,tint,x,y,z,vx,vy,vz,r,life,gravity,yaw,t:0,spin:rand()*6.28})
  }
  function spray(p,type,n,palette,y,speed,jump,g,size,life){
    for(let i=0;i<n;i++){
      const a=(i+rand()*.7)*2*PI/n
      const v=speed*(.52+.65*rand())
      spawn(type,palette[i%palette.length],p.x,y,p.z,v*sin(a),jump*(.65+.52*rand()),v*cos(a),
        size*(.63+.53*rand()),life*(.77+rand()*.33),g)
    }
  }
  function impact(p){
    spray(p,'star',7,[gold,lemon,0xff7835],1.38,3.78,5.46,19,.244,.64)
    spray(p,'spark',8,[white,lemon],1.01,4.02,4.32,12,.18,.46)
  }
  function party(p){
    spray(p,'ribbon',36,candy,1.1,2.72,8.9,15,.187,1.34)
    spray(p,'star',9,[gold,lemon,white],1.54,2.73,6.51,13,.175,.92)
  }
  function thaw(p){
    spray(p,'shard',20,ice,1.7,4,4.25,16,.16,.76)
    spray(p,'spark',9,[white,0x8affff],1.6,2.98,4.9,10,.19,.63)
  }
  function event(e){
    const {p,kind}=e
    if(kind==='impact'){
      const center={x:(e.a.x+e.b.x)*.5,z:(e.a.z+e.b.z)*.5}
      if(e.hard)impact(center)
      else spray(center,'spark',5,[lemon,white],1.23,3,3,10,.18,.4)
    }else if(kind==='peck')impact(p)
    else if(kind==='blast'){
      impact(e.bomb)
      spray(e.bomb,'puff',14,[0xfff6d9,0xffca73,0xff8756],.93,3.64,2.9,6,.46,.52)
    }else if(kind==='freeze')spray(p,'spark',10,ice,1.13,2.6,4.3,6,.22,.66)
    else if(kind==='strike'){
      spray(p,'star',9,[lemon,0xc986ff,white],1.83,3.27,3.9,11,.19,.63)
      spray(p,'spark',8,[white,gold],2.61,2.78,3,12,.29,.42)
    }else if(kind==='pay' && e.complete)party(p)
    else if(kind==='power'||kind==='pay'||kind==='blocked'||kind==='pickup'){
      const full=kind==='pickup' && p.order.every(s=>s.state!=='need')
      spray(p,'spark',full?12:7,kind==='blocked'?ice:[white,lemon,gold],1.32,2.19,4,8,.167,.62)
      if(full)spray(p,'star',7,[gold,white],1.98,2.31,3.63,9,.18,.71)
    }
  }
  const last=new Map()
  function follow(p,tint,mood,dt){
    const speed=Math.hypot(p.vx,p.vz)
    const prev=last.get(p.id)||{speed:0,wait:0}
    const sprint=mood==='Dash'||p.speed>0 && speed>3.9
    if(prev.mood==='Frozen' && mood!=='Frozen')thaw(p)
    if((speed>.85 && prev.speed<=.85) || (mood==='Dash' && prev.mood!=='Dash'))
      spray(p,'puff',6,[0xfffaf1,0xffeabb],.43,2.1,1.17,2,.19,.39)
    prev.wait-=dt
    if(prev.wait<=0 && speed>.5 && (sprint || mood==='Panic'||Math.abs(p.turn)>.53)){
      prev.wait=.038
      const x=sin(p.yaw),z=cos(p.yaw)
      for(const s of [-1,1]){
        const px=p.x-.96*x+s*.48*z, pz=p.z-.96*z-s*.48*x
        spawn('puff',white,px,.41,pz,-x+s*z,1,-z-s*x,.13+rand()*.108,.31,1.5)
        if(sprint)spawn('trail',tint,px,.54+rand()*.72,pz,-1.8*x,.14,-1.8*z,.051,.24,0,p.yaw)
      }
    }
    prev.speed=speed
    prev.mood=mood
    last.set(p.id,prev)
  }
  const meshes=Object.values(batches)
  function clear(){
    parts.length=0
    last.clear()
    for(const mesh of meshes)mesh.count=0
  }
  function step(dt){
    for(const mesh of meshes)mesh.count=0
    for(let i=parts.length-1;i>=0;i--){
      const o=parts[i],age=o.t+=dt,u=age/o.life
      if(u>=1){
        parts[i]=parts[parts.length-1]
        parts.pop()
        continue
      }
      const batch=batches[o.type]
      if(batch.count>=batch.instanceMatrix.count)continue
      const x=o.x+o.vx*age, z=o.z+o.vz*age
      const y=o.y+o.vy*age-.5*o.gravity*age*age
      if(y<.27)continue
      // Fire behind the lineup in the close-up camera to keep eyes visible.
      const background=preview && !['trail','puff'].includes(o.type)
      temp.position.set(x,y,background?Math.min(-1.6,z-2.26):z)
      const r=o.r*clamp((1-u)*3)*(preview?.78:1)
      temp.scale.setScalar(r)
      if(o.type==='ribbon'){
        temp.scale.set(r,r*.5,.017)
        temp.rotation.set(7*age+o.spin,o.spin+age*3,age*8)
      }else if(o.type==='puff'){
        temp.scale.setScalar(r*(1-u*.72))
        temp.rotation.set(0,0,0)
      }else if(o.type==='trail'){
        temp.scale.set(r,r*9,r)
        temp.rotation.set(PI/2,o.yaw,0,'YXZ')
      }else if(o.type==='shard'){
        temp.scale.set(r,1.86*r,r*.66)
        temp.rotation.set(age*6,o.spin,age*8+o.spin)
      }else{
        temp.rotation.set(-.52,.2*sin(o.spin+age),o.spin+age*4)
        temp.scale.setScalar(r*(.8+.25*sin(u*PI)))
      }
      temp.updateMatrix()
      batch.setMatrixAt(batch.count,temp.matrix)
      batch.setColorAt(batch.count++,color.set(o.tint))
    }
    for(const mesh of meshes)if(mesh.count){
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor.needsUpdate=true
    }
  }
  return {follow,event,step,clear,party,thaw,impact}
}
