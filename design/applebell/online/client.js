import { APPLE_SYNC, inputStream, unpackFrame } from './wire.js'
import { takeLaunchToken, sessionIdFromUrl, toPlatform } from '../../../src/naka-platform.ts'

const $=s=>document.querySelector(s)
const session=sessionIdFromUrl()
const token=takeLaunchToken()
const invitation=new URLSearchParams(location.search).get('room')?.toUpperCase()
const key='applebell:seat:'+JSON.stringify([session,invitation])
const storage={
  read(){try{return JSON.parse(sessionStorage.getItem(key))}catch{return null}},
  save(value){try{sessionStorage.setItem(key,JSON.stringify(value))}catch{}}
}

export function multiplayer({pool,preferences,begin,back,count,frame,correct}){
  const overlay=$('#online'),form=$('#connectForm'),party=$('#party')
  const platform=!!(session||token)
  let ws,seat,room,resume,retry,deadline,attempt=0,playing=false,ended=false
  const status=text=>$('#roomStatus').textContent=text
  const tell=msg=>{if(ws?.readyState===1)ws.send(JSON.stringify(msg))}
  function screen(title,view){
    overlay.hidden=false
    $('#lobby').inert=true
    $('#roomTitle').textContent=title
    party.hidden=view!==party
    form.hidden=view!==form
    clearInterval(deadline)
  }
  function entry(error){
    screen('Play with friends',form)
    status(error||'2–6 players  ·  One device per shopper')
    $('#pin').value=invitation||''
    $('#nickname').focus()
  }
  function disconnect(){
    clearTimeout(retry)
    clearInterval(deadline)
    storage.save(null)
    resume=null
    playing=false
    attempt=0
    const old=ws
    ws=null
    old?.close(1000,'Left')
  }
  function exit(){
    disconnect()
    overlay.hidden=true
    $('#lobby').inert=false
    back()
    if(platform){screen('Returning to your party…');status('');toPlatform({type:'leave'})}
  }
  function error(message){
    disconnect()
    back()
    if(!platform)return entry(message)
    screen('Party unavailable')
    status(message+' Close to return to your party.')
  }
  $('#backRoom').onclick=exit
  $('#friends').onclick=()=>entry()
  $('#createRoom').onclick=()=>connect({type:'create',name:$('#nickname').value,...preferences()})
  form.onsubmit=e=>{
    e.preventDefault()
    const id=$('#pin').value.trim().toUpperCase()
    if(!/^[A-F0-9]{6}$/.test(id))return status('Enter the six characters on your friend’s screen.')
    connect({type:'join',name:$('#nickname').value,room:id,...preferences()})
  }
  async function copy(text){
    try{await navigator.clipboard.writeText(text);status('Copied! Send it to your friends.')}
    catch{
      // The clipboard API may be unavailable over plain HTTP on the LAN.
      const field=document.createElement('input')
      field.readOnly=true
      field.setAttribute('aria-label','Invite to copy')
      field.value=text
      $('#roomStatus').replaceChildren(field)
      field.select()
    }
  }
  $('#copyCode').onclick=()=>copy(room)
  $('#copyLink').onclick=()=>copy(location.origin+location.pathname+'?room='+room)
  $('#hostStart').onclick=()=>tell({type:'start'})
  for(const b of document.querySelectorAll('[data-time]'))b.onclick=()=>tell({type:'duration',seconds:+b.dataset.time})
  const choices=pool.map((c,character)=>{
    const btn=document.createElement('button')
    btn.style.setProperty('--tone',c.color)
    const image=new Image()
    image.src=c.portrait
    image.alt=''
    btn.append(image,c.variant||c.name)
    btn.onclick=()=>tell({type:'pick-character',character})
    $('#choices').append(btn)
    return btn
  })
  function lobby(msg){
    screen(platform?'Naka Lite party':'Friends room',party)
    const host=msg.host===seat&&!platform
    const players=msg.players
    $('#roster').classList.toggle('pair',platform && players.length===2)
    const current=players.find(p=>p.seat===seat)
    const waiting=msg.phase==='waiting'
    $('#invite').hidden=platform
    $('#copyCode').textContent=room
    $('#roster').replaceChildren(...Array.from({length:platform?players.length:6},(_,i)=>{
      const player=players[i],cell=document.createElement('div')
      if(!player){cell.textContent='+ Open seat';return cell}
      const pic=new Image(),who=document.createElement('div'),name=document.createElement('b'),role=document.createElement('small')
      pic.src=(pool[player.avatar]||pool[i]).portrait
      pic.alt=''
      if(player.avatar===undefined)pic.style.opacity='.35'
      name.textContent=player.name
      cell.classList.toggle('me',player===current)
      role.textContent=!player.online?'Offline':(player===current?'You · ':'')+
        (platform?(player.avatar===undefined?'Choosing':'Ready'):player.seat===msg.host?'Host':'Online')
      who.append(name,role)
      cell.append(pic,who)
      return cell
    }))
    choices.forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(i===current?.avatar))
      b.disabled=waiting || players.some(p=>p!==current && p.avatar===i)
    })
    const total=players.filter(p=>p.online).length
    $('#hostTools').hidden=!host
    $('#hostStart').disabled=total<2
    for(const b of document.querySelectorAll('[data-time]'))b.setAttribute('aria-pressed',String(+b.dataset.time===msg.seconds))
    if(!platform)return status(total<2?'Invite at least one friend to race.':
      total+'/6 online  ·  '+msg.seconds/60+' min  ·  '+(host?'Start when everyone is ready.':'Waiting for the host to start.'))
    const end=Date.now()+msg.remaining
    const refresh=()=>status((waiting?'Waiting for your party': 'Race starts when everyone picks')+
      '  ·  '+Math.max(0,Math.ceil((end-Date.now())/1000))+'s')
    refresh()
    deadline=setInterval(refresh,250)
  }
  function connect(join){
    screen(attempt?'Reconnecting…':'Opening the market…')
    status(attempt?'Holding your seat.':'Connecting to your room.')
    const socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws')
    ws=socket
    socket.binaryType='arraybuffer'
    let base,repairAt=-Infinity
    socket.onopen=()=>{if(ws===socket)tell({...join,game:'applebell',appleSync:APPLE_SYNC})}
    socket.onmessage=({data})=>{
      if(ws!==socket)return
      if(typeof data!=='string'){
        const bytes=new Uint8Array(data)
        if(!base)return frame(bytes)
        const packet=unpackFrame(bytes,base)
        if(packet && frame(packet.frame,packet.check)){
          base=packet.frame
        }else if(performance.now()-repairAt>=1050){
          repairAt=performance.now()
          tell({type:'resync'})
        }
        return
      }
      const msg=JSON.parse(data)
      switch(msg.type){
        case 'error': case 'setup-cancelled':return error(msg.message)
        case 'pick-error':return status(msg.message)
        case 'joined':
          attempt=0
          seat=msg.seat
          room=msg.room
          resume={type:'resume',room,token:msg.token}
          storage.save(resume)
          return
        case 'party':return lobby(msg)
        case 'race':
          clearInterval(deadline)
          overlay.hidden=true
          $('#lobby').inert=false
          playing=true
          ended=false
          encode=inputStream()
          if(msg.appleSync===APPLE_SYNC)base=msg.base?Uint8Array.from(msg.base):new Uint8Array(4+2*msg.state.players.length)
          begin(msg.state,seat,msg.countdown)
          if(msg.state.finished)complete()
          return
        case 'count':return count(msg.left)
        case 'checkpoint':
          if(msg.base)base=Uint8Array.from(msg.base)
          correct(msg.state)
          if(msg.state.finished)complete()
          return
      }
    }
    socket.onclose=e=>{
      if(ws!==socket || ended)return
      if(e.code===4001)return error('This seat is open on another device.')
      if(!resume || ++attempt>12)return error('Connection lost. Please try again.')
      screen('Reconnecting…')
      status('Holding your seat.')
      retry=setTimeout(()=>connect(resume),Math.min(2000,attempt*350))
    }
  }
  function complete(){
    if(ended)return
    ended=true
    storage.save(null)
    if(platform)toPlatform({type:'ended'})
  }
  let encode=inputStream()
  function input(x,z,dash){
    if(!playing||ended||ws?.readyState!==1||ws.bufferedAmount>8192)return false
    const packet=encode(x,z,dash,performance.now())
    if(packet)ws.send(packet)
    return !!packet
  }
  if(location.protocol!=='file:'){
    $('#friends').hidden=platform
    $('#start').textContent='Solo'
    $('#intro').innerHTML='Race friends or bots &nbsp;·&nbsp; Fill your list and stop at <b>PAY</b> &nbsp;·&nbsp; Highest score wins'
    const saved=storage.read()
    toPlatform({type:'ready'})
    if(token&&session)connect({type:'naka',token,session})
    else if(saved?.type==='resume' && !token){resume=saved;connect(saved)}
    else if(platform)error('Reopen the game from Naka Lite.')
    else if(invitation)entry()
  }
  return {input,exit,platform,get playing(){return playing},get open(){return !overlay.hidden}}
}
