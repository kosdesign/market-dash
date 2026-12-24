import { fivePoint } from '../reactions/effects.js'
import * as T from 'three'
import { PowerKind as K, BLAST_RADIUS, BOMB_WARNING_SECONDS } from '../../../shared/powerups.ts'
import { HZ, displaySpots } from './rules.js'

const info=[
  ['Speed','รองเท้าติดปีก','เร็วขึ้น 50% นาน 4 วินาที','#3a801c'],
  ['Shield','โล่หัวใจ','กันได้ 1 ครั้งใน 9 วินาที','#007b85'],
  ['Spill','ระเบิดดาว','หลบวงแดงก่อนหมดเวลา ไม่งั้นของหล่นหมดรถ','#cc2049'],
  ['Thunder','เมฆสายฟ้า','คู่แข่งมึน 2 วินาที ของในรถหาย','#833ead'],
  ['Chicken','ไก่จอมไล่','วิ่งไล่ชนคู่แข่งที่ใกล้ที่สุด','#ba581a'],
  ['Ice','ผลึกน้ำแข็ง','แช่แข็งคู่แข่ง 1.6 วินาที ถ้ามีโล่จะช้าลงแทน','#1b67cb']
]
const $=s=>document.querySelector(s)
const at=(root,x,y,z)=>{root.position.set(x,y,z);return root}

export function library(glb) {
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.39,side:T.DoubleSide})
  const gleam=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  glb.scene.traverse(o=>{
    if(o.isMesh)o.material=/Spark|Flame|Flake|Bolt/.test(o.name)?gleam:paint
  })
  const tracks=glb.animations.flatMap(a=>a.tracks).map(t=>t.clone().shift(-t.times[0]))
  return info.map(([name])=>{
    const base=glb.scene.getObjectByName(name)
    const clip=new T.AnimationClip(name,2.4,tracks.filter(t=>t.name.startsWith(name)))
    if(!base || !clip.tracks.length)throw Error('Missing power model '+name)
    return ()=>{
      const obj=base.clone()
      const mixer=new T.AnimationMixer(obj)
      mixer.clipAction(clip).play()
      return {obj,mixer}
    }
  })
}

export function powerView({glb,scene,cast,view,icon,shadow,project,show,studio}){
  const make=library(glb)
  const models=new Map()
  const preview=displaySpots.map(([x,z],kind)=>({x,z,kind,id:-kind-1}))
  const art=make.map(fn=>icon(fn().obj,1,.81))
  $('#guideBtn img').src=art[K.Thunder]
  const gallery=new T.Scene()
  for(const light of studio.children)if(light.isLight)gallery.add(light.clone())
  const cam=new T.OrthographicCamera(-3,3,2,-2,.01,40)
  cam.position.set(0,0,10)
  const demos=make.map((fn,i)=>{
    const {obj,mixer}=fn()
    obj.scale.setScalar(.59)
    obj.rotation.set(.29,i===0?-.21:.14,0)
    gallery.add(at(obj,(i%3-1)*2,i<3?.89:-1.11,0))
    const tile=document.createElement('div')
    tile.style.setProperty('--tone',info[i][3])
    tile.innerHTML='<strong>'+info[i][1]+'</strong><span>'+info[i][2]+'</span>'
    $('#cards').append(tile)
    return mixer
  })
  const halo=new T.RingGeometry(.92,1,64)
  const disc=new T.CircleGeometry(1,64)
  const blob=new T.SphereGeometry(1,24,16)
  const tube=new T.CylinderGeometry(1,1,1,7)
  const crystal=new T.IcosahedronGeometry(1,0)
  const flat=(color,opacity=1)=>new T.MeshBasicMaterial({
    color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide
  })
  const flash=flat(0xfff996,.35)
  flash.blending=T.AdditiveBlending
  const warning=flat(0xff2346)
  const red=flat(0xff2346)
  const sky=flat(0x6af9ff,.83)
  const gold=flat(0xffdd2a)
  const lime=flat(0xa3ff2d)
  const pink=flat(0xff6370,.14)
  const purple=flat(0xab46ec)
  const snow=new T.MeshPhongMaterial({color:0x68dfff,emissive:0x003670,flatShading:true,transparent:true,opacity:.31,depthWrite:false})
  const edges=new T.EdgesGeometry(crystal)
  const frost=new T.LineBasicMaterial({color:0xe5ffff,transparent:true,opacity:.54,depthWrite:false})
  const splinter=new T.OctahedronGeometry(1)
  const frostTip=new T.MeshPhongMaterial({color:0xa1f6ff,emissive:0x2278ac,flatShading:true})
  const bubbleMat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec3 n;
      void main(){ n = normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec3 n;
      void main(){
        vec3 v=normalize(n);
        float rim=pow(1.-abs(v.z),2.);
        float gleam=smoothstep(.971, .999, dot(v,normalize(vec3(-.44,.68,.46))));
        gl_FragColor=vec4(mix(vec3(.02,.87,.98),vec3(1.),rim+gleam),.065+rim+gleam*.8);
      }`
  })
  function ground(parent,geo,mat,r,height){
    const m=new T.Mesh(geo,mat)
    m.rotation.x=-Math.PI/2
    m.scale.setScalar(r)
    m.position.y=height
    parent.add(m)
    return m
  }
  const effects=[]
  const actors=cast.map(c=>{
    const {anchor}=c
    const bubble=new T.Mesh(blob,bubbleMat)
    bubble.scale.set(1.38,1.48,1.64)
    anchor.add(at(bubble,0,1.28,0))
    const cage=new T.Mesh(crystal,snow)
    cage.scale.set(1.29,1.67,1.75)
    cage.add(new T.LineSegments(edges,frost))
    for(let i=0;i<12;i++){
      const spike=new T.Mesh(splinter,frostTip)
      const a=i*Math.PI/6
      spike.position.set(.63*Math.cos(a),-.49,.66*Math.sin(a))
      spike.scale.set(.16,i%2?.22:.34,.16)
      spike.rotation.set(.46*Math.sin(a),a,-.46*Math.cos(a))
      cage.add(spike)
    }
    anchor.add(at(cage,0,1.16,0))
    const stars=new T.Group()
    for(let i=0;i<4;i++){
      const bit=new T.Mesh(fivePoint,i%2?gold:purple)
      bit.scale.setScalar(.16)
      stars.add(at(bit,.67*Math.cos(i*Math.PI/2),0,.67*Math.sin(i*Math.PI/2)))
    }
    anchor.add(at(stars,0,2.56,-.49))
    const streaks=new T.Group()
    for(let i=0;i<4;i++){
      const streak=new T.Mesh(blob,i%2?lime:gold)
      streak.scale.set(.037,.038,.54)
      streaks.add(at(streak,i<2?-.49:.49,.21+.19*(i%2),-1.18-i*.086))
    }
    anchor.add(streaks)
    const target=ground(anchor,halo,red,1.23,.043)
    c.cage=cage
    c.stars=stars
    return {bubble,cage,stars,streaks,target}
  })
  function add(o,menu,chasing){
    const {obj,mixer}=make[chasing?K.Chicken:o.kind]()
    const root=new T.Group()
    root.add(obj)
    scene.add(root)
    mixer.setTime(Math.abs(o.id)*.39)
    const m={root,obj,mixer}
    if(chasing){
      for(const c of obj.children)c.visible=c.name==='ChickenRun'
      obj.position.y=-.28
      obj.scale.setScalar(1.23)
      shadow(root,0,0,1.6,1.18,.035)
    }else{
      obj.rotation.y=o.kind===K.Speed?-.16:.08
      shadow(root,0,0,2.11,2.02,.004)
      if(o.kind===K.Spill && !menu){
        m.area=ground(root,disc,pink,BLAST_RADIUS,.027)
        m.warning=ground(root,halo,warning,BLAST_RADIUS,.031)
        m.clock=document.createElement('div')
        m.clock.className='danger'
        view.append(m.clock)
      }
    }
    models.set(o,m)
    return m
  }
  function remove(o,m){
    scene.remove(m.root)
    m.clock?.remove()
    models.delete(o)
  }
  function clear(){
    for(const [o,m] of models)remove(o,m)
    for(const e of effects)scene.remove(e.mesh)
    status=''
    effects.length=0
    for(const actor of actors)for(const o of Object.values(actor))o.visible=false
    $('#buffs').replaceChildren()
  }
  function wave(p,radius,mat,life){
    const mesh=ground(scene,halo,mat,.08,.36)
    mesh.position.x=p.x
    mesh.position.z=p.z
    effects.push({mesh,life,radius,t:0})
  }
  function zap(p){
    const root=new T.Group()
    const pts=[[0,1.37,0],[.54,2.25,0],[-.31,2.03,0],[.24,3.02,0],[-.18,3.02,0],[0,4.34,0]]
      .map(v=>new T.Vector3(...v))
    for(let i=1;i<pts.length;i++){
      const d=pts[i].clone().sub(pts[i-1])
      const bolt=new T.Mesh(tube,gold)
      bolt.scale.set(.096,d.length+.083,.096)
      bolt.position.copy(pts[i-1]).addScaledVector(d,.5)
      bolt.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize())
      root.add(bolt)
    }
    const light=new T.Mesh(blob,flash)
    light.position.set(0,1.74,0)
    light.scale.set(1.58,1.83,1.65)
    root.add(light)
    scene.add(at(root,p.x,0,p.z))
    effects.push({mesh:root,light,life:.43,t:0})
  }
  function event(e,local){
    const {p,kind}=e
    const me=p===local
    if(kind==='power'){
      const k=e.power.kind
      wave(p,1.5,k===K.Shield?sky:gold,.36)
      if(k===K.Ice)wave(p,25,sky,.75)
      if(me)show(info[k][1]+'  •  '+info[k][2],1.8)
    }else if(kind==='blast'){
      wave(e.bomb,BLAST_RADIUS,red,.43)
    }else if(kind==='strike'){
      zap(p)
      if(me)show('โดนฟ้าผ่า! ของในรถหาย',2)
    }else if(kind==='freeze'){
      if(me)show('โดนแช่แข็ง!',1.55)
    }else if(kind==='peck'){
      if(me)show('ไก่วิ่งชน!',.94)
    }else if(kind==='blocked'){
      wave(p,1.95,sky,.49)
      if(me)show(e.power===K.Ice?'โล่กันน้ำแข็ง • ช้าลงชั่วคราว':'โล่ป้องกันได้!',1.43)
    }else if(kind==='bombHit' && me)show(e.count?'ระเบิด! เก็บของคืนได้ '+e.count+' ชิ้น':'โดนระเบิด!',1.53)
  }
  let status=''
  function hud(r,p){
    const flags=[
      [K.Speed,p.speed,'เร็ว'],[K.Shield,p.guard,'โล่'],[K.Thunder,p.stun,'มึน'],
      [K.Ice,p.frozen||p.slow,p.slow?'ช้าลง':'แช่แข็ง'],
      [K.Chicken,r.chickens.find(c=>c.target===p.id)?.end-r.tick,'ไก่ไล่!']
    ].filter(([,time])=>time>0)
    const code=flags.map(([i,time,name])=>name+Math.ceil(time/HZ)).join()
    if(code===status)return
    status=code
    $('#buffs').innerHTML=flags.map(([i,time,name])=>
      '<span style="background:'+info[i][3]+'"><img alt="" src="'+art[i]+'">'+name+' '+Math.ceil(time/HZ)+'s</span>').join('')
  }
  function step(r,dt,menu){
    const pickups=menu?preview:r.powers
    const all=[...pickups,...r.chickens]
    for(const [o,m] of models)if(!all.includes(o))remove(o,m)
    for(const o of all){
      const chasing=o.target!==undefined
      const m=models.get(o)||add(o,menu,chasing)
      at(m.root,o.x,.28,o.z)
      if(chasing){
        m.root.rotation.y=o.yaw
        m.mixer.update(1.47*dt)
        continue
      }
      const remaining=(o.end-r.tick)/HZ
      const urgent=m.clock && remaining<=BOMB_WARNING_SECONDS
      m.mixer.update((urgent?2.16:1)*dt)
      const rise=menu?1:Math.min(1,(r.tick-o.born+1)/17)
      const size=rise+.32*Math.sin(rise*Math.PI)
      m.obj.scale.setScalar(1.08*size*(remaining<1 && !m.clock ? remaining : 1))
      if(m.clock){
        m.clock.classList.toggle('urgent',urgent)
        m.clock.textContent='! '+Math.ceil(remaining)
        project(m.clock,o.x,2.01,o.z)
        m.warning.visible=urgent || remaining<=3.5
        m.area.visible=urgent
        warning.opacity=urgent?.75+.24*Math.cos(remaining*10):.76
      }
    }
    for(let i=effects.length-1;i>=0;i--){
      const e=effects[i]
      e.t+=dt/e.life
      if(e.t>=1){
        scene.remove(e.mesh)
        effects.splice(i,1)
      }else if(e.radius)e.mesh.scale.setScalar(e.t*e.radius)
      else{
        e.mesh.scale.x=e.mesh.scale.z=1+.2*Math.sin(e.t*30)
        e.light.material.opacity=.6*(1-e.t)**3
      }
    }
    for(const p of r.players){
      const a=actors[p.id]
      a.bubble.visible=!!p.guard
      a.cage.visible=!!p.frozen
      a.stars.visible=!!p.stun
      a.stars.rotation.y+=dt*6
      a.streaks.visible=!!p.speed && !p.stun && !p.frozen && Math.hypot(p.vx,p.vz)>1
      a.target.visible=r.chickens.some(c=>c.target===p.id)
    }
    if(!menu)hud(r,r.players[r.human])
  }
  function showcase(renderer,dt){
    for(const m of demos)m.update(dt)
    renderer.render(gallery,cam)
  }
  return {step,event,clear,showcase}
}
