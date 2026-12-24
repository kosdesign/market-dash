import * as T from 'three'
import { cartBones } from '../feel/cart.js'
import { starGeometry } from '../motion.js'

// Each take uses the skinned Blender action for footwork and hand placement.
// Facial acting and secondary motion are layered on the sampled pose.
export const takes={
  Pickup:['Pickup','Pickup',1.48,.23],
  Full:['Full list','Checkout',1.55,.41],
  Dash:['Dash','Dash',2.5,.19],
  Hit:['Hit','Hit',2.1,.17],
  Spill:['Spill','Idle',1.4,.46],
  Panic:['Panic','Run',1.68,.24],
  Stunned:['Stunned','Stunned',1,.34],
  Frozen:['Frozen','Frozen',1,.64],
  Lost:['Loss','Idle',.92,.69],
  Celebrate:['Win','Celebrate',1,.69]
}
const {sin,cos,PI}=Math
const clamp=x=>Math.max(0,Math.min(1,x))
const round=new T.SphereGeometry(1,14,10)
const gem=starGeometry()
const bright=color=>new T.MeshBasicMaterial({color})
const milk=bright(0xffffff),gold=bright(0xffe051)
const mist=new T.MeshBasicMaterial({color:0xf4ffff,transparent:true,opacity:.73,depthWrite:false})
const water=new T.MeshPhongMaterial({color:0x59dfff,emissive:0x005d90,shininess:65})
const drop=new T.LatheGeometry([[0,-1],[.42,-.88],[.61,-.57],[.63,-.24],[.49,.18],[0,1.12]]
  .map(([x,y])=>new T.Vector2(x,y)),16)

function accent(head,geometry,material){
  const obj=new T.Mesh(geometry,material)
  head.add(obj)
  obj.visible=false
  return obj
}
function droplet(head){
  const o=accent(head,drop,water)
  o.rotation.x=PI/2
  const shine=new T.Mesh(round,milk)
  shine.position.set(-.22,-.17,.56)
  shine.scale.set(.125,.237,.098)
  o.add(shine)
  return o
}

export function acting(model,animations,name){
  const mixer=new T.AnimationMixer(model)
  const actions=Object.fromEntries(animations.map(a=>[a.name,mixer.clipAction(a)]))
  const face=model.getObjectByName(name+'_Face')
  const {morphTargetInfluences:weights,morphTargetDictionary:keys}=face
  const head=model.getObjectByName('Head')
  const breath=Array.from({length:3},()=>accent(head,round,mist))
  const sides=[-1,1].map(s=>({
    s,tear:droplet(head),sweat:droplet(head),
    glint:accent(head,gem,gold),flash:accent(head,gem,milk)
  }))
  const body=model.getObjectByName(name+'_Body')
  body.material=body.material.clone()
  const tint=body.material.color.clone()
  const accents=new Map()
  const extra=[...cartBones,'Hips','Chest','ArmL','ArmR','LegL','LegR','Head','Cap','Shell','Tail','Tuft','Goggles','Streamer','Bow','EarL','EarR','Purse']
    .map(k=>model.getObjectByName(k)).filter(Boolean)
  const bones=Object.fromEntries(extra.map(b=>[b.name,b]))
  const base=extra.map(b=>({q:b.quaternion.clone(),p:b.position.clone(),s:b.scale.clone()}))
  const hasTail=['Pip','Taro','Sunny'].includes(name)
  const tempo={Mochi:1,Pip:1.09,Boba:.925,Miso:1.04,Taro:.99,Sunny:1.07}[name]
  const limbs=[]
  for(const side of ['L','R']){
    limbs.push([bones['Arm'+side],model.getObjectByName('Grip'+side)])
    limbs.push([bones['Leg'+side],model.getObjectByName('Foot'+side)])
  }
  const axis=new T.Vector3(),target=new T.Vector3(),delta=new T.Quaternion()
  // Mirror the Blender Stretch To constraints for the extra weight shifts.
  // The grips and shoes stay pinned to their original animation targets.
  function crouch(depth,lean){
    bones.Hips.position.z-=depth
    bones.Chest.rotateX(lean)
    stretch()
  }
  function stretch(){
    for(const [limb,end] of limbs){
      end.getWorldPosition(target)
      limb.parent.worldToLocal(target).sub(limb.position)
      const length=target.length()
      if(length<.001)continue
      axis.set(0,1,0).applyQuaternion(limb.quaternion)
      delta.setFromUnitVectors(axis,target.divideScalar(length))
      limb.quaternion.premultiply(delta)
      limb.scale.y=length/(limb.name.startsWith('Arm')?Math.hypot(.033,.534,.146):Math.hypot(.022,.275))
    }
  }
  const original=weights.slice()
  let active,expression,time=0
  // Tracks with an unchanged value may not be rewritten by Three's mixer.
  // Restore before sampling so a held pose never accumulates rotation.
  function restore(){
    extra.forEach((b,i)=>{
      b.quaternion.copy(base[i].q)
      b.position.copy(base[i].p)
      b.scale.copy(base[i].s)
    })
    for(let i=0;i<weights.length;i++)weights[i]=original[i]
  }
  function reset(){
    restore()
    mixer.stopAllAction()
    active=expression=null
    accents.clear()
    body.material.color.copy(tint)
    model.position.y=0
    for(const o of breath)o.visible=false
    for(const {tear,sweat,glint,flash} of sides)tear.visible=sweat.visible=glint.visible=flash.visible=false
  }
  function step(mood,dt,offset=0,moving=false,cart=null){
    restore()
    const [,clip,speed]=takes[mood] || [null,mood,1]
    const action=actions[moving && mood==='Spill'?'Run':clip]
    if(expression!==mood)time=0
    if(action!==active){
      action.reset().play()
      if(active)action.crossFadeFrom(active,.105,false)
      else action.time=offset
      active=action
    }
    expression=mood
    time+=dt*tempo
    action.timeScale=speed*tempo
    mixer.update(dt)
    extra.forEach((b,i)=>{
      base[i].q.copy(b.quaternion)
      base[i].p.copy(b.position)
      base[i].s.copy(b.scale)
    })
    for(let i=0;i<weights.length;i++)original[i]=weights[i]
    const t=time,beat=sin(t*16),soft=sin(t*6.3)
    const fear=mood==='Panic', sad=mood==='Spill'||mood==='Lost'
    const win=mood==='Celebrate', happy=win||mood==='Full'||mood==='Pickup'
    const fade=clamp(t*11)
    const set=(key,value)=>{const i=keys[key];weights[i]+=fade*(value-weights[i])}
    function eyes(blink,joy=0){
      for(const side of ['L','R']){
        set('Blink.'+side,blink)
        set('Joy.'+side,joy)
      }
    }
    function mouth(shape){
      for(const key of ['Laugh','Chill','Amazed','Smile'])set(key,Number(shape===key))
    }
    const turn=(bone,x,y=0,z=0)=>{
      if(!bone)return
      bone.rotateX(x*fade)
      bone.rotateY(y*fade)
      bone.rotateZ(z*fade)
    }
    if(happy){
      const grin=mood==='Pickup'?clamp((t-.29)*9):clamp((t-.14)*8)
      if(!win){
        eyes(0,grin)
        mouth('Laugh')
        set('LookUp',0)
        set('BrowRaise',.72)
      }
      if(win){
        // A tilting cap, a double bounce, a side-to-side waddle and a bow.
        if(name==='Mochi')turn(head,-.12,.21*soft,.3*sin(t*4))
        if(hasTail)turn(head,-.07+.15*beat,.16*soft,-.22*soft)
        if(name==='Boba')turn(head,-.04,0,.24*sin(10*t))
        if(name==='Miso')turn(head,-.1+.26*clamp(sin(t*7)),.27*sin(t*5))
      }else turn(head,-.085-.055*beat,.14*soft)
    }else if(sad){
      const whimper=sin(24*t), sob=mood==='Spill'
      mouth('Chill')
      const slump=sob?0:clamp((t-.1)*3)*(.74+.26*sin(t*5.3))
      crouch(fade*(.019*whimper+.135*slump),.14*slump)
      eyes(sob?.09+.22*clamp(whimper):clamp((slump-.62)*3.2))
      set('BrowRaise',0)
      set('LookDown',sob?.6:0)
      set('LookLeft',0)
      set('LookRight',0)
      turn(head,(sob?.11:.19)+.042*whimper,.105*soft,.062*beat)
    }else if(fear){
      crouch(.028*beat*fade,-.093*fade)
      mouth('Amazed')
      eyes(0)
      set('BrowRaise',1)
      set('LookLeft',clamp(soft))
      set('LookRight',clamp(-soft))
      turn(head,-.19+.075*beat,.11*beat,.51*soft)
    }else if(mood==='Dash'){
      set('Focus',.98)
      mouth('Smile')
      turn(head,-.09,.04*beat)
    }else if(mood==='Hit'){
      eyes(0)
      mouth('Amazed')
      set('BrowRaise',1)
    }else if(mood==='Frozen'){
      turn(head,.03*sin(52*t),.053*cos(49*t))
    }

    for(let i=0;i<breath.length;i++){
      const puff=breath[i],u=(t*1.9+i*.14)%1
      puff.visible=mood==='Frozen'
      if(!puff.visible)continue
      puff.position.set(.12*u-.04*i,-.68-.39*u,.214+.17*u*u)
      puff.scale.setScalar(.063*sin(u*PI))
    }
    const bounce=happy?.31*beat:fear?.31*sin(21*t):sad?-.24+.045*beat:0
    if(name==='Mochi'){
      turn(bones.Cap,bounce*.71,win?.28*soft:.2*bounce)
      turn(bones.Shell,0,bounce*.32)
    }else if(hasTail){
      turn(bones.Tail,bounce,0,happy?.62*sin(12*t):bounce)
      turn(bones.Tuft,bounce)
    }else if(name==='Boba'){
      turn(bones.Goggles,bounce*.31,.24*bounce)
      turn(bones.Streamer,bounce,0,bounce*1.2)
      if(win||fear)turn(head,0,.2*sin(13*t))
    }else{
      turn(bones.Bow,bounce*.64,-bounce*.63)
      turn(bones.Purse,.8*bounce)
    }
    if(cart){
      const lean=cart.apply()
      bones.Chest.rotateY(lean)
      bones.Head.rotateY(-.31*lean)
      stretch()
    }
    // Short overrides are in seconds, independent of each shopper's tempo.
    body.material.color.copy(tint)
    model.position.y=0
    for(const [kind,age] of accents){
      const a=age+dt
      accents.set(kind,a)
      const duration={strike:2,thaw:.53,blocked:.72,peck:.48}[kind]
      if(a>=duration){accents.delete(kind);continue}
      const u=a/duration
      if(kind==='strike'){
        const shock=clamp((a-.14)*19)*clamp((1.95-a)*3.1)
        const flail=clamp((a-.13)*8)*clamp((1.58-a)*3)
        body.material.color.multiplyScalar(1-.86*shock)
        const pop=clamp((a-.16)/.56)
        const launch=4*pop*(1-pop)
        model.position.y=.19*launch
        eyes(0)
        set('BrowRaise',1)
        mouth('Amazed')
        turn(head,-.13*launch,.11*sin(43*a)*shock,.35*sin(34*a)*shock*clamp((a-1.32)*6))
        if(name==='Mochi'){
          bones.Cap.position.z+=.489*launch
          bones.Cap.rotateY(.32*shock+.25*launch)
        }else if(hasTail){
          bones.Tail.scale.multiplyScalar(1+.76*flail)
          bones.Tail.rotateX(.33*flail)
          bones.Tuft.scale.z*=1+.46*flail
        }else if(name==='Boba'){
          bones.Goggles.rotateY(.46*flail)
          bones.Goggles.position.z+=.1*launch
        }else{
          for(const s of [-1,1]){
            const ear=s===1?bones.EarL:bones.EarR
            ear.rotateY(-s*(2.09+.15*sin(36*a))*flail)
          }
        }
      }else if(kind==='blocked'){
        eyes(0)
        set('Joy.R',clamp(sin(PI*u)*1.3))
        mouth('Smile')
        turn(head,-.1,.24*sin(PI*u))
      }else if(kind==='thaw'){
        model.position.y=.24*sin(PI*u)
        turn(head,-.15*sin(PI*u),0,.41*sin(PI*u*5)*sin(PI*u))
        eyes(0,clamp(sin(PI*u)))
        mouth('Laugh')
      }else if(kind==='peck'){
        model.position.y=.23*sin(PI*u)
        turn(head,-.22*sin(PI*u),.27*sin(PI*u*2))
        mouth('Amazed')
      }
    }
    const glitter=happy && ['Joy.L','Joy.R','Blink.L','Blink.R'].every(k=>weights[keys[k]]<.25)
    for(const {s,tear,glint,flash,sweat} of sides){
      const ear=s===1?bones.EarL:bones.EarR
      const swing=happy||fear?sin(17*t-.42*s)*.17:0
      const flap=sad?(name==='Miso'?.17:.61):-bounce+swing
      turn(ear,bounce*.44,s*flap,s*.4*bounce)
      glint.visible=glitter
      flash.visible=happy||mood==='Hit'
      if(glitter){
        glint.position.set(s*.271,-.573,.47)
        glint.rotation.set(1.51,0,.2*soft)
        glint.scale.setScalar((.066+.015*beat)*fade)
      }
      if(flash.visible){
        flash.position.set(s*(.69+.05*soft),-.15,.69+.105*s*beat)
        flash.rotation.set(1.43,0,.31*soft)
        flash.scale.setScalar((.092+.042*s*soft)*fade)
      }
      tear.visible=sad
      sweat.visible=fear
      if(sad){
        const u=(t*1.61+(s+1)*.27)%1
        tear.position.set(s*(.292+.049*u),-.529-.041*u,.347-.283*u**3)
        tear.scale.setScalar(fade*(.052+.05*u)*clamp(6*(1-u)))
      }
      if(fear){
        const u=(t*2.9+(s+1)*.25)%1
        sweat.position.set(s*(.54+.29*u),-.26,.53+.33*u-.37*u*u)
        sweat.rotation.z=s*.87
        sweat.scale.setScalar(.129*sin(PI*u))
      }
    }
  }
  return {step,reset,react(kind){accents.set(kind,0)}}
}

// Timed flourishes never interrupt a hard stun or a physics response.
export function reactionState(){
  let until=0,cue='',priority=0
  function trigger(kind,tick,length,weight){
    if(tick<until && weight<priority)return
    cue=kind
    until=tick+length
    priority=weight
  }
  function event(e,tick){
    if(e.kind==='spill'||e.kind==='bombHit' && e.count)trigger('Spill',tick,90,4)
    if(e.kind==='peck'||e.kind==='bombHit' && !e.count)trigger('Hit',tick,32,3)
    if(e.kind==='pay')trigger(e.complete?'Full':'Pickup',tick,e.complete?54:39,3)
    if(e.kind==='power'||e.kind==='blocked')trigger('Pickup',tick,38,1)
    if(e.kind==='pickup'){
      const full=e.p.order.every(s=>s.state!=='need')
      trigger(full?'Full':'Pickup',tick,full?54:39,full?2:1)
    }
  }
  function pose(p,r){
    if(p.frozen)return 'Frozen'
    if(p.stun)return 'Stunned'
    if(p.hit)return 'Hit'
    if(p.dash)return 'Dash'
    if(r.tick<until && priority>=3)return cue
    if(r.chickens.some(c=>c.target===p.id))return 'Panic'
    if(r.tick<until)return cue
    if(p.parked)return 'Checkout'
    return Math.hypot(p.vx,p.vz)>.25?'Run':'Idle'
  }
  return {pose,event,reset(){until=0}}
}
