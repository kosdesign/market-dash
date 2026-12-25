import { phrases, cooldown } from '../design/applebell/online/phrases.js';
import { randomInt } from 'node:crypto';
import { WebSocket } from 'ws';
import { CHARACTER_PICK_MS } from '../shared/match-setup.ts';
import { TICK_RATE } from '../shared/game.ts';
import { countdownTicks, frameFor, networkRace, replay } from '../design/applebell/online/simulation.js';
import { APPLE_SYNC, packFrame, checkDue, stateCheck } from '../design/applebell/online/wire.js';
import type { Room, Player } from './simulation.ts';

const connected=(p:Player)=>p.socket?.readyState===WebSocket.OPEN && !p.forfeited;
const avatarIds=[0,1,2,3,4,5];
const available=(r:Room)=>avatarIds.filter(id=>!r.players.some(p=>!p.forfeited && p.character===id));
const send=(ws:WebSocket,msg:unknown)=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(msg));};

export class AppleMatch {
  seconds:number;
  stageVotes=new WeakMap<Player,'applebell'|'moonberry'>();
  votes=new Set<number>();
  lastChat=new WeakMap<Player,number>();
  ready=new WeakSet<Player>();
  race?:ReturnType<typeof networkRace>;
  drivers:Player[]=[];
  countdown=countdownTicks;
  began=0;
  previous?:Uint8Array;
  compact=new WeakSet<WebSocket>();
  lastRepair=new WeakMap<WebSocket,number>();
  onlineTicks=new Map<number,number>();

  playtime(seat:number){return Math.round((this.onlineTicks.get(seat)??0)/TICK_RATE);}

  constructor(seconds:number){this.seconds=seconds;}

  assign(r:Room,p:Player,preferred:unknown){
    const free=available(r);
    p.character=typeof preferred==='number' && free.includes(preferred)?preferred:free[0];
  }

  lobby(r:Room){
    const host=r.players.find(connected);
    for(const p of r.players)if(!connected(p)||p===host)this.ready.delete(p);
    const msg={type:'party',room:r.id,host:host?.seat,seconds:this.seconds,
      platform:!!r.platform,phase:r.platform?.phase,remaining:r.platform?Math.max(0,r.platform.deadline-Date.now()):0,
      players:r.players.filter(p=>!p.forfeited).map(p=>({seat:p.seat,name:p.name,photo:p.photo,avatar:p.character,stageVote:this.stageVotes.get(p)??null,online:connected(p),ready:this.ready.has(p)}))};
    for(const p of r.players)if(connected(p))send(p.socket!,msg);
  }

  broadcast(r:Room,message:unknown){
    for(const p of r.players)if(connected(p))send(p.socket!,message);
  }

  presence(r:Room,p:Player){
    if(r.phase==='playing'){
      this.broadcast(r,{type:'presence',seat:p.seat,online:!!connected(p),left:p.forfeited});
    }else if(r.phase==='finished' && !r.platform){
      if(!connected(p))this.votes.delete(p.seat);
      this.rematch(r);
    }
  }

  rematch(r:Room){
    if(r.phase!=='finished'||r.platform)return;
    const online=r.players.filter(connected);
    if(online.length>=2 && online.every(p=>this.votes.has(p.seat))){
      // Preserve sockets, room code, seat tokens and input sequence numbers.
      r.phase='lobby';
      r.tick=0;
      this.countdown=countdownTicks;
      this.previous=undefined;
      this.lastRepair=new WeakMap();
      this.onlineTicks.clear();
      this.votes.clear();
      this.lastChat=new WeakMap();
      for(const p of online){
        p.score=p.orders=p.inputX=p.inputZ=p.lastInput=0;
        p.wantDash=false;
      }
      this.start(r,Date.now());
    }else{
      this.broadcast(r,{type:'votes',seats:online.filter(p=>this.votes.has(p.seat)).map(p=>p.seat),total:online.length});
    }
  }

  action(r:Room,p:Player,msg:Record<string,unknown>){
    if(!connected(p))return;
    if(msg.type==='rematch' && !r.platform && r.phase==='finished' && typeof msg.yes==='boolean'){
      if(msg.yes)this.votes.add(p.seat);
      else this.votes.delete(p.seat);
      r.activity=Date.now();
      this.rematch(r);
      return;
    }
    if(msg.type==='chat' && r.phase==='playing'){
      const id=msg.id,now=Date.now();
      if(typeof id!=='number'||!Number.isInteger(id)||id<0||id>=phrases.length)return;
      if(now-(this.lastChat.get(p)??0)<cooldown)return;
      this.lastChat.set(p,now);
      this.broadcast(r,{type:'chat',seat:p.seat,id});
      return;
    }
    if(r.phase!=='lobby')return;
    if(msg.type==='vote-stage'){
      const stage=msg.stage, now=Date.now();
      if(stage!=='applebell' && stage!=='moonberry')return;
      if(r.platform && (r.platform.phase!=='selecting'||now>=r.platform.deadline))return;
      if(this.stageVotes.get(p)===stage)return;
      this.stageVotes.set(p,stage);
      this.lobby(r);
      if(r.platform)this.setup(r,now);
      return;
    }
    if(msg.type==='ping'){
      send(p.socket!,{type:'pong'});
      return;
    }
    if(!r.platform && msg.type==='ready' && typeof msg.ready==='boolean' && p!==r.players.find(connected)){
      if(msg.ready)this.ready.add(p);
      else this.ready.delete(p);
      this.lobby(r);
    }
    if(msg.type==='pick-character'){
      if(r.platform && r.platform.phase!=='selecting')return;
      const id=msg.character;
      if(typeof id!=='number'||p.character===id)return;
      if(!available(r).includes(id)){send(p.socket!,{type:'pick-error',message:'Already taken. Pick another shopper.'});return;}
      p.character=id;
      this.ready.delete(p);
      this.lobby(r);
      if(r.platform)this.setup(r,Date.now());
    }
    if(!r.platform && p===r.players.find(connected)){
      if(msg.type==='start' && r.players.every(q=>q===p||!connected(q)||this.ready.has(q)))this.start(r,Date.now());
      if(msg.type==='duration' && (msg.seconds===60 || msg.seconds===240)){
        if(this.seconds!==msg.seconds)this.ready=new WeakSet();
        this.seconds=msg.seconds;
        this.lobby(r);
      }
    }
  }

  // Keep Naka's entire roster for ranking. Missing players can reconnect
  // during setup, but never create bots or occupy a cart after the deadline.
  setup(r:Room,now:number){
    const setup=r.platform!;
    const active=r.players.filter(p=>!p.forfeited);
    const online=active.filter(connected);
    const all=online.length===active.length, expired=now>=setup.deadline;
    if(active.length<2 || (expired && online.length<2))return false;
    if(setup.phase==='waiting' && (all||expired)){
      setup.phase='selecting';
      setup.deadline=now+CHARACTER_PICK_MS;
      this.lobby(r);
    }else if(setup.phase==='selecting' && (expired || (all && online.every(p=>p.character!==undefined && this.stageVotes.has(p))))){
      this.start(r,now);
    }
    return true;
  }

  chooseStage(online:Player[]){
    let day=0,night=0;
    for(const p of online){
      const vote=this.stageVotes.get(p);
      if(vote==='applebell')day++;
      if(vote==='moonberry')night++;
    }
    if(day===night && day>0)return randomInt(2)?'moonberry':'applebell';
    return night>day?'moonberry':'applebell';
  }

  start(r:Room,now:number){
    const online=r.players.filter(connected);
    if(online.length<2 || r.phase!=='lobby')return;
    this.drivers=online;
    for(const p of r.players)if(!connected(p)){p.forfeited=true;p.expires=0;}
    for(const p of online)if(p.character===undefined)this.assign(r,p,null);
    const roster=online.map(p=>({seat:p.seat,name:p.name,avatar:p.character}));
    this.race=networkRace(roster,this.seconds,randomInt(2**32),this.race?.stage??this.chooseStage(online));
    r.phase='playing';
    this.began=now;
    r.startedAt=now+3000;
    for(const p of online)this.snapshot(p.socket!);
  }

  snapshot(ws:WebSocket,repair=false){
    const race=this.race!;
    if(repair){
      if(race.tick-(this.lastRepair.get(ws)??-60)<60)return;
      this.lastRepair.set(ws,race.tick);
    }
    send(ws,{type:repair?'checkpoint':'race',countdown:this.countdown,state:race,social:true,
      appleSync:this.compact.has(ws)?APPLE_SYNC:undefined,
      base:this.compact.has(ws)&&this.previous?Array.from(this.previous):undefined});
  }

  advance(r:Room,now:number){
    const race=this.race!;
    if(r.phase!=='playing')return false;
    const due=Math.floor((now-this.began)*TICK_RATE/1000);
    // Bound catch-up work if the event loop stalls.
    for(let n=0;n<5 && r.tick<due && !race.finished;n++){
      r.tick++;
      if(this.countdown){
        this.countdown-=2;
        if(this.countdown%60===0)for(const p of this.drivers)if(connected(p))send(p.socket!,{type:'count',left:this.countdown});
        continue;
      }
      const bytes=frameFor(race,this.drivers);
      replay(race,bytes,undefined);
      const packet=packFrame(bytes,this.previous,checkDue(race.tick)?stateCheck(race):undefined);
      this.previous=bytes;
      let checkpoint:string|undefined;
      for(const p of this.drivers){
        p.wantDash=false;
        const ws=p.socket;
        if(!ws||!connected(p))continue;
        this.onlineTicks.set(p.seat,(this.onlineTicks.get(p.seat)??0)+1);
        if(ws.bufferedAmount>65536){ws.terminate();continue;}
        const compact=this.compact.has(ws);
        ws.send(compact?packet:bytes);
        if(race.finished||(!compact && race.tick%120===0)){
          checkpoint??=JSON.stringify({type:'checkpoint',state:race});
          ws.send(checkpoint);
        }
      }
    }
    if(!race.finished)return false;
    race.players.forEach((driver,i)=>{
      const p=this.drivers[i];
      p.score=driver.score;
      p.orders=driver.orders;
    });
    r.phase='finished';
    this.rematch(r);
    return true;
  }
}
