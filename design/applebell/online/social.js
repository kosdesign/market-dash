import { phrases,cooldown } from './phrases.js'

const $=s=>document.querySelector(s)

export function social(cast,send){
  const panel=$('#phrases'),toggle=$('#chat'),note=$('#presence')
  let timer,notice,active=false
  function open(value){
    panel.hidden=!value
    toggle.setAttribute('aria-expanded',String(value))
  }
  function pick(id){
    if(!active||toggle.disabled)return
    open(false)
    send(id)
    toggle.disabled=true
    timer=setTimeout(()=>toggle.disabled=false,cooldown)
  }
  toggle.onclick=()=>open(panel.hidden)
  phrases.forEach((text,i)=>{
    const button=document.createElement('button')
    button.textContent=text
    button.title=(i+1)+' · '+text
    button.onclick=()=>pick(i)
    panel.append(button)
  })
  function key(e){
    if(!active)return false
    if(e.code==='KeyC'){
      if(!e.repeat&&!toggle.disabled)open(panel.hidden)
      return true
    }
    if(panel.hidden)return false
    if(e.code==='Escape'){open(false);return true}
    if(/^Digit[1-8]$/.test(e.code)){
      if(!e.repeat)pick(+e.code.at(-1)-1)
      return true
    }
    return false
  }
  function reset(enabled=false){
    active=enabled
    open(false)
    clearTimeout(timer)
    clearTimeout(notice)
    note.hidden=true
    toggle.hidden=!active
    toggle.disabled=false
    for(const c of cast)c.label.querySelector('.bubble')?.remove()
  }
  function receive(msg,race){
    const p=race.players.find(p=>p.seat===msg.seat)
    if(!active||!p||p.out)return
    if(msg.type==='presence'){
      note.textContent=p.name+(msg.online?' reconnected':msg.left?' left the race':' disconnected')
      note.hidden=false
      clearTimeout(notice)
      notice=setTimeout(()=>note.hidden=true,2600)
      return
    }
    const label=cast[p.id].label
    label.querySelector('.bubble')?.remove()
    const bubble=document.createElement('b')
    bubble.className='bubble'+(msg.id<4?' emoji':'')
    bubble.textContent=phrases[msg.id]
    label.append(bubble)
    setTimeout(()=>bubble.remove(),2400)
  }
  return {reset,key,receive,close:()=>open(false)}
}
