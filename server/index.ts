import { APPLE_SYNC } from '../design/applebell/online/wire.js';
import { AppleMatch } from './applebell.ts';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createNakaPlatform, fileResultStore, launchSeat, profilePhoto } from './naka-platform.ts';
import { TICK_RATE } from '../shared/game.ts';
import { PARTY_JOIN_MS } from '../shared/match-setup.ts';
import { readInput } from '../shared/protocol.ts';
import { newPlayer, rankings } from './simulation.ts';
import type { Player, Room } from './simulation.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';

const dist = resolve('dist');
const rooms = new Map<string,Room>();
const sessions = new Set<string>();
const nakaMode = process.env.PLATFORM === 'naka';
const apiUrl = process.env.NAKA_API_URL;
const serverKey = process.env.NAKA_SERVER_KEY;
if(nakaMode && (!apiUrl || !serverKey))throw new Error('Set NAKA_API_URL and NAKA_SERVER_KEY.');
const results = resolve(process.env.DATA_DIR || (nakaMode ? '/data' : './data'));
const pending=resolve(process.env.NAKA_PENDING_FILE || resolve(results,'pending-results.json'));
if(nakaMode)await mkdir(dirname(pending),{recursive:true});
const store=fileResultStore(pending,fs);
const naka=nakaMode&&apiUrl&&serverKey?createNakaPlatform({apiUrl,serverKey,store}):undefined;
const slug=process.env.NAKA_GAME_SLUG||'market-dash';
const publicOrigin=process.env.PUBLIC_URL?new URL(process.env.PUBLIC_URL).origin:undefined;
if(naka){void naka.flushPending().catch(logResults);setInterval(()=>void naka.flushPending().catch(logResults),60_000).unref();}
function logResults(){console.error('Naka result storage or delivery failed');}

async function serve(req:IncomingMessage,res:ServerResponse) {
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end();return;}
  const path = decodeURIComponent(new URL(req.url??'/', 'http://local').pathname);
  if(path==='/healthz'){res.writeHead(200,{'content-type':'text/plain'}).end('ok');return;}
  if(!['/','/index.html','/applebell.html','/moonberry.html'].includes(path)){res.writeHead(404).end();return;}
  const file=resolve(dist,path==='/moonberry.html'?'moonberry.html':'applebell.html');
  let source=file;
  res.setHeader('Vary','Accept-Encoding');
  const accepted = (req.headers['accept-encoding'] ?? '').toLowerCase().split(',').map(value=>value.trim());
  for (const codec of ['br','gzip']) {
    if (!accepted.some(value=>value.split(';')[0].trim()===codec && !/;\s*q=0(?:\.0*)?$/.test(value))) continue;
    const candidate=file+(codec==='br'?'.br':'.gz');
    if (!(await stat(candidate).catch(()=>undefined))?.isFile()) continue;
    source=candidate;
    res.setHeader('Content-Encoding',codec);
    break;
  }
  const info=await stat(source).catch(()=>undefined);
  if(!info?.isFile()){res.writeHead(404).end();return;}
  const etag='W/"'+info.size.toString(16)+'-'+info.mtimeMs.toString(16)+'"';
  res.setHeader('Cache-Control','no-cache');
  res.setHeader('ETag',etag);
  if(req.headers['if-none-match']===etag){res.writeHead(304).end();return;}
  res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-length':info.size,'x-content-type-options':'nosniff'});
  if(req.method==='HEAD')res.end();
  else createReadStream(source).on('error',()=>res.destroy()).pipe(res);
}
const server=createServer((req,res)=>void serve(req,res).catch(()=>res.writeHead(400).end()));
const wss=new WebSocketServer({noServer:true,maxPayload:8192,perMessageDeflate:false});
server.on('upgrade',(req,socket,head)=>{
  try{
    const origin=new URL(req.headers.origin??'');
    if(req.url!=='/ws'||(publicOrigin?origin.origin!==publicOrigin:origin.host!==req.headers.host)||!['http:','https:'].includes(origin.protocol))throw Error();
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));
  }catch{socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');}
});
type Peer = { appleSync?:boolean; room?:Room;player?:Player; busy:boolean; last:number; received:boolean; budget:number; window:number };
const peers=new Map<WebSocket,Peer>();
function send(ws:WebSocket,data:unknown) {
  if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data));
}
function fail(ws:WebSocket,message:string){send(ws,{type:'error',message});}
function createRoom(capacity:number,seconds=240) {
  if(rooms.size>=200)throw Error('All rooms are busy. Try again shortly.');
  let id:string;
  do{id=randomBytes(4).toString('hex').slice(0,6).toUpperCase();}while(rooms.has(id));
  const room:Room={id,capacity,apple:new AppleMatch(seconds),players:[],tick:0,
    phase:'lobby',startedAt:0,activity:Date.now()};
  rooms.set(id,room);
  return room;
}
function attach(ws:WebSocket,peer:Peer,r:Room,p:Player){
  if(peer.appleSync)r.apple.compact.add(ws);
  const old=p.socket;
  p.socket=ws;p.expires=0;p.inputX=0;p.inputZ=0;p.wantDash=false;
  old?.close(4001,'Replaced');
  Object.assign(peer,{room:r,player:p,received:false});
  r.activity=Date.now();
  send(ws,{type:'joined',room:r.id,seat:p.seat,token:p.token,phase:r.phase});
  if(r.phase==='lobby')r.apple.lobby(r);
  else {r.apple.snapshot(ws);r.apple.presence(r,p);}
}
function publicResult(r:Room){return rankings(r).map(({userId,...p})=>p);}
function advanceSetup(r: Room, now: number) {
  const setup = r.platform;
  if (!setup || r.phase !== 'lobby') return;
  if(!r.apple.setup(r,now)){
    for(const p of r.players)if(p.socket){
      send(p.socket,{type:'setup-cancelled',message:'At least two players must join. Return to your party and try again.'});
      p.socket.close(4000,'Party incomplete');
    }
    rooms.delete(r.id);
  }
}
async function handle(ws:WebSocket,peer:Peer,data:Buffer,isBinary:boolean) {
  if(isBinary){
    const input=readInput(data), r=peer.room,p=peer.player;
    if(!input||!p||p.socket!==ws||r?.phase!=='playing')return;
    const delta=(input.seq-peer.last)&65535;
    if(peer.received&&(!delta||delta>=32768))return;
    peer.received=true;peer.last=input.seq;
    p.inputX=input.x;p.inputZ=input.z;p.wantDash ||= input.dash;p.lastInput=r.apple.race?.tick??r.tick;
    return;
  }
  const msg=JSON.parse(data.toString()) as Record<string,unknown>;
  if(!msg||typeof msg!=='object')return;
  if(msg.type==='resync' && peer.room){
    if(peer.room.phase==='playing' && peer.player?.socket===ws)peer.room.apple.snapshot(ws,true);
    return;
  }
  if(msg.type==='leave'){ws.close(1000,'Left');return;}
  if(peer.room){
    if(peer.player?.socket!==ws)return;
    return peer.room.apple.action(peer.room,peer.player,msg);
  }
  if(msg.game!=='applebell')throw Error('Please reload Applebell Market.');
  peer.appleSync=msg.appleSync===APPLE_SYNC;
  const name=typeof msg.name==='string'?msg.name.trim().slice(0,18):'';
  if(msg.type==='create'){
    const capacity=Number(msg.capacity??6);
    if(!Number.isInteger(capacity)||capacity<2||capacity>6)throw Error('Choose 2–6 players.');
    const r=createRoom(capacity,msg.seconds===60?60:240),p=newPlayer(0,name||'P1');
    r.apple.assign(r,p,msg.character);
    r.players.push(p);attach(ws,peer,r,p);
    return;
  }
  if(msg.type==='naka'){
    if(!naka||typeof msg.token!=='string'||typeof msg.session!=='string')throw Error('Naka Lite rooms are not configured.');
    const identity=await naka.identify(msg.token);
    if(ws.readyState!==WebSocket.OPEN)return;
    const seat=launchSeat(identity,msg.session,slug);
    if(seat<0)throw Error('This Naka Lite room is unavailable.');
    const {session,player}=identity;
    const roster=session.roster;
    if((await store.all()).some(job=>job.id===session.sessionId))throw Error('This match has ended.');
    if(ws.readyState!==WebSocket.OPEN)return;
    let r=[...rooms.values()].find(room=>room.platform?.sessionId===session.sessionId);
    if(!r){
      if(sessions.has(session.sessionId))throw Error('This match has ended.');
      r=createRoom(session.roster.length);
      sessions.add(session.sessionId);
      setTimeout(()=>sessions.delete(session.sessionId),86_400_000).unref();
      r.platform={sessionId:session.sessionId,phase:'waiting',deadline:Date.now()+PARTY_JOIN_MS};
      r.players=session.roster.map((entry,i)=>({...newPlayer(i,String(entry.username||'P'+(i+1)).slice(0,18)),userId:entry.userId,expires:Date.now()+60_000}));
    }
    if(roster.length!==r.players.length || roster.some((entry,i)=>entry.userId!==r!.players[i].userId))
      throw Error('The party roster changed. Please relaunch.');
    const p=r.players[seat];
    if(p.forfeited)throw Error('The rejoin window has expired.');
    p.photo=profilePhoto(player.avatar)??profilePhoto(roster[seat].avatar);
    p.token=randomBytes(18).toString('base64url');
    attach(ws,peer,r,p);
    advanceSetup(r,Date.now());
    return;
  }
  if(msg.type!=='join'&&msg.type!=='resume')return;
  const r=rooms.get(String(msg.room).trim().toUpperCase());
  if(!r)throw Error('Room not found.');
  if(msg.type==='resume'){
    const p=r.players.find(player=>player.token===msg.token&&!player.forfeited);
    if(!p)throw Error('The rejoin window has expired.');
    attach(ws,peer,r,p);
    advanceSetup(r,Date.now());
    return;
  }
  if(r.platform||r.phase!=='lobby'||r.players.length>=r.capacity)throw Error('The room is full or the match has started.');
  const seat=Array.from({length:r.capacity},(_,i)=>i).find(i=>!r.players.some(p=>p.seat===i))!;
  const p=newPlayer(seat,name||'P'+(seat+1));
  r.apple.assign(r,p,msg.character);
  r.players.push(p);attach(ws,peer,r,p);
}
wss.on('connection',ws=>{
  const peer:Peer={busy:false,last:0,received:false,budget:0,window:Date.now()};
  peers.set(ws,peer);
  const deadline=setTimeout(()=>{if(!peer.room)ws.close(4000,'Join timed out');},15_000);
  ws.on('error',()=>ws.terminate());
  ws.on('message',(data,binary)=>{
    const now=Date.now();
    if(now-peer.window>=1000){peer.window=now;peer.budget=0;}
    if(++peer.budget>70){ws.close(1008,'Rate limited');return;}
    // Serialize asynchronous joins. An attached player's actions are handled
    // synchronously and can arrive together, including changes to a vote.
    const joining=!binary&&!peer.room;
    if(joining&&peer.busy)return;
    if(joining)peer.busy=true;
    void handle(ws,peer,data as Buffer,binary).catch(error=>fail(ws,error instanceof SyntaxError?'Invalid request.':String(error.message).slice(0,160)))
      .finally(()=>{if(joining)peer.busy=false;});
  });
  ws.on('close',(code,why)=>{
    clearTimeout(deadline);peers.delete(ws);
    const {player:p,room:r}=peer;
    if(!p||!r||p.socket!==ws)return;
    p.socket=undefined;p.expires=Date.now()+30_000;p.wantDash=false;
    if(code===1000&&why.toString()==='Left'){
      p.expires=0;p.forfeited=true;
    }
    if(r.phase!=='lobby')r.apple.presence(r,p);
    if(r.phase==='lobby'){
      if(!r.platform && p.forfeited)r.players=r.players.filter(q=>q!==p);
      r.apple.lobby(r);
      if(r.platform)advanceSetup(r,Date.now());
    }
  });
});
const keepAlive=setInterval(()=>{
  for(const ws of peers.keys())if(ws.readyState===WebSocket.OPEN)ws.ping();
},15_000);
keepAlive.unref();
setInterval(()=>{
  const now=Date.now();
  for(const r of rooms.values()){
    const online=r.players.filter(p=>p.socket).length;
    for(const p of r.players)if(!p.socket&&p.expires&&p.expires<=now){p.expires=0;p.forfeited=true;if(r.phase==='lobby'&&r.platform)r.apple.lobby(r);}
    if(r.phase==='lobby'&&!r.platform&&r.players.some(p=>p.forfeited)){
      r.players=r.players.filter(p=>!p.forfeited);r.apple.lobby(r);
    }
    if(r.phase==='lobby'&&r.platform){
      advanceSetup(r,now);
      if(!rooms.has(r.id))continue;
    }
    if(r.phase==='finished'||(!online && !(r.platform && r.phase==='playing'))){
      if(now-r.activity>90_000){for(const p of r.players)p.socket?.close(1000,'Room closed');rooms.delete(r.id);continue;}
    }else r.activity=now;
    if(r.phase!=='playing')continue;
    if(!r.apple.advance(r,now))continue;
    for(const p of r.players)if(p.socket)send(p.socket,{type:'result',players:publicResult(r)});
    if(naka&&r.platform)void naka.reportResult({
      sessionId:r.platform.sessionId,startedAt:r.startedAt,endedAt:now,map:r.apple.race!.stage,
      players:rankings(r).map(p=>({userId:p.userId!,rank:p.rank,score:p.score,playtimeSec:r.apple.playtime(p.seat)}))
    }).catch(logResults);
  }
},1000/TICK_RATE);
const port=Number(process.env.PORT??5182);
server.listen(port,process.env.HOST??'0.0.0.0',()=>console.log('Market Dash on port '+port));
