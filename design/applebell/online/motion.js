import { HZ, drive } from '../race.js'
import { confine } from '../floor.js'

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a))
const mix=(a,b,t)=>a+(b-a)*t

function blend(out,a,b,t){
  out.x=mix(a.x,b.x,t)
  out.z=mix(a.z,b.z,t)
  out.yaw=a.yaw+angle(b.yaw-a.yaw)*t
}

function pose(p){return {x:p.x,z:p.z,yaw:p.yaw}}

// The local preview only drives a disposable cart against the static floor.
// Pickups, dash acceptance, impacts, timers and scoring stay on confirmed ticks.
function preview(r,p,input,steps,out){
  // Do not steer through a just-confirmed impact or preview an unconfirmed dash.
  if(p.hit||p.bump>=14||p.frozen||p.stun||p.out)return
  const scratch={pads:r.pads,moonberry:r.moonberry,vendor:r.vendor,events:[]}
  const next={...p}
  for(let i=0;i<steps;i++){
    const before=pose(next)
    drive(scratch,next,input.dash?{x:input.x,z:input.z}:input)
    if(next.dash)next.dash--
    if(i+1>=steps){
      blend(out,before,next,steps-i)
      out.vx=next.vx
      out.vz=next.vz
    }
  }
}

// Keep the display clock running between packets. One network frame covers
// two physics ticks. Keep a separate playback time for remote carts so a
// burst of late frames cannot slow steering on the local device.
// Limit prediction when the connection stalls, and discard old samples on resume.
export function cartMotion(){
  let history=[],display=[],clock=0,arrived=0,last=0
  let origin=0,margin=3,remote=0
  function accept(r,now,reset=false){
    const stamp=now*HZ/1000-r.tick
    if(reset||!history.length||r.tick<=history.at(-1).tick||now-arrived>220){
      history=[]
      origin=stamp
      margin=3
      remote=r.tick-margin
      display=r.players.map(p=>({...p}))
      clock=r.tick
      last=now
    }else{
      // Fastest recent arrival estimates the clock offset. Absorb bursts
      // quickly, then return to the LAN delay gradually as delivery settles.
      const elapsed=Math.max(0,now-arrived)/1000
      origin=Math.min(stamp,origin+elapsed*.28)
      margin=clamp(Math.max(margin-elapsed*.85,stamp-origin+2),3,10)
    }
    arrived=now
    history.push({tick:r.tick,poses:r.players.map(pose)})
    if(history.length>12)history.shift()
  }
  function render(r,now,input){
    if(!history.length)accept(r,now,true)
    const dt=clamp((now-last)/1000,0,.1)
    last=now
    clock+=dt*HZ
    const target=r.tick+Math.max(0,now-arrived)*HZ/1000
    // Slew small timing errors instead of restarting a tween on every packet.
    clock+=clamp((target-clock)*.09,-dt*5,dt*5)
    clock=clamp(clock,r.tick-1.5,r.tick+4)
    const ideal=now*HZ/1000-origin-margin
    const step=dt*HZ
    const error=ideal-(remote+step)
    remote=clamp(remote+step+clamp(error*dt*5,-step*.18,step*.16),
      history[0].tick,r.tick+1)
    const at=remote
    const right=history.findIndex(s=>s.tick>=at)
    const b=right<0?history.at(-1):history[right]
    const a=right>0?history[right-1]:b
    const t=a===b?1:clamp((at-a.tick)/(b.tick-a.tick),0,1)
    for(const p of r.players){
      const out=display[p.id]
      const prior=pose(out)
      Object.assign(out,p)
      if(p.id===r.human){
        preview(r,p,input,clamp(clock-r.tick+1.6,0,5),out)
        if(!p.hit&&!p.frozen&&!p.stun&&!p.out && Math.hypot(out.x-prior.x,out.z-prior.z)<1.25){
          blend(out,prior,out,1-Math.exp(-dt*61))
        }
      }else if(!p.frozen&&!p.stun){
        blend(out,a.poses[p.id],b.poses[p.id],t)
        if(at>b.tick&&!p.hit&&p.bump<14){
          const ahead=Math.min(1,at-b.tick)/HZ
          out.x+=p.vx*ahead
          out.z+=p.vz*ahead
        }
      }
      confine(out,r)
    }
    return display
  }
  return {accept,render}
}
