// Same confirmed race for both protocols. Count per-client application data
// during play, including finish checkpoints, excluding the lobby and WS headers.
import { networkRace,frameFor,replay } from '../design/applebell/online/simulation.js'
import { checkDue,inputStream,packFrame,stateCheck } from '../design/applebell/online/wire.js'
import { readInput } from '../shared/protocol.ts'
import { TICK_RATE } from '../shared/game.ts'

function measure(count:number,touch:boolean,stage:string){
  const roster=Array.from({length:count},(_,seat)=>({seat,avatar:seat,name:'Shopper '+seat}))
  const drivers=roster.map(()=>({inputX:0,inputZ:0,wantDash:false,lastInput:0,socket:true,encode:inputStream()}))
  const seconds=60
  const race=networkRace(roster,seconds,1234,stage)
  let previous,up=0,down=0,oldDown=0
  for(let n=0;n<seconds*TICK_RATE;n++){
    for(const [seat,p] of drivers.entries()){
      const angle=touch?n*.066+seat:Math.floor((n+5*seat)/TICK_RATE)*Math.PI/4
      const msg=p.encode(Math.sin(angle),Math.cos(angle),n%180===seat,1000*n/TICK_RATE)
      if(!msg)continue
      up+=msg.byteLength
      const input=readInput(new Uint8Array(msg))!
      p.inputX=input.x
      p.inputZ=input.z
      p.wantDash=input.dash
      p.lastInput=race.tick
    }
    const bytes=frameFor(race,drivers)
    replay(race,bytes)
    drivers.forEach(p=>p.wantDash=false)
    oldDown+=bytes.length
    down+=packFrame(bytes,previous,checkDue(race.tick)?stateCheck(race):undefined).length
    previous=bytes
    if(race.tick%120===0){
      const size=Buffer.byteLength(JSON.stringify({type:'checkpoint',state:race}))
      oldDown+=size
      if(race.finished)down+=size
    }
  }
  return {stage,count,controls:touch?'continuous turns':'turn every second',
    'old down B/s':Math.round(oldDown/seconds),'new down B/s':Math.round(down/seconds),
    'old up B/s':5*TICK_RATE,'new up B/s':Math.round(up/count/seconds)}
}
console.table(['applebell','moonberry'].flatMap(stage=>[2,6].flatMap(n=>[measure(n,false,stage),measure(n,true,stage)])))
