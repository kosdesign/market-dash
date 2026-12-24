import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Scene, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { acting, takes, reactionState } from '../design/applebell/reactions/acting.js'
import { effects } from '../design/applebell/reactions/effects.js'
import { createRace, tick } from '../design/applebell/race.js'
import { PowerKind } from '../shared/powerups.ts'

for(const name of ['Mochi','Pip','Boba','Miso']){
  test(name+' can alternate all reactions, keeping expressive face weights and attached limbs',async()=>{
    const file=name==='Mochi'?'mochi-mint/animated/Mochi':'friends/'+name
    const bytes=await readFile(new URL('../design/'+file+'.glb',import.meta.url))
    const {scene,animations}=await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
    const rig=acting(scene,animations,name)
    const bone=k=>scene.getObjectByName(k)
    const face=bone(name+'_Face')
    const weight=k=>face.morphTargetInfluences[face.morphTargetDictionary[k]]
    const position=new Vector3(),end=new Vector3()
    const limbs=[]
    for(const side of ['L','R']){
      for(const [joint,target] of [['Arm','Grip'],['Leg','Foot']]){
        const start=bone(joint+side),tip=bone(target+side)
        const length=start.worldToLocal(tip.getWorldPosition(end)).length()
        limbs.push({start,tip,length})
      }
    }
    const sample=()=>{
      scene.updateMatrixWorld(true)
      return [...bone('Head').matrixWorld.elements,...face.morphTargetInfluences]
    }
    rig.step('Idle',.1)
    const baseline=sample()
    for(const mood of Object.keys(takes)){
      let changed=false
      for(let i=0;i<55;i++){
        rig.step(mood,1/60,0,i>30)
        const pose=sample()
        assert.ok(pose.every(Number.isFinite),mood)
        assert.ok(face.morphTargetInfluences.every(v=>v>=-.00001 && v<1.00001))
        changed ||= pose.some((v,k)=>Math.abs(v-baseline[k])>.04)
        if(['Panic','Lost','Spill'].includes(mood)){
          for(const {start,tip,length} of limbs){
            start.localToWorld(position.set(0,length,0))
            assert.ok(position.distanceTo(tip.getWorldPosition(end))<.0001,mood+' '+start.name)
          }
        }
      }
      assert.ok(changed,mood)
      if(mood==='Panic')assert.ok(weight('Amazed')>.9)
      if(mood==='Dash')assert.ok(weight('Focus')>.9)
      if(mood==='Full')assert.ok(weight('Joy.L')>.9)
      if(mood==='Lost')assert.ok(weight('Chill')>.9)
    }
    rig.reset()
    rig.step('Idle',.1)
    assert.ok(sample().every((v,k)=>Math.abs(v-baseline[k])<.00001))
  })
}

test('reaction priority follows actual shopping, collisions, chicken, freeze and recovery',()=>{
  const r=createRace([],[])
  const p=r.players[0], state=reactionState()
  r.nextPower=Infinity
  r.players.forEach(q=>q.bot=null)
  const pose=()=>state.pose(p,r)
  for(const {type} of p.order){
    r.goods.push({type,x:p.x,z:p.z,ready:0})
    tick(r)
    for(const e of r.events)if(e.p===p)state.event(e,r.tick)
    r.events.length=0
    assert.equal(pose(),p.order.some(s=>s.state==='need')?'Pickup':'Full')
  }
  r.chickens.push({target:p.id,x:p.x+4,z:p.z,end:500})
  assert.equal(pose(),'Panic')
  p.dash=2
  assert.equal(pose(),'Dash')
  p.hit=9
  assert.equal(pose(),'Hit')
  state.event({kind:'spill',p},r.tick)
  p.hit=p.dash=0
  assert.equal(pose(),'Spill')
  const q=r.players[1]
  r.powers.push({kind:PowerKind.Ice,x:q.x,z:q.z,end:90})
  tick(r)
  assert.equal(pose(),'Frozen')
  for(let i=0;i<97;i++)tick(r)
  assert.equal(pose(),'Idle')
  state.event({kind:'pay',complete:true,p},r.tick)
  assert.equal(pose(),'Full')
  state.reset()
  assert.equal(pose(),'Idle')
})

test('four simultaneous impacts, thawing, colored trails and confetti have a bounded lifetime',()=>{
  const scene=new Scene()
  const fx=effects(scene)
  const r=createRace([],[])
  const visible=()=>scene.children.reduce((n,b)=>n+b.count,0)
  for(const p of r.players){
    fx.follow(p,'#3366ff','Frozen',.016)
    p.vz=8
    fx.follow(p,'#3366ff','Dash',.016)
    fx.event({kind:'impact',a:p,b:p,hard:true})
    fx.event({kind:'pay',p,complete:true})
  }
  fx.step(.02)
  assert.ok(visible()>150)
  for(const batch of scene.children){
    assert.ok(batch.count<=batch.instanceMatrix.count)
    assert.ok(batch.instanceMatrix.array.every(Number.isFinite))
  }
  fx.step(2)
  assert.equal(visible(),0)
  fx.event({kind:'strike',p:r.players[0]})
  fx.step(.01)
  assert.ok(visible()>0)
  fx.clear()
  assert.equal(visible(),0)
})
