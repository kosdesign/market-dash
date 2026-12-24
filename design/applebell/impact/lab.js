import { PowerKind as K } from '../../../shared/powerups.ts'
import { HZ } from '../race.js'

export const attacks=[K.Ice,K.Thunder,K.Chicken,K.Spill]
const spots=[[7.88,10.34,.62],[10.64,15.08,.27],[17.57,15.12,-.23],[20.18,10.34,-.58]]

const runway=[[7,15.19,1.09],[15.1,15.29,-.64],[18.7,9.95,-.45],[21.06,14.49,-.62]]

// Use the normal pickup, chase and shield rules. Only the initial conditions
// and the trigger time are staged. Returning to a race creates fresh players.
export function prepare(r,defend,shield,kind){
  r.nextPower=Infinity
  r.duration=Infinity
  const order=r.players.map((_,i)=>r.players[(r.human+i)%4])
  if(defend)[order[0],order[1]]=[order[1],order[0]]
  order.forEach((p,i)=>{
    const [x,z,yaw]=(kind===K.Chicken?runway:spots)[i]
    Object.assign(p,{x,z,yaw,bot:null})
    for(const slot of p.order)slot.state='cart'
  })
  if(shield)order[1].guard=9*HZ
  return {caster:order[0],target:order[1]}
}

export function cue(r,kind,{caster,target}){
  const bomb=kind===K.Spill
  const p=bomb?target:caster
  r.powers.push({x:p.x,z:p.z-(bomb?1.66:0),kind,id:++r.serial,born:r.tick,end:r.tick+(bomb?1:2)*HZ})
}

export function setupLab(art,open){
  const $=s=>document.querySelector(s)
  const tabs=[...document.querySelectorAll('#attacks button')]
  let kind=K.Thunder,shield=false,defend=true,actors,tired=false
  function start(){
    const {race,cast,pickup}=open()
    actors=prepare(race,defend,shield,kind)
    for(const p of race.players){
      cast[p.id].chassis.remember(p)
      for(const slot of p.order)pickup(p,slot)
    }
    for(const [i,btn] of tabs.entries())btn.setAttribute('aria-pressed',String(kind===attacks[i]))
    $('#defend').textContent=defend?'Defending':'Attacking'
    $('#guard').setAttribute('aria-pressed',String(shield))
    $('#guard span').textContent=shield?'Shield on':'Shield off'
    $('#miss').hidden=kind!==K.Chicken
    $('#miss').textContent=tired?'Show tackle':'Show tired chicken'
    const source=kind===K.Spill?'Bomb':cast[actors.caster.id].name
    $('#labNote').textContent=source+'  →  '+cast[actors.target.id].name+
      (shield?' · Shielded':' · Unshielded')
  }
  function choose(i){kind=attacks[i];tired=false;start()}
  for(const [i,btn] of tabs.entries()){
    btn.querySelector('img').src=art[attacks[i]]
    btn.onclick=()=>choose(i)
  }
  $('#labBtn img').src=art[K.Chicken]
  $('#guard img').src=art[K.Shield]
  $('#miss').onclick=()=>{tired=!tired;start()}
  $('#guard').onclick=()=>{shield=!shield;tired=false;start()}
  $('#defend').onclick=()=>{defend=!defend;start()}
  $('#labBtn').onclick=$('#again').onclick=start
  function key(e){
    if(e.code==='Escape')$('#labExit').click()
    else if(e.code==='Space'){e.preventDefault();start()}
    else if(e.code==='KeyG')$('#guard').click()
    else if(/^Digit[1-4]$/.test(e.code))choose(+e.code.at(-1)-1)
  }
  return {start,key,beforeTick(r){
    if(r.tick===22)cue(r,kind,actors)
    // Preview the end of a missed chase without waiting through the full timer.
    if(tired && r.tick===23 && r.chickens[0])r.chickens[0].end=r.tick+Math.round(.49*HZ)
  }}
}
