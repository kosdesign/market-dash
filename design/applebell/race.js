// Applebell's arena uses the actual GLB stands and tills, plus round/capsule
// scenery. All drivers use the same fixed-step rules, including the bots.
import { ARENAS, MATCH_TICKS, TICK_RATE, CHECKOUT_TICKS, PAD_W, PAD_D } from '../../shared/game.ts'
import { WALK_SPEED } from '../../shared/powerups.ts'

export const HZ = 2 * TICK_RATE
export const SECONDS = MATCH_TICKS / TICK_RATE
export const PARK = CHECKOUT_TICKS * HZ / TICK_RATE
export const COOLDOWN = 5 * HZ
const BURST = Math.round(.3 * HZ)
const orders = ARENAS.supermarket.orders.map(counts =>
  counts.flatMap((n, sku) => Array(n).fill(sku)))
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const center = {x:14, z:10.73}
const radius = 3.68
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const slots = index => orders[index ? 1+(index-1)%(orders.length-1) : 0]
  .map(type => ({type, state:'need'}))

export function createRace(goods, pads, human=0, seconds=SECONDS, random=Math.random) {
  const players = [0,1,2,3].map(id => {
    const seat = (id-human+4)%4
    const x = [10.2,17.8,21.1,6.9][seat]
    return {
      id, x, z:15.22, yaw:Math.PI, vx:0, vz:0, turn:0, dash:0, cooldown:0,
      shield:0, hit:0, bump:0, parked:0, score:0, orders:0, items:0, lane:-1,
      order:slots(0), bot:id===human ? null : {
        seat, think:0, target:null, wait:seat*9, avoid:0, prev:{x,z:15.22}
      }
    }
  })
  return {
    players, human, random, goods:goods.map(({type,x,z})=>({type,x,z,ready:0})),
    pads, drops:[], events:[], tick:0, duration:seconds*HZ, finished:false
  }
}

export function ranking(race) {
  return [...race.players].sort((a,b)=>b.score-a.score || a.id-b.id)
    .map((p,i,list)=>({p,rank:1+list.findIndex(q=>q.score===p.score)}))
}
export const load = p => p.order.filter(s=>s.state==='cart')
export const needs = (p,type) => p.order.some(s=>s.type===type && s.state==='need')
export const laneAt = (r,p) => r.pads.findIndex(t=>Math.abs(p.x-t.x)<=PAD_W/2 && Math.abs(p.z-t.z)<=PAD_D/2)

// Slide along the normal, without losing the component parallel to the obstacle.
function push(p,nx,nz,depth) {
  p.x+=nx*depth
  p.z+=nz*depth
  const inward=p.vx*nx+p.vz*nz
  if(inward<0) {
    p.vx-=nx*inward
    p.vz-=nz*inward
    if(inward < -3) p.dash=0
  }
}
function circle(p,x,z,r){
  const dx=p.x-x, dz=p.z-z
  const d=Math.hypot(dx,dz)
  if(d<r) push(p,d ? dx/d : 1,d ? dz/d : 0,r-d)
}
function confine(p) {
  circle(p,center.x,center.z,radius)
  for(const side of [-1,1]){
    const x=14+11.54*side
    const along=clamp(.602*(p.x-x)-.799*side*(p.z-12.42),-1.14,1.14)
    circle(p,x+.602*along,12.42-.799*along*side,2.24)
    circle(p,14+12.9*side,18.99,2)
  }
  if(p.x<1.55)push(p,1,0,1.55-p.x)
  if(p.x>26.45)push(p,-1,0,p.x-26.45)
  if(p.z<3.29)push(p,0,1,3.29-p.z)
  if(p.z>18.5)push(p,0,-1,p.z-18.5)
}

// The scale splits the open floor. Pick the shorter tangent route around its
// rim, then aim straight for the destination as soon as the segment is clear.
function route(p,target) {
  const dx=target.x-p.x, dz=target.z-p.z
  const d=Math.hypot(dx,dz)
  const t=clamp(((14-p.x)*dx+(center.z-p.z)*dz)/(d*d||1),0,1)
  if(Math.hypot(p.x+t*dx-14,p.z+t*dz-center.z)>radius+.12 || t===0 || t===1)
    return {x:dx,z:dz,d,cost:d,clear:true}
  const a=Math.atan2(p.z-center.z,p.x-14)
  const b=Math.atan2(target.z-center.z,target.x-14)
  const delta=wrap(b-a)
  const tangent=Math.acos(Math.min(1,(radius+.12)/distance(center,p)))
  const theta=a+Math.sign(delta)*Math.min(Math.abs(delta),Math.max(.42,tangent))
  const x=14+(radius+.61)*Math.cos(theta)-p.x
  const z=center.z+(radius+.61)*Math.sin(theta)-p.z
  return {x,z,d:Math.hypot(x,z),cost:d+1.5*Math.abs(delta),clear:false}
}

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
  bot.think=14+bot.seat*3
}

const stop={x:0,z:0}
export function pilot(r,p) {
  const bot=p.bot
  if(bot.wait>0){ bot.wait--; return stop }
  if(--bot.think<=0 || !bot.target){
    if(bot.target && distance(bot.prev,p)<.35 && distance(p,bot.target)>1.2 && !p.parked)
      bot.avoid=26
    bot.prev={x:p.x,z:p.z}
    plan(r,p)
  }
  const goal=bot.target
  if(!goal)return stop
  const paying=goal.type===undefined
  if(paying && p.lane>=0 && (p.parked || distance(p,goal)<.85))return stop
  const path=route(p,goal)
  if(path.d<.28)return stop
  let angle=Math.atan2(path.x,path.z)
  const forward=Math.sin(angle), down=Math.cos(angle)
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
  const sprint=path.clear && path.d>6 && !steer && Math.abs(wrap(angle-p.yaw))<.15
  const pace=[0,.89,.83,.78][bot.seat]
  return {x:Math.sin(angle)*pace,z:Math.cos(angle)*pace,dash:!bot.avoid && (strike||sprint)}
}

function drive(r,p,input){
  for(const key of ['cooldown','hit','bump','shield'])if(p[key])p[key]--
  const len=Math.hypot(input.x,input.z)
  const heading=len?Math.atan2(input.x,input.z):p.yaw
  if(input.dash && !p.cooldown && !p.hit && laneAt(r,p)<0){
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
    // Lateral inertia survives a sharp turn. Releasing the controls brakes faster.
    const response=len ? .15 : .34
    const speed=WALK_SPEED/Math.max(1,len)
    p.vx+=(input.x*speed-p.vx)*response
    p.vz+=(input.z*speed-p.vz)*response
    if(!len && Math.hypot(p.vx,p.vz)<.09)p.vx=p.vz=0
  }
  p.x+=p.vx/HZ
  p.z+=p.vz/HZ
  confine(p)
  p.lane=laneAt(r,p)
  if(p.lane>=0)p.dash=0
}

function knock(r,p,nx,nz) {
  p.hit=29
  p.vx=8*nx
  p.vz=8*nz
  p.dash=0
  const bag=load(p)
  if(!bag.length || p.shield)return
  const slot=bag[Math.floor(r.random()*bag.length)]
  slot.state='need'
  p.shield=2*HZ
  const side=r.random()<.5?-1:1
  const drop={type:slot.type,owner:p.id,fromX:p.x,fromZ:p.z,
    x:p.x+nx*1.1-nz*side*1.55,z:p.z+nz*1.1+nx*side*1.55,vx:0,vz:0,
    ready:r.tick+24,unlock:r.tick+24+Math.round(.8*HZ),end:r.tick+10*HZ}
  confine(drop)
  r.drops.push(drop)
  r.events.push({kind:'spill',p,slot,drop})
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
    p.x+=sign*nx*depth*.5
    p.z+=sign*nz*depth*.5
    const impulse=Math.max(0,closing)*.64
    p.vx+=sign*nx*impulse
    p.vz+=sign*nz*impulse
    confine(p)
  }
  if(hardA || hardB || (closing>2.1 && !a.bump && !b.bump)){
    a.bump=b.bump=19
    r.events.push({kind:'impact',a,b,hard:hardA||hardB})
  }
  if(hardA)knock(r,b,nx,nz)
  if(hardB)knock(r,a,-nx,-nz)
  if(hardA || hardB)a.dash=b.dash=0
}

function shop(r,p) {
  p.lane=laneAt(r,p)
  if(p.hit>13){p.parked=0;return}
  for(const g of [...r.drops,...r.goods]){
    if(g.ready>r.tick || distance(p,g)>.98)continue
    if(g.owner!==undefined && g.owner!==p.id && r.tick<g.unlock)continue
    const slot=p.order.find(s=>s.type===g.type && s.state==='need')
    if(!slot)continue
    slot.state='cart'
    if(g.owner===undefined)g.ready=r.tick+3*HZ
    else r.drops.splice(r.drops.indexOf(g),1)
    r.events.push({kind:'pickup',p,slot,source:g})
    if(p.bot){p.bot.think=0;p.bot.wait=9+p.bot.seat*3}
  }
  if(p.lane<0 || Math.hypot(p.vx,p.vz)>.2 || !load(p).length){p.parked=0;return}
  if(++p.parked<PARK)return
  const items=load(p)
  items.forEach(slot=>slot.state='paid')
  const complete=p.order.every(s=>s.state==='paid')
  const gain=items.length*10+(complete?20:0)
  p.score+=gain
  p.items+=items.length
  p.parked=0
  if(complete)p.order=slots(++p.orders)
  if(p.bot){p.bot.target=null;p.bot.wait=18}
  r.events.push({kind:'pay',p,gain,complete})
}

export function tick(r,input=stop) {
  if(r.finished)return
  r.tick++
  r.drops=r.drops.filter(g=>g.end>r.tick)
  const commands=r.players.map(p=>p.id===r.human ? input : p.bot ? pilot(r,p) : stop)
  for(const p of r.players)drive(r,p,commands[p.id])
  for(const [i,p] of r.players.entries())
    for(const q of r.players.slice(i+1))collide(r,p,q)
  // Rotate priority when multiple shoppers reach one item on the same tick.
  for(let i=0;i<4;i++){
    const p=r.players[(r.tick+i)%4]
    shop(r,p)
    if(p.dash)p.dash--
  }
  r.finished=r.tick>=r.duration
}
