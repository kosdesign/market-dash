import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import cues from '../design/applebell/sound/cues.json' with {type:'json'}
import { voiceLayers } from '../design/applebell/sound/mixer.js'
import { director } from '../design/applebell/sound/director.js'
import { prepare,cue,attacks } from '../design/applebell/impact/lab.js'
import { createRace,tick,HZ } from '../design/applebell/race.js'
import { PowerKind as K } from '../shared/powerups.ts'

function fixture(){
  const log:any[]=[]
  const record=kind=>(...args)=>log.push([kind,...args])
  const sound=director(Object.fromEntries(['reset','play','loop','voice','end','rush'].map(k=>[k,record(k)])))
  return {sound,log,count:name=>log.filter(a=>a[0]===name||a[1]===name).length}
}
test('offline audio has three bundled MP3 files and five calls for each shopper',async()=>{
  for(const file of ['Applebell','FinalDash','Calls']){
    const data=await readFile(new URL('../design/applebell/sound/'+file+'.mp3',import.meta.url))
    assert.ok(data.length>50000)
    assert.equal(data.subarray(0,3).toString(),'ID3')
  }
  for(let i=0;i<6;i++)for(const mood of ['hello','happy','ouch','sad','panic']){
    const layers=voiceLayers(i,mood)
    assert.equal(new Set(layers.map(l=>l.key)).size,i<4?1:2)
    assert.equal(layers.reduce((sum,l)=>sum+l.level,0),1)
    for(const {key,rate,level} of layers){
      assert.ok(key.endsWith(mood) && rate>0 && level>0)
      const [start,duration,speed]=cues[key]
      assert.ok(start>0 && duration>0 && speed>0)
    }
  }
})

test('the lab uses the arena sound director, with one global hit and priority for the defender',()=>{
  for(const kind of attacks)for(const guard of [false,true])for(let id=0;id<4;id++){
    const race=createRace([],[],id)
    const {sound,log,count}=fixture()
    sound.reset('lab')
    const actors=prepare(race,true,guard,kind)
    cue(race,kind,actors)
    for(let t=0;t<2*HZ;t++){
      tick(race)
      sound.events(race)
      sound.tick(race)
      sound.motion(race)
      race.events.length=0
    }
    for(const [type,name] of log){
      if(type==='play'||type==='loop')assert.ok(cues[name],name)
    }
    const calls=log.filter(a=>a[0]==='voice')
    assert.ok(calls.length && calls.every(a=>a[1]===id))
    assert.equal(count('block'),guard?1:0)
    if(guard)assert.equal(calls[0][2] === 'happy'||calls[0][2] === 'panic',true)
    if(kind===K.Ice){
      assert.equal(count('freeze'),1)
      assert.equal(count('crack'),1)
    }
    if(kind===K.Thunder){
      assert.equal(count('thunder'),1)
      assert.equal(count('zap'),1)
      assert.equal(log.find(a=>a[1]==='thunder')[5],.17)
    }
    if(kind===K.Chicken){
      assert.equal(count('squawk'),1)
      assert.equal(count('bonk'),guard?0:1)
      assert.ok(log.some(a=>a[1]==='feet' && a[2]>0))
    }
  }
})

test('cart and warning sounds track game state and both round lengths finish once',()=>{
  for(const seconds of [60,240]){
    const {sound,log,count}=fixture()
    const r=createRace([],[],0,seconds)
    sound.reset('countdown')
    sound.count(2)
    sound.count(1)
    sound.count(0)
    assert.equal(count('scan'),3)
    assert.equal(count('go'),1)
    for(const speed of [0,2,7,0]){
      r.players[0].vx=speed
      sound.motion(r)
    }
    const wheels=log.filter(a=>a[1]==='roll')
    assert.equal(wheels[0][2],0)
    assert.ok(wheels[1][2]>0 && wheels[1][3]<wheels[2][3])
    assert.equal(wheels[3][2],0)
    for(r.tick=1;r.tick<=r.duration;r.tick++)sound.tick(r)
    assert.equal(count('rush'),1)
    assert.equal(count('tick'),3)
    assert.equal(count('end'),1)
  }
})
