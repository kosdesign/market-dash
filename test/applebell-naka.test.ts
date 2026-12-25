import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createNakaPlatform, fileResultStore, launchSeat, profilePhoto } from '../server/naka-platform.ts'

const apiUrl='https://example.invalid/api'
const serverKey='test-only-key'
const roster=Array.from({length:6},(_,i)=>({userId:'id-'+i,username:'Player '+i}))
const result={sessionId:'session-a',startedAt:1000,endedAt:241000,map:'applebell',
  players:roster.map(({userId},i)=>({userId,rank:[1,2,2,4,5,6][i],score:[90,80,80,40,10,0][i],playtimeSec:i===5?0:240}))}

test('Naka identification uses the server credential and never logs the launch token',async()=>{
  const lines:string[]=[]
  const api=createNakaPlatform({apiUrl,serverKey,log:line=>lines.push(line),fetch:async(url,init)=>{
    assert.equal(url,apiUrl+'/internal/game-sessions/identify')
    assert.equal(new Headers(init?.headers).get('authorization'),'Bearer '+serverKey)
    assert.equal(init?.method,'POST')
    const {token}=JSON.parse(String(init?.body))
    if(token==='expired-token')return Response.json({message:token},{status:401})
    return Response.json({data:{player:roster[1],session:{roster}}})
  }})
  await assert.rejects(api.identify('expired-token'),{kind:'invalid_token'})
  assert.equal((await api.identify('valid')).player.userId,'id-1')
  assert.ok(!lines.join('').includes('expired-token'))
})

test('a queued six-player result survives restart, preserves ties and accepts replay acknowledgement',async t=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'applebell-queue-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'results.json')
  const bodies:string[]=[]
  const options={apiUrl,serverKey,retryDelaysMs:[],log:()=>{},fetch:async(url:RequestInfo|URL,init?:RequestInit)=>{
    assert.equal(url,apiUrl+'/internal/game-sessions/session-a/result')
    bodies.push(String(init?.body))
    return bodies.length===1?Response.json({},{status:503}):Response.json({data:{replayed:true}})
  }}
  const first=createNakaPlatform({...options,store:fileResultStore(path,fs)})
  assert.equal((await first.reportResult(result)).queued,true)
  const disk=fileResultStore(path,fs)
  assert.equal((await disk.all()).length,1)
  assert.ok(!fs.readFileSync(path,'utf8').includes(serverKey))
  const second=createNakaPlatform({...options,store:disk})
  assert.equal(await second.flushPending(),1)
  assert.equal(await second.flushPending(),0)
  assert.equal(bodies.length,2)
  assert.equal(bodies[0],bodies[1])
  const sent=JSON.parse(bodies[1])
  assert.equal(sent.map,'applebell')
  assert.deepEqual(sent.players.map(({userId,rank,score,playtimeSec})=>({userId,rank,score,playtimeSec})),result.players)
  assert.deepEqual(await disk.all(),[])
})

test('damaged result queues are preserved for recovery',async t=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'applebell-queue-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'results.json')
  fs.writeFileSync(path,'[')
  await assert.rejects(fileResultStore(path,fs).put({id:'new',firstTriedAt:1,body:{}}))
  assert.equal(fs.readFileSync(path,'utf8'),'[')
})

test('Naka binds each player to a unique seat in the requested active session',()=>{
  const session={sessionId:'match',partyId:'team',status:'launching' as const,roster,reward:null,
    game:{slug:'market-dash',title:'Market Dash',players:{min:2,max:6}}}
  const identity={player:roster[1],session}
  assert.equal(launchSeat(identity,'match','market-dash'),1)
  assert.equal(launchSeat(identity,'different','market-dash'),-1)
  assert.equal(launchSeat(identity,'match','another-game'),-1)
  for(const entries of [[roster[1]],roster.slice(2),[...roster,roster[0]],[roster[1],roster[1]]]){
    assert.equal(launchSeat({...identity,session:{...session,roster:entries}},'match','market-dash'),-1)
  }
  assert.equal(launchSeat({...identity,session:{...session,status:'finished'}},'match','market-dash'),-1)
})

test('party photos accept HTTPS and omit invalid or missing pictures',()=>{
  assert.equal(profilePhoto('https://example.invalid/me.png'),'https://example.invalid/me.png')
  for(const photo of [null,undefined,'','http://example.invalid/img','data:text/plain,foo','https://me:pw@example.invalid/img']){
    assert.equal(profilePhoto(photo),undefined)
  }
})

test('Naka iframe reload keeps ready, ended and leave addressed to the launch parent',async t=>{
  const messages:any[]=[]
  const parent={postMessage:(event:unknown,origin:string)=>messages.push([event,origin])}
  const history={state:null,replaceState(state:any){this.state=state}}
  const location={pathname:'/games/dash/',search:'?session=test',hash:'#token=fixture'}
  const document={referrer:'https://party.example/room'}
  const globals={window:{parent},location,history,document}
  const previous=Object.getOwnPropertyDescriptors(globalThis)
  for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{value,configurable:true})
  t.after(()=>{
    for(const key of Object.keys(globals)){
      if(previous[key])Object.defineProperty(globalThis,key,previous[key])
      else Reflect.deleteProperty(globalThis,key)
    }
  })
  const api=await import('../src/naka-platform.ts')
  assert.equal(api.takeLaunchToken(),'fixture')
  assert.deepEqual(history.state,{platformOrigin:'https://party.example'})
  location.hash=''
  document.referrer='https://game.example/games/dash/?session=test'
  assert.equal(api.takeLaunchToken(),null)
  for(const type of ['ready','ended','leave'] as const)api.toPlatform({type})
  assert.deepEqual(messages,['ready','ended','leave'].map(type=>[{source:'nakalite-game',type},'https://party.example']))
})
