import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { moveDriver, driverCheckoutLane, near } from './physics.ts'
import { GOODS } from '../../shared/game.ts'
import { WALK_SPEED } from '../../shared/powerups.ts'
const stockTypes = [[0,1],[2],[3,4],[5]].flatMap(types => Array.from({length:6}, (_,i)=>types[i%types.length]))

const $ = selector => document.querySelector(selector)
const status = $('#status'), view = $('#view'), dash = $('#dash')
async function load(encoded) {
  const compressed = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new GLTFLoader().parseAsync(await new Response(stream).arrayBuffer(), '')
}
async function start() {
  const [{scene}, {scene:mochi, animations}] = await Promise.all(models.map(load))
  const camera = new T.OrthographicCamera(-1,1,1,-1,.1,100)
  const renderer = new T.WebGLRenderer({antialias:true})
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio))
  renderer.toneMapping=T.NeutralToneMapping
  renderer.setClearColor(0xcdeee1)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  view.append(renderer.domElement)
  const sun = new T.DirectionalLight(0xfff2d8,1.86)
  sun.position.set(5,24,19); sun.target.position.set(14,0,11)
  sun.castShadow = true
  Object.assign(sun.shadow.camera,{left:-19,right:19,top:19,bottom:-19,near:.1,far:57})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.026
  const fill = new T.DirectionalLight(0xfffdf4,.81)
  fill.position.set(3,6,-3)
  const fixtures=[], goods=[], traffic=[], pads=[], obstacles=[]
  const fixture=(o,w,d)=>obstacles.push({x:o.position.x,z:o.position.z,w,d})
  scene.traverse(o=>{
    const name=o.name
    if (name.startsWith('Stand-in')) traffic.push(o)
    if (!o.isMesh) return
    const stock=name.match(/^Stock_(\d+)/)
    o.material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
    o.receiveShadow=true
    o.castShadow=!stock && !/ring|block|Lane|Checkout|Foundation/.test(name)
    if (stock) goods.push({obj:o, type:stockTypes[Number(stock[1])]})
    if (name.includes('Fixture')) {
      fixture(o,5.22,1.62)
      fixtures.push(o)
    }
    if (name.startsWith('Checkout')) pads.push({x:o.position.x,z:o.position.z})
    if (name.startsWith('Till')) fixture(o,3.1,1.2)
  })
  if(goods.length!==24 || pads.length!==3 || fixtures.length!==4 || traffic.length!==3) throw Error('Check exported object names')
  for (const x of [.82,27.18]) {
    obstacles.push({x,z:9,w:1.64,d:18})
    obstacles.push({x,z:19.5,w:1.65,d:3})
  }
  obstacles.push({x:14,z:.24,w:28,d:.48},{x:14,z:21.45,w:28,d:1.1})
  const arena={obstacles,pads}
  scene.add(mochi,sun,sun.target,fill,new T.HemisphereLight(0xfffdf9,0xffe1d4,1.87))
  mochi.scale.setScalar(.9)
  mochi.traverse(o=>{ if(o.isMesh){o.frustumCulled=false;o.material.side=T.DoubleSide} })
  const mixer=new T.AnimationMixer(mochi)
  const actions=Object.fromEntries(animations.map(clip=>[clip.name,mixer.clipAction(clip)]))
  let playing
  function pose(name) {
    if(playing===actions[name]) return
    playing?.fadeOut(.1)
    playing=actions[name].reset().fadeIn(.1).play()
  }
  const marker = new T.Group()
  for (const [r,color] of [[1.07,0x085941],[1,0xffffff],[.93,0x00c887]]) {
    const ring = new T.Mesh(new T.RingGeometry(r-.072,r,64),new T.MeshBasicMaterial({color}))
    ring.rotation.x=-Math.PI/2
    marker.add(ring)
  }
  // The blue carton in the store includes a floor disc. Use a separate little carton in the basket.
  const carton=new T.Group()
  for(const [y,h,color] of [[.25,.5,0xf3fcff],[.44,.08,0x47bcff],[.55,.1,0x81d8ff]]){
    const part=new T.Mesh(new T.BoxGeometry(.33,h,.29),new T.MeshLambertMaterial({color}))
    part.position.y=y
    carton.add(part)
  }
  const cart=mochi.getObjectByName('Cart')
  cart.add(carton)
  carton.position.set(.237,.179,.429)
  carton.rotation.x=Math.PI/2
  const spot=new T.Mesh(new T.CircleGeometry(.76,40),new T.MeshBasicMaterial({color:0x481e09,transparent:true,opacity:.16,depthWrite:false}))
  spot.rotation.x=-Math.PI/2
  marker.add(spot);scene.add(marker)
  const cams=[...document.querySelectorAll('nav button')]
  let mode=1,cx=14,cz=9,zoom=21.4,angle=50
  function select(i) {
    mode=i
    cams.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)))
  }
  cams.forEach((b,i)=>b.onclick=()=>select(i))
  $('#traffic').onclick=e=>{
    for(const o of traffic)o.visible=!o.visible
    e.currentTarget.setAttribute('aria-pressed',String(traffic[0].visible))
    renderer.shadowMap.needsUpdate=true
  }
  const driver={}, keys=new Set(), order=[0,2,3]
  const carried=new Set(), paid=new Set()
  let delivery=0, dashLeft=0, cooldown=0, wantDash=false, drag, dx=0,dz=0
  function updateList(){
    $('#list').replaceChildren(...order.map(i=>{
      const s=document.createElement('span')
      s.textContent=GOODS[i][1]+(paid.has(i)?' ✓':carried.has(i)?' +':'')
      s.classList.toggle('done',carried.has(i)||paid.has(i))
      return s
    }))
    $('#score').textContent=(paid.size*10+(paid.size===3?20:0))+' pts'
    carton.visible=carried.has(2)
    mochi.getObjectByName('Apple_Prop').visible=carried.has(0)
    mochi.getObjectByName('Baguette_Prop').visible=carried.has(3)
  }
  function reset() {
    Object.assign(driver,{x:13.39,z:9.46,heading:-.43})
    paid.clear();carried.clear();keys.clear()
    delivery=dashLeft=cooldown=dx=dz=0
    cx=14;cz=9;wantDash=false;drag=null
    for(const g of goods){g.timer=0;g.obj.visible=true}
    updateList()
  }
  reset()
  $('#reset').onclick=reset
  dash.onpointerdown=()=>wantDash=true
  window.onkeydown=e=>{
    if(e.code==='Space'){e.preventDefault();if(!e.repeat)wantDash=true}
    if(/^Digit[1-4]$/.test(e.code)) select(Number(e.code.slice(-1))-1)
    if(e.code==='KeyR')reset()
    keys.add(e.code)
  }
  window.onkeyup=e=>keys.delete(e.code)
  window.onblur=()=>{keys.clear();drag=null;dx=dz=0;wantDash=false}
  view.onpointerdown=e=>{
    drag=e;view.setPointerCapture(e.pointerId)
  }
  view.onpointermove=e=>{
    if(drag?.pointerId!==e.pointerId)return
    dx=(e.clientX-drag.clientX)/30;dz=(e.clientY-drag.clientY)/30
    if(Math.hypot(dx,dz)<.18)dx=dz=0
  }
  view.onlostpointercapture=()=>{dx=dz=0;drag=null}
  const key=(a,b)=>Number(keys.has(a)||keys.has(b))
  const follow=(v,to,dt)=>T.MathUtils.damp(v,to,8,dt)
  const bound=(v,span,size)=>span>=size?size/2:T.MathUtils.clamp(v,span/2,size-span/2)
  function frameCamera(dt,vx,vz) {
    const w=view.clientWidth,h=view.clientHeight, aspect=w/h
    const map=mode===3
    angle=follow(angle,[33.65,50,62,43][mode],dt)
    const rad=angle*Math.PI/180
    const width=map?Math.max(31.96,18.6*aspect):Math.max(14,Math.min(21.4,13*aspect))
    zoom=follow(zoom,width,dt)
    const depth=zoom/aspect/Math.sin(rad)
    const x=bound(driver.x+vx*.9,zoom-1,28)
    const z=bound(driver.z+vz*.9-.45,depth-1.5,22)
    cx=follow(cx,map?14:x,dt);cz=follow(cz,map?10:z,dt)
    Object.assign(camera,{left:-zoom/2,right:zoom/2,top:zoom/(2*aspect),bottom:-zoom/(2*aspect)})
    camera.position.set(cx,.45+43*Math.sin(rad),cz+43*Math.cos(rad))
    camera.lookAt(cx,.45,cz);camera.updateProjectionMatrix()
  }
  // The model is longer than the two circles in the game. Fit its silhouette
  // against the same side of each fixture as the driver without changing inputs.
  function placeDriver({x,z,heading}) {
    const fx=Math.sin(heading), fz=Math.cos(heading)
    let mx=x-.46*fx, mz=z-.46*fz
    for(const box of obstacles){
      const dx=x-box.x, dz=z-box.z
      const gapX=Math.abs(dx)-box.w/2, gapZ=Math.abs(dz)-box.d/2
      if(Math.max(gapX,gapZ)>1.55) continue
      const padX=1.25*Math.abs(fx)+.55*Math.abs(fz)
      const padZ=1.25*Math.abs(fz)+.55*Math.abs(fx)
      const px=padX+box.w/2-Math.sign(dx)*(mx+.46*fx-box.x)
      const pz=padZ+box.d/2-Math.sign(dz)*(mz+.46*fz-box.z)
      if(px<=0 || pz<=0) continue
      if(px<pz) mx+=Math.sign(dx)*px
      else mz+=Math.sign(dz)*pz
    }
    mochi.position.set(mx,.085,mz)
    mochi.rotation.y=heading
    marker.position.set(mx+.46*fx,.123,mz+.46*fz)
  }
  const resize=new ResizeObserver(()=>renderer.setSize(view.clientWidth,view.clientHeight))
  resize.observe(view)
  let last=performance.now()
  function frame(now){
    const dt=Math.min(.08,(now-last)/1000);last=now
    let x=dx+key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')
    let z=dz+key('KeyS','ArrowDown')-key('KeyW','ArrowUp')
    const length=Math.hypot(x,z)
    if(length){x/=length;z/=length}
    if(!dashLeft && length)driver.heading=Math.atan2(x,z)
    if(wantDash && !cooldown && driverCheckoutLane(driver,arena)<0){dashLeft=.3;cooldown=5}
    wantDash=false
    const boost=Math.min(dt,dashLeft)
    let blocked=false
    if(boost) {
      const hit=moveDriver(driver,Math.sin(driver.heading)*WALK_SPEED*2*boost,Math.cos(driver.heading)*WALK_SPEED*2*boost,arena)
      blocked=hit.blocked
    }
    dashLeft=blocked?0:Math.max(0,dashLeft-dt)
    cooldown=Math.max(0,cooldown-dt)
    if(length && dt>boost)moveDriver(driver,x*WALK_SPEED*(dt-boost),z*WALK_SPEED*(dt-boost),arena)
    const p=driver
    for(const g of goods){
      g.timer=Math.max(0,g.timer-dt)
      if(!g.timer && order.includes(g.type) && !paid.has(g.type) && !carried.has(g.type) && near(p.x,p.z,g.obj.position,.72)){
        carried.add(g.type);g.timer=3;updateList()
      }
      g.obj.visible=!g.timer
    }
    const parked=driverCheckoutLane(p,arena)>=0 && !length && !boost && carried.size
    delivery=parked?delivery+dt:0
    if(delivery>=1){
      for(const type of carried)paid.add(type)
      carried.clear();delivery=0;updateList()
    }
    const complete=paid.size===3
    status.textContent=complete?'ครบแล้ว! กดเริ่มใหม่เพื่อลองอีกเส้นทาง':delivery?'กำลังจ่ายเงิน '+Math.floor(delivery*100)+'%':
      carried.size+paid.size===3?'จอดที่ Checkout ด้านล่าง 1 วินาที':
      'ลากเพื่อเข็นรถ · เก็บ '+order.filter(i=>!paid.has(i)&&!carried.has(i)).map(i=>GOODS[i][1]).join(' ')
    dash.disabled=!!cooldown;dash.textContent=cooldown?cooldown.toFixed(1)+' s':'Dash'
    pose(dashLeft?'Dash':length?'Run':complete?'Celebrate':delivery?'Checkout':'Idle')
    mixer.update(dt)
    placeDriver(p)
    for(const o of fixtures){
      const behind=p.z<o.position.z && o.position.z-p.z<2.7 && Math.abs(o.position.x-p.x)<3
      o.material.transparent=behind;o.material.opacity=behind ? .25 : 1;o.material.depthWrite=!behind
    }
    frameCamera(dt,x,z)
    renderer.render(scene,camera)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
start().catch(e=>{status.textContent='เปิดฉากไม่ได้ · '+e.message;console.error(e)})
