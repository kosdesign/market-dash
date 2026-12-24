import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { PowerKind as K } from '../shared/powerups.ts'
import { createRace, HZ, tick, load } from '../design/applebell/race.js'
import { attacks, prepare, cue } from '../design/applebell/impact/lab.js'
import { impactLibrary } from '../design/applebell/impact/library.js'
import { acting } from '../design/applebell/reactions/acting.js'

async function model(path:string){
  const b=await readFile(new URL('../design/'+path+'.glb',import.meta.url))
  return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'')
}

test('Blender effects have independent transforms, working loops and a clear shield and ice shell',async()=>{
  const glb=await model('applebell/impact/Impact')
  const make=impactLibrary(glb)
  for(const key of ['CandyIce','Icicle','Snowlace','Nimbus','Fork','Charm','Aegis','Pop','Puff','Plume','Alert']){
    const a=make(key),b=make(key)
    assert.notEqual(a,b)
    const pose=o=>{
      o.updateMatrixWorld(true)
      const values:number[]=[]
      o.traverse(m=>values.push(...m.matrixWorld.elements))
      assert.ok(values.every(Number.isFinite))
      return values
    }
    if(a.animate){
      a.animate(0)
      const first=pose(a),copy=pose(b)
      a.animate(.27)
      assert.notDeepEqual(pose(a),first)
      assert.deepEqual(pose(b),copy)
      a.animate(2.13)
      assert.ok(pose(a).every((v,i)=>Math.abs(v-first[i])<.001))
    }
  }
  const ice=make('CandyIce')
  for(let i=0;i<3;i++)assert.ok(ice.getObjectByName('Fissure'+i))
  assert.ok(ice.getObjectByName('IceWindow').material.transparent)
  assert.ok(make('Aegis').getObjectByName('Dome').material.transparent)
})

test('preview runs real hits, shield consumption and recovery from every seat on either side',()=>{
  for(const kind of attacks)for(const defend of [true,false])for(const shield of [true,false]){
    for(let seat=0;seat<4;seat++){
      const r=createRace([],[],seat)
      const pair=prepare(r,defend,shield,kind)
      const p=pair.target
      assert.equal((defend?p:pair.caster).id,seat)
      const cargo=load(p).map(slot=>slot.type)
      cue(r,kind,pair)
      tick(r)
      const mine=k=>r.events.filter(e=>e.kind===k && e.p===p)
      if(kind===K.Thunder){
        assert.equal(p.stun,shield?0:2*HZ)
        if(!shield)assert.deepEqual(mine('strike')[0].cargo,cargo)
      }
      if(kind===K.Ice){
        assert.equal(p.frozen,shield?0:96)
        assert.equal(p.slow,shield?96:0)
      }
      while(r.tick<=2*HZ)tick(r)
      assert.equal(mine('blocked').length,Number(shield))
      assert.equal(p.guard+p.stun+p.frozen+p.slow,0)
      assert.equal(mine('thaw').length,Number(kind===K.Ice&&!shield))
      if(kind===K.Chicken){
        const end=r.events.find(e=>e.kind==='chickenEnd')
        assert.equal(end.c.target,p.id)
        assert.equal(end.result,shield?'bounce':'tumble')
        assert.equal(mine('peck').length,Number(!shield))
      }
      const lost=!shield&&(kind===K.Spill||kind===K.Thunder)
      assert.equal(load(p).length,lost?0:cargo.length)
      assert.equal(r.drops.length,kind===K.Spill&&!shield?cargo.length:0)
      assert.equal(r.players.every(q=>q.score===0),true)
    }
  }
})

test('a chase has a seven-second fuse and expires without spending the target shield',()=>{
  const r=createRace([],[])
  const pair=prepare(r,true,true,K.Chicken)
  cue(r,K.Chicken,pair)
  tick(r)
  const c=r.chickens[0]
  assert.equal(c.end-c.born,7*HZ)
  r.tick=c.end-1
  tick(r)
  assert.equal(r.events.at(-1).result,'tired')
  assert.ok(pair.target.guard>0)
  assert.equal(r.chickens.length,0)
})

test('all four rigs reset after simultaneous power reactions, including mid-strike replay',async()=>{
  for(const name of ['Mochi','Pip','Boba','Miso']){
    const {scene,animations}=await model(name==='Mochi'?'mochi-mint/animated/Mochi':'friends/'+name)
    const rig=acting(scene,animations,name)
    const color=scene.getObjectByName(name+'_Body').material.color
    const clean=color.clone()
    for(const kind of ['strike','blocked','thaw','peck'])rig.react(kind)
    for(let i=0;i<27;i++)rig.step('Stunned',1/HZ)
    assert.ok(color.r<clean.r*.3)
    scene.updateMatrixWorld(true)
    scene.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
    rig.reset()
    rig.step('Idle',1/HZ)
    assert.deepEqual(color,clean)
    assert.equal(scene.position.y,0)
  }
})
