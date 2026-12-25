import rows from './stock.json' with {type:'json'}
export const stock=rows.map(([x,z,type])=>({x,z,type}))
export const pads=[9.05,14,18.95].map(x=>({x,z:16.59}))
export const products=[
  ['Bubble tea','🧋'],['Steamed bun','🥟'],['Glazed skewer','🍢'],
  ['Cotton candy','🍭'],['Mango sticky rice','🥭'],['Star waffle','🧇']
]
export const express={x:22.24,z:10.62}
export const road={left:8.8,right:19.2,z:5.64}
export function traffic(tick,hz){
  const t=tick/hz, pass=Math.floor(t/12), phase=t%12
  const direction=pass%2?-1:1
  const u=Math.min(1,Math.max(0,(phase-5)/3))
  return {x:14+direction*(u-.5)*(road.right-road.left),z:road.z,direction,
    warning:phase>=3 && phase<5, active:phase>=5 && phase<8,pass}
}
export function festival(r,p,hz){
  const inside=Math.abs(p.x-express.x)<1.27 && Math.abs(p.z-express.z)<.81
  if(inside && !p.onStrip && !p.slow){
    p.speed=Math.max(p.speed,Math.round(1.35*hz))
    r.events.push({kind:'express',p})
  }
  p.onStrip=inside
  const c=r.vendor
  if(!c.active || p.lastPass===c.pass || Math.abs(p.x-c.x)>1.4 || Math.abs(p.z-c.z)>1.06)return
  p.lastPass=c.pass
  if(p.guard || p.shield)return
  // A glancing bump interrupts steering briefly, without stealing groceries.
  const nz=p.z>=c.z?1:-1
  p.vz=nz*5.4
  p.vx=c.direction*3
  p.hit=23
  p.dash=0
  p.bump=20
  r.events.push({kind:'wall',p,nx:0,nz,hard:true})
}
