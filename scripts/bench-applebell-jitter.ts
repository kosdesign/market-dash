// Compare render cadence for constant-speed travel. Keep WebSocket order:
// when one frame is late, following frames may arrive together but never pass it.
import { pathToFileURL } from 'node:url'
import { cartMotion } from '../design/applebell/online/motion.js'
import { networkRace } from '../design/applebell/online/simulation.js'

const roster=Array.from({length:6},(_,seat)=>({seat,name:'Cart '+seat,avatar:seat}))
export function measure(delay:number[],fps:number){
  const race=networkRace(roster,60,1)
  race.human=0
  const remote=race.players[1]
  remote.x=5;remote.z=5;remote.vx=1
  const motion=cartMotion(),input={x:0,z:0,dash:false}
  let due=0,previous=5,still=0,rewinds=0,peak=0,lag=0
  motion.accept(race,0,true)
  for(let i=1;i<=16*fps;i++){
    const now=1000*i/fps
    while(true){
      const tick=race.tick+2
      due=Math.max(due,tick*1000/60+delay[(tick/2)%delay.length])
      if(due>now)break
      race.tick=tick
      remote.x=5+tick/60
      motion.accept(race,due)
    }
    const x=motion.render(race,now,input)[1].x
    if(i>fps){
      const step=(x-previous)*fps
      if(step<.001)still++
      if(step<-.001)rewinds++
      peak=Math.max(peak,step)
      lag+=now-(x-5)*1000
    }
    previous=x
  }
  return {fps,still,rewinds,peak:+peak.toFixed(2),meanLagMs:Math.round(lag/(15*fps))}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const profiles={lan:[3,5,4,6],variable:[24,33,58,39,22,25,105,31,27,22,47,29,39,112,43,22],bursts:[50,54,50,53,61,57,51,54,50,56,64,178,59,58,57,56,51,53,52,54]}
  console.table(Object.entries(profiles).flatMap(([profile,d])=>[30,60,120].map(fps=>({profile,...measure(d,fps)}))))
}
