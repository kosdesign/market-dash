// Change only WebGL resolution, never the CSS coordinate system, touch
// sensitivity or physics rate. Avoid resizing the framebuffer on brief hits.
export function pixelBudget(mobile=false){
  let level=0,elapsed=0,frames=0,fast=0
  const scales=mobile?[1,.84,.7,.58,.5]:[1,.85,.72,.61]
  const pixels=mobile?1050000:2100000
  function ratio(width,height,dpr){
    const ceiling=Math.min(dpr,mobile?1.4:1.6,Math.sqrt(pixels/Math.max(1,width*height)))
    return Math.max(Math.min(ceiling,mobile ? .6 : .7),ceiling*scales[level])
  }
  function sample(dt){
    if(dt<=0||dt>.25)return false
    elapsed+=dt
    frames++
    if(elapsed<1.5)return false
    const fps=frames/elapsed
    elapsed=frames=0
    fast=fps>55?fast+1:0
    if(fps<46 && level<scales.length-1){
      level=Math.min(scales.length-1,level+(mobile && fps<27?2:1))
      return true
    }
    if(fast>=6 && level>0){fast=0;level--;return true}
    return false
  }
  return {ratio,sample}
}

// A stalled TCP stream can return a backlog of obsolete frames. Skip those
// and ask for one authoritative snapshot instead of replaying every effect.
export function delivery(){
  let last=0,requested=-Infinity,waiting=false
  function resume(now){
    last=now
    waiting=false
    requested=-Infinity
  }
  function packet(now){
    if(now-last>550)waiting=true
    last=now
    if(!waiting)return 'play'
    return repair(now)
  }
  function repair(now){
    waiting=true
    if(now-requested<1050)return 'skip'
    requested=now
    return 'resync'
  }
  return {resume,packet,repair,stalled:now=>now-last>5500}
}

// Avoid allocating a JS array of numbers for multi-megabyte GLBs and MP3s.
export function binaryAsset(encoded){
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded)
  const raw=atob(encoded),bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  return bytes
}
