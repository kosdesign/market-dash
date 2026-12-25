import {marketPicker,introTitle} from './online/markets.js'
import {moonMarket} from '../moonberry/view.js'
import {products} from '../moonberry/rules.js'
import { binaryAsset, pixelBudget } from './online/performance.js'
import { podium } from './online/podium.js'
import { social } from './online/social.js'
import { storefront } from './online/storefront.js'
import { cartMotion } from './online/motion.js'
import { stateCheck } from './online/wire.js'
import { multiplayer } from './online/client.js'
import { networkRace, replay, restore } from './online/simulation.js'
import { raceHud } from './hud/view.js'
import { setupAudio } from './sound/controls.js'
import * as T from 'three'
import { setupLab } from './impact/lab.js'
import { suspension } from './feel/cart.js'
import { cameraFeel, finishTime } from './feel/camera.js'
import { confine } from './floor.js'
import { acting, reactionState, takes } from './reactions/acting.js'
import { effects } from './reactions/effects.js'
import { showRoom } from './reactions/show.js'
import { powerView } from './powers/view.js'
import { marketMotion } from './motion.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { GOODS as originalGoods } from '../../shared/game.ts'
import { createRace, tick, ranking, HZ, PARK, SECONDS, needs } from './race.js'

const homeNight=document.body.dataset.market==='moonberry'
let night=homeNight
const GOODS=[...(night?products:originalGoods)]
const $ = s => document.querySelector(s)
const view = $('#world'), dash = $('#dash')
async function load(data) {
  const bytes = binaryAsset(data)
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new GLTFLoader().parseAsync(await new Response(stream).arrayBuffer(), '')
}
const clamp = T.MathUtils.clamp
async function openShop() {
  const [dayMarket, mochi, pip, boba, miso, powerGLB, impactGLB, taro, sunny, nightMarket] = await Promise.all(models.map(load))
  models.length=0
  const film=cameraFeel(view,$('#hud'),$('#cameraMotion'),matchMedia('(prefers-reduced-motion: reduce)'))
  const renderer = new T.WebGLRenderer({alpha:true, antialias:true})
  const scene=new T.Scene()
  const budget=pixelBudget(matchMedia('(pointer: coarse)').matches)
  // Portrait renders have their own fixed size, independent of screen DPR.
  renderer.toneMapping = T.NeutralToneMapping
  view.append(renderer.domElement)
  function resize(){
    const parent=renderer.domElement.parentElement
    const w=parent.clientWidth,h=parent.clientHeight
    if(!w||!h)return
    renderer.setDrawingBufferSize(w,h,budget.ratio(w,h,devicePixelRatio))
    renderer.domElement.style.width=w+'px'
    renderer.domElement.style.height=h+'px'
  }
  const observer=new ResizeObserver(resize)
  observer.observe(view)
  observer.observe($('#stage'))
  // Same 36 mm sensor, 56.7 mm lens and 16:9 gate as the Blender render.
  const camera = new T.PerspectiveCamera(20,16/9,.1,100)
  const key=new T.DirectionalLight(0xfff3de,1.99), fill=new T.DirectionalLight(0xfff8fc,1.21)
  key.position.set(-4,7,3);fill.position.set(3,4,-3)
  scene.add(key,fill,new T.HemisphereLight(0xfffdf6,0xffdec8,1.82))
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const ctx=canvas.getContext('2d'), grad=ctx.createRadialGradient(48,48,0,48,48,48)
  grad.addColorStop(0,'#6432189f');grad.addColorStop(.55,'#6432184f');grad.addColorStop(1,'#64321800')
  ctx.fillStyle=grad;ctx.fillRect(0,0,96,96)
  const shadowTex=new T.CanvasTexture(canvas)
  const shadowPlane=new T.PlaneGeometry(1,1)
  const shadowMat=new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false})
  function shadow(parent,x,z,w,d,y) {
    const o=new T.Mesh(shadowPlane,shadowMat)
    o.scale.set(w,d,1)
    o.rotation.x=-Math.PI/2;o.position.set(x,y,z);parent.add(o)
  }
  const tagPoint=new T.Vector3()
  function project(el,x,y,z) {
    tagPoint.set(x,y,z).project(camera)
    el.style.left=(tagPoint.x+1)*50+'%'
    el.style.top=Math.max(13.65,(1-tagPoint.y)*50)+'%'
  }
  function screenPoint(p,height){
    tagPoint.set(p.x,height,p.z).project(camera)
    const map=view.getBoundingClientRect(),area=$('#hud').getBoundingClientRect()
    return {
      x:100*(map.x-area.x+map.width*(1+tagPoint.x)/2)/area.width,
      y:100*(map.y-area.y+map.height*(1-tagPoint.y)/2)/area.height
    }
  }
  function ring(parent,r,w,color,y) {
    const mesh=new T.Mesh(new T.RingGeometry(r-w,r,56),new T.MeshBasicMaterial({color}))
    mesh.position.y=y
    mesh.rotation.x=-Math.PI/2
    parent.add(mesh)
    return mesh
  }

  // Render the actual models for the selector, scoreboard and shopping list.
  const studio=new T.Scene()
  studio.add(key.clone(),fill.clone(),new T.HemisphereLight(0xfffdf6,0xffdec8,1.82))
  renderer.setSize(168,168,false)
  function icon(obj,size,height) {
    const cam=new T.OrthographicCamera(-size,size,size,-size,.1,20)
    cam.position.set(-1.56,height+1.28,6)
    cam.lookAt(0,height,0)
    studio.add(obj)
    renderer.render(studio,cam)
    const src=renderer.domElement.toDataURL()
    studio.remove(obj)
    return src
  }
  function prepareMarket({scene,animations:marketClips},night){
    const goods=[], pads=[]
    let scale
    const festival=night?moonMarket(scene,goods,pads):null
    if(!night)scene.traverse(o=>{
      if (!o.isMesh) return
      if(o.name.startsWith('Bunny_till')){
        // The color pass is baked into the hall. Keep the cashier in the depth buffer.
        o.material=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide})
        o.renderOrder=-10
        return
      }
      if (o.name.startsWith('Checkout')) {
        pads.push(o.position)
        o.visible=false // The pads are already in the static pass.
      } else if (o.name.startsWith('Pickup')) {
        goods.push({obj:o,type:o.userData.sku})
      } else if (o.name.startsWith('Apple')) scale=o
      o.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,side:T.DoubleSide})
    })
    if (!night && (!scale || goods.length!==12 || pads.length!==3)) throw Error('Unexpected Applebell scene')
    const motion=marketMotion(scene,marketClips,goods,scale,festival)
    if(!night)shadow(scene,14.26,10.87,7.62,7.44,.251)
    // Shelf anchors never move. Draw all their contact shadows in one pass.
    const shades=new T.InstancedMesh(shadowPlane,shadowMat,goods.length)
    const stamp=new T.Object3D()
    stamp.rotation.x=-Math.PI/2
    stamp.scale.set(1.95,1.77,1)
    goods.forEach(({obj},i)=>{
      stamp.position.set(.11,-.003,.07)
      stamp.updateMatrix()
      obj.updateMatrix()
      shades.setMatrixAt(i,stamp.matrix.premultiply(obj.matrix))
    })
    scene.add(shades)
    const templates=GOODS.map((_,i)=>{
      const copy=goods.find(g=>g.type===i).item.clone()
      copy.position.set(0,0,0)
      copy.scale.setScalar(1)
      copy.name='Groceries'
      return copy
    })
    const icons=templates.map((mesh,i)=>icon(mesh,night ? .78:[.69,.86,.74,.79,.68,.71][i],night?0:i===1?.17:.04))
    const stock=goods.map(g=>({type:g.type,x:g.obj.position.x,z:g.obj.position.z}))
    const targets=goods.map(g=>ring(g.obj,1.04,.089,0xfff369,.063))

    return {scene,goods,pads,motion,templates,icons,stock,targets}
  }
  // Keep the renderer, rigs, HUD and live socket while switching the market.
  const day=prepareMarket(dayMarket,false),festival=prepareMarket(nightMarket,true)
  const templates=[],icons=[]
  let current,goods,pads,motion,stock,targets
  function selectMarket(value){
    const next=value?festival:day
    if(current===next)return
    current?.scene.removeFromParent()
    current=next
    scene.add(next.scene)
    night=value
    document.body.dataset.market=night?'moonberry':'applebell'
    renderer.localClippingEnabled=night
    GOODS.splice(0,GOODS.length,...(night?products:originalGoods))
    templates.splice(0,templates.length,...next.templates)
    icons.splice(0,icons.length,...next.icons)
    ;({goods,pads,motion,stock,targets}=next)
    camera.fov=2*Math.atan(20.25/(night?100.6:113.4))*180/Math.PI
    camera.updateProjectionMatrix()
    const angle = 38.1*Math.PI/180
    camera.position.set(14,52.5*Math.sin(angle),11.35+52.5*Math.cos(angle))
    camera.lookAt(14,0,11.35)
    if(night){
      camera.position.set(14,24.95,46.73)
      camera.lookAt(14,1.51,10.73)
    }
    camera.updateMatrixWorld()
  }
  selectMarket(homeNight)

  function shopper({scene:model,animations},name,color,offset) {
    const anchor=new T.Group()
    scene.add(anchor)
    model.traverse(o=>{
      if(!o.isMesh)return
      o.frustumCulled=false
      o.material.side=T.DoubleSide
    })
    const portrait=icon(model,name==='Miso'?.87:.769,1.48)
    const rig=acting(model,animations,name),feel=reactionState()
    const originals=['Apple_Prop','Baguette_Prop'].map(n=>model.getObjectByName(n))
    originals.forEach(o=>o.visible=false)
    const portraits={Idle:portrait}
    // Capture each expression once. The HUD stays readable even with a
    // shopper facing away, without drawing extra cameras every frame.
    for(const [key,[,,,sample]] of Object.entries(takes)){
      rig.step(key,sample)
      const head=model.getObjectByName('Head').localToWorld(new T.Vector3(0,-.18,.47))
      portraits[key]=icon(model,name==='Miso'?.84:.74,head.y)
      rig.reset()
    }
    const cart=model.getObjectByName('Cart')
    const bag=new T.Group()
    bag.rotation.x=Math.PI/2
    cart.add(bag)
    anchor.add(model)
    model.position.z=-.68
    model.scale.setScalar(1.11)
    const chassis=suspension(model)
    shadow(anchor,0,-.54,2.07,1.85,.006)
    shadow(anchor,0,.81,1.73,1.86,.007)
    const focus=new T.Group()
    anchor.add(focus)
    ring(focus,1.19,.07,0x093f3e,.026)
    ring(focus,1.12,.065,0xfffeea,.026)
    ring(focus,1.055,.084,0xffcc18,.026)
    const shield=ring(anchor,1.32,.095,0x3deaff,.029)
    const label=document.createElement('div')
    label.className='name'
    label.style.setProperty('--color',color)
    const title=document.createElement('span'),bar=document.createElement('i')
    label.append(title,bar,$('#crownIcon').content.cloneNode(true))
    view.append(label)
    const seat=document.createElement('button')
    seat.className='seat'
    seat.style.setProperty('--color',color)
    seat.innerHTML='<img alt="" src="'+portrait+'">'+name
    $('#cast').append(seat)
    const face=document.createElement('div')
    face.className='face'
    face.style.setProperty('--color',color)
    face.innerHTML='<img alt="'+name+'" src="'+portrait+'"><b>0</b>'
    $('#pause').before(face)
    let lastFace='Idle',cheer=0
    function reset(menu) {
      rig.reset()
      feel.reset()
      chassis.reset()
      cheer=0
      originals.forEach(o=>o.visible=menu)
      bag.clear()
    }
    function step(p,pose,dt,me,driving=false) {
      if(cheer>0 && pose==='Idle')pose='Celebrate'
      cheer=Math.max(0,cheer-dt)
      rig.step(pose,dt,pose==='Idle'?offset:0,Math.hypot(p.vx,p.vz)>.25,driving?chassis:null)
      const mood=portraits[pose]?pose:'Idle'
      if(mood!==lastFace){
        face.firstChild.src=portraits[mood]
        if(mood!=='Idle' && driving && mode==='playing')hud.emote(face.firstChild)
        lastFace=mood
      }
      anchor.position.set(p.x,.304,p.z)
      anchor.rotation.y=p.yaw
      focus.visible=me
      shield.visible=p.shield>0
      shield.scale.setScalar(1+.04*Math.sin(p.shield*.3))
      label.classList.toggle('me',me)
      const caption=me?'YOU':p.name||name
      if(title.textContent!==caption)title.textContent=caption
      bar.hidden=!p.parked
      if(p.parked)bar.style.setProperty('--progress',p.parked/PARK*100+'%')
      if(!label.hidden)project(label,p.x-.68*Math.sin(p.yaw),3.12+(cheer>0?.36:0)+(cast[p.id].labelLift||0),p.z-.68*Math.cos(p.yaw))
    }
    return {react:rig.react,chassis,anchor,name,color,seat,face,portrait,portraits,feel,bag,reset,step,label,cheer:()=>{cheer=1.83}}
  }
  const cast=[
    shopper(mochi,'Mochi','#06765c',0),shopper(pip,'Pip','#d94b19',.68),
    shopper(boba,'Boba','#275dbe',1.33),shopper(miso,'Miso','#c82b65',1.94),
    shopper(taro,'Taro','#7d39b3',1.1),shopper(sunny,'Sunny','#a76500',.4)
  ]
  const pool=cast.slice()
  const audio=setupAudio(soundFiles,pool,night)
  pool.forEach((c,i)=>c.rigIndex=i)
  const powers=powerView({glb:powerGLB,impactGLB,film,templates,scene,cast,view,icon,shadow,project,show,studio})
  const hud=raceHud({cast,icons,powers,film,screenPoint,products:GOODS})
  const room=showRoom(studio,pool,shadow)
  const fx=effects(scene)
  $('#reactionsBtn img').src=cast[3].portraits.Full
  resize()
  const idle=[
    {x:9.35,z:14.37,yaw:.56},{x:18.75,z:8.96,yaw:-.79},
    {x:19.64,z:14.21,yaw:-.62},{x:8.55,z:8.86,yaw:.56},
    {x:12.23,z:16.1,yaw:.25},{x:15.77,z:16.1,yaw:-.25}
  ]
  const cues=$('#cue'),dialog=$('#dialog'),tip=$('#tip')
  const toast=$('#toast'),stick=$('#stick'),screen=renderer.domElement
  const keys=new Set()
  let champions=[], race, mode, selected=0, seconds=night?60:SECONDS, countdown=0, accumulator=0
  let pausedFrom,drag,dx=0,dz=0,wantDash=false,noticeEnd=0
  let last=performance.now()
  const spills=new Map(),slots=new Map()
  function show(text,sec=1.35) {
    toast.textContent=text
    noticeEnd=race.tick+HZ*sec
  }
  function pickup(p,slot,source) {
    const bag=cast[p.id].bag
    const i=p.order.indexOf(slot)
    const prop=templates[slot.type].clone()
    prop.scale.setScalar([.39,.47,.48,.35,.38,.39][slot.type])
    prop.position.set(i%2?.194:-.194,.656,i<2?-.211:.211)
    prop.rotation.z=i%2?-.14:.14
    bag.add(prop)
    cast[p.id].chassis.add(prop,slot.type)
    slots.set(slot,prop)
    if(!source)return
    const g=source.owner===undefined ? goods[race.goods.indexOf(source)] : spills.get(source)
    if(g)motion.collect(g,prop)
    if(p.id===selected && source.owner!==undefined)show('Item recovered!')
  }
  const markerSource=ring(new T.Group(),.66,.09,0x43deff,.02)
  function spill(drop){
    const root=new T.Group()
    const item=templates[drop.type].clone()
    item.scale.setScalar(.74)
    root.add(item)
    const marker=markerSource.clone()
    marker.material=markerSource.material.clone()
    root.add(marker)
    scene.add(root)
    spills.set(drop,{root,item,marker})
  }
  function syncSpills(){
    for(const [g,s] of spills){
      if(!race.drops.includes(g)){s.marker.material.dispose();scene.remove(s.root);spills.delete(g);continue}
      const u=clamp(1-(g.ready-race.tick)/24,0,1)
      s.root.position.set(T.MathUtils.lerp(g.fromX,g.x,u),.29,T.MathUtils.lerp(g.fromZ,g.z,u))
      s.item.position.y=.5+u*(1-u)*5+.09*Math.sin(race.tick*.13)
      s.item.rotation.y=u*7+race.tick*.042
      s.item.rotation.z=(g.type%2?1:-1)*Math.PI*2*u
      s.item.rotation.x=.31*Math.sin(u*Math.PI*2)
      s.marker.visible=u>=1
      s.marker.material.color.setHex(race.tick<g.unlock?0x43deff:0xffcc36)
      s.root.scale.setScalar(clamp((g.end-race.tick)/18,0,1))
    }
    for(const [slot,prop] of slots)if(slot.state!=='cart'){
      prop.removeFromParent()
      slots.delete(slot)
    }
  }
  function events(){
    audio.events(race)
    for(const e of race.events){
      if(mode==='playing')hud.event(e,race.players[selected])
      powers.event(e,race.players[selected])
      fx.event(e)
      if(e.p)cast[e.p.id].feel.event(e,race.tick)
      const {p}=e
      if(e.kind==='express' && p.id===selected)show('Festival Express!',1)
      if(e.kind==='pickup')pickup(p,e.slot,e.source)
      if(e.kind==='wall'){
        cast[p.id].chassis.jolt(p,e.nx,e.nz,e.hard?1:.36)
        if(e.hard && p.id===selected)film.hit(e.nx,e.nz)
        if(e.hard)fx.impact(p)
      }
      if(e.kind==='bombHit'||e.kind==='peck'){
        const peck=e.kind==='peck'
        const nx=peck?Math.sin(e.yaw):-Math.sin(p.yaw),nz=peck?Math.cos(e.yaw):-Math.cos(p.yaw)
        if(peck)cast[p.id].chassis.wheelie()
        cast[p.id].chassis.jolt(p,nx,nz,.82)
        if(p.id===selected)film.hit(nx,nz,peck?.06:.08,peck?1.06:1.25)
      }
      if(e.kind==='impact'){
        const strength=e.hard?1:.39
        cast[e.a.id].chassis.jolt(e.a,-e.nx,-e.nz,strength)
        cast[e.b.id].chassis.jolt(e.b,e.nx,e.nz,strength)
        if(e.hard && [e.a.id,e.b.id].includes(selected)){
          const sign=e.a.id===selected?-1:1
          film.hit(sign*e.nx,sign*e.nz)
          show('Bump!',.63)
        }
      }
      if(e.kind==='spill'){
        spill(e.drop)
        if(e.bomb)continue
        if(p.id===selected)show('You dropped '+GOODS[e.drop.type][1]+'  •  Grab it back!')
        else if(race.players[selected].bump && !race.players[selected].hit)show(cast[p.id].name+' dropped '+GOODS[e.drop.type][1])
      }
      if(e.kind==='pay'){
        motion.pay(p.lane)
        if(p.id===selected)show('+'+e.gain+' pts'+(e.complete?'  •  List complete!':'  •  Checked out!'))
      }
    }
    race.events.length=0
  }

  function release() {
    drag=null
    stick.hidden=true
    dx=dz=0
    keys.clear()
    wantDash=false
    if(network?.playing)network.input(0,0,false)
  }
  const carts=cartMotion()
  const steering={x:0,z:0,dash:false}
  let shop,entering=false,introStart=null
  let network,soloPick=0,liveMenu=false
  const chat=social(cast,id=>network.chat(id))
  function reset(menu,testing=false,match=null){
    selectMarket(match?!!match.moonberry:homeNight)
    introStart=null
    introTitle(night)
    audio.setMarket(night)
    chat.reset(!!match && network.social)
    $('#hud').classList.toggle('multiplayer',!!match)
    $('#vote').hidden=true
    $('#primary').disabled=false
    liveMenu=false
    $('#audioPanel').close()
    $('#home').hidden=false
    $('#home').textContent=match?'Leave race':'Main menu'
    $('#pause').setAttribute('aria-label',match?'Race menu':'Pause game')
    $('#primary').hidden=false
    audio.reset(menu?'menu':testing?'lab':'countdown')
    if(champions.length){
      for(const c of champions)scene.add(c.anchor)
      champions=[]
      view.append(screen)
      resize()
    }
    $('#lab').hidden=true
    view.classList.remove('testing')
    $('#victory').hidden=true
    // Keep rig indices stable even when the solo roster wraps around.
    const lineup=match?match.players.map(p=>pool[p.avatar]):menu?pool:
      Array.from({length:4},(_,i)=>pool[(soloPick+i)%pool.length])
    if(!match)selected=menu?soloPick:0
    cast.splice(0,cast.length,...lineup)
    for(const c of pool){
      c.anchor.visible=cast.includes(c)
      c.face.hidden=c.label.hidden=!c.anchor.visible
    }
    $('#scores').classList.toggle('crowded',cast.length>4)
    $('#results').classList.toggle('many',cast.length>4)
    release()
    race=match||createRace(stock,pads,selected,seconds,Math.random,cast.length,night)
    if(!match)race.players.forEach((p,i)=>p.avatar=cast[i].rigIndex)
    accumulator=noticeEnd=0
    last=performance.now()
    hud.clear()
    $('#pause').disabled=false
    film.reset()
    motion.reset()
    powers.clear()
    for(const s of spills.values()){
      scene.remove(s.root)
      s.marker.material.dispose()
    }
    spills.clear()
    slots.clear()
    fx.clear()
    goods.forEach(g=>g.delay=0)
    cast.forEach((c,i)=>{
      c.reset(menu)
      c.chassis.remember(race.players[i])
    })
    $('#hud').hidden=menu
    $('#lobby').hidden=!menu
    dialog.hidden=true
    toast.hidden=true
    mode=menu?'menu':'countdown'
    countdown=3*HZ
    document.activeElement.blur()
  }
  function choose(index){
    if(mode==='menu'){
      cast[index].cheer()
      audio.select(index)
    }
    soloPick=selected=index
    cast.forEach((c,i)=>c.seat.setAttribute('aria-pressed',String(i===selected)))
  }
  function pause(){
    if(network?.playing){
      if(mode!=='countdown' && mode!=='playing')return
      release()
      chat.close()
      liveMenu=!liveMenu
      dialog.hidden=!liveMenu
      $('#title').textContent='Race menu'
      $('#details').textContent='The race continues while this menu is open.'
      $('#primary').textContent='Resume'
      $('#results').hidden=$('#help').hidden=true
      $('#cameraMotion').hidden=false
      return
    }
    if(mode==='paused'){
      audio.pause(false)
      hud.pause(false)
      mode=pausedFrom
      last=performance.now()
      dialog.hidden=true
      document.activeElement.blur()
      return
    }
    if(mode!=='playing' && mode!=='countdown')return
    release()
    pausedFrom=mode
    audio.pause(true)
    hud.pause(true)
    mode='paused'
    $('#cameraMotion').hidden=false
    $('#help').hidden=false
    $('#title').textContent='Game paused'
    $('#details').innerHTML='Collect listed items and stop at PAY for 1 second.<br>Earn 10 points per item and 20 extra for a full list.<br>Dash into rivals outside PAY to knock items loose.'
    $('#results').hidden=true
    $('#primary').textContent='Resume'
    dialog.hidden=false
  }
  let awards
  function victory(dt){
    awards.render(renderer,dt,film.reduced)
  }
  function finish(){
    release()
    mode='finished'
    liveMenu=false
    $('#audioPanel').close()
    audio.results()
    hud.stop()
    fx.clear()
    powers.clear()
    film.reset()
    $('#cameraMotion').hidden=true
    $('#help').hidden=true
    const list=ranking(race),winners=list.filter(o=>o.rank===1)
    const rank=list.find(o=>o.p.id===selected).rank
    awards??=podium(studio)
    champions=awards.arrange(list,cast)
    $('#victory strong').textContent=night?'★  MOONBERRY PODIUM  ★':'★  APPLEBELL PODIUM  ★'
    for(const c of cast)c.label.hidden=true
    $('#victory').hidden=false
    $('#hud').hidden=true
    $('#stage').append(screen)
    $('#medal').textContent=network.playing && winners.length>1?winners.length+' winners':winners.map(w=>w.p.name||cast[w.p.id].name).join(' + ')
    $('#title').textContent=winners.length>1?'It’s a tie!':rank===1?'You win!':(winners[0].p.name||cast[winners[0].p.id].name)+' wins!'
    $('#details').textContent='Rank '+rank+'  •  '+race.players[selected].score+' points'
    $('#results').innerHTML='<tr><th>Rank</th><th>Shopper</th><th>Lists</th><th>Items</th><th>Points</th></tr>'+
      list.map(({p,rank})=>{
        const c=cast[p.id]
        return '<tr class="'+(p.id===selected?'me':'')+'"><td>'+rank+'</td><td><div><img alt="" src="'+c.portraits[rank===1?'Celebrate':'Lost']+'"><span></span></div></td><td>'+p.orders+'</td><td>'+p.items+'</td><td>'+p.score+'</td></tr>'
      }).join('')
    $('#results').querySelectorAll('td span').forEach((span,i)=>{
      const {p}=list[i]
      span.textContent=(p.name||cast[p.id].name)+(p.out?' (left)':p.id===selected?' (you)':'')
    })
    $('#results').hidden=false
    if(network.playing && network.social && !network.platform){
      $('#home').textContent='Leave room'
      if($('#vote').hidden)$('#primary').textContent='Rematch'
    }else{
      $('#primary').textContent=network.playing?(network.platform?'Back to party':'Main menu'):'Play again'
      $('#home').hidden=network.playing
    }
    dialog.hidden=false
    resize()
    $('#primary').focus({preventScroll:true})
  }
  cast.forEach((c,i)=>c.seat.onclick=()=>choose(i))
  const lengths=document.querySelectorAll('[data-sec]')
  for(const btn of lengths)btn.onclick=()=>{
    seconds=Number(btn.dataset.sec)
    for(const b of lengths)b.setAttribute('aria-pressed',String(btn===b))
  }
  const lab=setupLab(powers.art,()=>{
    reset(false,true)
    mode='lab'
    countdown=0
    $('#lab').hidden=false
    $('#hud').hidden=true
    view.classList.add('testing')
    return {race,cast,pickup}
  })
  $('#labExit').onclick=()=>reset(true)
  $('#labRace').onclick=()=>reset(false)
  $('#start').onclick=()=>reset(false)
  $('#home').onclick=()=>network.playing?network.exit():reset(true)
  $('#primary').onclick=()=>{
    if(mode==='paused'||liveMenu)return pause()
    if(!network.playing)return reset(false)
    if(network.social&&!network.platform)return network.rematch()
    network.exit()
  }
  $('#pause').onclick=pause
  window.onblur=release
  document.onvisibilitychange=()=>{
    if(document.hidden)release()
    if(document.hidden && !network.playing && (mode==='playing'||mode==='countdown'))pause()
    audio.pause(mode==='paused')
  }
  const guide=$('#guide'),grid=$('#gridview')
  observer.observe(grid)
  function toggleGuide(){
    if(mode==='finished'||mode==='ending')return
    if(guide.hidden){
      if(mode!=='menu' && mode!=='paused')pause()
      guide.hidden=false
      grid.append(screen)
      $('#closeGuide').focus()
    }else{
      guide.hidden=true
      view.append(screen)
      document.activeElement.blur()
    }
    dialog.inert=$('#lobby').inert=$('#hud').inert=!guide.hidden
    resize()
    if(guide.hidden && mode==='paused')renderer.render(scene,camera)
  }
  $('#guideBtn').onclick=$('#closeGuide').onclick=$('#help').onclick=toggleGuide
  const reactions=$('#reactions'),theater=$('#theater')
  observer.observe(theater)
  function toggleReactions(){
    if(mode!=='menu'||!guide.hidden)return
    reactions.hidden=!reactions.hidden
    $('#lobby').inert=!reactions.hidden
    if(reactions.hidden){
      for(const c of cast)scene.add(c.anchor)
      view.append(screen)
      reset(true)
    }else{
      powers.clear()
      room.enter()
      theater.append(screen)
      $('#closeReactions').focus()
    }
    resize()
  }
  $('#reactionsBtn').onclick=$('#closeReactions').onclick=toggleReactions
  window.onkeydown=e=>{
    if($('#audioPanel').open || previewPanel.open)return
    if(network.open){
      if(e.code==='Escape')network.exit()
      return
    }
    if(!liveMenu && chat.key(e))return
    if(network.playing && (e.code==='KeyI'||e.code==='KeyR'))return
    if(liveMenu && !['Escape','KeyP'].includes(e.code))return
    if(mode==='lab'){
      if(!e.repeat)lab.key(e)
      return
    }
    if(!night && e.code==='KeyV' && mode==='menu' && guide.hidden && reactions.hidden && !e.repeat){
      lab.start()
      return
    }
    if(mode==='ending'){
      if(e.code==='Enter' && !e.repeat)finish()
      return
    }
    if(!e.repeat && (e.code==='KeyR' || !reactions.hidden && e.code==='Escape')){
      toggleReactions()
      return
    }
    if(!reactions.hidden){
      if(e.code==='ArrowLeft')room.skip(-1)
      if(e.code==='ArrowRight')room.skip(1)
      return
    }
    if(!e.repeat && (e.code==='KeyI' || (!guide.hidden && e.code==='Escape'))){
      toggleGuide()
      return
    }
    if(!guide.hidden)return
    if(e.code==='Escape' || e.code==='KeyP'){
      if(!e.repeat)pause()
      return
    }
    if(mode==='menu' && /^Digit[1-6]$/.test(e.code))choose(Number(e.code.at(-1))-1)
    if(e.code==='Enter' && !e.repeat && mode==='menu' && e.target!==$('#marketChoice') && e.target!==$('#friends') && e.target!==$('#soundOpen') && e.target!==$('#labBtn') && e.target!==$('#guideBtn') && e.target!==$('#reactionsBtn')){
      e.preventDefault()
      reset(false)
      return
    }
    if(e.code==='Enter' && !e.repeat && e.target.tagName!=='BUTTON'){
      if(mode==='finished')$('#primary').click()
      else if(mode==='paused')pause()
    }
    if(mode!=='playing' && mode!=='countdown')return
    if(e.code.startsWith('Arrow') || e.code==='Space')e.preventDefault()
    if(e.code==='Space' && !e.repeat && mode==='playing' && !dash.disabled)wantDash=true
    keys.add(e.code)
    if(!e.repeat && mode==='playing' && network.playing)sendSteering()
  }
  window.onkeyup=e=>{
    if(keys.delete(e.code) && mode==='playing' && network.playing)sendSteering()
  }
  dash.onpointerdown=e=>{e.preventDefault();if(mode==='playing' && !dash.disabled)wantDash=true}
  screen.onpointerdown=e=>{
    if(drag || !['playing','countdown'].includes(mode))return
    chat.close()
    drag=e
    screen.setPointerCapture(e.pointerId)
    stick.hidden=false
    const rect=$('#hud').getBoundingClientRect()
    stick.style.left=(e.clientX-rect.left)+'px'
    stick.style.top=(e.clientY-rect.top)+'px'
    stick.firstElementChild.style.transform=''
  }
  screen.onpointermove=e=>{
    if(e.pointerId!==drag?.pointerId)return
    const x=e.clientX-drag.clientX,z=e.clientY-drag.clientY
    const d=Math.hypot(x,z)
    dx=d>6?x/d:0
    dz=d>6?z/d:0
    stick.firstElementChild.style.transform='translate('+dx*52+'%,'+dz*52+'%)'
  }
  screen.onlostpointercapture=()=>{
    drag=null;dx=dz=0;stick.hidden=true
    if(network.playing)sendSteering()
  }
  const pressed=(a,b)=>Number(keys.has(a)||keys.has(b))
  function afterStep(){
    events()
    audio.tick(race)
    for(const p of race.players){
      const c=cast[p.id]
      if(p.out){c.anchor.visible=false;c.label.hidden=true}
      else c.chassis.step(p)
    }
    if(race.duration-race.tick===10*HZ && race.tick>=noticeEnd)show('Last 10 seconds!',1.18)
  }
  function readSteering(){
    steering.x=dx+pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft')
    steering.z=dz+pressed('KeyS','ArrowDown')-pressed('KeyW','ArrowUp')
  }
  function sendSteering(){
    readSteering()
    if(network.input(steering.x,steering.z,wantDash))wantDash=false
  }
  function advance(dt) {
    if(network.playing){
      steering.dash=wantDash
      sendSteering()
    }else{
      readSteering()
      accumulator+=dt*HZ
    }
    while(accumulator>=1 && !race.finished){
      accumulator--
      if(countdown){
        countdown--
        if(countdown%HZ===0)audio.count(countdown/HZ)
        if(!countdown)mode='playing'
        continue
      }
      if(mode==='lab')lab.beforeTick(race)
      tick(race,{x:steering.x,z:steering.z,dash:wantDash})
      wantDash=false
      afterStep()
    }
    if(mode==='lab')return
    if(race.finished){
      release()
      chat.reset()
      mode='ending'
      liveMenu=false
      dialog.hidden=true
      hud.update(race,mode,countdown,noticeEnd)
      syncSpills()
      $('#pause').disabled=true
      powers.clear()
      fx.clear()
      toast.hidden=cues.hidden=true
      tip.lastChild.textContent='Time’s up!'
      dash.disabled=true
      endTime=0
      const high=ranking(race)[0].p.score
      for(const p of race.players){
        const win=!p.out && p.score===high
        const c=cast[p.id]
        c.finishPose=win?'Celebrate':'Lost'
        c.coast={...p}
        if(win)fx.party(p)
      }
    }
  }
  let endTime=0
  function ending(dt){
    const before=finishTime(endTime,film.reduced)
    endTime+=dt
    const t=finishTime(endTime,film.reduced)
    const delta=t-before
    // Coast only the render copies. Scores, collisions and the last delivery
    // stay locked to the exact simulation tick where the clock hit zero.
    for(const p of race.players){
      const c=cast[p.id],a=c.coast
      for(let i=Math.floor(before*HZ)+1;i<=Math.floor(t*HZ);i++){
        const speed=Math.exp(-i/(HZ*.074))
        a.x=p.x+p.vx*.074*(1-speed)
        a.z=p.z+p.vz*.074*(1-speed)
        a.vx=p.vx*speed
        a.vz=p.vz*speed
        confine(a,race)
        const turn=1-Math.max(0,1-i/(HZ*.47))**3
        a.yaw=p.yaw*(1-turn)+turn*.12*(14-p.x)/11
        c.chassis.step(a)
      }
      a.parked=a.bump=a.shield=0
      c.step(a,c.finishPose,delta,p.id===selected,true)
    }
    film.frame(race,0,endTime)
    fx.step(delta)
    const p=cast[selected].coast
    motion.step(delta,p.z<centerZ && p.z>4.8 && Math.abs(p.x-14)<2.3,-1,0)
    renderer.render(scene,camera)
    if(t>=1.85)finish()
  }
  function frame(now) {
    let dt=clamp((now-last)/1000,0,.25)
    last=now
    if(mode==='playing' && !document.hidden && budget.sample(dt))resize()
    if(shop?.render(renderer,dt)){
      $('#hud').hidden=true
      requestAnimationFrame(frame)
      return
    }
    if(entering){
      entering=false
      $('#hud').hidden=false
      for(const p of race.players)cast[p.id].label.hidden=!!p.out
    }
    if(!guide.hidden || !reactions.hidden){
      if(!guide.hidden)powers.showcase(renderer,dt)
      else room.step(renderer,dt)
      requestAnimationFrame(frame)
      return
    }
    if(mode==='playing'||mode==='countdown'||mode==='lab'){
      dt=film.advance(dt)
      advance(dt)
    }
    if(mode==='ending')ending(dt)
    else if(mode==='finished')victory(dt)
    else if(mode!=='paused'){
      const menu=mode==='menu', local=race.players[selected]
      // Network counts arrive at one-second intervals. Interpolate only the
      // camera, never the authoritative starting signal or player movement.
      if(!menu){
        const intro=mode==='countdown' && (!network.playing || introStart!==null)
        const elapsed=introStart===null?3-countdown/HZ:Math.max(0,now-introStart)/1000
        const remaining=intro && network.playing?Math.max(0,3-elapsed)*HZ:countdown
        const reveal=intro?1-T.MathUtils.smoothstep(elapsed,network.playing?1.28:0,2.85):0
        film.frame(race,mode==='lab'?3*HZ:remaining,0,reveal)
      }
      const visible=network.playing && mode==='playing'?carts.render(race,now,steering):race.players
      for(const p of race.players) {
        if(p.out)continue
        const me=p.id===selected
        const pose=menu?'Idle':cast[p.id].feel.pose(p,race)
        const model=menu?{...p,...idle[p.id]}:visible[p.id]
        cast[p.id].step(model,pose,dt,me,!menu)
        if(!menu)fx.follow(model,cast[p.id].color,pose,dt)
      }
      goods.forEach((g,i)=>{
        g.delay=(race.goods[i].ready-race.tick)/HZ
        targets[i].visible=!menu && mode!=='lab' && g.delay<=0 && needs(local,g.type)
      })
      syncSpills()
      fx.step(dt)
      const behind=!menu && local.z<centerZ && local.z>4.8 && Math.abs(local.x-14)<2.3
      if(!menu)audio.motion(race)
      powers.step(race,dt,menu)
      motion.step(dt,behind,local.lane,local.parked/PARK,race)
      if(!menu && mode!=='lab')hud.update(race,mode,countdown,noticeEnd)
      renderer.render(scene,camera)
    }
    requestAnimationFrame(frame)
  }
  const centerZ=10.73
  choose(0)
  reset(true)
  function reconcile(state){
    restore(race,state)
    carts.accept(race,performance.now(),true)
    for(const [slot,prop] of slots){
      if(!race.players.some(p=>p.order.includes(slot))||slot.state!=='cart'){
        prop.removeFromParent()
        slots.delete(slot)
      }
    }
    for(const p of race.players){
      for(const slot of p.order)if(slot.state==='cart'&&!slots.has(slot))pickup(p,slot)
      cast[p.id].anchor.visible=!p.out
      cast[p.id].label.hidden=!!p.out
    }
    for(const drop of race.drops)if(!spills.has(drop))spill(drop)
  }
  const previewPanel=marketPicker(homeNight)
  if(night){
    $('#intro').innerHTML='<b>Moonberry Night Market</b> &nbsp;·&nbsp; Race 3 bots &nbsp;·&nbsp; Cyan arrows boost speed'
    $('#labBtn').hidden=true
    for(const btn of lengths)btn.setAttribute('aria-pressed',String(+btn.dataset.sec===seconds))
  }
  network=multiplayer({picker:previewPanel,pool,
    signal:msg=>chat.receive(msg,race),
    preview(players,seat){
      shop??=storefront(studio,pool,scene)
      $('#lobby').hidden=true
      shop.update(players,seat)
    },
    preferences:()=>({character:soloPick,seconds}),
    back(){entering=false;shop?.leave();selected=soloPick;reset(true)},
    begin(state,seat,left){
      previewPanel.close()
      selected=state.players.findIndex(p=>p.seat===seat)
      const match=networkRace(state.players,state.duration/HZ,state.seed,state.stage)
      match.human=selected
      reset(false,false,match)
      reconcile(state)
      if(left===3*HZ)introStart=performance.now()
      if(left===3*HZ && !film.reduced)shop?.start(state.players)
      else shop?.leave()
      entering=!!shop && left===3*HZ
      countdown=left
      mode=left?'countdown':'playing'
    },
    count(left){
      countdown=left
      if(!left && entering)shop?.leave()
      if(!left)carts.accept(race,performance.now(),true)
      audio.count(left/HZ)
      if(!left)mode='playing'
    },
    frame(bytes,check){
      if(!replay(race,bytes,afterStep))return false
      carts.accept(race,performance.now())
      return check===undefined||check===stateCheck(race)
    },
    correct:reconcile
  })
  $('#loading').hidden=true
  requestAnimationFrame(frame)
}
openShop().catch(e=>{
  $('#loading').hidden=false
  $('#loading').textContent=e.message
  console.error(e)
})
