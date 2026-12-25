import { delivery } from './performance.js'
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

export function multiplayer({pool,preview,signal,preferences,begin,back,count,frame,correct}){
  const overlay=$('#online'),form=$('#connectForm'),party=$('#party')
  const platform=!!(session||token)
  let ws,seat,room,resume,retry,deadline,attempt=0,playing=false,ended=false
  let social=false,voted=false
  const vote=$('#vote')
  function votes(seats,total){
    voted=seats.includes(seat)
    vote.hidden=false
    vote.textContent=total<2?'No opponents left in the room':seats.length+' / '+total+' ready · Same market, carts and time'
    $('#primary').textContent=voted?'Cancel vote':'Rematch'
    $('#primary').disabled=total<2
  }
  function rematch(){tell({type:'rematch',yes:!voted})}
  let heartbeat,sent,awaiting=false
  function probe(){
    if(awaiting)$('#ping').textContent='Slow connection'
    sent=performance.now()
    awaiting=true
    tell({type:'ping'})
  }
  function stopPing(){
    clearInterval(heartbeat)
    heartbeat=null
    awaiting=false
  }
  const status=text=>$('#roomStatus').textContent=text
  const tell=msg=>{if(ws?.readyState===1)ws.send(JSON.stringify(msg))}
  function screen(title,view){
    overlay.hidden=false
    $('#lobby').inert=true
    $('#roomTitle').textContent=title
    overlay.classList.toggle('outside',view===party)
    if(view!==party)stopPing()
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
    stopPing()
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
    const label=document.createElement('span')
    label.textContent=c.name
    btn.append(label)
    btn.onclick=()=>tell({type:'pick-character',character})
    $('#choices').append(btn)
    return btn
  })
  const markets=document.querySelectorAll('[data-stage]')
  for(const b of markets)b.onclick=()=>tell({type:'vote-stage',stage:b.dataset.stage})
  function lobby(msg){
    screen(platform?'Naka Lite party':'Friends room',party)
    const host=msg.host===seat&&!platform
    const players=msg.players
    const current=players.find(p=>p.seat===seat)
    const waiting=msg.phase==='waiting'
    // A previous Friends server can still serve the shared static build.
    const supportsReady=typeof current?.ready==='boolean'
    $('#ping').hidden=!supportsReady
    if(supportsReady && !heartbeat){
      $('#ping').textContent='Online'
      probe()
      heartbeat=setInterval(probe,3000)
    }
    $('#invite').hidden=platform
    $('#copyCode').textContent=room
    preview(players,seat)
    const roster=$('#roster')
    roster.replaceChildren()
    choices.forEach((b,i)=>{
      const player=players.find(p=>p.avatar===i)
      const me=!!player && player===current
      const captain=player && !platform && player.seat===msg.host
      const ready=player && (platform?player.stageVote!==null:player.ready)
      const tag=document.createElement('div')
      tag.style.setProperty('--tone',pool[i].color)
      if(player){
        if(platform && player.photo){
          const photo=new Image()
          photo.alt=''
          photo.referrerPolicy='no-referrer'
          photo.className='partyPhoto'
          photo.onerror=()=>photo.remove()
          photo.src=player.photo
          tag.append(photo)
        }
        const name=document.createElement('b')
        name.textContent=player.name
        const role=document.createElement('small')
        role.textContent=(me?'You · ':'')+(!player.online?'Offline':captain?'Host':ready?'✓ Ready':platform?'Voting…':supportsReady?'Not ready':'Online')
        tag.append(name,role)
        tag.classList.toggle('me',me)
        tag.classList.toggle('captain',!!captain)
        tag.classList.toggle('confirmed',!!ready && player.online)
      }else tag.textContent='Available'
      roster.append(tag)
      b.setAttribute('aria-pressed',String(me))
      b.disabled=waiting || !!player && !me
      b.setAttribute('aria-label',pool[i].name+' · '+tag.textContent)
    })
    const online=players.filter(p=>p.online)
    const total=online.length
    $('#stageVote').hidden=waiting || !current || !('stageVote' in current)
    for(const b of markets){
      const stage=b.dataset.stage
      b.setAttribute('aria-pressed',String(current?.stageVote===stage))
      b.querySelector('b').textContent=online.filter(p=>p.stageVote===stage).length
    }
    const votes=online.filter(p=>p.stageVote).length
    $('#stageHint').textContent=(current?.stageVote?'Vote recorded':'Vote for a market')+'  ·  '+votes+'/'+total+
      (votes?' voted  ·  Ties are random':' voted  ·  Default is Applebell')
    const pending=supportsReady?online.filter(p=>p.seat!==msg.host&&!p.ready).length:0
    $('#hostTools').hidden=!host
    $('#hostStart').disabled=total<2||pending>0
    const ready=$('#ready')
    ready.hidden=host||platform||!supportsReady
    ready.textContent=current?.ready?'Cancel ready':'Ready!'
    ready.setAttribute('aria-pressed',String(!!current?.ready))
    ready.onclick=()=>tell({type:'ready',ready:!current?.ready})
    for(const b of document.querySelectorAll('[data-time]'))b.setAttribute('aria-pressed',String(+b.dataset.time===msg.seconds))
    if(!platform)return status(total<2?'Invite a friend to race!':total+'/6 online  ·  '+msg.seconds/60+' min  ·  '+
      (pending?pending+' not ready':host?'Everyone is ready!':'Waiting for host'))
    const unpicked=players.filter(p=>p.avatar===undefined || p.stageVote===null)
    $('#choosing').textContent=unpicked.map(p=>p.name+(p.online?'':' (offline)')).join(' · ')
    $('#choosing').hidden=!unpicked.length
    const end=Date.now()+msg.remaining
    const refresh=()=>status((waiting?'Waiting for your party': 'Pick a shopper and vote')+
      '  ·  '+Math.max(0,Math.ceil((end-Date.now())/1000))+'s')
    refresh()
    deadline=setInterval(refresh,250)
  }
  function connect(join){
    screen(attempt?'Reconnecting…':'Opening the market…')
    status(attempt?'Holding your seat.':'Connecting to your room.')
    const endpoint=new URL('./ws',location.href)
    endpoint.protocol=location.protocol==='https:'?'wss:':'ws:'
    const socket=new WebSocket(endpoint)
    ws=socket
    socket.binaryType='arraybuffer'
    let base,watch
    const stream=delivery()
    function monitor(){
      clearInterval(watch)
      stream.resume(performance.now())
      watch=setInterval(()=>{
        if(ws!==socket||ended){clearInterval(watch);return}
        if(!document.hidden && stream.stalled(performance.now())){
          // Do not wait for the TCP close handshake on a dead mobile link.
          socket.close(4000,'No race updates')
          reconnect()
        }
      },1000)
    }
    socket.onopen=()=>{if(ws===socket)tell({...join,game:'applebell',appleSync:APPLE_SYNC})}
    socket.onmessage=({data})=>{
      if(ws!==socket)return
      if(typeof data!=='string'){
        const bytes=new Uint8Array(data)
        if(!base)return frame(bytes)
        const now=performance.now()
        let action=stream.packet(now)
        if(action==='play'){
          const packet=unpackFrame(bytes,base)
          if(packet && frame(packet.frame,packet.check))base=packet.frame
          else action=stream.repair(now)
        }
        if(action==='resync')tell({type:'resync'})
        return
      }
      const msg=JSON.parse(data)
      switch(msg.type){
        case 'error': case 'setup-cancelled':return error(msg.message)
        case 'pick-error':return status(msg.message)
        case 'joined':
          encode=inputStream()
          ended=false
          attempt=0
          seat=msg.seat
          room=msg.room
          resume={type:'resume',room,token:msg.token}
          storage.save(resume)
          return
        case 'pong':
          if(awaiting)$('#ping').textContent='● Online  ·  '+Math.round(performance.now()-sent)+' ms'
          awaiting=false
          return
        case 'party':return lobby(msg)
        case 'race':
          stopPing()
          clearInterval(deadline)
          overlay.hidden=true
          $('#lobby').inert=false
          playing=true
          ended=false
          storage.save(resume)
          social=!!msg.social
          voted=false
          if(msg.appleSync===APPLE_SYNC)base=msg.base?Uint8Array.from(msg.base):new Uint8Array(4+2*msg.state.players.length)
          monitor()
          begin(msg.state,seat,msg.countdown)
          if(msg.state.finished)complete()
          return
        case 'chat':case 'presence':
          if(playing&&!ended)signal(msg)
          return
        case 'votes':return votes(msg.seats,msg.total)
        case 'count':stream.resume(performance.now());return count(msg.left)
        case 'checkpoint':
          stream.resume(performance.now())
          if(msg.base)base=Uint8Array.from(msg.base)
          correct(msg.state)
          if(msg.state.finished)complete()
          return
      }
    }
    socket.onclose=reconnect
    function reconnect(e){
      clearInterval(watch)
      if(ws!==socket)return
      if(ended){
        if(!platform && social){
          storage.save(null)
          vote.textContent='Room closed'
          $('#primary').disabled=true
        }
        return
      }
      if(e?.code===4001)return error('This seat is open on another device.')
      if(!resume || ++attempt>12)return error('Connection lost. Please try again.')
      ws=null
      screen('Reconnecting…')
      status('Holding your seat.')
      retry=setTimeout(()=>connect(resume),Math.min(2000,attempt*350))
    }
  }
  function complete(){
    if(ended)return
    ended=true
    if(platform||!social)storage.save(null)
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
  return {input,exit,platform,rematch,chat:id=>tell({type:'chat',id}),get social(){return social},get playing(){return playing},get open(){return !overlay.hidden}}
}
