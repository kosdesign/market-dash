// Applebell runs two physics steps per tick of the original supermarket.
import { TICK_RATE } from '../../../shared/game.ts'
import {
  PowerKind as K, BLAST_RADIUS, BOMB_FUSE_SECONDS, BOMB_WARNING_SECONDS,
  CHICKEN_LIFE_TICKS, CHICKEN_SPEED, THUNDER_STUN_TICKS, ICE_TICKS
} from '../../../shared/powerups.ts'
import { confine, distance, route } from '../floor.js'

export const HZ = 2 * TICK_RATE
const duration = ticks => Math.round(ticks * HZ / TICK_RATE)
export const locked = p => p.frozen>0 || p.stun>0
export const displaySpots = [
  [7.31,13.1], [18.68,11.09], [22.18,7.3], [14,5.1], [6.22,7.62], [14,15.65]
]
const sockets = [
  ...displaySpots, [9.5,10.1], [18.8,10.56], [8.82,6.51], [19.02,6.96],
  [10.88,14.36], [17.7,14.79], [11.88,4.36], [16.45,4.37], [5.18,8.32],
  [22.63,8.62], [8.1,15.55], [20.43,15.46], [7.28,10.43], [19.74,13.82]
].map(([x,z])=>({x,z}))

export function createPowers() {
  return {
    powers:[], chickens:[], nextPower:0, nextStorm:0, serial:0, deck:[K.Chicken,K.Spill,K.Ice,K.Shield,K.Speed,K.Thunder]
  }
}

function place(r,kind,spot) {
  const life=kind===K.Spill ? BOMB_FUSE_SECONDS : 21
  r.powers.push({...spot,id:++r.serial,kind,born:r.tick,end:r.tick+life*HZ})
}
function spawn(r) {
  if(r.tick<r.nextPower || r.powers.length>=5)return
  if(!r.serial){
    // The two starting lanes each have an immediately useful pickup.
    place(r,K.Speed,{x:8.05,z:12.99})
    place(r,K.Shield,{x:19.91,z:12.92})
    r.nextPower=r.tick+HZ
    return
  }
  const open=sockets.filter(s=>r.players.every(p=>distance(p,s)>1.65) &&
    r.powers.every(o=>distance(o,s)>2.45) && r.drops.every(o=>distance(o,s)>1.45) &&
    r.goods.every(o=>distance(o,s)>1.52) && r.pads.every(o=>distance(o,s)>2.15))
  if(!open.length){r.nextPower=r.tick+HZ;return}
  // Keep only one live copy of each attack. Refill even when the last
  // card is a storm still on cooldown, so other items stay in rotation.
  const available=k=>k===K.Speed || k===K.Shield ||
    ((k!==K.Thunder || r.tick>=r.nextStorm) && !r.powers.some(o=>o.kind===k))
  if(!r.deck.some(available)){
    const bag=[K.Speed,K.Speed,K.Speed,K.Shield,K.Shield,K.Spill,K.Spill,K.Thunder,K.Chicken,K.Ice]
    r.deck=[]
    while(bag.length)r.deck.push(...bag.splice(Math.floor(r.random()*bag.length),1))
  }
  const [kind]=r.deck.splice(r.deck.findIndex(available),1)
  if(kind===K.Thunder)r.nextStorm=r.tick+55*HZ
  place(r,kind,open[Math.floor(r.random()*open.length)])
  r.nextPower=r.tick+3*HZ
}

export function block(r,p,kind){
  if(!p.guard)return false
  p.guard=0
  r.events.push({kind:'blocked',p,power:kind})
  return true
}

export function scatter(r,p,slot,dx,dz,bomb=false) {
  slot.state='need'
  const drop={type:slot.type,owner:p.id,fromX:p.x,fromZ:p.z,x:p.x+dx,z:p.z+dz,vx:0,vz:0,
    ready:r.tick+24,unlock:r.tick+24+Math.round(.8*HZ),end:r.tick+(bomb?15:10)*HZ}
  confine(drop,r)
  r.drops.push(drop)
  r.events.push({kind:'spill',p,slot,drop,bomb})
}

function detonate(r,bomb){
  r.events.push({kind:'blast',bomb})
  for(const p of r.players){
    if(p.out || distance(bomb,p)>BLAST_RADIUS || block(r,p,K.Spill))continue
    const bag=p.order.filter(s=>s.state==='cart')
    p.parked=0
    p.bump=19
    bag.forEach((s,i)=>{
      const a=p.yaw+Math.PI*(.5+2*i/bag.length)
      scatter(r,p,s,1.54*Math.sin(a),1.54*Math.cos(a),true)
    })
    r.events.push({kind:'bombHit',p,count:bag.length})
  }
}

function launch(r,p,power){
  const target=r.players.filter(q=>q!==p && !q.out).sort((a,b)=>distance(p,a)-distance(p,b))[0]
  if(!target)return
  if(r.chickens.length>=2)r.chickens.shift()
  r.chickens.push({id:power.id,owner:p.id,born:r.tick,target:target.id,x:p.x,z:p.z,yaw:p.yaw,
    vx:0,vz:0,end:r.tick+duration(CHICKEN_LIFE_TICKS)})
}
function chase(r,c) {
  if(c.end<=r.tick || r.players[c.target].out){
    r.events.push({kind:'chickenEnd',c,result:'tired'})
    return false
  }
  const p=r.players[c.target]
  const path=route(c,p)
  c.yaw=Math.atan2(path.x,path.z)
  const step=Math.min(path.d,CHICKEN_SPEED/HZ)
  c.x+=Math.sin(c.yaw)*step
  c.z+=Math.cos(c.yaw)*step
  confine(c,r)
  if(distance(c,p)>.82)return true
  const blocked=block(r,p,K.Chicken)
  r.events.push({kind:'chickenEnd',c,result:blocked?'bounce':'tumble'})
  if(!blocked && !locked(p)){
    p.parked=p.dash=0
    p.hit=31
    p.vx=12*Math.sin(c.yaw)
    p.vz=12*Math.cos(c.yaw)
    r.events.push({kind:'peck',p,yaw:c.yaw})
  }
  return false
}

function activate(r,p,power){
  r.events.push({kind:'power',p,power})
  if(power.kind===K.Speed)p.speed=4*HZ
  else if(power.kind===K.Shield)p.guard=9*HZ
  else if(power.kind===K.Chicken)launch(r,p,power)
  else for(const q of r.players){
    if(q===p || q.out)continue
    const guarded=block(r,q,power.kind)
    if(power.kind===K.Thunder){
      if(guarded)continue
      q.stun=duration(THUNDER_STUN_TICKS)
      q.parked=0
      const cargo=q.order.filter(slot=>slot.state==='cart')
      for(const slot of cargo)slot.state='need'
      r.events.push({kind:'strike',p:q,cargo:cargo.map(s=>s.type)})
    }else if(guarded && !q.frozen){
      q.slow=duration(ICE_TICKS)
    }else{
      q.frozen=duration(ICE_TICKS)
      r.events.push({kind:'freeze',p:q})
    }
    if(q.bot)q.bot.think=0
    q.dash=q.hit=q.vx=q.vz=0
  }
}

export function startPowers(r) {
  for(const p of r.players){
    if(p.frozen===1)r.events.push({kind:'thaw',p})
    for(const key of ['speed','guard','stun','frozen','slow'])if(p[key]>0)p[key]--
  }
  r.powers=r.powers.filter(o=>{
    if(o.end>r.tick)return true
    if(o.kind===K.Spill)detonate(r,o)
    return false
  })
  spawn(r)
}

export function resolvePowers(r){
  for(let i=0;i<r.players.length;i++){
    const p=r.players[(i+r.tick)%r.players.length]
    if(p.out || locked(p) || p.hit>13)continue
    const index=r.powers.findIndex(o=>o.kind!==K.Spill && distance(o,p)<.92)
    if(index>=0)activate(r,p,r.powers.splice(index,1)[0])
  }
  r.chickens=r.chickens.filter(c=>chase(r,c))
}

// Opportunistic detours: a nearly completed delivery is worth more than a boost.
export function steerGoal(r,p,goal){
  if(!goal || p.parked || r.duration-r.tick<5*HZ)return goal
  const direct=route(p,goal).cost
  let best=0
  let choice=goal
  for(const o of r.powers){
    if(o.kind===K.Spill || (o.kind===K.Shield && p.guard) || (o.kind===K.Speed && p.speed>HZ))continue
    const first=route(p,o).cost
    if(first>6.2 || first/3.6>(o.end-r.tick)/HZ)continue
    const detour=first+route(o,goal).cost-direct
    const value=[3.7,2.7,0,5,2.4,3.6][o.kind]-detour-.08*first
    if(value>best){best=value;choice=o}
  }
  return choice
}
export function avoidBomb(r,p,angle) {
  if(p.guard)return angle
  for(const o of r.powers){
    if(o.kind!==K.Spill || o.end-r.tick>BOMB_WARNING_SECONDS*HZ)continue
    const d=distance(o,p)
    if(d<BLAST_RADIUS+.18)return Math.atan2(p.x-o.x,p.z-o.z)
    if(d<BLAST_RADIUS+1.8){
      const a=Math.atan2(o.x-p.x,o.z-p.z)
      if(Math.cos(a-angle)>.36)return a+(Math.sin(angle-a)>=0?1.36:-1.36)
    }
  }
  return angle
}
