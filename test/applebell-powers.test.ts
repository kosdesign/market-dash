import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { PowerKind as K, BLAST_RADIUS, BOMB_FUSE_SECONDS } from '../shared/powerups.ts'
import { createRace, HZ, PARK, tick, load } from '../design/applebell/race.js'
import { library } from '../design/applebell/powers/view.js'
import { avoidBomb, steerGoal } from '../design/applebell/powers/rules.js'

function practice(){
  const r=createRace([],[])
  r.nextPower=Infinity
  for(const p of r.players)p.bot=null
  return r
}
function add(r,kind,{x,z},life=21){
  r.powers.push({x,z,kind,id:++r.serial,born:r.tick,end:r.tick+life*HZ})
}
function run(r,n,input?){
  for(let i=0;i<n;i++)tick(r,input)
}

test('all six Blender items have independently animated, seamless loops',async()=>{
  const bytes=await readFile(new URL('../design/applebell/powers/Powers.glb',import.meta.url))
  const glb=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  const models=library(glb)
  assert.equal(models.length,Object.keys(K).length)
  let count=0
  for(const [i,make] of models.entries()){
    const {obj,mixer}=make()
    assert.equal(obj.name,Object.keys(K)[i])
    assert.ok(obj.getObjectByName(obj.name+'Stand'))
    if(i===K.Chicken)assert.ok(obj.getObjectByName('ChickenRun'))
    const pose=()=>{
      obj.updateMatrixWorld(true)
      const values:number[]=[]
      obj.traverse(o=>values.push(...o.matrixWorld.toArray()))
      return values
    }
    mixer.setTime(0)
    const start=pose()
    mixer.setTime(.53)
    assert.ok(pose().some((v,j)=>Math.abs(v-start[j])>.01),obj.name)
    for(const track of glb.animations.flatMap(c=>c.tracks).filter(t=>t.name.startsWith(obj.name))){
      count++
      assert.ok(obj.getObjectByName(track.name.split('.')[0]),track.name)
      assert.ok(track.validate())
      assert.ok(Math.abs(track.times.at(-1)-track.times[0]-2.4)<.0001)
      const n=track.getValueSize()
      for(let j=0;j<n;j++)assert.ok(Math.abs(track.values[j]-track.values.at(j-n))<.0001,track.name)
    }
  }
  assert.equal(count,glb.animations.flatMap(c=>c.tracks).length)
})

test('one pickup per contested spot and speed wears off after four seconds',()=>{
  const r=practice(), [p,q]=r.players
  p.x=8.4
  Object.assign(q,{x:p.x+1.65,z:p.z})
  add(r,K.Speed,{x:p.x+.825,z:p.z})
  tick(r)
  assert.equal(p.speed+q.speed,4*HZ)
  assert.equal(r.powers.length,0)
  assert.equal(r.events.filter(e=>e.kind==='power').length,1)
  r.human=q.speed?q.id:p.id
  run(r,HZ,{x:0,z:-1})
  assert.ok(Math.abs(r.players[r.human].vz+6.3)<.01)
  run(r,3*HZ)
  assert.equal(p.speed+q.speed,0)
})

test('ice pauses checkout, a guarded rival can still steer at half speed but cannot dash',()=>{
  const r=practice(), [p,q,caster]=r.players
  p.guard=9*HZ
  r.pads.push({x:q.x,z:q.z})
  q.order[0].state='cart'
  q.parked=PARK-1
  add(r,K.Ice,caster)
  tick(r)
  assert.equal(p.guard,0)
  assert.equal(p.slow,96)
  assert.equal(q.frozen,96)
  assert.equal(caster.frozen,0)
  run(r,HZ,{x:0,z:-1,dash:true})
  assert.equal(p.cooldown,0)
  assert.ok(Math.abs(p.vz+2.1)<.01)
  assert.equal(q.score,0)
  run(r,36)
  assert.equal(q.score,10)
  assert.equal(p.slow,0)
})

test('lightning preserves paid goods and caster, consumes one guard and interrupts delivery',()=>{
  const r=practice(), [p,q,caster]=r.players
  for(const a of [p,q,caster]){
    a.order[0].state='paid'
    a.order[1].state='cart'
    a.score=10
  }
  add(r,K.Shield,q)
  tick(r)
  assert.equal(q.guard,9*HZ)
  add(r,K.Thunder,caster)
  tick(r)
  assert.equal(q.guard,0)
  assert.equal(load(q).length,1)
  assert.equal(load(caster).length,1)
  assert.equal(p.stun,2*HZ)
  assert.deepEqual(p.order.map(s=>s.state),['paid','need','need'])
  assert.equal(p.score,10)
  const x=p.x
  run(r,2*HZ-1,{x:1,z:0,dash:true})
  assert.equal(p.x,x)
  assert.equal(p.cooldown,0)
  tick(r)
  assert.equal(p.stun,0)
  add(r,K.Thunder,caster)
  tick(r)
  assert.equal(load(q).length,0)
})

test('bomb cannot be collected, spills only inside the blast, drops return to their owner',()=>{
  const r=practice(), [p,q]=r.players
  Object.assign(q,{x:p.x+BLAST_RADIUS+.01,z:p.z})
  for(const a of [p,q])for(const slot of a.order)slot.state='cart'
  add(r,K.Spill,p,BOMB_FUSE_SECONDS)
  run(r,BOMB_FUSE_SECONDS*HZ-1)
  assert.equal(r.powers.length,1)
  assert.equal(load(p).length,3)
  tick(r)
  assert.equal(load(p).length,0)
  assert.equal(load(q).length,3)
  assert.equal(r.drops.length,3)
  const d=r.drops[0]
  assert.equal(d.end-r.tick,15*HZ)
  assert.equal(d.owner,p.id)
  Object.assign(p,{x:d.x,z:d.z})
  run(r,24)
  assert.equal(load(p).length,1)
  run(r,15*HZ)
  assert.equal(r.drops.length,0)
  assert.equal(r.events.filter(e=>e.kind==='blast').length,1)
})

test('chicken hits nearest rival once without taking cargo, shield cancels the hit',()=>{
  for(const shield of [false,true]){
    const r=practice(), [p,,,target]=r.players
    if(shield)target.guard=9*HZ
    target.order[0].state='cart'
    add(r,K.Chicken,p)
    tick(r)
    assert.equal(r.chickens[0].target,target.id)
    run(r,2*HZ)
    assert.equal(r.chickens.length,0)
    assert.equal(target.guard,0)
    assert.equal(load(target).length,1)
    assert.equal(r.events.filter(e=>e.kind==='peck').length,shield?0:1)
  }
})

test('bots take a useful shortcut, steer away from imminent blasts and leave distant items',()=>{
  const r=practice(), p=r.players[1], goal={x:18,z:6}
  add(r,K.Shield,{x:5,z:7})
  assert.equal(steerGoal(r,p,goal),goal)
  add(r,K.Speed,{x:18,z:13})
  assert.equal(steerGoal(r,p,goal),r.powers[1])
  add(r,K.Spill,{x:p.x,z:p.z-2},1)
  assert.equal(avoidBomb(r,p,Math.PI),0)
  p.guard=2*HZ
  assert.equal(avoidBomb(r,p,Math.PI),Math.PI)
})

test('full race respects the spawn cap and storm spacing, no lingering effects on replay',()=>{
  const r=createRace([],[],0,240,()=>.15)
  const seen=new Set(), storms:number[]=[]
  while(!r.finished){
    tick(r)
    assert.ok(r.powers.length<=5)
    for(const o of r.powers){
      seen.add(o.kind)
      if(o.born===r.tick && o.kind===K.Thunder)storms.push(o.born)
    }
    r.events.length=0
  }
  assert.equal(seen.size,6)
  assert.ok(storms.length>1)
  for(let i=1;i<storms.length;i++)assert.ok(storms[i]-storms[i-1]>=55*HZ)
  assert.deepEqual(createRace([],[]).powers,[])
})
