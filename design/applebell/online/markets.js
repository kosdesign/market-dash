const $=s=>document.querySelector(s)

export function marketPicker(homeNight){
  const panel=$('#mapPreview'),cards=[...panel.querySelectorAll('[data-stage]')]
  const home=homeNight?'moonberry':'applebell'
  let vote=null,openedRoom=null
  function open(online){
    panel.classList.toggle('voting',online)
    $('#mapName').textContent=online?'Vote for a market':'Choose a market'
    if(!online)$('#mapDeadline').hidden=true
    if(!panel.open)panel.showModal()
  }
  $('#marketChoice').onclick=()=>{
    vote=null
    for(const card of cards)card.setAttribute('aria-pressed',String(card.dataset.stage===home))
    open(false)
  }
  $('#openVote').onclick=()=>open(true)
  $('#closeMap').onclick=()=>panel.close()
  for(const card of cards)card.onclick=()=>{
    const stage=card.dataset.stage
    panel.close()
    if(vote)return vote(stage)
    if(home===stage)return
    const file=location.protocol==='file:'?stage[0].toUpperCase()+stage.slice(1):stage
    location.href=file+'.html'
  }
  function lobby(room,players,current,submit){
    vote=submit
    for(const card of cards){
      const stage=card.dataset.stage
      const chosen=current.stageVote===stage
      card.setAttribute('aria-pressed',String(chosen))
      const badge=card.querySelector('b'),count=players.filter(p=>p.stageVote===stage).length
      const label=count+(count===1?' vote':' votes')
      if(badge.textContent!==label){
        badge.textContent=label
        if(panel.open && !matchMedia('(prefers-reduced-motion: reduce)').matches)
          badge.animate([{scale:1},{scale:1.18},{scale:1}],{duration:300})
      }
      $('#'+stage+'Votes').textContent=count
    }
    $('#openVote').textContent=current.stageVote?'Change vote':'Vote for a market'
    $('#stageVote').dataset.choice=current.stageVote||''
    const count=players.filter(p=>p.stageVote).length
    $('#stageHint').textContent=count+'/'+players.length+' voted  ·  '+(count?'Ties are random':'Default is Applebell')
    if(openedRoom!==room && !current.stageVote)open(true)
    openedRoom=room
  }
  return {lobby,close(){panel.close()},get open(){return panel.open}}
}

export function introTitle(night){
  const card=$('[data-stage="'+(night?'moonberry':'applebell')+'"]')
  $('#winnerStage strong').textContent=card.querySelector('strong').textContent
  $('#winnerStage small').textContent=card.querySelector('small').textContent
}
