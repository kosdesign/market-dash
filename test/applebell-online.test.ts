import assert from 'node:assert/strict'
import test from 'node:test'
import type { WebSocket } from 'ws'
import { AppleMatch } from '../server/applebell.ts'
import { newPlayer, rankings, type Room } from '../server/simulation.ts'
import { frameFor, networkRace, replay, restore } from '../design/applebell/online/simulation.js'
import { ranking } from '../design/applebell/race.js'
import { TICK_RATE } from '../shared/game.ts'

function makeRoom(n:number){
  const players=Array.from({length:n},(_,i)=>newPlayer(i,'Shopper'+i))
  for(const p of players){
    p.userId='private-id-'+p.seat
    p.socket={readyState:1,bufferedAmount:0,send(){}} as unknown as WebSocket
  }
  const game=new AppleMatch(60)
  const room={id:'ROOM',players,phase:'lobby',tick:0,apple:game} as Room
  return {game,room,players}
}

test('only the host can start a friends race, with two or more unique shoppers',()=>{
  const {game,room,players}=makeRoom(6)
  const [host,guest]=players
  for(const p of players)game.assign(room,p,2)
  assert.equal(new Set(players.map(p=>p.character)).size,6)
  game.action(room,guest,{type:'pick-character',character:host.character})
  assert.notEqual(host.character,guest.character)
  game.action(room,guest,{type:'duration',seconds:240})
  game.action(room,guest,{type:'start'})
  assert.equal(game.seconds,60)
  assert.equal(room.phase,'lobby')
  room.players=[host]
  game.action(room,host,{type:'start'})
  assert.equal(room.phase,'lobby')
  room.players=players
  game.action(room,host,{type:'start'})
  assert.equal(room.phase,'lobby')
  for(const p of players.slice(1))game.action(room,p,{type:'ready',ready:true})
  game.action(room,host,{type:'start'})
  assert.equal(room.phase,'playing')
  assert.equal(game.race?.players.length,6)
  const wire=JSON.stringify(game.race)
  for(const p of players){
    assert(!wire.includes(p.token))
    assert(!wire.includes(p.userId!))
  }
})

test('changing shopper or duration, disconnecting and becoming host clear readiness',()=>{
  const {game,room,players}=makeRoom(3)
  const [host,guest,third]=players
  for(const p of players)game.assign(room,p,p.seat)
  const ready=()=>game.action(room,guest,{type:'ready',ready:true})
  ready()
  assert.ok(game.ready.has(guest))
  game.action(room,guest,{type:'ready',ready:false})
  assert.ok(!game.ready.has(guest))
  ready()
  game.action(room,guest,{type:'pick-character',character:5})
  assert.ok(!game.ready.has(guest))
  ready()
  game.action(room,host,{type:'duration',seconds:240})
  assert.ok(!game.ready.has(guest))
  ready()
  game.action(room,third,{type:'ready',ready:true})
  host.socket=third.socket=undefined
  game.lobby(room)
  assert.ok(!game.ready.has(guest) && !game.ready.has(third))
})

test('3 seconds of countdown, then exactly 60 seconds of server time, with no extra frames',()=>{
  const {game,players,room}=makeRoom(2)
  const start=123456
  game.start(room,start)
  const race=game.race!
  for(let ms=0;ms<63000;ms+=10){
    assert.equal(game.advance(room,start+ms),false)
    assert.equal(race.tick,2*Math.max(0,Math.floor(ms*TICK_RATE/1000)-3*TICK_RATE))
    if(ms===3000){
      const p=race.players[0]
      Object.assign(p,race.pads[0])
      p.order.forEach(s=>s.state='cart')
    }
  }
  assert(game.advance(room,start+63000))
  assert.equal(room.phase,'finished')
  assert.equal(game.playtime(0),60)
  assert.equal(players[0].score,50)
  assert.equal(players[0].orders,1)
  assert.equal(race.tick,3600)
})

for(const stage of ['applebell','moonberry'])for(const count of [2,3,4,5,6])test(stage+' input replay and reconnect with '+count+' seats',()=>{
  const {players}=makeRoom(count)
  const roster=players.map(p=>({name:p.name,seat:p.seat,avatar:p.seat}))
  const server=networkRace(roster,60,126,stage),client=networkRace(roster,60,0,stage)
  client.human=count-1
  restore(client,JSON.parse(JSON.stringify(server)))
  while(!server.finished){
    for(const p of players){
      p.inputX=Math.sin((server.tick+p.seat*51)*.013)
      p.inputZ=Math.cos((server.tick+p.seat*51)*.013)
      p.wantDash=server.tick%370===0
      p.lastInput=server.tick
    }
    const bytes=frameFor(server,players)
    assert.equal(bytes.length,4+2*count)
    assert(replay(server,bytes))
    assert(replay(client,bytes))
    assert(!replay(client,bytes))
    if(server.tick===1800){
      client.players[0].score=99999
      client.seed=91
      const slot=client.players[0].order[0]
      restore(client,JSON.parse(JSON.stringify(server)))
      assert.equal(client.players[0].order[0],slot)
      assert.equal(client.human,count-1)
    }
    if(server.tick%120===0){
      assert.equal(JSON.stringify({...client,human:-1}),JSON.stringify(server))
    }
  }
  assert(server.players.every(p=>!p.bot))
})

test('Naka starts after picks, preserves missing seats and ranks forfeits after active shoppers',()=>{
  const {game,room,players}=makeRoom(4)
  const [a,b,c,d]=players
  room.platform={sessionId:'party',phase:'waiting',deadline:1000}
  b.socket=undefined
  assert(game.setup(room,900))
  assert.equal(room.platform.phase,'waiting')
  game.setup(room,1000)
  assert.equal(room.platform.phase,'selecting')
  a.character=5
  game.setup(room,room.platform.deadline)
  assert.equal(room.phase,'playing')
  assert(b.forfeited)
  assert.deepEqual(game.drivers.map(p=>p.seat),[0,2,3])
  const race=game.race!
  assert.equal(race.players.length,3)
  assert.equal(new Set(game.drivers.map(p=>p.character)).size,3)
  d.socket=undefined
  d.forfeited=true
  const p=race.players[2]
  p.score=100
  Object.assign(p,race.goods[0])
  for(let ms=0;ms<=63000;ms+=20)game.advance(room,game.began+ms)
  assert.equal(p.order[0].state,'need')
  assert.equal(game.playtime(b.seat),0)
  assert.equal(game.playtime(c.seat),60)
  assert.deepEqual(ranking(race).map(x=>x.rank),[1,1,3])
  assert.deepEqual(rankings(room).map(p=>[p.seat,p.rank]),[[0,1],[2,1],[3,3],[1,4]])
})

test('a Naka launch with only one connected user cannot start after timeout',()=>{
  const {game,room,players}=makeRoom(2)
  room.platform={sessionId:'incomplete',phase:'waiting',deadline:123}
  players[1].socket=undefined
  assert.equal(game.setup(room,123),false)
  assert(!game.race)
})

test('chat uses the socket seat, validates presets and throttles each player separately',()=>{
  const {game,room,players}=makeRoom(2)
  const events:any[]=[]
  players[0].socket!.send=(data:any)=>events.push(JSON.parse(data))
  const chat=(id:unknown,index=0)=>game.action(room,players[index],{type:'chat',id,seat:9})
  chat(2)
  assert.equal(events.length,0)
  game.start(room,1000)
  events.length=0
  for(const id of [-1,8,1.2,'hello',null])chat(id)
  chat(3)
  chat(5)
  chat(7,1)
  assert.deepEqual(events,[{type:'chat',id:3,seat:0},{type:'chat',id:7,seat:1}])
})

test('a unanimous Friends rematch resets simulation and input but preserves seats and carts',()=>{
  const {game,room,players}=makeRoom(3)
  game.start(room,1000)
  const before=game.race!
  const vote=(n:number,yes=true)=>game.action(room,players[n],{type:'rematch',yes})
  vote(0)
  assert.equal(game.votes.size,0)
  for(let t=1000;t<=64000;t+=10)game.advance(room,t)
  assert.equal(room.phase,'finished')
  vote(0);vote(0);vote(1);vote(1,false)
  players[2].socket=undefined
  game.presence(room,players[2])
  assert.equal(room.phase,'finished')
  players[0].wantDash=true
  players[0].inputX=1
  vote(1)
  assert.equal(room.phase,'playing')
  assert.equal(room.tick,0)
  assert.equal(game.previous,undefined)
  assert.equal(game.votes.size,0)
  assert.equal(game.playtime(0),0)
  assert.equal(game.countdown,180)
  assert.equal(players[0].wantDash,false)
  assert.equal(players[0].inputX,0)
  assert.notEqual(game.race,before)
  assert.deepEqual(game.race!.players.map(p=>[p.seat,p.avatar,p.score]),[[0,0,0],[1,1,0]])
  for(let t=0;t<=63000;t+=10)game.advance(room,game.began+t)
  assert.equal(room.phase,'finished')
  room.platform={} as any
  vote(0);vote(1)
  assert.equal(game.votes.size,0)
  assert.equal(room.phase,'finished')
})

test('podium uses the current race lineup, shares ranks and omits forfeits',async()=>{
  const {placements}=await import('../design/applebell/online/podium.js')
  const cast=['Mochi','Taro','Sunny','Pip','Boba','Miso']
  const list=ranking({players:[10,30,20,20,0,40].map((score,id)=>({id,score,out:id===5}))})
  const slots=placements(list,cast)
  assert.deepEqual(slots.map(s=>[s.c,s.rank]),[['Taro',1],['Sunny',2],['Pip',2]])
  assert.equal(slots[0].x,0)
  const tied=placements(cast.map((_,id)=>({p:{id},rank:1})),cast)
  assert.equal(new Set(tied.map(s=>s.x)).size,6)
})

test('Naka waits for six picks and votes, then locks the selected market',()=>{
  const {game,room,players}=makeRoom(6)
  room.platform={sessionId:'markets',phase:'waiting',deadline:Date.now()+30000}
  const vote=(i:number,stage:string)=>game.action(room,players[i],{type:'vote-stage',stage})
  vote(5,'applebell')
  assert(!game.stageVotes.has(players[5]))
  game.setup(room,Date.now())
  for(const [i,p] of players.entries())game.action(room,p,{type:'pick-character',character:i})
  vote(0,'applebell')
  vote(0,'moonberry')
  vote(0,'invalid')
  for(let i=1;i<5;i++)vote(i,i<4?'moonberry':'applebell')
  assert.equal(room.phase,'lobby')
  vote(5,'applebell')
  assert.equal(room.phase,'playing')
  vote(0,'applebell')
  assert.equal(game.stageVotes.get(players[0]),'moonberry')
  assert.equal(game.race!.stage,'moonberry')
  assert.equal(game.race!.goods.length,18)
  assert.equal(game.race!.players.length,6)
})

test('only connected votes count at the deadline and late changes are ignored',()=>{
  const {game,room,players}=makeRoom(4)
  room.platform={sessionId:'late',phase:'selecting',deadline:Date.now()+25000}
  assert.equal(game.chooseStage(players),'applebell')
  for(const [i,p] of players.entries())if(i<3)game.action(room,p,{type:'vote-stage',stage:i?'applebell':'moonberry'})
  players[1].socket=players[2].socket=undefined
  room.platform.deadline=Date.now()-1
  game.action(room,players[0],{type:'vote-stage',stage:'applebell'})
  game.setup(room,Date.now())
  assert.equal(game.race!.stage,'moonberry')
})

test('a tied Friends vote resolves once and survives a rematch',()=>{
  const {game,room,players}=makeRoom(2)
  game.action(room,players[0],{type:'vote-stage',stage:'applebell'})
  game.action(room,players[1],{type:'vote-stage',stage:'moonberry'})
  game.start(room,Date.now())
  const stage=game.race!.stage
  assert(['moonberry','applebell'].includes(stage))
  room.phase='finished'
  for(const p of players)game.action(room,p,{type:'rematch',yes:true})
  assert.equal(room.phase,'playing')
  assert.equal(game.race!.stage,stage)
})
