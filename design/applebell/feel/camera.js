import { HZ } from '../race.js'

const clamp=t=>Math.max(0,Math.min(1,t))
function ease(t){
  t=clamp(t)
  return t*t*(3-2*t)
}

// Stretch the first 0.65 seconds after the scoring cutoff. Integrating
// the playback rate keeps animation time independent of the display FPS.
export function finishTime(elapsed,reduced=false){
  if(reduced)return elapsed
  const t=clamp((elapsed-.33)/.32)
  return .23*elapsed+.77*(.32*t*t*t*(1-.5*t)+Math.max(0,elapsed-.65))
}

export function cameraFeel(world,hud,toggle,preference){
  let reduced=preference.matches,shake=0,hold=0,x=0,z=0,cooldown=0
  function reset(){
    hold=shake=cooldown=0
    world.style.transform=''
    hud.classList.remove('rush')
    hud.style.removeProperty('--pulse')
  }
  function set(value){
    reduced=value
    hud.classList.toggle('still',reduced)
    toggle.setAttribute('aria-pressed',String(reduced))
    toggle.textContent=reduced?'Reduced motion ✓':'Full motion'
    reset()
  }
  toggle.onclick=()=>set(!reduced)
  preference.addEventListener('change',e=>set(e.matches))
  set(reduced)

  // A shared impact clock keeps hits and global storms from stacking pauses.
  function hit(nx,nz,seconds=3/HZ,strength=1){
    if(reduced || cooldown>0)return
    const d=Math.hypot(nx,nz)||1
    x=nx/d*strength
    z=nz/d*strength
    shake=.235
    cooldown=.4
    hold=seconds
  }
  function advance(dt){
    const frozen=Math.min(dt,hold)
    hold-=frozen
    cooldown=Math.max(0,cooldown-dt)
    shake=Math.max(0,shake-dt)
    return dt-frozen
  }
  function frame(r,countdown,end=0,reveal=0){
    const left=(r.duration-r.tick)/HZ
    const rush=left>0 && left<=10
    hud.classList.toggle('rush',rush)
    if(rush){
      const beat=left<=3?2:1
      const pulse=reduced?0:Math.pow(1-(Math.ceil(left*beat)-left*beat),3)
      hud.style.setProperty('--pulse',pulse.toFixed(3))
    }
    if(reduced)return
    // The hall was baked from exactly the gameplay camera. Apply a single
    // optical crop to its plate, live WebGL and position labels together.
    const start=ease((3-countdown/HZ)/2.64)*(1-ease(r.tick/(.68*HZ)))
    const finish=ease(end/.64)*(1-ease((end-1.26)/.98))
    const u=shake/.235
    const force=u*u
    const kick=force*Math.sin((1-u)*Math.PI*5)
    const zoom=1+reveal*.41+.079*start+.038*finish+.016*force
    const dx=kick*x*.37
    const dy=kick*z*.51-start*1.48+reveal*(r.moonberry?4:2)
    world.style.transform=zoom===1?'':'translate('+dx+'%,'+dy+'%) scale('+zoom+')'
  }
  return {reset,hit,advance,frame,get reduced(){return reduced}}
}
