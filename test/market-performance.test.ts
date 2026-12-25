import test from 'node:test'
import assert from 'node:assert/strict'
import { binaryAsset,pixelBudget } from '../design/applebell/online/performance.js'
import { networkRace } from '../design/applebell/online/simulation.js'
import { HZ,tick,restockTicks } from '../design/applebell/race.js'

const roster=Array.from({length:6},(_,seat)=>({seat,avatar:seat,name:'Guest '+seat}))

test('mobile framebuffer scales down on sustained slow frames and recovers gradually',()=>{
  const mobile=pixelBudget(true)
  const size=()=>mobile.ratio(844,390,3)
  assert.equal(size(),1.4)
  assert.ok(mobile.ratio(1440,900,2)**2*1440*900<=1050001)
  mobile.sample(.24)
  assert.equal(size(),1.4)
  for(let i=0;i<32;i++)mobile.sample(.05)
  assert.ok(size()<1)
  for(let i=0;i<32;i++)mobile.sample(.05)
  assert.ok(size()>=.6)
  for(let i=0;i<600;i++)mobile.sample(1/60)
  assert.ok(size()<1.4)
  for(let i=0;i<2000;i++)mobile.sample(1/60)
  assert.equal(size(),1.4)
})

test('asset decoding preserves binary payloads',()=>{
  const source=Buffer.from(Array.from({length:65537},(_,i)=>i%256))
  assert.deepEqual(Buffer.from(binaryAsset(source.toString('base64'))),source)
})

test('only scarce Applebell shelves restock faster for five and six shoppers',()=>{
  for(const stage of ['applebell','moonberry']){
    for(const count of [2,3,4,5,6]){
      const r=networkRace(roster.slice(0,count),60,1,stage)
      for(const g of r.goods){
        const n=r.goods.filter(other=>other.type===g.type).length
        const expected=3*HZ-24*Math.max(0,count-4)*(3-n)
        assert.equal(restockTicks(r,g.type),expected)
      }
      const p=r.players[0],g=r.goods.find(o=>o.type===p.order[0].type)!
      p.x=g.x;p.z=g.z
      tick(r)
      assert.equal(g.ready,1+restockTicks(r,g.type))
      assert.equal(p.order[0].state,'cart')
      assert.equal(p.score,0)
    }
  }
})
