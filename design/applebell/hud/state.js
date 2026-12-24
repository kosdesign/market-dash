import { PowerKind as K, ICE_TICKS, THUNDER_STUN_TICKS } from '../../../shared/powerups.ts'
import { TICK_RATE } from '../../../shared/game.ts'
import { HZ, ranking } from '../race.js'

const localTicks=ticks=>Math.round(ticks*HZ/TICK_RATE)

export function standings(r){
  return ranking(r).map(({p,rank},position)=>({
    id:p.id,score:p.score,position,rank,leader:p.score>0 && rank===1
  }))
}

export function statuses(r,p){
  const chicken=r.chickens.filter(c=>c.target===p.id).sort((a,b)=>a.end-b.end)[0]
  const ice=localTicks(ICE_TICKS)
  return [
    [K.Speed,'Speed',p.speed,4*HZ],
    [K.Shield,'Shield',p.guard,9*HZ],
    [K.Thunder,'Stunned',p.stun,localTicks(THUNDER_STUN_TICKS)],
    [K.Ice,p.frozen?'Frozen':'Slowed',p.frozen||p.slow,ice],
    [K.Chicken,'Chased!',chicken?chicken.end-r.tick:0,chicken?chicken.end-chicken.born:0]
  ].filter(([, ,remaining])=>remaining>0).map(([id,label,remaining,duration])=>({
    id,label,seconds:Math.ceil(remaining/HZ),
    fraction:Math.min(1,remaining/duration),urgent:remaining<=HZ
  }))
}

export function receipt(p){
  const held=p.order.filter(s=>s.state==='cart').length
  const missing=p.order.filter(s=>s.state==='need').length
  return {held,missing,ready:!missing&&held>0,number:p.orders+1}
}

export function awards(e){
  return e.items.map(()=>'+'+(e.gain-e.bonus)/e.items.length).concat(e.bonus?['+'+e.bonus+' BONUS']:[])
}

// HUD coordinates are relative to the game, even in a letterboxed viewport.
export function arc(start,end){
  const lift=Math.min(15,3+Math.abs(end.x-start.x)*.18)
  return Array.from({length:13},(_,i)=>{
    const t=i/12,u=1-(1-t)**1.4
    return {
      left:start.x+(end.x-start.x)*u+'%',
      top:Math.max(3.5,start.y+(end.y-start.y)*u-4*lift*u*(1-u))+'%',
      transform:'translate(-50%,-50%) rotate('+(-18+26*Math.sin(t*Math.PI*1.5))+'deg) scale('+
        (.64+.53*Math.sin(t*Math.PI))+')'
    }
  })
}
