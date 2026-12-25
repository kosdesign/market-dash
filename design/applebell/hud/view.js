import { GOODS } from '../../../shared/game.ts'
import { HZ, PARK, COOLDOWN } from '../race.js'
import { arc, awards, receipt, standings, statuses } from './state.js'

const $=s=>document.querySelector(s)
function element(parent,tag,style,text){
  const node=document.createElement(tag)
  node.className=style
  if(text!==undefined)node.textContent=text
  parent.append(node)
  return node
}
const bounce=[{scale:'.78 1.12',rotate:'-7deg'},{scale:'1.17 .91',rotate:'4deg'},
  {scale:'.96 1.06',rotate:'-2deg'},{scale:1,rotate:'0deg'}]
const enter=[{translate:'0 -90%',scale:'.7',opacity:0},{translate:'0 8%',scale:'1.07',opacity:1},
  {translate:'0 -4%',scale:'.98'},{translate:'0 0',scale:1}]
const wobble=[0,-8,6,-4,0].map(deg=>({rotate:deg+'deg'}))

export function raceHud({cast,icons,powers,film,screenPoint,products=GOODS}){
  const root=$('#hud'),order=$('#order'),layer=$('#prizes'),toast=$('#toast')
  const timer=$('#timer'),clock=$('#clock'),buffs=$('#buffs'),dash=$('#dash'),tip=$('#tip')
  const slots=new Map(),badges=new Map(),flights=new Map(),motions=new Set()
  let previous=[],sheet,number,ready=false,second,charging,notice,paused=false
  function animate(node,frames,duration=390,delay=0,remove=false){
    if(film.reduced && !remove)return
    // Transient feedback still stays readable in still-camera mode.
    const a=node.animate(film.reduced?[{opacity:1},{opacity:1}]:frames,
      {duration,delay:film.reduced?0:delay,easing:'ease-out',fill:'backwards'})
    if(paused)a.pause()
    motions.add(a)
    a.onfinish=a.oncancel=()=>{
      motions.delete(a)
      if(remove)node.remove()
    }
    return a
  }
  function stop(){
    for(const a of motions)a.cancel()
    motions.clear()
    layer.replaceChildren()
    flights.clear()
  }
  function clear(){
    stop()
    slots.clear()
    badges.clear()
    buffs.replaceChildren()
    order.replaceChildren()
    previous=[]
    number=second=charging=notice=undefined
    ready=paused=false
    for(const c of cast)c.label.classList.remove('leader')
    root.classList.remove('rush')
    $('#cue').textContent=''
  }
  let stillOnPause
  function pause(value){
    paused=value
    if(value)stillOnPause=film.reduced
    if(!value && film.reduced && !stillOnPause)stop()
    for(const a of motions)if(a.playState!=='finished' && a.playState!=='idle')value?a.pause():a.play()
  }
  function sparkle(target){
    if(film.reduced)return
    for(let i=0;i<5;i++){
      const a=(i+.45)*Math.PI*2/5
      const star=element(target,'i','twinkle')
      const x=Math.cos(a),y=Math.sin(a)
      animate(star,[{scale:.22,opacity:.8,translate:x*1.2+'cqw '+y*1.2+'cqw'},
        {scale:1.13,opacity:1,offset:.4},
        {scale:.22,opacity:0,translate:x*3.23+'cqw '+y*3.23+'cqw',rotate:'66deg'}],435,i*17,true)
    }
  }
  function newSheet(p,n){
    const old=sheet
    number=n
    slots.clear()
    // Key by slot, since the same SKU can occur twice on one receipt.
    sheet=element(order,'div','ticket')
    const list=element(sheet,'div','list','List '+n)
    element(list,'small','','+20 bonus')
    p.order.forEach((slot,i)=>{
      const cell=element(sheet,'div','cart')
      const pic=element(cell,'img','')
      pic.src=icons[slot.type]
      slots.set(slot,cell)
      animate(pic,enter,365,100+i*63)
    })
    if(old?.isConnected){
      if(film.reduced)old.remove()
      else{
        old.classList.add('outgoing')
        animate(old,[{opacity:1},{translate:'0 -120%',rotate:'-9deg',opacity:0}],225,0,true)
      }
    }
    animate(sheet,enter,480,n>1?135:0)
  }
  function shopping(p,summary){
    if(number!==summary.number)newSheet(p,summary.number)
    for(const [slot,cell] of slots){
      if(cell.dataset.state===slot.state)continue
      const prev=cell.dataset.state
      cell.dataset.state=slot.state
      cell.className='cart '+(slot.state==='cart'?'carted':slot.state)
      cell.firstChild.alt=products[slot.type][0]+', '+({cart:'in cart',paid:'paid',need:'needed'})[slot.state]
      if(slot.state!=='cart')cancelFlight(slot)
      if(prev)animate(cell,slot.state==='need'?wobble:bounce)
    }
    if(ready!==summary.ready){
      ready=summary.ready
      if(ready)animate(sheet,wobble)
    }
    sheet.classList.toggle('full',ready)
  }
  function cancelFlight(slot){
    const old=flights.get(slot)
    if(!old)return
    old.cancel()
    old.effect.target.remove()
    flights.delete(slot)
  }
  function collect(e){
    const cell=slots.get(e.slot)
    if(!cell || film.reduced)return
    cancelFlight(e.slot)
    const box=cell.getBoundingClientRect(),area=root.getBoundingClientRect()
    const end={x:100*(box.x+box.width/2-area.x)/area.width,y:100*(box.y+box.height/2-area.y)/area.height}
    const token=element(layer,'div','flying')
    element(token,'img','').src=icons[e.slot.type]
    const flight=animate(token,arc(screenPoint(e.source,1.34),end),515,0,true)
    flights.set(e.slot,flight)
    flight.addEventListener('finish',()=>{
      if(flights.get(e.slot)!==flight)return
      flights.delete(e.slot)
      if(cell.isConnected && e.slot.state==='cart'){
        animate(cell,bounce)
        sparkle(cell)
      }
    })
  }
  function payout(e,local){
    const at=screenPoint(e.p,3.95)
    // Shoppers can pay at the same till. Stack recent receipts by lane.
    const lane=String(e.p.lane)
    const prior=layer.querySelectorAll('.payout[data-lane="'+lane+'"]')
    const group=element(layer,'div','payout'+(local?' mine':''))
    group.dataset.lane=lane
    group.style.setProperty('--color',cast[e.p.id].color)
    group.style.left=Math.max(8,Math.min(92,at.x))+'%'
    group.style.top=(at.y-8*prior.length)+'%'
    const pieces=local?awards(e):['+'+e.gain]
    for(const [i,value] of pieces.entries()){
      const bonus=value.endsWith('BONUS')
      const coin=element(group,'b',bonus?'bonus':'points',value)
      animate(coin,[{opacity:0,scale:.32,translate:'0 1cqw'},{scale:1.19,rotate:'-8deg',opacity:1},
        {scale:1,rotate:'0deg',translate:'0 0'}],340,i*105)
    }
    animate(group,[{opacity:1,translate:'0 0'},{opacity:1,offset:.79},{opacity:0,translate:'0 -3.6cqw'}],
      local?1490:910,0,true)
  }
  function event(e,local){
    if(e.kind==='pickup' && e.p===local)collect(e)
    if(e.kind==='pay')payout(e,e.p===local)
  }
  function scoreboard(r){
    if(previous.length && r.players.every(p=>previous[p.id].score===p.score && previous[p.id].out===p.out))return
    const current=standings(r)
    for(const row of current){
      const {face,label,name}=cast[row.id],last=previous[row.id]
      row.out=r.players[row.id].out
      face.style.opacity=row.out?'.48':''
      face.classList.toggle('me',row.id===r.human)
      face.classList.toggle('long',row.score>=1000)
      label.classList.toggle('leader',row.leader)
      face.classList.toggle('first',row.leader)
      face.style.order=row.position-7
      face.dataset.rank=current[0].score?row.rank:''
      face.setAttribute('aria-label',(r.players[row.id].name||name)+', rank '+row.rank+', '+row.score+' points')
      face.querySelector('b').textContent=row.score
      if(last){
        const shift=last.position-row.position
        if(shift){
          animate(face,[{translate:'calc('+shift+' * var(--stride)) 0'},{translate:'calc('+shift*.55+' * var(--stride)) '+(shift>0?-.65:1.05)+'cqw'},
            {translate:'0 0'}],445)
        }
        if(row.rank!==last.rank || row.score!==last.score)animate(face.firstChild,bounce,495)
        if(row.score!==last.score){
          animate(face.querySelector('b'),[{scale:1},{scale:1.4,color:'#fff06d'},{scale:1}],485)
          sparkle(face)
        }
        if(row.leader&&!last.leader)animate(label.querySelector('.crown'),enter,490)
      }
      previous[row.id]=row
    }
  }
  function powerBar(r,p){
    const flags=statuses(r,p)
    for(const [id,b] of badges)if(!flags.some(f=>f.id===id)){
      b.remove()
      badges.delete(id)
    }
    for(const f of flags){
      let badge=badges.get(f.id)
      if(!badge){
        badge=element(buffs,'div','power')
        badge.style.setProperty('--tone',powers.tones[f.id])
        const ring=element(badge,'div','dial')
        element(ring,'img','').src=powers.art[f.id]
        element(badge,'span','')
        badges.set(f.id,badge)
        animate(badge,enter)
      }
      const text=f.label+' '+f.seconds+'s'
      if(badge.lastChild.textContent!==text){
        badge.lastChild.textContent=text
        if(f.urgent)animate(badge.firstChild,wobble)
      }
      badge.style.setProperty('--time',f.fraction*100+'%')
      badge.classList.toggle('urgentPower',f.urgent)
    }
  }
  function time(r){
    const left=r.duration-r.tick,sec=Math.ceil(left/HZ)
    if(second!==sec){
      second=sec
      timer.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
      clock.classList.toggle('low',sec<=30)
      clock.classList.toggle('final',sec<=3)
      if(sec>0 && sec<=10){
        for(const c of cast)if(c.label.classList.contains('leader'))animate(c.label.querySelector('.crown'),wobble)
        animate(clock.querySelector('svg'),wobble,340)
        animate(timer,[{scale:1.23},{scale:.93},{scale:1}],315)
      }
    }
    clock.style.setProperty('--left',100*left/(left<=10*HZ?10*HZ:r.duration)+'%')
  }
  function update(r,mode,countdown,noticeEnd){
    if(film.reduced && flights.size)stop()
    const p=r.players[r.human],summary=receipt(p)
    shopping(p,summary)
    scoreboard(r)
    powerBar(r,p)
    time(r)
    const text=p.parked?'Checking out  '+Math.floor(100*p.parked/PARK)+'%':
      p.lane>=0 && summary.held?'Stop to check out':summary.ready?'All set! Stop at PAY for 1s':
      summary.held?summary.held+' in cart  ·  Shop or stop at PAY':'Fill your list  ·  Stop at PAY'
    if(tip.lastChild.textContent!==text)tip.lastChild.textContent=text
    tip.style.setProperty('--progress',p.parked/PARK*100+'%')
    tip.classList.toggle('full',summary.ready)
    tip.classList.toggle('paying',!!p.parked)
    toast.hidden=r.tick>=noticeEnd
    if(!toast.hidden && notice!==noticeEnd){
      animate(toast,[{translate:'0 50%',scale:.79,opacity:0},{translate:'0 -9%',scale:1.08,opacity:1},{translate:'0 0',scale:1}],305)
      notice=noticeEnd
    }
    dash.disabled=!!(p.cooldown || p.frozen || p.stun || p.slow) || p.lane>=0 || mode!=='playing'
    dash.style.setProperty('--charge',p.cooldown?(1-p.cooldown/COOLDOWN)*100+'%':'0%')
    const dashText=p.frozen?'Frozen':p.stun?'Stunned':p.slow?'Slowed':p.lane>=0?'PAY zone':p.cooldown?(p.cooldown/HZ).toFixed(1)+' s':'» Dash'
    if(dash.firstChild.textContent!==dashText)dash.firstChild.textContent=dashText
    if(charging && !dash.disabled){animate(dash,bounce);sparkle(dash)}
    charging=!!p.cooldown || (charging && dash.disabled)
    const winner=$('#winnerStage')
    winner.hidden=!countdown || !r.stage
    if(!winner.hidden)winner.textContent=r.moonberry?'🌙 Moonberry Night Market':'🍎 Applebell Market'
    const cues=$('#cue')
    cues.hidden=countdown===0 && r.tick>36
    const cue=countdown?String(Math.ceil(countdown/HZ)):'GO!'
    if(cues.textContent!==cue){
      cues.textContent=cue
      cues.dataset.signal=cue
      animate(cues,bounce,365)
    }
  }
  return {event,update,clear,pause,stop,emote:pic=>animate(pic,bounce,305)}
}
