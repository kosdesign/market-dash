import { randomBytes } from 'node:crypto';
import type { WebSocket } from 'ws';
import type { AppleMatch } from './applebell.ts';

export type Player = {
  seat:number; name:string; character?:number; token:string; userId?:string; photo?:string; socket?:WebSocket; expires:number;
  inputX:number; inputZ:number; lastInput:number; wantDash:boolean;
  score:number; orders:number; forfeited:boolean;
};
export type Room = {
  id:string; capacity:number; apple:AppleMatch; players:Player[];
  tick:number; phase:'lobby'|'playing'|'finished'; startedAt:number; activity:number;
  platform?:{sessionId:string;phase:'waiting'|'selecting';deadline:number};
};

export function newPlayer(seat:number,name:string):Player {
  return {seat,name,token:randomBytes(18).toString('base64url'),expires:0,
    inputX:0,inputZ:0,lastInput:0,wantDash:false,score:0,orders:0,forfeited:false};
}

export function rankings(r:Room) {
  return [...r.players].sort((a,b)=>Number(a.forfeited)-Number(b.forfeited)||b.score-a.score||a.seat-b.seat)
    .map((p,i,list)=>({seat:p.seat,name:p.name,score:p.score,orders:p.orders,forfeited:p.forfeited,userId:p.userId,
      rank:list.findIndex(other=>other.forfeited===p.forfeited&&other.score===p.score)+1}));
}
