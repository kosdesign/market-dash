// Local-only iframe fixture. Use throwaway identities and an isolated result queue.
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

const game='http://127.0.0.1:5899'
const parent='http://127.0.0.1:5900'
const key='local-fixture-only'
const count=Number(process.argv[2]??6)
assert(Number.isInteger(count)&&count>=2&&count<=6,'Choose 2 to 6 seats')
const roster=['Mango','Peach','Lychee','Yuzu','Cherry','Berry'].slice(0,count).map((username,i)=>({userId:'demo-'+i,username}))
const session={sessionId:'applebell-preview',status:'launching',partyId:'local',game:{slug:'market-dash',players:{min:2,max:6}},roster,reward:null}
let attempts=0,first
const mock=createServer(async(req,res)=>{
  const respond=(code,data)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify({data}))
  if(req.url==='/favicon.ico')return res.writeHead(204).end()
  if(req.method==='GET'){
    const seat=Number(new URL(req.url,parent).searchParams.get('seat'))
    if(!roster[seat])return respond(404,null)
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
    res.end(`<!doctype html><style>body{margin:0;background:#123;color:white}iframe{width:100%;height:94vh;border:0}</style>
    <script>addEventListener('message',e=>{
      if(e.origin!=='${game}'||e.source!==document.querySelector('iframe').contentWindow)return
      const m=e.data
      if(m.source!=='nakalite-game'||!['ready','ended','leave'].includes(m.type)||Object.keys(m).length!==2)throw Error('Unexpected parent message')
      document.querySelector('output').append(m.type+' ')
    })</script>
    <iframe src="${game}/?session=${session.sessionId}#token=local-${seat}"></iframe><output></output>`)
    return
  }
  if(req.headers.authorization!=='Bearer '+key)return respond(401,null)
  let body=''
  for await(const chunk of req)body+=chunk
  const payload=JSON.parse(body)
  if(req.url==='/internal/game-sessions/identify'){
    const player=roster.find((_,i)=>payload.token==='local-'+i)
    if(!player)return respond(401,null)
    return respond(200,{player,session})
  }
  if(req.url==='/internal/game-sessions/'+session.sessionId+'/result'){
    attempts++
    assert.ok(['applebell','moonberry'].includes(payload.map))
    assert.deepEqual(payload.players.map(p=>p.userId).sort(),roster.map(p=>p.userId))
    assert(payload.players.every(p=>Number.isInteger(p.score)&&p.rank>=1&&p.rank<=count&&p.playtimeSec>=0&&p.playtimeSec<=240))
    if(attempts===1){first=body;console.log('Simulating HTTP 503');return respond(503,null)}
    assert.equal(body,first)
    console.log('Result accepted',payload.map,payload.players.map(({rank,score,playtimeSec})=>[rank,score,playtimeSec]))
    session.status='finished'
    return respond(200,{replayed:false})
  }
  respond(404,null)
})
mock.listen(5900,'127.0.0.1',()=>{
  console.log('Local Naka Lite fixture. Open each seat in a separate tab.')
  for(let i=0;i<count;i++)console.log(parent+'/?seat='+i)
})
const child=spawn(process.execPath,['--experimental-strip-types','server/index.ts'],{stdio:'inherit',env:{
  HOST:'127.0.0.1',PORT:'5899',PUBLIC_URL:game,PLATFORM:'naka',NAKA_SERVER_KEY:key,
  NAKA_API_URL:parent,NAKA_PENDING_FILE:join(mkdtempSync(join(tmpdir(),'market-fixture-')),'queue.json')
}})
child.on('exit',()=>mock.close())
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>child.kill())
