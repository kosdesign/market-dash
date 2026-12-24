import * as T from 'three'
import { takes } from './acting.js'
import { effects } from './effects.js'

// The lobby borrows the six in-game rigs. No second set of skinned meshes.
export function showRoom(studio,cast,shadow){
  const stage=new T.Scene()
  for(const light of studio.children)if(light.isLight)stage.add(light.clone())
  const camera=new T.OrthographicCamera(-8.4,8.4,3.15,-3.15,.1,30)
  camera.position.set(0,3.64,12)
  camera.lookAt(0,1.66,0)
  const fx=effects(stage,true)
  const names=Object.keys(takes)
  const $=s=>document.querySelector(s)
  const buttons=names.map((k,i)=>{
    const btn=document.createElement('button')
    btn.textContent=takes[k][0]
    btn.onclick=()=>select(i,false)
    $('#poses').append(btn)
    return btn
  })
  let index=0,time=0,auto=true
  const spots=cast.map((c,i)=>{
    const x=(i-2.5)*2.8
    const label=document.createElement('strong')
    label.textContent=c.name
    label.style.background=c.color
    $('#shopperNames').append(label)
    const tint=new T.Color(c.color).lerp(new T.Color(0xffffff),.36)
    for(const [r,y,h,color] of [[1.3,.03,.19,c.color],[1.31,.17,.1,0xfff8ea],[1.27,.246,.085,tint]]){
      const pad=new T.Mesh(new T.CylinderGeometry(r,r,h,54),new T.MeshStandardMaterial({color}))
      pad.position.set(x,y,0)
      stage.add(pad)
    }
    shadow(stage,x,.12,3.19,3.36,-.08)
    return {id:i,x,z:0,yaw:[.26,.16,.06,-.06,-.16,-.26][i],vx:0,vz:0,turn:0}
  })
  function select(i,play){
    time=0
    index=(i+names.length)%names.length
    auto=play
    buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===index)))
    $('#cycle').textContent=auto?'Ⅱ  Pause cycle':'▶  Play all'
    $('#showTitle').textContent=takes[names[index]][0]
    fx.clear()
    for(const c of cast)c.reset(!['Spill','Lost'].includes(names[index]))
  }
  $('#cycle').onclick=()=>select(index,!auto)
  function enter(){
    for(const c of cast){
      c.label.hidden=true
      stage.add(c.anchor)
    }
    select(0,true)
  }
  function step(renderer,dt){
    const duration=[1.94,2,1.68,1.72,2.15,2.4,1.94,2,2.14,3][index]
    if(time>=duration)select(auto?index+1:index,auto)
    const kind=names[index]
    const previous=time
    time+=dt
    for(const p of spots){
      const c=cast[p.id]
      p.yaw=(2.5-p.id)*.11+.08*Math.sin(time*4+p.id)
      const at=t=>previous<=t && time>t
      let pose=kind
      if(kind==='Frozen' && time>=1.6)pose='Pickup'
      if(kind==='Hit' && time>.55 && time<.97)pose='Idle'
      if(kind==='Dash' && time% .81>.43)pose='Run'
      c.step(p,pose,dt,false)
      if((kind==='Full' && at(.32)) || (kind==='Celebrate' && (at(.45)||at(1.46))))fx.party(p)
      if(kind==='Hit' && (at(.14)||at(1.14)))fx.impact(p)
      if(kind==='Pickup' && (at(.14)||at(.91)))fx.event({kind:'power',p})
      if(kind==='Stunned' && at(.03))fx.event({kind:'strike',p})
      if(kind==='Frozen' && at(.04))fx.event({kind:'freeze',p})
      p.vz=pose==='Dash'?8:pose==='Panic'?4:0
      fx.follow(p,c.color,pose,dt)
      c.cage.visible=pose==='Frozen'
      c.stars.visible=pose==='Stunned'
      c.stars.rotation.y+=6*dt
    }
    fx.step(dt)
    renderer.render(stage,camera)
  }
  return {step,enter,skip:direction=>select(index+direction,false)}
}
