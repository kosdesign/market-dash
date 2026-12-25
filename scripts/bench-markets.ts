// Equal steering skill in every seat. Repeat the same seeds for each market.
// This is a simulation benchmark, not a measure of human win rates.
import { networkRace } from '../design/applebell/online/simulation.js'
import { tick } from '../design/applebell/race.js'

const roster=Array.from({length:6},(_,seat)=>({seat,avatar:seat,name:'Shopper '+seat}))
function measure(stage:string){
  const runs=16,seconds=60
  const totals=roster.map(()=>0)
  let orders=0,empty=0
  const start=performance.now()
  for(let seed=1;seed<=runs;seed++){
    const r=networkRace(roster,seconds,seed,stage)
    for(const p of r.players)Object.assign(p,{bot:{seat:1,think:0,wait:0,avoid:0,prev:{x:p.x,z:p.z}}})
    while(!r.finished){
      tick(r)
      r.events.length=0
    }
    for(const p of r.players){
      totals[p.id]+=p.score
      orders+=p.orders
      if(!p.score)empty++
    }
  }
  return {stage,'points per seat':totals.map(n=>Math.round(n/runs)).join(' '),
    'avg points':Math.round(totals.reduce((a,b)=>a+b)/(runs*6)),
    'lists per player':(orders/(runs*6)).toFixed(2),empty,
    'ms per room second':((performance.now()-start)/(runs*seconds)).toFixed(2)}
}
console.table(['applebell','moonberry'].map(measure))
