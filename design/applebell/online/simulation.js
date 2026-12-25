// The server and browser advance the same two 60 Hz steps for each 30 Hz
// input frame. Only the server can create a frame or declare a result.
import {stock as nightStock,pads as nightPads} from '../../moonberry/rules.js'
import { createRace, HZ, tick } from '../race.js'

// Blender Pickup 00–11 and Checkout 1–3 in world space. Checked against the
// shipped GLB at build time so a scene edit cannot silently change collision.
export const stock=[
  [4.301,4.026,0],[6.338,4.268,1],[8.375,4.026,0],
  [19.625,4.026,2],[21.662,4.268,2],[23.699,4.026,2],
  [5.544,10.819,3],[5.552,12.719,4],[4.712,14.619,3],
  [22.456,10.819,5],[22.448,12.719,5],[23.288,14.619,5]
].map(([x,z,type])=>({x:Math.fround(x),z:Math.fround(z),type}))
export const pads=[8.93,14,19.07].map(x=>({x:Math.fround(x),z:Math.fround(17.928)}))
export const countdownTicks=3*HZ

export function networkRace(roster,seconds,seed,stage='applebell'){
  const night=stage==='moonberry'
  const race=createRace(night?nightStock:stock,night?nightPads:pads,-1,seconds,undefined,roster.length,night)
  race.players.forEach((p,i)=>{
    const {name,seat,avatar}=roster[i]
    Object.assign(p,{name,seat,avatar,out:false})
  })
  return Object.assign(race,{stage,seed,random(){
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }})
}

// A frame has an absolute step, one dash mask, one forfeit mask, and signed
// axes per driver. Quantize before either simulation consumes the controls.
export function frameFor(race,drivers){
  const frame=new Uint8Array(4+drivers.length*2)
  new DataView(frame.buffer).setUint16(0,race.tick,true)
  drivers.forEach((p,i)=>{
    if(p.forfeited)frame[3]|=1<<i
    if(!p.socket || race.tick-p.lastInput>HZ/2)return
    if(p.wantDash)frame[2]|=1<<i
    frame[4+i*2]=Math.round(p.inputX*127)
    frame[5+i*2]=Math.round(p.inputZ*127)
  })
  return frame
}

export function replay(race,frame,afterStep){
  const bytes=new DataView(frame.buffer,frame.byteOffset,frame.byteLength)
  if(frame.length!==4+race.players.length*2 || bytes.getUint16(0,true)!==race.tick)return false
  const controls=race.players.map((p,i)=>{
    if(frame[3]&(1<<i)){
      p.out=true
      p.parked=p.dash=p.vx=p.vz=0
    }
    return {x:bytes.getInt8(4+i*2)/127,z:bytes.getInt8(5+i*2)/127,dash:!!(frame[2]&(1<<i))}
  })
  for(let i=0;i<2;i++){
    tick(race,undefined,controls)
    afterStep?.()
    race.events.length=0
  }
  return true
}

// Keep object identity for active animations and held groceries when correcting
// floating-point drift. Discrete state always follows the server checkpoint.
export function restore(r,state){
  const {players,goods,powers,chickens,drops,...fields}=state
  const human=r.human
  Object.assign(r,fields,{human})
  players.forEach(({order,...data},i)=>{
    const p=r.players[i]
    if(p.orders!==data.orders)p.order=order
    else order.forEach((s,j)=>Object.assign(p.order[j],s))
    Object.assign(p,data)
  })
  goods.forEach((g,i)=>Object.assign(r.goods[i],g))
  for(const [key,list] of Object.entries({powers,chickens,drops})){
    r[key]=list.map(o=>Object.assign(r[key].find(v=>o.id!==undefined?v.id===o.id:
      v.owner===o.owner && v.ready===o.ready && v.x===o.x && v.z===o.z)||{},o))
  }
}
