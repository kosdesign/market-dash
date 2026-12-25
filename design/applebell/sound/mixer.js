import { binaryAsset } from '../online/performance.js'
import cues from './cues.json' with {type:'json'}

// Keep a consistent lead voice. Pick a quiet second take of similar length
// for each reaction so the two recordings finish together.
const blends={
  4:{lead:1,rate:.89,accent:{hello:0,happy:2,ouch:0,sad:3,panic:2}},
  5:{lead:3,rate:1.12,accent:{hello:1,happy:2,ouch:2,sad:1,panic:1}}
}
export function voiceLayers(id,mood){
  const blend=blends[id]
  if(!blend)return [{key:id+mood,level:1,rate:1}]
  const key=blend.lead+mood,accent=blend.accent[mood]+mood
  const [,length,speed]=cues[key]
  const [,otherLength,otherSpeed]=cues[accent]
  const matchRate=otherLength*speed*blend.rate/(length*otherSpeed)
  return [
    {key,level:.82,rate:blend.rate},
    {key:accent,level:.18,rate:Math.min(1.35,Math.max(.8,matchRate))}
  ]
}

export function mixer(files,prefs,night=false){
  let ambience,main=night?'LanternRun':'Applebell'
  let ctx,loading,ready=false,paused=false,theme,duck,output
  const voices=new Set()
  let pending=[]
  const channels={},loops={},active=new Set(),buffers={}
  function gain(to,level){
    const g=ctx.createGain()
    g.gain.value=level
    g.connect(to)
    return g
  }
  function adjust(param,value,speed=.018){
    param.setTargetAtTime(value,ctx.currentTime,speed)
  }
  function volume(){
    if(!ctx)return
    adjust(output.gain,prefs.muted?0:1)
    for(const [key,g] of Object.entries(channels))adjust(g.gain,prefs[key]/100)
  }
  function pause(value){
    paused=value
    if(!ctx)return
    if(paused||document.hidden)ctx.suspend().catch(()=>{})
    else if(ctx.state!=='running')ctx.resume().catch(()=>{})
  }
  function unlock(){
    if(loading){pause(paused);return}
    if(!window.AudioContext || ctx)return
    try{ctx=new AudioContext()}catch{return}
    const limit=ctx.createDynamicsCompressor()
    limit.threshold.value=-9
    limit.ratio.value=7
    limit.knee.value=9
    limit.connect(ctx.destination)
    output=gain(limit,1)
    for(const name of ['music','ambience','effects','voices'])channels[name]=gain(output,0)
    duck=gain(channels.music,1)
    volume()
    pause(paused)
    loading=decode('Calls').then(buffer=>{
      buffers.Calls=buffer
      ready=true
      for(const fn of pending)fn()
      pending=[]
    }).catch(()=>{
      pending=[]
      loading=null
      document.querySelector('#soundOpen span').textContent='Audio unavailable'
    })
    loadSoundtrack()
  }

  // Decode only the active market. Keep effects available during a switch,
  // and ignore an earlier decode that finishes after the player leaves.
  const decoding=new Map()
  let requested=main,generation=0
  function decode(name){
    if(!decoding.has(name)){
      const task=ctx.decodeAudioData(binaryAsset(files[name]).buffer)
      decoding.set(name,task.finally(()=>decoding.delete(name)))
    }
    return decoding.get(name)
  }
  async function loadSoundtrack(){
    const version=++generation
    const tracks=night?['LanternRun','StarSprint','NightMarket']:['Applebell','FinalDash']
    for(const name of Object.keys(buffers))if(name!=='Calls')delete buffers[name]
    try{
      const decoded=await Promise.all(tracks.map(decode))
      if(version!==generation)return
      tracks.forEach((name,i)=>buffers[name]=decoded[i])
      music(requested)
      if(night)ambience=start('NightMarket','ambience',.36,0,1,0,true)
    }catch{
      if(version===generation)document.querySelector('#soundOpen span').textContent='Music unavailable'
    }
  }
  function stop(node,fade=.033){
    if(!node)return
    const now=ctx.currentTime
    node.level.gain.cancelScheduledValues(now)
    node.level.gain.setTargetAtTime(0,now,fade/4)
    node.src.stop(now+fade)
    active.delete(node)
  }
  function start(name,bus,volume,pan,rate,delay,loop=false){
    const song=bus==='music'
    const src=ctx.createBufferSource()
    const track=song||bus==='ambience'
    src.buffer=track?buffers[name]:buffers.Calls
    const [offset,len,speed]=track?[0,src.buffer.duration,1]:cues[name]
    src.playbackRate.value=rate*speed
    const level=gain(song?duck:channels[bus],volume)
    const stereo=ctx.createStereoPanner()
    stereo.pan.value=pan
    src.connect(stereo).connect(level)
    const node={src,level,stereo}
    const at=ctx.currentTime+delay
    if(!track)active.add(node)
    src.onended=()=>{
      active.delete(node)
      src.disconnect()
      stereo.disconnect()
      level.disconnect()
      voices.delete(node)
    }
    if(loop){
      src.loop=true
      src.loopStart=offset
      src.loopEnd=offset+len
      src.start(at,offset)
    }else src.start(at,offset,len)
    return node
  }
  function play(name,volume=.5,pan=0,rate=1,delay=0){
    if(!ready){
      if(loading&&pending.length<10)pending.push(()=>play(name,volume,pan,rate,delay))
      return
    }
    if(active.size>=16 && volume<.4)return
    start(name,'effects',volume,pan,rate,delay)
  }
  function call(id,mood,volume=.84,pan=0,delay=0){
    if(!ready){
      if(loading)pending.push(()=>call(id,mood,volume,pan,delay))
      return
    }
    for(const node of voices)stop(node)
    voices.clear()
    let duration=0
    for(const {key,level,rate} of voiceLayers(id,mood)){
      voices.add(start(key,'voices',volume*level,pan,rate,delay))
      const [,len,speed]=cues[key]
      duration=Math.max(duration,len/(speed*rate))
    }
    const g=duck.gain,now=ctx.currentTime
    g.cancelScheduledValues(now)
    g.setTargetAtTime(prefs.voices ? .65 : 1,now+delay,.04)
    g.setTargetAtTime(1,now+delay+duration,.15)
  }
  function music(name){
    requested=name
    if(!buffers[name] || theme?.name===name)return
    stop(theme,night ? .48 : .21)
    theme=start(name,'music',0,0,1,0,name===main)
    theme.name=name
    adjust(theme.level.gain,.72,night ? .125 : .07)
  }
  function loop(name,volume,rate,pan){
    if(!ready)return
    if(!volume){
      stop(loops[name],.09)
      delete loops[name]
      return
    }
    const node=loops[name] ||= start(name==='rollVendor'?'roll':name,'effects',0,pan,rate,0,true)
    adjust(node.level.gain,volume,.064)
    adjust(node.src.playbackRate,rate,.064)
    adjust(node.stereo.pan,pan,.064)
  }
  function end(){
    for(const key of Object.keys(loops))loop(key,0)
  }
  function reset(){
    pending=[]
    end()
    for(const node of active)stop(node)
    voices.clear()
    if(ready){
      duck.gain.cancelScheduledValues(ctx.currentTime)
      adjust(duck.gain,1)
      music(main)
    }
    pause(false)
  }
  function setMarket(value){
    if(night===value)return
    night=value
    main=night?'LanternRun':'Applebell'
    requested=main
    if(!ctx)return
    stop(ambience,.25)
    stop(theme,.25)
    theme=ambience=null
    loadSoundtrack()
  }
  return {setMarket,play,voice:call,loop,volume,unlock,pause,reset,end,rush:()=>music(night?'StarSprint':'FinalDash')}
}
