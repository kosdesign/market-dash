import { traffic, festival } from '../moonberry/rules.js'
// Applebell's arena uses the actual GLB stands and tills, plus round/capsule
// scenery. All drivers use the same fixed-step rules, including the bots.
import { ORDERS, MATCH_TICKS, TICK_RATE, CHECKOUT_TICKS, PAD_W, PAD_D } from '../../shared/game.ts'
import { WALK_SPEED, SPEED_MULTIPLIER, ICE_SLOW_MULTIPLIER } from '../../shared/powerups.ts'

import { distance, route, confine } from './floor.js'
import { HZ, locked, createPowers, startPowers, resolvePowers, scatter, block, steerGoal, avoidBomb } from './powers/rules.js'

export { HZ }
export const SECONDS = MATCH_TICKS / TICK_RATE
export const PARK = CHECKOUT_TICKS * HZ / TICK_RATE
export const COOLDOWN = 5 * HZ
const BURST = Math.round(.3 * HZ)
const orders = ORDERS.map(counts =>
  counts.flatMap((n, sku) => Array(n).fill(sku)))
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const slots = index => orders[index ? 1+(index-1)%(orders.length-1) : 0]
  .map(type => ({type, state:'need'}))

export function createRace(goods, pads, human=0, seconds=SECONDS, random=Math.random, count=4, moonberry=false) {
  const players = Array.from({length:count},(_,id) => {
    const seat = human<0 ? id : (id-human+count)%count
    const x = [10.2,17.8,21.1,6.9,12.75,15.25][seat]
    return {
      id, x, z:15.22, yaw:Math.PI, vx:0, vz:0, turn:0, dash:0, cooldown:0,
      speed:0, guard:0, stun:0, frozen:0, slow:0,
      shield:0, hit:0, bump:0, parked:0, score:0, orders:0, items:0, lane:-1,
      order:moonberry?[4,0,5].map(type=>({type,state:'need'})):slots(0), bot:human<0 || id===human ? null : {
        seat, think:0, target:null, wait:seat*9, avoid:0, prev:{x,z:15.22}
      }
    }
  })
  return {
    ...createPowers(), ...(moonberry?{moonberry, vendor:traffic(0,HZ)}:{}), players, human, random, goods:goods.map(({type,x,z})=>({type,x,z,ready:0})),
    pads, drops:[], events:[], tick:0, duration:seconds*HZ, finished:false
  }
}

export function ranking(race) {
  return [...race.players].sort((a,b)=>Number(!!a.out)-Number(!!b.out)||b.score-a.score || a.id-b.id)
    .map((p,i,list)=>({p,rank:1+list.findIndex(q=>!!q.out===!!p.out && q.score===p.score)}))
}
export const load = p => p.order.filter(s=>s.state==='cart')
export const needs = (p,type) => p.order.some(s=>s.type===type && s.state==='need')
export const laneAt = (r,p) => r.pads.findIndex(t=>Math.abs(p.x-t.x)<=PAD_W/2 && Math.abs(p.z-t.z)<=PAD_D/2)

function plan(r,p) {
  const bot=p.bot
  const carrying=load(p).length
  const full=!p.order.some(s=>s.state==='need')
  const options=[]
  if(!full){
    for(const g of [...r.goods,...r.drops]){
      if(!needs(p,g.type))continue
      const travel=route(p,g).cost
      const eta=(g.owner===undefined || g.owner===p.id ? g.ready : g.unlock)-r.tick
      const wait=Math.max(0,eta*WALK_SPEED/HZ-travel)
      const contested=r.players.some(q=>q!==p && needs(q,g.type) && distance(q,g)<travel && distance(q,g)<3)
      // Keep a useful target through small changes, but react to an empty stand.
      const cost=travel+wait*1.55+(contested?3:0)+(g===bot.target?-1.1:0)
      options.push({target:g,cost})
    }
  }
  if(carrying && (full || r.duration-r.tick<6*HZ || bot.seat===3 && carrying>=2)){
    const rush=r.duration-r.tick<6*HZ
    for(const pad of r.pads) {
      const busy=r.players.some(q=>q!==p && distance(q,pad)<1.65)
      options.push({target:pad,cost:route(p,pad).cost+(busy?2:0)+(rush?-50:full?0:4)})
    }
  }
  bot.target=options.sort((a,b)=>a.cost-b.cost)[0]?.target
  bot.target=steerGoal(r,p,bot.target)
  bot.think=14+bot.seat*3
}

const stop={x:0,z:0}
export function pilot(r,p) {
  const bot=p.bot
  if(bot.wait>0){ bot.wait--; return stop }
  if(bot.target?.kind!==undefined && !r.powers.includes(bot.target))bot.think=0
  if(--bot.think<=0 || !bot.target){
    if(bot.target && distance(bot.prev,p)<.35 && distance(p,bot.target)>1.2 && !p.parked)
      bot.avoid=26
    bot.prev={x:p.x,z:p.z}
    plan(r,p)
  }
  const goal=bot.target
  if(!goal)return stop
  const paying=r.pads.includes(goal)
  if(paying && p.lane>=0 && (p.parked || distance(p,goal)<.85))return stop
  const path=route(p,goal)
  if(path.d<.28)return stop
  let angle=Math.atan2(path.x,path.z)
  const forward=Math.sin(angle), down=Math.cos(angle)
  const cart=r.vendor
  if(cart?.active && Math.abs(p.x-cart.x-cart.direction*.85)<1.9 && Math.abs(p.z-cart.z)<1.7){
    return {x:0,z:p.z<cart.z?-1:1}
  }
  let strike=false
  let steer=0
  for(const q of r.players){
    if(q===p || q.lane>=0)continue
    const dx=q.x-p.x, dz=q.z-p.z
    const ahead=dx*forward+dz*down, side=dx*down-dz*forward
    if(ahead<.03 || ahead>3.7 || Math.abs(side)>1.54)continue
    if(Math.abs(side)<.9 && !q.shield && load(q).length && !p.cooldown && path.d>1.65){
      strike=true
    }else if(ahead<2.55){
      steer+=(side>.1?-1:1)*(2.6-ahead)*.57
    }
  }
  if(bot.avoid>0){ bot.avoid--; angle+=1.27 }
  else if(!strike) angle+=clamp(steer,-1.12,1.12)
  const diversion=avoidBomb(r,p,angle)
  const avoiding=diversion!==angle
  angle=diversion
  const sprint=path.clear && path.d>6 && !steer && Math.abs(wrap(angle-p.yaw))<.15
  const pace=[0,.89,.83,.78][bot.seat]
  return {x:Math.sin(angle)*pace,z:Math.cos(angle)*pace,dash:!avoiding && !bot.avoid && (strike||sprint)}
}

export function drive(r,p,input){
  for(const key of ['cooldown','hit','bump','shield'])if(p[key])p[key]--
  if(locked(p))return
  if(r.moonberry)festival(r,p,HZ)
  const len=Math.hypot(input.x,input.z)
  const heading=len?Math.atan2(input.x,input.z):p.yaw
  if(input.dash && !p.slow && !p.cooldown && !p.hit && laneAt(r,p)<0){
    p.dash=BURST
    p.cooldown=COOLDOWN
    p.yaw=heading
    r.events.push({kind:'dash',p})
  }
  if(p.hit>13){
    p.vx*=.9
    p.vz*=.9
  }else if(p.dash){
    p.vx=Math.sin(p.yaw)*2*WALK_SPEED
    p.vz=Math.cos(p.yaw)*2*WALK_SPEED
  }else{
    const delta=wrap(heading-p.yaw)
    p.yaw=wrap(p.yaw+clamp(delta,-.26,.26))
    p.turn+=.19*(clamp(delta,-1,1)-p.turn)
    // A loaded cart needs a little more room to start and stop. Scrub
    // lateral velocity more slowly, especially after a fast change of course.
    const weight=load(p).length
    const response=len ? .15-.008*weight : .34-.012*weight
    const speed=WALK_SPEED*(p.slow?ICE_SLOW_MULTIPLIER:p.speed?SPEED_MULTIPLIER:1)/Math.max(1,len)
    const side=len?(input.z*p.vx-input.x*p.vz)/len:0
    const slip=len?side*(.023+.006*weight)/len:0
    p.vx+=(input.x*speed-p.vx)*response+slip*input.z
    p.vz+=(input.z*speed-p.vz)*response-slip*input.x
    if(!len && Math.hypot(p.vx,p.vz)<.09)p.vx=p.vz=0
  }
  p.x+=p.vx/HZ
  p.z+=p.vz/HZ
  const vx=p.vx,vz=p.vz
  confine(p,r)
  const loss=Math.hypot(p.vx-vx,p.vz-vz)
  if(loss>3.65 && !p.bump){
    const nx=(p.vx-vx)/loss,nz=(p.vz-vz)/loss
    p.bump=16
    const hard=loss>6.8
    if(hard){
      p.vx+=nx*1.88
      p.vz+=nz*1.88
    }
    r.events.push({kind:'wall',p,nx,nz,hard})
  }
  p.lane=laneAt(r,p)
  if(p.lane>=0)p.dash=0
}

function knock(r,p,nx,nz) {
  if(locked(p))return
  p.hit=29
  p.vx=8*nx
  p.vz=8*nz
  p.dash=0
  const bag=load(p)
  if(!bag.length || block(r,p,null) || p.shield)return
  const slot=bag[Math.floor(r.random()*bag.length)]
  p.shield=2*HZ
  const side=r.random()<.5?-1:1
  scatter(r,p,slot,nx*1.1-nz*side*1.55,nz*1.1+nx*side*1.55)
}

// Two overlapping circles per cart cover the shopper and the front basket.
function collide(r,a,b) {
  if(a.lane>=0 || b.lane>=0 || distance(a,b)>2.42)return
  let depth=0,nx=0,nz=0
  for(const i of [-.42,.56])for(const j of [-.42,.56]){
    const x=b.x+j*Math.sin(b.yaw)-a.x-i*Math.sin(a.yaw)
    const z=b.z+j*Math.cos(b.yaw)-a.z-i*Math.cos(a.yaw)
    const d=Math.hypot(x,z)
    if(1.28-d>depth){
      depth=1.28-d
      nx=d?x/d:1
      nz=d?z/d:0
    }
  }
  if(!depth)return
  const closing=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz
  const hardA=a.dash>0, hardB=b.dash>0
  for(const [p,sign] of [[a,-1],[b,1]]){
    if(locked(p))continue
    p.x+=sign*nx*depth*.5
    p.z+=sign*nz*depth*.5
    // Bounce the charging cart back along the contact normal. Preserve the
    // tangential component so a glancing hit can still slide past.
    const impulse=Math.max(0,closing)*((hardA||hardB) ? 1.14 : .64)
    p.vx+=sign*nx*impulse
    p.vz+=sign*nz*impulse
    confine(p,r)
  }
  if(hardA || hardB || (closing>2.1 && !a.bump && !b.bump)){
    a.bump=b.bump=19
    r.events.push({kind:'impact',a,b,nx,nz,hard:hardA||hardB})
  }
  if(hardA)knock(r,b,nx,nz)
  if(hardB)knock(r,a,-nx,-nz)
  if(hardA || hardB)a.dash=b.dash=0
}

// Applebell has one carrot and one donut stand. Scale their queues with
// the roster. Use the starting roster so disconnects cannot change timing.
export function restockTicks(r,type){
  const extra=r.players.length-4
  if(extra<=0 || r.moonberry)return 3*HZ
  let stands=0
  for(const shelf of r.goods)if(shelf.type===type)stands++
  return 3*HZ-extra*Math.max(0,3-stands)*Math.round(.4*HZ)
}

function shop(r,p) {
  if(locked(p))return
  p.lane=laneAt(r,p)
  if(p.hit>13){p.parked=0;return}
  // Preserve spill priority without copying all shelf entries per driver.
  for(let i=0;i<r.drops.length+r.goods.length;i++){
    const g=i<r.drops.length?r.drops[i]:r.goods[i-r.drops.length]
    if(g.ready>r.tick || distance(p,g)>.98)continue
    if(g.owner!==undefined && g.owner!==p.id && r.tick<g.unlock)continue
    const slot=p.order.find(s=>s.type===g.type && s.state==='need')
    if(!slot)continue
    slot.state='cart'
    if(g.owner===undefined)g.ready=r.tick+restockTicks(r,g.type)
    else r.drops.splice(i--,1)
    r.events.push({kind:'pickup',p,slot,source:g})
    if(p.bot){p.bot.think=0;p.bot.wait=9+p.bot.seat*3}
  }
  if(p.lane<0 || Math.hypot(p.vx,p.vz)>.2 || !load(p).length){p.parked=0;return}
  if(++p.parked<PARK)return
  const items=load(p)
  items.forEach(slot=>slot.state='paid')
  const complete=p.order.every(s=>s.state==='paid')
  const bonus=complete?20:0
  const gain=items.length*10+bonus
  p.score+=gain
  p.items+=items.length
  p.parked=0
  if(complete)p.order=slots(++p.orders)
  if(p.bot){p.bot.target=null;p.bot.wait=18}
  r.events.push({kind:'pay',p,gain,complete,items,bonus})
}

export function tick(r,input=stop,drivers=null) {
  if(r.finished)return
  r.tick++
  if(r.moonberry)r.vendor=traffic(r.tick,HZ)
  if(r.drops.length)r.drops=r.drops.filter(g=>g.end>r.tick)
  startPowers(r)
  const commands=drivers || r.players.map(p=>locked(p)||p.out?stop:p.id===r.human ? input : p.bot ? pilot(r,p) : stop)
  for(const p of r.players)if(!p.out)drive(r,p,commands[p.id])
  for(let i=0;i<r.players.length;i++){
    const p=r.players[i]
    if(p.out)continue
    for(let j=i+1;j<r.players.length;j++){
      const q=r.players[j]
      if(!q.out)collide(r,p,q)
    }
  }
  resolvePowers(r)
  // Rotate priority when multiple shoppers reach one item on the same tick.
  for(let i=0;i<r.players.length;i++){
    const p=r.players[(r.tick+i)%r.players.length]
    if(p.out)continue
    shop(r,p)
    if(p.dash)p.dash--
  }
  r.finished=r.tick>=r.duration
}
