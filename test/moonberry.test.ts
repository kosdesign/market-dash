import test from 'node:test'
import assert from 'node:assert/strict'
import {createRace, tick, HZ, PARK, ranking} from '../design/applebell/race.js'
import {confine, distance} from '../design/applebell/floor.js'
import {stock, pads, traffic, express, road} from '../design/moonberry/rules.js'

function night(seconds=60, count=1) {
  let seed=713
  return createRace(stock,pads,0,seconds,()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),count,true)
}
test('all Blender snack positions are reachable and the garden and kiosks stop carts',()=>{
  const race=night()
  assert.deepEqual(Array.from({length:6},(_,type)=>stock.filter(g=>g.type===type).length),[3,3,3,3,3,3])
  for(const target of [...stock,...pads]){
    const p={...target,vx:0,vz:0}
    confine(p,race)
    assert.ok(distance(target,p)<.5)
  }
  for(const [x,z] of [[14,10.73],[1,7.95],[26,15.32]]){
    const p={x,z,vx:0,vz:0}
    confine(p,race)
    assert.ok(distance({x,z},p)>1.5)
  }
})
test('first Moonberry list pays 10 per snack and a completion bonus after parking',()=>{
  const r=night(),p=r.players[0]
  for(const slot of p.order){
    const g=r.goods.find(g=>g.type===slot.type)
    Object.assign(p,{x:g.x,z:g.z})
    tick(r)
    assert.equal(slot.state,'cart')
    assert.ok(g.ready>r.tick)
  }
  Object.assign(p,pads[0])
  for(let i=1;i<PARK;i++)tick(r)
  assert.equal(p.score,0)
  tick(r)
  assert.deepEqual([p.items,p.orders,p.score],[3,1,50])
})
test('Festival Express activates once per crossing and the moving vendor warns, bumps and reverses',()=>{
  const r=night(),p=r.players[0]
  Object.assign(p,express)
  tick(r)
  const speed=p.speed
  assert.ok(speed>HZ)
  tick(r)
  assert.equal(p.speed,speed-1)
  assert.equal(traffic(4*HZ,HZ).warning,true)
  assert.equal(traffic(17*HZ,HZ).direction,-1)
  Object.assign(p,{x:14,z:road.z})
  r.tick=6.5*HZ-1
  tick(r)
  assert.ok(p.hit>0 && p.vz>0)
  assert.equal(r.events.filter(e=>e.kind==='wall').length,1)
  assert.equal(traffic(8*HZ,HZ).active,false)
})
test('three bots finish lists, stop scoring at time and reach the podium at both lengths',()=>{
  for(const seconds of [60,240]){
    const r=night(seconds,4)
    for(let i=0;i<seconds*HZ;i++){
      r.events.length=0
      tick(r)
    }
    assert.ok(r.finished)
    assert.equal(r.players[0].score,0)
    assert.ok(r.players.slice(1).every(p=>p.orders>=1 && p.score===p.items*10+p.orders*20))
    const result=ranking(r).map(({p})=>p.score)
    tick(r)
    assert.deepEqual(ranking(r).map(({p})=>p.score),result)
  }
})
