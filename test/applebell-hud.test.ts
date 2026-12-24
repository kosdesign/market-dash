import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'
import { createRace, HZ, PARK, tick } from '../design/applebell/race.js'
import { cue, prepare } from '../design/applebell/impact/lab.js'
import { arc, awards, receipt, standings, statuses } from '../design/applebell/hud/state.js'
import { PowerKind as K } from '../shared/powerups.ts'

test('Applebell declares English and has no leftover Thai interface strings',()=>{
  const root=new URL('../design/applebell/',import.meta.url)
  const read=(path:string)=>readFileSync(new URL(path,root),'utf8')
  assert.match(read('market.html'),/<html lang="en">/)
  for(const file of readdirSync(root,{recursive:true})){
    if(/\.(html|js|css)$/.test(file))assert.doesNotMatch(read(file),/\p{Script=Thai}/u,file)
  }
})

test('no crowns at the start, ordered positions and shared first place after a tie',()=>{
  const r=createRace([],[])
  assert.ok(standings(r).every(row=>!row.leader))
  r.players[2].score=50
  r.players[1].score=10
  assert.deepEqual(standings(r).map(row=>row.id),[2,1,0,3])
  r.players[3].score=50
  const table=standings(r)
  assert.deepEqual(table.map(row=>row.position),[0,1,2,3])
  assert.deepEqual(table.map(row=>row.rank),[1,1,3,4])
  assert.deepEqual(table.filter(row=>row.leader).map(row=>row.id),[2,3])
  assert.deepEqual(r.players.map(p=>p.id),[0,1,2,3])
})

test('points match a partial checkout and the remaining checkout with its one bonus',()=>{
  const r=createRace([],[{x:10.2,z:15.22}])
  for(const p of r.players)p.bot=null
  r.nextPower=Infinity
  const p=r.players[0]
  p.order[0].state='cart'
  for(let i=0;i<PARK;i++)tick(r)
  assert.deepEqual(awards(r.events.find(e=>e.kind==='pay')),['+10'])
  assert.equal(receipt(p).missing,2)
  for(const s of p.order)if(s.state==='need')s.state='cart'
  assert.ok(receipt(p).ready)
  r.events.length=0
  for(let i=0;i<PARK;i++)tick(r)
  assert.deepEqual(awards(r.events.find(e=>e.kind==='pay')),['+10','+10','+20 BONUS'])
  assert.equal(p.score,50)
  assert.equal(receipt(p).number,2)
  assert.equal(receipt(p).missing,4)
  assert.equal(p.order[0].type,p.order[1].type)
  p.order[0].state='cart'
  assert.equal(receipt(p).held,1)
  assert.equal(receipt(p).missing,3)
})

test('status arcs use physics time, including guarded ice and the chicken chase',()=>{
  for(const [kind,duration,label,guard] of [
    [K.Ice,96,'Frozen',false],[K.Ice,96,'Slowed',true],
    [K.Thunder,120,'Stunned',false],[K.Shield,540,'Shield',false],
    [K.Speed,240,'Speed',false],[K.Chicken,420,'Chased!',false]
  ] as const){
    const r=createRace([],[])
    const pair=prepare(r,true,guard,kind)
    const p=kind===K.Shield||kind===K.Speed?pair.caster:pair.target
    cue(r,kind,pair)
    tick(r)
    const first=statuses(r,p)[0]
    assert.equal(first.label,label)
    assert.equal(first.fraction,1)
    assert.equal(first.seconds,Math.ceil(duration/HZ))
    tick(r)
    assert.equal(statuses(r,p)[0].fraction,(duration-1)/duration)
    for(let i=1;i<duration;i++)tick(r)
    assert.equal(statuses(r,p).length,0)
  }
})

test('pickup arcs land at the correct slot and stay inside the HUD',()=>{
  for(const x of [5,50,94]){
    const from={x,y:41},to={x:14,y:6}
    const frames=arc(from,to)
    assert.equal(parseFloat(frames[0].left),x)
    assert.ok(frames.every(f=>parseFloat(f.top)>0))
    assert.equal(parseFloat(frames.at(-1).left),to.x)
    assert.equal(parseFloat(frames.at(-1).top),to.y)
  }
})
