import * as T from 'three'
import { marketMotion } from './motion.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { GOODS, PAD_W, PAD_D } from '../../shared/game.ts'
import { WALK_SPEED } from '../../shared/powerups.ts'

const $ = s => document.querySelector(s)
const view = $('main'), dash = $('#dash'), message = $('#message')
async function load(data) {
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new GLTFLoader().parseAsync(await new Response(stream).arrayBuffer(), '')
}
const clamp = T.MathUtils.clamp
async function openShop() {
  const [{scene, animations:marketClips}, mochi, pip, boba, miso] = await Promise.all(models.map(load))
  const renderer = new T.WebGLRenderer({alpha:true, antialias:true})
  renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
  renderer.toneMapping = T.NeutralToneMapping
  view.append(renderer.domElement)
  new ResizeObserver(()=>renderer.setSize(view.clientWidth,view.clientHeight)).observe(view)
  // Same 36 mm sensor, 56.7 mm lens and 16:9 gate as the Blender render.
  const camera = new T.PerspectiveCamera(2*Math.atan(20.25/113.4)*180/Math.PI,16/9,.1,100)
  const angle = 38.1*Math.PI/180
  camera.position.set(14,52.5*Math.sin(angle),11.35+52.5*Math.cos(angle))
  camera.lookAt(14,0,11.35)
  camera.updateMatrixWorld()
  const goods=[], pads=[]
  let scale
  scene.traverse(o=>{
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
  if (!scale || goods.length!==12 || pads.length!==3) throw Error('Unexpected Applebell scene')
  const motion=marketMotion(scene,marketClips,goods,scale)
  const key=new T.DirectionalLight(0xfff3de,1.99), fill=new T.DirectionalLight(0xfff8fc,1.21)
  key.position.set(-4,7,3);fill.position.set(3,4,-3)
  scene.add(key,fill,new T.HemisphereLight(0xfffdf6,0xffdec8,1.82))
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const ctx=canvas.getContext('2d'), grad=ctx.createRadialGradient(48,48,0,48,48,48)
  grad.addColorStop(0,'#6432189f');grad.addColorStop(.55,'#6432184f');grad.addColorStop(1,'#64321800')
  ctx.fillStyle=grad;ctx.fillRect(0,0,96,96)
  const shadowTex=new T.CanvasTexture(canvas)
  function shadow(parent,x,z,w,d,y) {
    const o=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}))
    o.rotation.x=-Math.PI/2;o.position.set(x,y,z);parent.add(o)
  }
  shadow(scene,14.26,10.87,7.62,7.44,.251)
  for(const {obj} of goods)shadow(obj,.11,.07,1.95,1.77,-.003)
  const tagPoint=new T.Vector3()
  function shopper({scene:model, animations},name,accent) {
    const anchor=new T.Group()
    scene.add(anchor)
    anchor.add(model)
    model.position.z=-.53
    model.scale.setScalar(1.11)
    shadow(anchor,0,-.46,2.07,1.85,.006)
    shadow(anchor,0,.83,1.73,1.86,.007)
    model.traverse(o=>{
      if (!o.isMesh) return
      o.frustumCulled=false
      o.material.side=T.DoubleSide
    })
    const mixer=new T.AnimationMixer(model)
    const actions=Object.fromEntries(animations.map(a=>[a.name,mixer.clipAction(a)]))
    let active
    const label=document.createElement('span')
    label.className='label';label.textContent=name;label.style.background=accent;view.append(label)
    function step(x,z,yaw,pose,dt) {
      if(actions[pose]!==active){
        active?.fadeOut(.11)
        active=actions[pose].reset().fadeIn(.11).play()
      }
      anchor.position.set(x,.304,z);anchor.rotation.y=yaw
      mixer.update(dt)
      tagPoint.set(x-.53*Math.sin(yaw),3.10,z-.53*Math.cos(yaw)).project(camera)
      label.style.left=(tagPoint.x+1)*50+'%';label.style.top=(1-tagPoint.y)*50+'%'
    }
    return {anchor,model,label,name,accent,step}
  }
  const cast=[
    shopper(mochi,'Mochi','#076653'), shopper(pip,'Pip','#cf4218'),
    shopper(boba,'Boba','#2156bc'), shopper(miso,'Miso','#c52464')
  ]
  let player=cast[0], props
  const others=[cast[1],cast[3],cast[2]]
  const ring=new T.Group()
  for(const [rad,color] of [[1.15,0x075456],[1.08,0xfffbea],[1.01,0x38f2b5]]){
    const r=new T.Mesh(new T.RingGeometry(rad-.071,rad,48),new T.MeshBasicMaterial({color}))
    r.position.y=.026;r.rotation.x=-Math.PI/2;ring.add(r)
  }
  const carton=new T.Group()
  for(const [radius,h,y,color] of [[.155,.52,0,0xfffafa],[.158,.2,.008,0x5ccfff],[.115,.1,.3,0x286ac6]]){
    const part=new T.Mesh(new T.CylinderGeometry(radius,radius,h,16),new T.MeshStandardMaterial({color}))
    part.position.y=y;carton.add(part)
  }
  carton.position.set(.225,.173,.71);carton.rotation.x=Math.PI/2
  const select=$('#character')
  for(const {name} of cast)select.add(new Option(name,name))
  function showTraffic(show){
    for(const o of others){
      o.anchor.visible=show
      o.label.hidden=!show
    }
    $('#traffic').setAttribute('aria-pressed',String(show))
  }
  function choose(next){
    if(player!==next){
      others[others.indexOf(next)]=player
      props.forEach(o=>o.visible=true)
      player.label.textContent=player.name
      player=next
    }
    player.anchor.add(ring)
    player.label.textContent='YOU'
    player.label.hidden=false
    player.anchor.visible=true
    showTraffic($('#traffic').getAttribute('aria-pressed')==='true')
    select.value=player.name
    select.style.backgroundColor=player.accent
    const model=player.model
    model.getObjectByName('Cart').add(carton)
    props=[model.getObjectByName('Apple_Prop'),carton,model.getObjectByName('Baguette_Prop')]
    refresh()
  }
  select.onchange=()=>{ choose(cast[select.selectedIndex]); select.blur() }
  const order=[0,2,3],bag=new Set(),paid=new Set(),keys=new Set()
  let x,z,yaw,cooldown,boost,parked,drag,dx,dz,wantDash,time
  function refresh() {
    $('#order').replaceChildren('รายการ',...order.map((k,i)=>{
      props[i].visible=bag.has(k)
      const el=document.createElement('span')
      el.className=paid.has(k)?'got paid':bag.has(k)?'got':''
      el.textContent=GOODS[k][1];return el
    }))
    $('#points').innerHTML='<b>★</b> '+(paid.size===3?50:paid.size*10)
  }
  function release(){drag=null;dx=dz=0;keys.clear();wantDash=false}
  function reset(){
    motion.reset()
    release();bag.clear();paid.clear()
    x=10.41;z=14.02;yaw=.61;time=cooldown=boost=parked=0
    for(const g of goods){g.delay=0;g.obj.visible=true}
    choose(player)
  }
  $('#traffic').onclick=()=>showTraffic(!others[0].anchor.visible)
  $('#reset').onclick=reset
  dash.onpointerdown=()=>wantDash=true
  window.onblur=release
  window.onkeydown=e=>{
    if(e.target===select)return
    if(/^Digit[1-4]$/.test(e.code) && !e.repeat)choose(cast[Number(e.code.at(-1))-1])
    if(e.code==='Space'){e.preventDefault();if(!e.repeat)wantDash=true}
    if(e.code==='KeyR')reset()
    keys.add(e.code)
  }
  window.onkeyup=e=>keys.delete(e.code)
  const screen=renderer.domElement
  screen.onpointerdown=e=>{drag=e;screen.setPointerCapture(e.pointerId)}
  screen.onpointermove=e=>{
    if(e.pointerId!==drag?.pointerId)return
    dx=e.clientX-drag.clientX;dz=e.clientY-drag.clientY
    if(Math.hypot(dx,dz)<6)dx=dz=0
  }
  screen.onlostpointercapture=()=>{drag=null;dx=dz=0}
  const pressed=(a,b)=>Number(keys.has(a)||keys.has(b))
  const laneAtCart=()=>pads.findIndex(p=>Math.abs(x-p.x)<PAD_W/2 && Math.abs(z-p.z)<PAD_D/2)
  function exclude(cx,cz,r) {
    const d=Math.hypot(x-cx,z-cz)
    if(d<r && d>0){x=cx+(x-cx)*r/d;z=cz+(z-cz)*r/d}
  }
  function move(dist) {
    const vx=Math.sin(yaw),vz=Math.cos(yaw)
    x+=dist*vx;z+=dist*vz
    x=clamp(x,1.55,26.45);z=clamp(z,3.29,18.37)
    // Round scale and angled bakery and paper trolleys.
    exclude(14,10.73,3.56)
    for (const side of [-1,1]){
      const u=14+11.54*side
      const along=clamp(.602*(x-u)-.799*side*(z-12.42),-1.14,1.14)
      exclude(u+.602*along,12.42-.799*along*side,2.18)
      exclude(14+12.9*side,18.99,1.97)
    }
  }
  reset()
  let last=performance.now()
  function frame(now) {
    const dt=Math.min(.075,(now-last)/1000)
    last=now;time+=dt
    const u=dx+pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft')
    const v=dz+pressed('KeyS','ArrowDown')-pressed('KeyW','ArrowUp')
    const moving=u||v
    if(moving && boost<=0)yaw=Math.atan2(u,v)
    if(wantDash && !cooldown && laneAtCart()<0){boost=.3;cooldown=5}
    wantDash=false
    cooldown=Math.max(0,cooldown-dt)
    const fast=Math.min(boost,dt)
    move(WALK_SPEED*(2*fast+(moving?dt-fast:0)))
    boost=Math.max(0,boost-dt)
    for(const g of goods){
      g.delay=Math.max(0,g.delay-dt)
      if(!g.delay && order.includes(g.type) && !paid.has(g.type) && !bag.has(g.type) &&
         Math.hypot(x-g.obj.position.x,z-g.obj.position.z)<.95){
        bag.add(g.type);g.delay=3;refresh()
        motion.collect(g,()=>props[order.indexOf(g.type)])
      }
    }
    const lane=laneAtCart()
    parked=lane>=0 && !moving && !fast && bag.size ? parked+dt:0
    if(parked>=1){
      motion.pay(lane)
      for(const k of bag)paid.add(k)
      bag.clear();parked=0;refresh()
    }
    const complete=paid.size===3
    message.textContent=complete?'ครบแล้ว! กด ↻ เพื่อเล่นอีกครั้ง':parked?'กำลังจ่ายเงิน '+Math.floor(parked*100)+'%':
      paid.size+bag.size===3?'จอดที่ช่อง PAY 1 วินาที':bag.size?'เก็บต่อ หรือจอดส่งที่ช่อง PAY':'ลาก / WASD เพื่อเข็นรถ · Space พุ่ง'
    dash.disabled=!!cooldown
    dash.textContent=cooldown?cooldown.toFixed(1)+' s':'» Dash'
    player.step(x,z,yaw,boost?'Dash':moving?'Run':complete?'Celebrate':parked?'Checkout':'Idle',dt)
    // Three looping paths are for readability tests only.
    if(others[0].anchor.visible){
      const a=time*.59
      others[0].step(19.95-2.55*Math.cos(a),7.73+1.88*Math.sin(a),Math.atan2(2.55*Math.sin(a),1.88*Math.cos(a)),'Run',dt)
      others[1].step(8.41+2.23*Math.sin(a),9.14-1.33*Math.cos(a),Math.atan2(2.23*Math.cos(a),1.33*Math.sin(a)),'Run',dt)
      others[2].step(18.66-2.48*Math.sin(a),14.77+1.13*Math.cos(a),Math.atan2(-2.48*Math.cos(a),-1.13*Math.sin(a)),'Run',dt)
    }
    const behind=z<10.73 && z>5.05 && Math.abs(x-14)<2.07
    motion.step(dt,behind,lane,parked)
    renderer.render(scene,camera)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
openShop().catch(e=>{message.textContent=e.message;console.error(e)})
