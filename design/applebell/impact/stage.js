import * as T from 'three'
import { PowerKind as K, ICE_TICKS } from '../../../shared/powerups.ts'
import { TICK_RATE } from '../../../shared/game.ts'
import { HZ } from '../race.js'
import { particles } from './particles.js'
import { impactLibrary } from './library.js'

const {sin,cos,PI}=Math
const clamp=t=>Math.max(0,Math.min(1,t))
const pop=t=>1+(t-1)**2*(2.7*(t-1)+1.7)
const iceTime=ICE_TICKS/TICK_RATE
const point=(obj,p,y)=>obj.position.set(p.x,y,p.z)

export function stage({scene,cast,impactGLB,film,templates,makePower,overlay}){
  const make=impactLibrary(impactGLB)
  const bits=particles(scene,make)
  const {spray}=bits
  const timeline=[]
  const actors=cast.map(c=>{
    const cage=make('CandyIce')
    cage.position.y=1.41
    cage.scale.set(1.19,1.41,1.47)
    const cracks=[0,1,2].map(i=>cage.getObjectByName('Fissure'+i))
    for(const f of cracks){f.scale.setScalar(1);f.visible=false}
    for(let i=0;i<13;i++){
      const a=2*PI*i/13
      const spike=make('Icicle')
      spike.position.set(1.06*cos(a),-.762,1.04*sin(a))
      spike.scale.set(.59,.52+i%3*.24,.56)
      spike.rotation.set(.53*sin(a),a,-.53*cos(a))
      cage.add(spike)
    }
    c.cage=cage
    const bubble=make('Aegis')
    const charm=make('Charm')
    charm.position.set(0,2.79,0)
    const alert=make('Alert')
    c.anchor.add(cage,bubble,charm,alert)
    return {cage,bubble,charm,alert,cracks}
  })
  function reset(a){
    a.cage.visible=a.bubble.visible=a.charm.visible=a.alert.visible=false
    a.ice=a.guard=a.hunt=a.block=a.soot=0
    a.attack=null
    a.cloud=a.cast=0
    for(const f of a.cracks)f.visible=false
    a.cage.rotation.set(0,0,0)
    a.cage.scale.set(1.19,1.41,1.47)
    a.cage.position.y=1.41
  }
  let storm=0,edge=0,caster=null
  function clear(){
    for(const cue of timeline)cue.obj.removeFromParent()
    timeline.length=0
    bits.clear()
    for(const a of actors)reset(a)
    for(const c of cast)c.labelLift=0
    storm=edge=0
    caster=null
    overlay.style.removeProperty('--flash')
    overlay.style.removeProperty('--night')
    overlay.style.removeProperty('--frost')
  }
  clear()

  function play(obj,life,pose,delay=0){
    obj.visible=false
    scene.add(obj)
    timeline.push({obj,life,age:-delay,pose})
  }
  function floatItem(k,p){
    const {obj,mixer}=makePower[k]()
    for(const child of obj.children)if(child.name.endsWith('Stand'))child.visible=false
    play(obj,k===K.Thunder?.26:.74,(u,t,dt)=>{
      mixer.update(dt)
      point(obj,p,2.52+1.39*u)
      obj.scale.setScalar(1.63*pop(clamp(u*4))*clamp((1-u)*2.84))
      obj.rotation.y=k===K.Thunder?0:2*PI*u
    })
  }
  function stormCloud(p,source,blocked){
    actors[cast[p.id].rigIndex].cloud=.85
    const cloud=make('Nimbus'),bolt=make('Fork')
    const from={x:source.x,z:source.z}
    play(cloud,.85,(u,t)=>{
      const f=film.reduced?0:Math.pow(clamp(1-t/.215),2)
      cloud.position.set(p.x+(from.x-p.x)*f,4.21+.82*sin(PI*f)+.23*cos(15*t),p.z+(from.z-p.z)*f-.08)
      cloud.rotation.x=-.48
      cloud.scale.setScalar((1.12+.11*cos(21*t))*pop(clamp(t*10))*clamp((1-u)*3.5))
    })
    let struck=false
    play(bolt,.38,(u,t)=>{
      if(!struck){
        struck=true
        spray('Puff',p,6,.69,.73)
        if(!blocked)spray('smoke',p,4,2.11)
      }
      point(bolt,p,blocked?3.24:2.65)
      bolt.position.z+=.38
      bolt.rotation.y=.11*sin(25*t)
      const s=clamp((1-u)*3)
      bolt.scale.set(s*(.91+.24*sin(23*t)),s,s*(blocked?.76:1.26))
    },.18)
  }
  function arcs(p,life){
    for(let i=0;i<4;i++){
      const bolt=make('Fork')
      play(bolt,life,(u,t)=>{
        const a=i*PI/2+t*5
        bolt.position.set(p.x+1.38*cos(a),1.61+.45*sin(13*t+i),p.z+1.44*sin(a))
        bolt.rotation.set(-.43,a,.93*sin(17*t+i))
        bolt.scale.setScalar(.42*sin(PI*u))
      },.16)
    }
  }
  function scatterCargo(p,cargo){
    cargo.forEach((sku,i)=>{
      const prop=templates[sku].clone(),a=(p.id+i/cargo.length)*2*PI+.47
      const x=p.x+.63*sin(p.yaw),z=p.z+.63*cos(p.yaw)
      let gone=false
      play(prop,.6,(u,t)=>{
        prop.position.set(x+1.86*u*cos(a),1.38+2.67*u*(2.32-2*u),z+1.86*u*sin(a))
        prop.rotation.set(5*t,i+7*t,10*t)
        prop.scale.setScalar(.68*clamp((1-u)*4))
        if(u>.73&&!gone){
          gone=true
          spray('smoke',prop.position,3,prop.position.y,.71)
          spray('star',prop.position,3,prop.position.y,.94)
        }
      },.19)
    })
  }
  function popAt(p){
    const obj=make('Pop')
    const pos={x:p.x,z:p.z}
    play(obj,.36,u=>{
      point(obj,pos,1.46)
      obj.rotation.x=-.65
      obj.scale.setScalar(2.09*pop(clamp(u*4))*clamp((1-u)*2))
    })
    spray('Puff',p,12,1.02,1.22)
    spray('Plume',p,14,1.63)
  }
  function tumble(c,result){
    const {obj,mixer}=makePower[K.Chicken]()
    for(const o of obj.children)o.visible=o.name==='ChickenRun'
    const tired=result==='tired',bounce=result==='bounce'
    const body=new T.Group()
    body.add(obj)
    obj.position.y=-.75
    if(tired){
      const tongue=new T.Mesh(tongueGeo,tongueMat)
      tongue.scale.set(.064,.122,.055)
      tongue.position.set(0,-.185,.427)
      obj.getObjectByName('ChickenHead').add(tongue)
    }
    if(bounce||tired){
      for(let i=0;i<3;i++){
        const star=make('Pop')
        play(star,tired?1.16:.82,(u,t)=>{
          const a=2*PI*i/3+7*t
          star.position.copy(body.position)
          star.position.x+=.68*cos(a)
          star.position.y+=1.11
          star.position.z+=.68*sin(a)
          star.scale.setScalar(.19*sin(PI*u))
          star.rotation.set(-.5,0,6*t)
        })
      }
    }
    let faded=false
    play(body,tired?1.28:.86,(u,t,dt)=>{
      mixer.update(dt*(tired?.24:1.6))
      const d=tired?0:(bounce?2.72:1.62)*(1-(1-u)**2)
      const flight=clamp(u*1.44)
      const h=tired?.16*(1+sin(t*19))*(1-u):4*flight*(1-flight)*(bounce?2.38:1.76)
      body.position.set(c.x-sin(c.yaw)*d,1+h,c.z-cos(c.yaw)*d)
      body.rotation.set(tired?0:-2*PI*flight,tired?c.yaw*(1-clamp(4*u)):c.yaw+.17,tired?1.45*clamp((u-.55)*4):.32,'YXZ')
      if(!faded && u>.84){
        faded=true
        spray('Puff',body.position,5,.84,.81)
      }
      obj.scale.y=tired?1+.12*sin(19*t):.94+.11*cos(19*t)
      body.scale.setScalar(1.36*clamp((1-u)*5))
    })
  }
  const tongueGeo=new T.SphereGeometry(1,12,8)
  const tongueMat=new T.MeshStandardMaterial({color:0xff4663})
  function chase(m,c,p,r,dt){
    const d=Math.hypot(p.x-c.x,p.z-c.z),time=(r.tick-c.born)/HZ
    const charge=clamp((3.61-d)/1.23),lunge=clamp((2.17-d)/1.22)
    const tuck=charge*(1-lunge)
    const launch=clamp(time/.36)
    const jump=4*launch*(1-launch)
    m.mixer.update((1.43+charge*1.3)*dt)
    m.root.rotation.y=c.yaw
    m.obj.position.y=-.32+jump*.92-.19*tuck
    m.obj.rotation.set(.34*tuck+.25*lunge,film.reduced?0:launch*2*PI,.09*sin(time*19))
    m.obj.scale.set(1.38+.22*tuck,1.38-.26*tuck,1.38+.58*lunge)
    m.dust=(m.dust||0)-dt
    if(m.dust<=0){
      m.dust=.084
      spray('dust',c,3,.39)
      spray('Plume',c,1,.64,.48)
    }
    if(!m.lines){
      m.lines=new T.Group()
      for(let i=0;i<6;i++){
        const line=new T.Mesh(trailGeo,i%2?amber:honey)
        line.position.set(i<3?-.39:.39,.24+i%3*.19,-.73-(i%2)*.21)
        line.scale.set(.041,.042,.86)
        m.lines.add(line)
      }
      m.root.add(m.lines)
    }
    m.lines.visible=charge>.19
    m.lines.scale.z=.65+charge*.55
  }
  const trailGeo=new T.SphereGeometry(1,7,5)
  const amber=new T.MeshBasicMaterial({color:0xff7821})
  const honey=new T.MeshBasicMaterial({color:0xffd234})
  function event(e,local){
    const {kind,p}=e
    if(kind==='power'){
      if(e.power.kind===K.Ice){
        actors[cast[p.id].rigIndex].cast=.58
        floatItem(K.Ice,p)
        spray('Snowlace',p,13,1.51)
      }
      if(e.power.kind===K.Thunder){
        caster=p
        storm=1
        actors[cast[p.id].rigIndex].cast=.26
        floatItem(K.Thunder,p)
      }
      if(e.power.kind===K.Shield){
        const a=actors[cast[p.id].rigIndex]
        a.guard=a.block=0
        a.attack=null
      }
      return
    }
    if(kind==='chickenEnd'){
      if(e.result!=='tired')popAt(e.c)
      tumble(e.c,e.result)
      return
    }
    if(!p)return
    const a=actors[cast[p.id].rigIndex],me=p===local
    if(['blocked','peck','thaw','strike'].includes(kind))cast[p.id].react(kind)
    if(kind==='strike'){
      a.soot=1.83
      stormCloud(p,caster||p,false)
      scatterCargo(p,e.cargo)
      arcs(p,1.14)
    }
    if(kind==='freeze'){
      a.ice=0
      if(me)edge=iceTime
      spray('Snowlace',p,12,.9)
    }
    if(kind==='thaw'){
      spray('Icicle',p,17,1.67)
      spray('Snowlace',p,11,1.36)
      if(me)film.hit(-.5,.5,.04,.64)
    }
    if(kind==='blocked'){
      a.block=e.power===K.Thunder?.83:.57
      a.attack=e.power
      if(e.power===K.Thunder){
        stormCloud(p,caster||p,true)
        arcs(p,.83)
      }
      if(e.power===K.Ice){
        spray('Snowlace',p,15,1)
        for(let i=0;i<10;i++){
          const icicle=make('Icicle'),angle=2*PI*i/10
          play(icicle,.61,(u,t)=>{
            const d=1.37+Math.max(0,t-.27)*4.9
            icicle.position.set(p.x+d*cos(angle),1.17+.21*cos(i*3)+(d-1.37)*.73,p.z+d*sin(angle))
            icicle.scale.setScalar(.81*pop(clamp(t*9))*clamp((1-u)*2.76))
            icicle.rotation.set(.48*sin(angle),angle,-.48*cos(angle)+6*(d-1.37))
          })
        }
      }
      if(me && e.power!==K.Thunder)film.hit(.5,.45,0,.39)
    }
  }

  function step(r,dt,menu){
    if(menu)return
    const before=storm
    storm=Math.max(0,storm-dt)
    if(before>.82 && storm<=.82)film.hit(0,1,.10,1.46)
    const flash=film.reduced||storm>.82?0:.33*clamp((storm-.72)*10)
    overlay.style.setProperty('--flash',flash)
    edge=Math.max(0,edge-dt)
    overlay.style.setProperty('--night',storm?(film.reduced?.18:.39)*clamp((1-storm)*7)*clamp(storm*2):0)
    overlay.style.setProperty('--frost',clamp(edge*3)*(film.reduced?.55:1))
    for(let i=timeline.length-1;i>=0;i--){
      const q=timeline[i],t=q.age+=dt
      if(t<0)continue
      const obj=q.obj
      obj.visible=true
      obj.animate?.(dt)
      q.pose(clamp(t/q.life),t,dt)
      if(t>=q.life){obj.removeFromParent();timeline.splice(i,1)}
    }
    for(const p of r.players){
      const a=actors[cast[p.id].rigIndex],{cage,bubble,charm,alert}=a
      a.cloud=Math.max(0,a.cloud-dt)
      a.cast=Math.max(0,a.cast-dt)
      cast[p.id].labelLift=Math.max(2.24*clamp(a.cloud*5),1.79*clamp(a.cast*6))
      a.ice+=dt
      const remaining=p.frozen/HZ
      cage.visible=!!p.frozen
      if(cage.visible){
        if(Math.floor(a.ice*6)!==Math.floor((a.ice-dt)*6))spray('Snowlace',p,2,.67,.82)
        const grow=pop(clamp(a.ice/.24)),crack=clamp((.59-remaining)/.51)
        cage.scale.set(1.19,1.4*grow,1.47)
        cage.position.y=1.4*grow
        cage.rotation.z=.054*sin(36*a.ice)*crack
        a.cracks.forEach((o,i)=>o.visible=crack>i/3)
      }
      if(p.slow && Math.floor(a.ice*10)!==Math.floor((a.ice-dt)*10)){
        spray('Snowlace',p,2,.34,.7)
      }
      if(a.soot>0){
        if(Math.floor(a.soot*9)!==Math.floor((a.soot-dt)*9)&&a.soot<1.6)spray('smoke',p,1,2.42,.86)
        a.soot-=dt
        if(a.soot<=0)spray('ash',p,8,1.85,.61)
      }
      a.block=Math.max(0,a.block-dt)
      a.guard+=dt
      bubble.visible=charm.visible=!!p.guard||a.block>0
      if(bubble.visible){
        const u=1-clamp(a.block/.57)
        const squash=sin(PI*u*2.6)*(1-u)*(a.attack===K.Spill?1.51:1)
        const size=a.block?clamp((1-u)*4):pop(clamp(a.guard/.23))
        bubble.animate(dt)
        bubble.position.y=1.36
        bubble.scale.set(1.49+.35*squash,1.61-.51*squash,1.82+.16*squash).multiplyScalar(size)
        charm.animate(dt)
        charm.rotation.set(-.55,-p.yaw,0,'YXZ')
        charm.position.set(.87*cos(p.yaw),2.46+.071*sin(r.tick*.096),.87*sin(p.yaw))
        charm.scale.setScalar((a.block?.61:.34)*size)
        if(a.block<=.13 && a.block+dt>.13 && a.attack!==null){
          spray('heart',p,7,1.73)
          a.attack=null
        }
      }
      const chased=r.chickens.some(c=>c.target===p.id)
      a.hunt=chased?a.hunt+dt:0
      alert.visible=chased
      if(chased){
        alert.position.set(.85*cos(p.yaw),2.76+.16*sin(15*a.hunt),.85*sin(p.yaw))
        alert.rotation.set(-.58,-p.yaw,0,'YXZ')
        alert.scale.setScalar(.658+.096*sin(15*a.hunt))
      }
    }
    bits.step(dt)
  }
  return {step,clear,event,chase}
}
