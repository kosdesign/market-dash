import { encodeInput } from '../../../shared/protocol.ts'
import { HZ } from '../race.js'

export const APPLE_SYNC=2

// Both ends run the same simulation. Compare gameplay data once a second,
// ignoring sub-millimetre math differences and client-only state like human.
export function stateCheck(r){
  let value=0
  const add=n=>{value=(Math.imul(value,31)+n)|0}
  const coord=n=>add(Math.round(n*1000))
  const point=p=>{coord(p.x);coord(p.z)}
  add(r.tick);add(r.seed);add(r.serial);add(r.nextStorm);add(r.nextPower)
  for(const card of r.deck)add(card)
  for(const p of r.players){
    point(p);coord(p.yaw);coord(p.vx);coord(p.vz);coord(p.turn)
    add(p.score);add(p.orders);add(p.items);add(p.parked);add(p.lane);add(+p.out)
    add(p.speed);add(p.dash);add(p.guard);add(p.cooldown);add(p.hit);add(p.bump)
    add(p.shield);add(p.frozen);add(p.slow);add(p.stun)
    for(const s of p.order)add(s.type*3+(s.state==='need'?0:s.state==='cart'?1:2))
  }
  for(const g of r.goods)add(g.ready)
  for(const g of r.drops){point(g);add(g.type);add(g.owner);add(g.ready);add(g.unlock);add(g.end)}
  for(const o of r.powers){point(o);add(o.kind);add(o.id);add(o.end)}
  for(const c of r.chickens){point(c);add(c.id);add(c.target);add(c.end)}
  return value
}

// WebSocket is ordered and reliable. Each tick carries a 6-seat mask of
// changed axes. Dash is an edge, never inherited. Out is an absolute mask.
// The optional check describes the state AFTER the two steps in this packet.
export function packFrame(frame,previous,check){
  const out=new Uint8Array(frame.length+5)
  out[0]=frame[0];out[1]=frame[1]
  let n=3
  if(frame[2]){out[2]|=64;out[n++]=frame[2]}
  if(frame[3]){out[2]|=128;out[n++]=frame[3]}
  for(let i=4;i<frame.length;i+=2){
    if(previous && frame[i]===previous[i] && frame[i+1]===previous[i+1])continue
    out[2]|=1<<((i-4)/2)
    out[n++]=frame[i]
    out[n++]=frame[i+1]
  }
  if(check!==undefined){
    out[1]|=128
    new DataView(out.buffer).setInt32(n,check,true)
    n+=4
  }
  return out.subarray(0,n)
}

export function unpackFrame(bytes,previous){
  const mask=bytes[2],frame=previous.slice()
  frame[0]=bytes[0];frame[1]=bytes[1]&127
  let n=3
  frame[2]=mask&64?bytes[n++]:0
  frame[3]=mask&128?bytes[n++]:0
  for(let i=4;i<frame.length;i+=2){
    if(!(mask&(1<<((i-4)/2))))continue
    frame[i]=bytes[n++]
    frame[i+1]=bytes[n++]
  }
  const verify=bytes[1]&128
  if(bytes.length!==n+(verify?4:0))return null
  return {frame,check:verify?new DataView(bytes.buffer,bytes.byteOffset).getInt32(n,true):undefined}
}

export const checkDue=tick=>tick%HZ===0

// Send turns and releases promptly. Held controls refresh well before the
// server's 500 ms timeout. A stationary cart needs no input traffic.
export function inputStream(){
  let previousX=0,previousZ=0,last=-Infinity,lastMove=-Infinity,sequence=0
  return (x,z,dash,now)=>{
    const len=Math.max(1,Math.hypot(x,z))
    const qx=Math.round(x/len*127),qz=Math.round(z/len*127)
    const changed=qx!==previousX||qz!==previousZ
    const moving=qx!==0||qz!==0
    if(!dash){
      if(!changed && (!moving||now-last<180))return
      // Reserve space for immediate stop edges under the server's 70 msg/s cap.
      if(changed && moving && now-lastMove<32)return
      // Filter tiny finger tremors without delaying starts, stops or dash.
      if(moving && (previousX||previousZ) && now-last<100 &&
        Math.abs(qx-previousX)+Math.abs(qz-previousZ)<=3)return
    }
    last=now
    if(moving)lastMove=now
    previousX=qx
    previousZ=qz
    return encodeInput(++sequence,0,qx/127,qz/127,dash,true)
  }
}
