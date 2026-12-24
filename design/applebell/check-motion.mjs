// Run after bake.py to check the exported loop and event offsets without WebGL.
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { marketMotion } from './motion.js'

const bytes=await readFile(new URL('../../output/applebell/Market.glb',import.meta.url))
const {scene,animations}=await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const byName=name=>scene.getObjectByName(name)
const goods=scene.children.filter(o=>o.name.startsWith('Pickup')).map(obj=>({obj,delay:0}))
const scale=byName('Apple_scale')
assert.equal(goods.length,12)
assert.equal(scene.children.filter(o=>o.name.startsWith('Bunny_till')).length,3)
const motion=marketMotion(scene,animations,goods,scale)
const tracks=animations.flatMap(clip=>clip.tracks)
const seen=new Set()
for(const track of tracks){
  assert.ok(track.validate())
  assert.ok(Math.abs(track.times.at(-1)-8)<.00001,track.name)
  const size=track.getValueSize()
  for(let i=0;i<size;i++){
    assert.ok(Math.abs(track.values[i]-track.values.at(i-size))<.0001,track.name)
  }
  const name=track.name.split('.')[0]
  assert.ok(byName(name),name)
  seen.add(name)
}
const points=goods.map(g=>g.obj.position.clone())
function pose(){
  scene.updateMatrixWorld(true)
  return [...seen].flatMap(name=>byName(name).matrixWorld.toArray())
}
motion.step(0,false,-1,0)
const start=pose()
for(let i=0;i<240;i++){
  motion.step(1/30,false,-1,0)
  assert.ok(pose().every(Number.isFinite))
  goods.forEach((g,j)=>assert.ok(points[j].equals(g.obj.position)))
}
const drift=pose().reduce((max,x,j)=>Math.max(max,Math.abs(x-start[j])),0)
assert.ok(drift<.0001,drift)
for(let lane=0;lane<3;lane++){
  motion.pay(lane)
  motion.step(.24,false,-1,0)
  for(let i=0;i<3;i++) assert.equal(byName('Bunny'+(i+1)).parent.position.y>0,i===lane)
  motion.reset()
  motion.step(0,false,-1,0)
  assert.ok(pose().every((x,i)=>Math.abs(x-start[i])<.0001))
}
// A pickup can be in flight when control moves to another character.
const firstCart=goods[1].item
const nextCart=goods[2].item
let target=firstCart
motion.collect(goods[0],()=>target)
assert.equal(firstCart.visible,false)
motion.step(.2,false,-1,0)
firstCart.visible=true
target=nextCart
motion.step(.1,false,-1,0)
assert.equal(nextCart.visible,false)
motion.step(.15,false,-1,0)
assert.ok(firstCart.visible && nextCart.visible)
assert.equal(byName('FlyingItem'),undefined)
console.log(seen.size,'animated nodes,',tracks.length,'tracks, 12 fixed stands, 3 checkout reactions. Max loop drift',drift)
