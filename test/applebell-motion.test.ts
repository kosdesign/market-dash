import assert from 'node:assert/strict'
import test from 'node:test'
import { cartMotion } from '../design/applebell/online/motion.js'
import { networkRace, frameFor, replay, restore } from '../design/applebell/online/simulation.js'
import { checkDue, inputStream, packFrame, stateCheck, unpackFrame } from '../design/applebell/online/wire.js'
import { readInput } from '../shared/protocol.ts'
import { AppleMatch } from '../server/applebell.ts'
import { newPlayer, type Room } from '../server/simulation.ts'
import type { WebSocket } from 'ws'

const roster=Array.from({length:6},(_,seat)=>({seat,name:'P'+seat,avatar:seat}))
const forward={x:0,z:-1,dash:false}

test('unchanged axes cost three bytes and a dash never repeats',()=>{
  const raw=Uint8Array.of(0,0,4,32,0,255,127,0,4,9,129,3,0,0,31,87)
  const wire=packFrame(raw,null,0)
  const first=unpackFrame(wire,new Uint8Array(raw.length))
  assert.deepEqual(first.frame,raw)
  assert.equal(first.check,0)
  const next=raw.slice()
  next[0]=2
  next[2]=0
  next[3]=0
  const delta=packFrame(next,raw)
  assert.equal(delta.length,3)
  assert.deepEqual(unpackFrame(delta,first.frame).frame,next)
  assert.equal(unpackFrame(wire.subarray(0,wire.length-1),raw),null)
})

test('input changes, dash and release are responsive, held input refreshes before timeout',()=>{
  const encode=inputStream()
  assert.equal(encode(0,0,false,0),undefined)
  assert.equal(encode(1,0,false,1).byteLength,5)
  assert.equal(encode(1,0,false,175),undefined)
  assert.equal(encode(1,0,false,185).byteLength,5)
  assert(readInput(new Uint8Array(encode(1,0,true,188)))?.dash)
  assert.equal(readInput(new Uint8Array(encode(0,0,false,189)))?.x,0)
  assert.equal(encode(0,0,false,1750),undefined)
  const turn=readInput(new Uint8Array(encode(1,1,false,1751)))
  assert(Math.hypot(turn!.x,turn!.z)<=1)
  let sent=0
  for(let i=0;i<240;i++)if(encode(i%2,0,false,2000+i*1000/240))sent++
  assert(sent<70)
})

test('six carts replay four minutes, including dash, stale controls, analog steering and mid-turn resume',()=>{
  const server=networkRace(roster,240,1234)
  const local=networkRace(roster,240,1234)
  local.human=5
  const drivers=roster.map(()=>({socket:true,inputX:0,inputZ:0,lastInput:0,wantDash:false,forfeited:false}))
  let previous,base=new Uint8Array(16)
  while(!server.finished){
    drivers.forEach((d,i)=>{
      const a=(server.tick+i*15)*.013
      if((server.tick+i)%155<80){
        d.lastInput=server.tick
        d.inputX=Math.sin(a)
        d.inputZ=Math.cos(a)
      }
      d.wantDash=(server.tick+i*30)%350===0
      d.forfeited=i===3 && server.tick>5000
    })
    const bytes=frameFor(server,drivers)
    replay(server,bytes)
    const check=checkDue(server.tick)?stateCheck(server):undefined
    const packet=packFrame(bytes,previous,check)
    previous=bytes
    const received=unpackFrame(packet,base)
    assert.deepEqual(received.frame,bytes)
    assert(replay(local,received.frame))
    base=received.frame
    if(server.tick===2222){
      local.players[0].score+=10
      assert.notEqual(stateCheck(server),stateCheck(local))
      const msg=JSON.parse(JSON.stringify({state:server,base:Array.from(bytes)}))
      restore(local,msg.state)
      base=Uint8Array.from(msg.base)
    }
    if(check!==undefined)assert.equal(stateCheck(local),received.check)
  }
  assert.equal(JSON.stringify({...local,human:-1}),JSON.stringify(server))
})

test('legacy and compact clients share a race and only the requester gets a repair checkpoint',()=>{
  const messages:any[][]=[[],[]]
  const players=messages.map((list,i)=>{
    const p=newPlayer(i,'P'+i)
    p.socket={readyState:1,bufferedAmount:0,send(data:unknown){list.push(data)}} as unknown as WebSocket
    return p
  })
  const game=new AppleMatch(60)
  game.compact.add(players[0].socket!)
  const room={tick:0,players,phase:'lobby'} as Room
  game.start(room,0)
  for(let now=0;now<=5000;now+=10)game.advance(room,now)
  const [compact,legacy]=messages
  const texts=(arr:any[])=>arr.filter(m=>typeof m==='string').map(m=>JSON.parse(m))
  assert.equal(texts(compact)[0].appleSync,2)
  assert.equal(texts(legacy)[0].appleSync,undefined)
  assert.equal(texts(compact).at(-1).type,'count')
  assert.equal(texts(legacy).at(-1).type,'checkpoint')
  game.snapshot(players[0].socket!,true)
  game.snapshot(players[0].socket!,true)
  const sync=texts(compact).filter(x=>x.type==='checkpoint')
  assert.equal(sync.length,1)
  assert.equal(sync[0].base.length,8)
  assert.equal(sync[0].state.tick,120)
  assert.equal(texts(legacy).filter(x=>x.type==='checkpoint').length,1)
})

test('rendering predicts only on a copy, stops on freeze and never invents a pickup',()=>{
  const r=networkRace(roster,60,2)
  r.human=0
  const motion=cartMotion()
  motion.accept(r,0,true)
  const before=JSON.stringify(r)
  const pose=motion.render(r,16,forward)
  assert(pose[0].z<r.players[0].z)
  assert.equal(pose[1].z,r.players[1].z)
  assert.equal(JSON.stringify(r),before)
  r.players[0].frozen=50
  assert.equal(motion.render(r,33,forward)[0].z,r.players[0].z)
  assert.equal(r.events.length,0)
})

test('irregular network frames still interpolate on 60 and 120 Hz displays, without runaway prediction',()=>{
  for(const fps of [60,120]){
    const r=networkRace(roster,60,2)
    r.human=0
    const motion=cartMotion()
    motion.accept(r,0,true)
    let prev=0,still=0
    for(let i=1;i<=fps*2;i++){
      const now=i*1000/fps
      while((r.tick+2)*1000/60+[0,15,4,19,1][(r.tick/2)%5]<=now){
        replay(r,frameFor(r,roster.map(()=>({socket:true,lastInput:r.tick,inputX:0,inputZ:-1}))))
        motion.accept(r,now)
      }
      const view=motion.render(r,now,forward)
      if(i>fps*.4){
        assert(view[1].z<=prev+.0001)
        if(view[1].z===prev)still++
      }
      prev=view[1].z
    }
    assert(still<3)
    const late=motion.render(r,5000,forward)
    assert(Math.abs(r.players[0].z-late[0].z)<.4)
    assert(Math.abs(r.players[1].z-late[1].z)<.09)
  }
})

test('a six-seat remote cart keeps moving through ordered bursts without exceeding the delay budget',async()=>{
  const {measure}=await import('../scripts/bench-applebell-jitter.ts')
  for(const fps of [30,60,120]){
    const lan=measure([3,5,4,6],fps)
    assert.ok(lan.meanLagMs<60)
    const mobile=measure([24,33,58,39,22,25,105,31,27,22,47,29,39,112,43,22],fps)
    const burst=measure([50,54,50,53,61,57,51,54,50,56,64,178,59,58,57,56,51,53,52,54],fps)
    for(const run of [lan,mobile,burst]){
      assert.equal(run.rewinds,0)
      assert.ok(run.still<fps*.12)
      assert.ok(run.peak<=1.17)
      assert.ok(run.meanLagMs<210)
    }
  }
})

test('resync skips a stale backlog, limits requests and resumes on an authoritative state',async()=>{
  const {delivery}=await import('../design/applebell/online/performance.js')
  const d=delivery()
  d.resume(100)
  assert.equal(d.packet(135),'play')
  assert.equal(d.packet(900),'resync')
  for(let i=901;i<990;i++)assert.equal(d.packet(i),'skip')
  assert.equal(d.packet(2000),'resync')
  d.resume(2030)
  assert.equal(d.packet(2040),'play')
  assert.equal(d.repair(2070),'resync')
  assert.equal(d.stalled(8000),true)
  d.resume(8100)
  assert.equal(d.stalled(8100),false)
})

test('render budget lowers resolution on sustained slow frames and recovers gradually',async()=>{
  const {pixelBudget}=await import('../design/applebell/online/performance.js')
  const b=pixelBudget(),mobile=()=>b.ratio(844,390,3)
  assert.equal(mobile(),1.6)
  assert.ok(b.ratio(3840,2160,2)<.51)
  for(let i=0;i<50;i++)b.sample(1/30)
  assert.ok(mobile()<1.6)
  for(let i=0;i<300;i++)b.sample(1/60)
  assert.ok(mobile()<1.6)
  for(let i=0;i<320;i++)b.sample(1/60)
  assert.equal(mobile(),1.6)
})

test('tiny touch drift is coalesced, but dash and release go through immediately',()=>{
  const send=inputStream()
  assert.ok(send(1,0,false,0))
  assert.equal(send(1,.012,false,40),undefined)
  assert.ok(send(1,.012,true,41))
  assert.ok(send(0,0,false,42))
})

test('impacts suppress local prediction and remote freeze overrides interpolation',()=>{
  const r=networkRace(roster,60,12)
  r.human=0
  const motion=cartMotion()
  const [local,other]=r.players
  local.bump=18
  motion.accept(r,0,true)
  other.z-=.2
  other.frozen=60
  r.tick=2
  motion.accept(r,34)
  const before=JSON.stringify(r)
  const shown=motion.render(r,35,forward)
  assert.equal(shown[0].z,local.z)
  assert.equal(shown[1].z,other.z)
  assert.equal(JSON.stringify(r),before)
})
