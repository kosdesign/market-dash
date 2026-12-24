import cues from './cues.json' with {type:'json'}

export function mixer(files,prefs){
  let ctx,loading,ready=false,paused=false,theme,voice,duck,output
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
    for(const name of ['music','effects','voices'])channels[name]=gain(output,0)
    duck=gain(channels.music,1)
    volume()
    pause(paused)
    loading=Promise.all(Object.entries(files).map(async ([name,encoded])=>{
      const bytes=Uint8Array.from(atob(encoded),s=>s.charCodeAt(0))
      buffers[name]=await ctx.decodeAudioData(bytes.buffer)
    })).then(()=>{
      ready=true
      music('Applebell')
      for(const fn of pending)fn()
      pending=[]
    }).catch(()=>{
      pending=[]
      loading=null
      document.querySelector('#soundOpen span').textContent='Audio unavailable'
    })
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
    src.buffer=song?buffers[name]:buffers.Calls
    const [offset,len,speed]=song?[0,src.buffer.duration,1]:cues[name]
    src.playbackRate.value=rate*speed
    const level=gain(song?duck:channels[bus],volume)
    const stereo=ctx.createStereoPanner()
    stereo.pan.value=pan
    src.connect(stereo).connect(level)
    const node={src,level,stereo}
    const at=ctx.currentTime+delay
    if(!song)active.add(node)
    src.onended=()=>{
      active.delete(node)
      src.disconnect()
      stereo.disconnect()
      level.disconnect()
      if(voice===node)voice=null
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
    stop(voice)
    // Taro and Sunny share the existing Mochi and Miso voice banks.
    const key=([0,1,2,3,0,3][id]??id)+mood
    voice=start(key,'voices',volume,pan,1,delay)
    const [,len,speed]=cues[key]
    const g=duck.gain,now=ctx.currentTime
    g.cancelScheduledValues(now)
    g.setTargetAtTime(prefs.voices ? .65 : 1,now+delay,.04)
    g.setTargetAtTime(1,now+delay+len/speed,.15)
  }
  function music(name){
    if(!ready || theme?.name===name)return
    stop(theme,.21)
    theme=start(name,'music',0,0,1,0,name==='Applebell')
    theme.name=name
    adjust(theme.level.gain,.72,.07)
  }
  function loop(name,volume,rate,pan){
    if(!ready)return
    if(!volume){
      stop(loops[name],.09)
      delete loops[name]
      return
    }
    const node=loops[name] ||= start(name,'effects',0,pan,rate,0,true)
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
    voice=null
    if(ready){
      duck.gain.cancelScheduledValues(ctx.currentTime)
      adjust(duck.gain,1)
      music('Applebell')
    }
    pause(false)
  }
  return {play,voice:call,loop,volume,unlock,pause,reset,end,rush:()=>music('FinalDash')}
}
