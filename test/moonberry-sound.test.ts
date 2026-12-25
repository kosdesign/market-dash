import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {director} from '../design/applebell/sound/director.js'
import {createRace,HZ} from '../design/applebell/race.js'
import {stock,pads,traffic} from '../design/moonberry/rules.js'

test('the festival has two music tracks and a separate ambient loop',async()=>{
  for(const name of ['LanternRun','StarSprint','NightMarket']){
    const bytes=await readFile(new URL('../design/moonberry/sound/'+name+'.mp3',import.meta.url))
    assert.equal(bytes.toString('ascii',0,3),'ID3')
    assert.ok(bytes.length>100000)
  }
})

test('vendor warning, rolling, boost sound and sprint follow the Moonberry race clock',()=>{
  for(const seconds of [60,240]){
    const race=createRace(stock,pads,0,seconds,Math.random,4,true)
    const calls=[],roll=[],rush=[]
    const game=director({
      play:(...args)=>calls.push(args),
      loop:(name,volume,rate,pan)=>{if(name==='rollVendor')roll.push([volume,pan])},
      rush:()=>rush.push(race.duration-race.tick),
      reset:()=>{}
    })
    game.reset('menu')
    for(const time of [3,3.5,5,6,7,8,15,15.5,seconds-16,seconds-10]){
      race.tick=time*HZ
      race.vendor=traffic(race.tick,HZ)
      game.tick(race)
      game.motion(race)
    }
    assert.deepEqual(rush,[16*HZ])
    const bells=calls.filter(([name])=>name==='bell')
    assert.deepEqual(bells.map(row=>Math.sign(row[2])),[-1,-1,1,1])
    assert.ok(roll[2][0]>0 && roll[2][1]<0 && roll[4][1]>0 && roll[5][0]===0)
    race.events.push({kind:'express',p:race.players[0]})
    game.events(race)
    assert.deepEqual(calls.slice(-2).map(row=>row[0]),['zip','dash'])
  }
})
