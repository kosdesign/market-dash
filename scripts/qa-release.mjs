// Two simultaneous full-length Naka sessions. Only loopback, temporary
// identities and an isolated queue. Never reads deployment credentials.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import WebSocket from 'ws'
import { networkRace, replay, restore } from '../design/applebell/online/simulation.js'
import { APPLE_SYNC, unpackFrame, stateCheck, inputStream } from '../design/applebell/online/wire.js'
import { pilot, HZ } from '../design/applebell/race.js'

const host='127.0.0.1',key='local-qa-only'
const queue=join(mkdtempSync(join(tmpdir(),'market-release-')),'queue.json')
const stages=['applebell','moonberry']
const first=new Map(),accepted=new Map(),clients=new Set()
const roster=stage=>Array.from({length:6},(_,i)=>({username:'Guest'+i,userId:stage+'-'+i}))
const mock=createServer(async(req,res)=>{
  const answer=(status,data)=>res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify({data}))
  if(req.headers.authorization!=='Bearer '+key)return answer(401,null)
  let raw=''
  for await(const chunk of req)raw+=chunk
  const body=JSON.parse(raw)
  if(req.url==='/internal/game-sessions/identify'){
    const [stage,index]=body.token.split('-'),players=roster(stage)
    return answer(200,{player:players[index],session:{sessionId:stage,status:'launching',partyId:'qa-'+stage,
      game:{slug:'market-dash',players:{min:2,max:6}},roster:players,reward:null}})
  }
  const stage=body.map
  assert(stages.includes(stage))
  assert.equal(req.url,'/internal/game-sessions/'+stage+'/result')
  if(!first.has(stage)){first.set(stage,raw);return answer(503,null)}
  assert.equal(raw,first.get(stage))
  accepted.set(stage,body)
  answer(200,{replayed:false})
})
mock.listen(0,host)
await once(mock,'listening')
const probe=createServer().listen(0,host)
await once(probe,'listening')
const port=probe.address().port,origin='http://'+host+':'+port
await new Promise(resolve=>probe.close(resolve))
const server=spawn(process.execPath,['--experimental-strip-types','server/index.ts'],{stdio:'inherit',env:{
  HOST:host,PORT:String(port),PUBLIC_URL:origin,PLATFORM:'naka',NAKA_SERVER_KEY:key,
  NAKA_API_URL:'http://'+host+':'+mock.address().port,NAKA_PENDING_FILE:queue
}})
function drive(stage,seat){
  return new Promise((resolve,reject)=>{
    let resumed=false,resume,race,base,selected=false,reconnected=false,repaired=false,checks=0,finished=false
    const input=inputStream()
    function connect(){
      const socket=new WebSocket('ws://'+host+':'+port+'/ws',{origin})
      clients.add(socket)
      const send=data=>socket.send(JSON.stringify(data))
      socket.on('error',reject)
      socket.on('open',()=>send({game:'applebell',appleSync:APPLE_SYNC,...(resume||{type:'naka',session:stage,token:stage+'-'+seat})}))
      socket.on('message',(data,binary)=>{
        try{handle(data,binary)}catch(error){reject(error)}
      })
      function handle(data,binary){
        if(binary){
          const packet=unpackFrame(data,base)
          assert(packet && replay(race,packet.frame))
          base=packet.frame
          if(packet.check!==undefined){assert.equal(stateCheck(race),packet.check);checks++}
          if(!seat && race.tick%(60*HZ)===0)console.log(stage,race.tick/HZ,'s',race.players.map(p=>p.score))
          if(seat===5 && !reconnected && race.tick>=15*HZ){
            reconnected=true
            socket.close()
            return
          }
          if(seat===4 && race.tick===30*HZ)send({type:'resync'})
          const p=race.players[seat]
          p.bot??={seat:1,think:0,avoid:0,wait:0,prev:{x:p.x,z:p.z}}
          const cmd=pilot(race,p)
          const bytes=input(cmd.x,cmd.z,cmd.dash,performance.now())
          if(bytes && socket.readyState===1)socket.send(bytes)
          return
        }
        const m=JSON.parse(data)
        if(m.type==='error'||m.type==='setup-cancelled')return reject(Error(m.message))
        if(m.type==='joined'){
          assert.equal(m.seat,seat)
          resume={type:'resume',room:m.room,token:m.token}
        }
        if(m.type==='party' && m.phase==='selecting' && !selected){
          selected=true
          send({type:'vote-stage',stage:seat<4?stage:stages.find(s=>s!==stage)})
          send({type:'pick-character',character:seat})
        }
        if(m.type==='race'||m.type==='checkpoint'){
          const s=m.state
          assert.equal(s.stage,stage)
          assert.equal(s.players.length,6)
          assert.equal(s.duration,240*HZ)
          if(!s.finished)assert.equal(m.appleSync,APPLE_SYNC)
          if(m.type==='race'){
            race=networkRace(s.players,240,s.seed,s.stage)
            race.human=seat
          }else if(!s.finished)repaired=true
          restore(race,s)
          base=m.base?Uint8Array.from(m.base):new Uint8Array(16)
        }
        if(m.type==='result'){
          assert(race.finished && checks>=235)
          if(seat===5)assert(reconnected)
          if(seat===4)assert(repaired)
          for(const p of m.players){
            assert(!p.forfeited && !('userId' in p))
            assert.equal(p.score,race.players[p.seat].score)
          }
          finished=true
          resolve(m.players)
        }
      }
      socket.on('close',()=>{
        clients.delete(socket)
        if(finished)return
        if(reconnected && seat===5 && !resumed){
          resumed=true
          setTimeout(connect,950)
        }else reject(Error('Unexpected disconnect '+stage+' '+seat))
      })
    }
    connect()
  })
}
const timeout=setTimeout(()=>{server.kill();throw Error('QA exceeded five minutes')},300000)
try{
  for(let n=0;n<60;n++){
    if(await fetch(origin+'/healthz').then(r=>r.ok).catch(()=>false))break
    await sleep(100)
  }
  assert.equal((await fetch(origin+'/healthz')).status,200)
  const results=await Promise.all(stages.map(stage=>Promise.all(roster(stage).map((_,i)=>drive(stage,i)))))
  for(let i=0;i<100 && accepted.size<2;i++)await sleep(100)
  await sleep(200)
  assert.equal(accepted.size,2)
  for(const [i,stage] of stages.entries()){
    const [winner,...others]=results[i]
    for(const result of others)assert.deepEqual(result,winner)
    const report=accepted.get(stage)
    assert.equal(report.players.length,6)
    assert(winner.some(p=>p.orders>0))
    for(const p of winner){
      const row=report.players.find(q=>q.userId===stage+'-'+p.seat)
      assert.equal(row.rank,p.rank)
      assert.equal(row.score,p.score)
      assert(row.playtimeSec>=237 && row.playtimeSec<=240)
    }
    console.log('PASS',stage,report.players.map(p=>[p.rank,p.score,p.playtimeSec]))
  }
  assert.deepEqual(JSON.parse(readFileSync(queue,'utf8')),[])
}finally{
  clearTimeout(timeout)
  for(const ws of clients)ws.terminate()
  server.kill()
  mock.close()
}
