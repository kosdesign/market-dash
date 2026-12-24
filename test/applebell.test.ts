import test from 'node:test'
import assert from 'node:assert/strict'
import { HZ, PARK, COOLDOWN, SECONDS, tick, ranking, createRace, load } from '../design/applebell/race.js'

const pads=[8.93,14,19.07].map(x=>({x,z:17.93}))
const stock=[
  [4.30,4.03,0],[6.34,4.27,1],[8.38,4.03,0],[19.63,4.03,2],[21.66,4.27,2],[23.70,4.03,2],
  [5.54,10.82,3],[5.55,12.72,4],[4.71,14.62,3],[22.46,10.82,5],[22.45,12.72,5],[23.29,14.62,5]
].map(([x,z,type])=>({x,z,type}))
const right={x:1,z:0}
const dash={...right,dash:true}
function practice(seconds=SECONDS){
  const race=createRace(stock,pads,0,seconds,()=>.1)
  for(const p of race.players)p.bot=null
  return race
}
const run=(r,n,control?)=>{for(let i=0;i<n;i++)tick(r,control)}
const park=(p,pos)=>Object.assign(p,pos,{vx:0,vz:0,lane:-1})
const supply=(p)=>{p.order[0].state='cart'}

test('acceleration, drift, diagonal cap and braking at a checkout',()=>{
  const r=practice()
  const p=park(r.players[0],{x:5,z:6})
  tick(r,right)
  assert.ok(p.vx>0 && p.vx<1)
  run(r,HZ,right)
  assert.ok(Math.abs(p.vx-4.2)<.01)
  tick(r,{x:0,z:1})
  assert.ok(p.vx>p.vz && p.vz>0)
  run(r,14)
  assert.equal(p.vx,0)
  run(r,HZ,{x:1,z:-1})
  assert.ok(Math.abs(Math.hypot(p.vx,p.vz)-4.2)<.01)
})

test('dash locks heading for 0.3s and respects cooldown and the central island',()=>{
  const r=practice()
  const p=park(r.players[0],{x:5,z:6})
  tick(r,dash)
  assert.equal(p.cooldown,COOLDOWN)
  run(r,17,{x:0,z:1})
  assert.ok(Math.abs(p.x-7.52)<.001 && p.z===6)
  assert.equal(p.dash,0)
  tick(r,dash)
  assert.equal(p.dash,0)
  run(r,COOLDOWN)
  park(p,{x:9.4,z:10.73})
  tick(r,dash)
  run(r,30,right)
  assert.ok(p.x<=10.32+.00001 && p.dash===0)
})

test('shopping is exclusive, capped by the list, and restocks after three seconds',()=>{
  const r=practice()
  const [p,q]=r.players
  park(p,{x:4.3,z:3.4,yaw:Math.PI/2})
  park(q,{x:4.3,z:4.75,yaw:Math.PI/2})
  tick(r)
  assert.equal(load(p).length+load(q).length,1)
  assert.ok(r.goods[0].ready>r.tick)
  run(r,HZ*3-1)
  assert.equal(load(p).length+load(q).length,1)
  tick(r)
  assert.equal(load(p).length+load(q).length,2)
  run(r,HZ*3)
  assert.equal(load(p).length+load(q).length,2)
})

test('partial deliveries, interrupted checkout, full list bonus and repeated items',()=>{
  const r=practice()
  const p=park(r.players[0],pads[0])
  supply(p)
  run(r,PARK-1)
  assert.equal(p.score,0)
  tick(r,dash)
  assert.equal(p.cooldown,0)
  assert.equal(p.parked,0)
  run(r,PARK+10)
  assert.equal(p.score,10)
  assert.equal(p.order[0].state,'paid')
  for(const s of p.order.slice(1))s.state='cart'
  run(r,PARK)
  assert.deepEqual([p.score,p.orders,p.items],[50,1,3])
  assert.deepEqual(p.order.map(s=>s.type),[1,1,2,5])
  park(p,{x:6.34,z:4.27})
  run(r,3*HZ+1)
  assert.equal(load(p).length,2)
})

function pair(){
  const r=practice()
  const [a,b]=r.players
  park(a,{x:7,z:6,yaw:Math.PI/2})
  park(b,{x:9.43,z:6,yaw:-Math.PI/2})
  supply(a)
  supply(b)
  return {r,a,b}
}

test('only a dash can spill cargo, not a normal nudge or protected contact',()=>{
  const {r,a,b}=pair()
  run(r,10,right)
  assert.equal(r.drops.length,0)
  assert.ok(b.x>9.43)
  park(a,{x:7,z:6})
  park(b,{x:9.43,z:6})
  b.shield=100
  tick(r,dash)
  assert.equal(b.shield,99)
  assert.equal(load(b).length,1)
  assert.ok(b.hit>0)
  assert.equal(r.drops.length,0)
  park(a,{x:8,z:17.93})
  park(b,{x:9,z:17.93})
  a.cooldown=b.hit=b.shield=0
  tick(r,dash)
  assert.equal(a.cooldown,0)
  assert.equal(b.hit,0)
  assert.equal(load(b).length,1)
})

test('two dashes trade impacts, one spill each, with an exclusive recovery window',()=>{
  const {r,a,b}=pair()
  b.dash=10
  tick(r,dash)
  assert.equal(r.drops.length,2)
  assert.equal(load(a).length+load(b).length,0)
  assert.equal(b.shield,2*HZ)
  const drop=r.drops.find(g=>g.owner===b.id)
  assert.equal(drop.unlock-drop.ready,.8*HZ)
  a.hit=b.hit=0
  park(a,{x:drop.x,z:drop.z})
  park(b,{x:18,z:6})
  r.drops=[drop]
  run(r,drop.unlock-r.tick-1)
  assert.equal(load(a).length,0)
  tick(r)
  assert.equal(load(a).length,1)
  assert.equal(r.drops.length,0)
})

test('owner can reclaim before opponents, unclaimed drops expire',()=>{
  for(const reclaim of [true,false]){
    const {r,a,b}=pair()
    tick(r,dash)
    const g=r.drops[0]
    park(a,{x:19,z:6})
    park(b,reclaim?{x:g.x,z:g.z}:{x:18,z:10})
    b.hit=0
    run(r,reclaim?24:10*HZ)
    assert.equal(load(b).length,Number(reclaim))
    assert.equal(r.drops.length,0)
  }
})

test('unfinished checkouts do not score, time freezes, ties share ranks',()=>{
  const r=practice(1)
  r.players[1].score=r.players[3].score=30
  tick(r)
  supply(park(r.players[0],pads[0]))
  run(r,HZ*2)
  assert.ok(r.finished)
  assert.equal(r.tick,HZ)
  assert.equal(r.players[0].score,0)
  assert.deepEqual(ranking(r).map(row=>row.rank),[1,1,3,3])
})

test('all three bots finish multiple lists in either length without free points',()=>{
  for(const seconds of [60,SECONDS]){
    for(let human=0;human<4;human++){
      const r=createRace(stock,pads,human,seconds,()=>.13+.23*human)
      run(r,r.duration)
      assert.ok(r.finished)
      for(const p of r.players){
        assert.ok(p.id===human?p.score===0:p.orders>=2)
        assert.equal(p.score,p.items*10+20*p.orders)
        assert.ok(p.x>=1.55 && p.x<=26.45 && p.z>=3.29 && p.z<=18.5)
      }
      assert.ok(r.events.some(e=>e.kind==='dash'))
      const pickups=r.events.filter(e=>e.kind==='power' && e.p.bot)
      assert.equal(new Set(pickups.map(e=>e.p.id)).size,3)
      assert.ok(r.events.some(e=>e.kind==='blast'))
    }
  }
})
