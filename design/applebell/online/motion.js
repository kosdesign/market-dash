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
  if(p.hit||p.frozen||p.stun||p.out)return
  const scratch={pads:r.pads,events:[]}
  const next={...p}
  for(let i=0;i<steps;i++){
    const before=pose(next)
    drive(scratch,next,input)
    if(next.dash)next.dash--
    if(i+1>=steps){
      blend(out,before,next,steps-i)
      out.vx=next.vx
      out.vz=next.vz
    }
  }
}

// Keep the display clock running between packets. One network frame covers
// two physics ticks. Delay remote carts by 50 ms to absorb uneven delivery.
// Limit prediction when the connection stalls, and discard old samples on resume.
export function cartMotion(){
  let history=[],display=[],clock=0,arrived=0,last=0
  function accept(r,now,reset=false){
    if(reset||!history.length||r.tick<=history.at(-1).tick||now-arrived>220){
      history=[]
      display=r.players.map(p=>({...p}))
      clock=r.tick
      last=now
    }
    arrived=now
    history.push({tick:r.tick,poses:r.players.map(pose)})
    if(history.length>6)history.shift()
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
    const at=clock-3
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
      }else{
        blend(out,a.poses[p.id],b.poses[p.id],t)
        if(at>b.tick&&!p.hit&&!p.frozen&&!p.stun){
          const ahead=Math.min(1,at-b.tick)/HZ
          out.x+=p.vx*ahead
          out.z+=p.vz*ahead
        }
      }
      confine(out)
    }
    return display
  }
  return {accept,render}
}
