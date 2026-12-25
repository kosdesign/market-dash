import { PowerKind as K, BOMB_WARNING_SECONDS } from '../../../shared/powerups.ts'
import { HZ } from '../race.js'

// One batch per physics tick. Group arena-wide effects before mixing so that
// a single zap hitting three carts doesn't play three thunderclaps.
export function director(mix){
  let warnedPass=-1
  let next={},previousVoice=-1,streak=0,lastPickup=-Infinity
  const pan=p=>p?Math.max(-.77,Math.min(.77,(p.x-14)/16)):0

  function reset(mode){
    next={}
    warnedPass=-1
    previousVoice=-1
    lastPickup=-Infinity
    mix.reset()
    if(mode==='countdown')count(3)
  }
  function count(n){
    mix.play(n?'scan':'go',n?.35:.72,0,n?.82:1)
  }

  function events(r){
    if(!r.events.length)return
    const local=r.players[r.human],t=r.tick
    const distance=p=>Math.hypot(p.x-local.x,p.z-local.z)
    const focus=p=>p===local?1:.43/(1+distance(p)*.09)
    const candidates=[]
    function say(p,mood,delay=0,priority=0){
      candidates.push({p,mood,delay,priority:priority+(p===local?10:0)})
    }
    function cue(name,p,level=1,rate=1,delay=0,global=false){
      const mine=p===local || global
      const key=name+(mine?'':'_far')
      if(t<(next[key]||0))return
      next[key]=t+(mine?5:15)
      mix.play(name,level*(mine?1:focus(p)),pan(p),rate,delay)
    }
    // Give the local cart first choice for simultaneous effects.
    for(const e of [...r.events].sort((a,b)=>Number(b.p===local)-Number(a.p===local))){
      const {kind,p}=e
      switch(kind){
        case 'pickup':
          if(p===local){
            streak=t-lastPickup<2*HZ?Math.min(streak+1,4):0
            lastPickup=t
          }
          cue('pickup',p,.82,p===local?1+.075*streak:1)
          if(!p.order.some(s=>s.state==='need')){
            cue('reward',p,.55,1.12,.13)
            say(p,'happy',.14)
          }
          break
        case 'pay':
          cue('scan',p,.32,1.23)
          cue('bell',p,.72,1,.12)
          if(e.complete)cue('reward',p,.54,1,.26)
          say(p,'happy',.29,1)
          break
        case 'express':
          cue('zip',p,.54,1.14)
          cue('dash',p,.43,1.43,.045)
          break
        case 'dash':cue('dash',p,.73,1.19);break
        case 'wall':if(e.hard)cue('bump',p,.54,1.14);break
        case 'impact':{
          const near=[e.a,e.b].includes(local)?local:e.a
          cue('bump',near,e.hard?.82:.3,e.hard?.89:1.3)
          if(e.hard)say(near,'ouch',.06)
          break
        }
        case 'spill':
          if(!e.bomb){cue('spill',p,.57,1.12);say(p,'sad',.12,2)}
          break
        case 'power':
          switch(e.power.kind){
            case K.Shield:cue('shield',p,.71);break
            case K.Speed:cue('zip',p,.65);cue('dash',p,.52,1.34,.04);break
            case K.Ice:cue('freeze',p,.73,1,0,true);break
            case K.Thunder:
              cue('zap',p,.44,1.55,0,true)
              cue('thunder',null,.96,1,.17,true)
              break
            case K.Chicken:{
              cue('cluck',p,.65,1.06,0,true)
              const c=r.chickens.find(c=>c.id===e.power.id)
              if(c)say(r.players[c.target],'panic',.11,1)
              break
            }
          }
          break
        case 'strike':say(p,'ouch',.35,3);break
        case 'freeze':say(p,'ouch',.25,3);break
        case 'thaw':cue('crack',p,.75,1,0,true);break
        case 'blast':cue('bomb',e.bomb,.83,1,0,true);break
        case 'bombHit':
          if(e.count)cue('spill',p,.59,1,.14)
          say(p,e.count?'sad':'ouch',.22,2)
          break
        case 'chickenEnd':
          cue('squawk',e.c,.58,e.result==='tired'?.7:1.1,0,true)
          if(e.result==='tumble')cue('bonk',e.c,.9,1,0,true)
          break
        case 'peck':say(p,'ouch',.18,3);break
        case 'blocked':
          cue('block',p,.71,1,e.power===K.Thunder?.18:0,true)
          say(p,'happy',.35,4)
          break
      }
    }
    const best=candidates.sort((a,b)=>b.priority-a.priority)[0]
    if(best && (best.priority>=12 || t>=previousVoice || best.p===local && previousVoice-t<20)){
      const {p,mood,delay}=best
      mix.voice(p.avatar??p.id,mood,p===local?.79:.46,pan(p),delay)
      previousVoice=t+Math.round((delay+.85)*HZ)
    }
  }
  function tick(r){
    const p=r.players[r.human],left=r.duration-r.tick
    if(left===(r.moonberry?16:10)*HZ)mix.rush()
    const cart=r.vendor
    if(cart?.warning && warnedPass!==cart.pass){
      warnedPass=cart.pass
      const side=-cart.direction*.52
      mix.play('bell',.42,side,1.32)
      mix.play('bell',.34,side,1.56,.19)
    }
    if(left>0 && left<=3*HZ && left%HZ===0)mix.play('tick',.73,0,1)
    for(const o of r.powers){
      const time=o.end-r.tick
      if(o.kind===K.Spill && time<=HZ*BOMB_WARNING_SECONDS && time%(time>HZ?18:9)===0){
        const distance=Math.hypot(o.x-p.x,o.z-p.z)
        if(distance<8)mix.play('tick',.67-distance*.065,pan(o),1.15)
      }
    }
    if(!left){
      const won=r.players.every(q=>q.out||q.score<=p.score)
      mix.end()
      mix.play('bell',.72)
      if(won)mix.play('reward',.65,0,1,.23)
      mix.voice(p.avatar??p.id,won?'happy':'sad',.84,0,.42)
    }
  }
  function motion(r){
    const p=r.players[r.human],speed=Math.min(1,Math.hypot(p.vx,p.vz)/7)
    mix.loop('roll',speed>.055?.21*speed:0,.69+speed*.86,pan(p))
    if(r.vendor){
      const v=r.vendor
      const near=1/(1+Math.hypot(v.x-p.x,v.z-p.z)*.21)
      mix.loop('rollVendor',v.active ? .26*near : 0,.87,pan(v))
    }
    const c=r.chickens.find(c=>c.target===p.id)||r.chickens[0]
    const d=c?Math.hypot(c.x-p.x,c.z-p.z):Infinity
    mix.loop('feet',c ? .41/(1+d*.16) : 0,d<3?1.53:1.13,pan(c))
  }
  return {reset,count,events,tick,motion}
}
