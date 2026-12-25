import { mixer } from './mixer.js'
import { director } from './director.js'

const $=s=>document.querySelector(s)
const storage='applebell-audio-v1'
export function setupAudio(files,cast,night=false){
  const prefs={music:55,ambience:43,effects:85,voices:87,muted:false}
  try{
    const saved=JSON.parse(localStorage.getItem(storage))
    for(const key of ['music','ambience','effects','voices']){
      if(Number.isFinite(saved?.[key]))prefs[key]=Math.min(100,Math.max(0,saved[key]))
    }
    prefs.muted=saved?.muted===true
  }catch{/* Some local HTML viewers disable storage. */}
  const mix=mixer(files,prefs,night)
  const game=director(mix)
  const panel=$('#audioPanel'),muteBtn=$('#mute'),openBtn=$('#soundOpen')
  function setMarket(value){
    panel.querySelector('[name=ambience]').parentElement.hidden=!value
    mix.setMarket(value)
  }
  setMarket(night)
  const controls=[...panel.querySelectorAll('input')]
  function update(save=true){
    mix.volume()
    muteBtn.setAttribute('aria-pressed',String(prefs.muted))
    muteBtn.textContent=prefs.muted?'Unmute':'Mute'
    openBtn.querySelector('span').textContent=prefs.muted?'Muted':'Sound'
    for(const input of controls){
      input.value=prefs[input.name]
      input.nextElementSibling.textContent=input.value+'%'
    }
    $('#soundStatus').hidden=!prefs.muted
    if(save)try{localStorage.setItem(storage,JSON.stringify(prefs))}catch{}
  }
  function mute(){
    prefs.muted=!prefs.muted
    update()
  }
  for(const input of controls){
    input.oninput=()=>{
      prefs[input.name]=input.valueAsNumber
      update()
    }
    input.onchange=()=>{
      if($('#samples').hidden)return
      if(input.name==='effects')mix.play('pickup',.85)
      if(input.name==='voices')mix.voice(0,'hello')
    }
  }
  function open(paused){
    for(const b of $('#voices').children)b.classList.remove('listening')
    $('#samples').hidden=paused
    $('#soundTitle').textContent=paused?'Sound settings':'Sound check'
    panel.showModal()
  }
  let mood='hello'
  const moods=panel.querySelectorAll('[data-mood]')
  for(const button of moods)button.onclick=()=>{
    mood=button.dataset.mood
    for(const b of moods)b.setAttribute('aria-pressed',String(b===button))
  }
  cast.forEach((c,id)=>{
    const btn=document.createElement('button')
    btn.innerHTML='<img alt="" src="'+c.portrait+'"><span>'+c.name+'</span>'
    btn.style.setProperty('--color',c.color)
    btn.onclick=()=>{
      for(const b of $('#voices').children)b.classList.toggle('listening',b===btn)
      mix.voice(id,mood)
      btn.firstChild.animate([{scale:1},{scale:1.14,rotate:'-7deg'},{scale:1}],{duration:310})
    }
    $('#voices').append(btn)
  })
  muteBtn.onclick=mute
  openBtn.onclick=()=>open(false)
  $('#pauseSound').onclick=()=>open(true)
  $('#audioClose').onclick=()=>panel.close()
  panel.onclick=e=>{if(e.target===panel)panel.close()}
  window.addEventListener('pointerdown',mix.unlock,true)
  window.addEventListener('click',mix.unlock,true)
  window.addEventListener('keydown',e=>{
    if(e.repeat)return
    mix.unlock()
    if(e.code==='KeyM'&&e.target.tagName!=='INPUT'&&!e.metaKey&&!e.ctrlKey&&!e.altKey)mute()
  },true)
  window.addEventListener('click',e=>{
    if(e.target.closest('button') && !e.target.closest('#voices,#cast,#pauseSound'))mix.play('tap',.31)
  },true)
  update(false)
  return {...game,setMarket,pause:mix.pause,select:id=>mix.voice(id,'hello'),results:()=>mix.reset()}
}
