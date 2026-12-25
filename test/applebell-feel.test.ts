import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Group, Object3D, Vector3 } from 'three'
import { createRace, tick, HZ } from '../design/applebell/race.js'
import { acting } from '../design/applebell/reactions/acting.js'
import { suspension } from '../design/applebell/feel/cart.js'
import { cameraFeel, finishTime } from '../design/applebell/feel/camera.js'

function track(){
  const r=createRace([],[])
  for(const q of r.players)q.bot=null
  r.nextPower=Infinity
  const p=Object.assign(r.players[0],{x:6,z:6,yaw:Math.PI/2})
  return {r,p}
}
const right={x:1,z:0}
test('a full cart carries more sideways momentum, brakes further and keeps its top speed',()=>{
  const empty=track(),full=track()
  for(const item of full.p.order)item.state='cart'
  for(const {r} of [empty,full])tick(r,right)
  assert.ok(full.p.vx<empty.p.vx)
  for(const {r,p} of [empty,full]){
    p.vx=4.2
    tick(r,right)
    assert.equal(p.vx,4.2)
    tick(r,{x:0,z:1})
    for(let i=0;i<15;i++)tick(r)
    assert.equal(p.vx,0)
  }
  assert.ok(full.p.x>empty.p.x)
})

test('dash rebounds off a shelf or cart exactly once and only spills another shopper’s cargo',()=>{
  for(const wall of [false,true]){
    const {r,p}=track()
    const q=r.players[1]
    if(wall)Object.assign(p,{x:10.25,z:10.73})
    else Object.assign(q,{x:8.46,z:6,yaw:-Math.PI/2})
    p.order[0].state=q.order[0].state='cart'
    tick(r,{...right,dash:true})
    const impulses=r.events.filter(e=>e.kind===(wall?'wall':'impact'))
    assert.equal(impulses.length,1)
    assert.ok(impulses[0].hard && p.vx<0)
    assert.equal(p.dash,0)
    assert.equal(r.drops.length,wall?0:1)
    assert.equal(p.order[0].state,'cart')
    assert.equal(q.order[0].state,wall?'cart':'need')
  }
})

for(const name of ['Mochi','Pip','Boba','Miso']){
  test(name+' rolls by actual displacement, banks with grounded axles and holds the moving grip',async()=>{
    const file=name==='Mochi'?'mochi-mint/animated/Mochi':'friends/'+name
    const bytes=await readFile(new URL('../design/'+file+'.glb',import.meta.url))
    const {scene:model,animations}=await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
    const bone=k=>model.getObjectByName(k)
    model.scale.setScalar(1.11)
    model.position.z=-.68
    const rig=acting(model,animations,name),cart=suspension(model)
    const wheels=['WheelFrontL','WheelFrontR','WheelRearL','WheelRearR'].map(bone)
    const p={x:6,z:6,yaw:0,vx:0,vz:0}
    const anchor=new Group()
    anchor.add(model)
    cart.remember(p)
    function step(){
      cart.step(p)
      rig.step('Run',1/HZ,0,true,cart)
      anchor.rotation.y=p.yaw
      anchor.position.set(p.x,.304,p.z)
      anchor.updateMatrixWorld(true)
    }
    step()
    for(const w of wheels)assert.ok(w.quaternion.angleTo(new Object3D().quaternion)<.0001)
    p.z+=.1271*model.scale.x
    step()
    for(const w of wheels)assert.ok(Math.abs(w.rotation.x-1)<.0001)
    const home=wheels[0].getWorldPosition(new Vector3()).y
    for(let i=0;i<7;i++){
      p.yaw+=.16
      p.vx=4*Math.sin(p.yaw)
      p.vz=4*Math.cos(p.yaw)
      p.x+=p.vx/HZ
      p.z+=p.vz/HZ
      step()
      for(const w of wheels)assert.ok(Math.abs(w.getWorldPosition(new Vector3()).y-home)<.00001)
      for(const side of ['L','R']){
        const hand=bone('Grip'+side).getWorldPosition(new Vector3())
        const wrist=bone('Arm'+side).localToWorld(new Vector3(0,Math.hypot(.033,.534,.146),0))
        assert.ok(hand.distanceTo(wrist)<.0001)
      }
    }
    assert.ok(Math.abs(bone('Cart').rotation.y)>.015)
    assert.ok(wheels[0].quaternion.angleTo(wheels[1].quaternion)>.2)
    assert.ok(wheels[0].quaternion.angleTo(wheels[2].quaternion)>.1)
    p.vx=p.vz=0
    step()
    assert.ok(Math.abs(bone('Cart').rotation.x)>.01)
    for(let i=0;i<120;i++)step()
    assert.ok(Math.abs(bone('Cart').rotation.x)<.0001)
    const stopped=wheels[0].quaternion.clone()
    step()
    assert.ok(stopped.angleTo(wheels[0].quaternion)<.0001)
    const bag=new Group(),bread=new Object3D(),milk=new Object3D()
    bag.add(bread,milk)
    cart.add(bread,3)
    cart.add(milk,2)
    cart.jolt(p,1,0,1)
    for(let i=0;i<6;i++)step()
    assert.ok(milk.position.y>0 && bread.position.y>milk.position.y)
    for(let i=0;i<96;i++)step()
    assert.equal(bread.position.y,0)
    assert.equal(milk.position.y,0)
    assert.ok(Math.abs(wheels[0].getWorldPosition(new Vector3()).y-home)<.00001)
    cart.reset()
    rig.reset()
  })
}

test('opening zoom and strong impacts affect the world only, with three ticks of hit stop',()=>{
  const world={style:{transform:''}},toggle={setAttribute(){},onclick:()=>{}}
  const hud={classList:{remove(){},toggle(){}},style:{removeProperty(){},setProperty(){}}}
  const film=cameraFeel(world,hud,toggle,{matches:false,addEventListener(){}})
  const {r}=track()
  film.frame(r,HZ)
  assert.match(world.style.transform,/scale\(1\.0/)
  r.tick=HZ
  film.frame(r,0)
  assert.equal(world.style.transform,'')
  film.hit(1,0)
  assert.equal(film.advance(2/HZ),0)
  film.frame(r,0)
  assert.match(world.style.transform,/translate/)
  assert.ok(Math.abs(film.advance(2/HZ)-1/HZ)<1e-8)
  film.advance(.5)
  film.frame(r,0)
  assert.equal(world.style.transform,'')
  toggle.onclick()
  film.hit(0,1)
  assert.equal(film.advance(.1),.1)
  film.frame(r,0,.35)
  assert.equal(world.style.transform,'')
})

test('slow finish eases into normal playback and respects reduced motion',()=>{
  assert.ok(finishTime(.3)<.1)
  assert.ok(Math.abs(finishTime(1.1)-finishTime(1)-.1)<1e-8)
  assert.equal(finishTime(.33,true),.33)
  for(let i=0;i<150;i++)assert.ok(finishTime((i+1)/60)>finishTime(i/60))
})

test('market intro frames each landmark and skips camera motion when reduced',()=>{
  const world={style:{transform:''}},toggle={setAttribute(){},onclick:()=>{}}
  const hud={classList:{remove(){},toggle(){}},style:{removeProperty(){},setProperty(){}}}
  const film=cameraFeel(world,hud,toggle,{matches:false,addEventListener(){}})
  const {r}=track()
  film.frame(r,3*HZ,0,1)
  assert.match(world.style.transform,/2%\) scale\(1\.41\)/)
  film.frame({...r,moonberry:true},3*HZ,0,1)
  assert.match(world.style.transform,/4%\) scale\(1\.41\)/)
  film.frame({...r,tick:HZ},0)
  assert.equal(world.style.transform,'')
  toggle.onclick()
  film.frame(r,3*HZ,0,1)
  assert.equal(world.style.transform,'')
})
