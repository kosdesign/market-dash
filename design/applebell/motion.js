import * as T from 'three'

const clamp = T.MathUtils.clamp
const arc = t => 4*t*(1-t)

export function starGeometry() {
  const star = new T.Shape()
  for (let i=0;i<8;i++) {
    const r = i%2 ? .34 : 1
    const a = i*Math.PI/4
    star[i ? 'lineTo' : 'moveTo'](r*Math.cos(a), r*Math.sin(a))
  }
  star.closePath()
  return new T.ExtrudeGeometry(star,{depth:.11,bevelThickness:.045,bevelSize:.035,bevelSegments:2})
}

export function marketMotion(scene, clips, goods, scale, festival) {
  // Blender exports a separate action per animated object, starting at frame 1.
  const tracks = clips.flatMap(clip=>clip.tracks)
  if(!festival && !tracks.length) throw Error('Missing market animation')
  for(const track of tracks) track.shift(-track.times[0])
  const loop = new T.AnimationClip('Applebell',8,tracks)
  const mixer = new T.AnimationMixer(scene)
  if(!festival)mixer.clipAction(loop).play()
  const find = name=>scene.getObjectByName(name)
  const cashiers = festival?[]:[1,2,3].map(i=>{
    const bunny = find('Bunny'+i)
    // Animated roots have absolute positions. Move their event parents by deltas.
    const root = new T.Group()
    scene.add(root)
    root.add(bunny)
    return {root,bunny,base:new T.Vector3(),rotation:new T.Quaternion(),paw:find('Bunny'+i+'PawR'),bell:find('Bell'+i),
      ticket:find('Ticket'+i),age:Infinity}
  })
  const scaleMeshes=[]
  scale?.traverse(o=>{ if(o.isMesh)scaleMeshes.push(o) })
  const star=starGeometry()
  const colors=[0xffac26,0xfff886,0x3de6bd,0xff6c91].map(color=>
    new T.MeshBasicMaterial({color}))
  const makeStar=i=>{
    const mesh=new T.Mesh(star,colors[i%colors.length])
    scene.add(mesh)
    mesh.visible=false
    return mesh
  }
  const bursts=cashiers.map(()=>Array.from({length:11},(_,i)=>makeStar(i)))
  const flights=[]
  if(!festival)for(const g of goods){
    const item=g.obj.children.find(o=>o.name.startsWith('Treat'))
    const glint=g.obj.children.find(o=>o.name.startsWith('Glint'))
    // These local offsets are animated, so scale both around the stationary stand.
    const anchor=new T.Group()
    g.obj.add(anchor)
    anchor.add(item,glint)
    g.anchor=anchor
    g.item=item
  }
  const goal=new T.Vector3()
  function collect(g,target) {
    const prop=g.item.clone()
    prop.name='FlyingItem'
    g.item.getWorldPosition(prop.position)
    g.item.getWorldQuaternion(prop.quaternion)
    scene.add(prop)
    target.visible=false
    flights.push({prop,start:prop.position.clone(),target,age:0})
  }
  function pay(lane) { if(festival)festival.pay(lane);else cashiers[lane].age=0 }
  function restore(){
    for(const c of cashiers){
      if(!c.offset)continue
      c.paw.position.copy(c.base)
      c.ticket.position.y=c.ticketY
      c.bell.position.y=c.bellY
      c.bell.quaternion.copy(c.rotation)
      c.offset=false
    }
  }
  function reset(){
    restore()
    festival?.reset()
    mixer.setTime(0)
    for(const f of flights)scene.remove(f.prop)
    flights.length=0
    for(const c of cashiers)c.age=Infinity
    for(const stars of bursts)for(const mesh of stars)mesh.visible=false
  }
  function step(dt,behind,lane,held,race) {
    festival?.step(dt,behind,lane,held,race)
    restore()
    mixer.update(dt)
    for(const o of scaleMeshes){
      if(o.material.transparent!==behind){
        o.material.transparent=behind
        o.material.depthWrite=!behind
        o.material.opacity=behind ? .12 : 1
        o.material.needsUpdate=true
      }
    }
    for(const g of goods){
      const u=clamp((.34-g.delay)/.34,0,1)
      g.anchor.visible=u>0
      g.anchor.scale.setScalar(1+(u-1)**2*(2.70158*(u-1)+1.70158))
    }
    for(let i=flights.length-1;i>=0;i--){
      const f=flights[i]
      f.age+=dt
      const t=clamp(f.age/.44,0,1)
      const target=f.target
      // A dash may spill this slot before the incoming item lands.
      if(!target.parent){
        scene.remove(f.prop)
        flights.splice(i,1)
        continue
      }
      target.getWorldPosition(goal)
      f.prop.position.lerpVectors(f.start,goal,t*t*(3-2*t))
      f.prop.position.y+=arc(t)*1.86
      f.prop.rotation.z+=dt*2.8
      f.prop.scale.setScalar(1+.2*arc(t)-.68*t*t)
      target.visible=t>=1
      if(t>=1){
        scene.remove(f.prop)
        flights.splice(i,1)
      }
    }
    cashiers.forEach(({root,bunny,paw,ticket,bell},index)=>{
      const c=cashiers[index]
      c.age+=dt
      const age=c.age
      const t=clamp(age/.56,0,1)
      const bounce=arc(t)
      root.position.y=.33*bounce
      // The idle clips already animate these positions; apply deltas after the mixer.
      if(index===lane && held>0){
        root.position.y+=.09*Math.sin(held*Math.PI*4)**2
      }
      if(age<.83){
        c.offset=true
        c.base.copy(paw.position)
        c.rotation.copy(bell.quaternion)
        c.ticketY=ticket.position.y
        c.bellY=bell.position.y
        const beat=Math.sin(Math.PI*age/.83)
        paw.position.y+=.29*beat
        paw.position.x+=.12*beat*Math.sin(23*age)
        ticket.position.y+=.125*beat
        bell.position.y-=.094*Math.max(0,1-age/.17)
        bell.rotateZ(.26*Math.sin(age*44)*beat)
      }
      const stars=bursts[index]
      for(let i=0;i<stars.length;i++){
        const p=clamp((age-(i%3)*.04)/.88,0,1)
        const mesh=stars[i]
        mesh.visible=p>0 && p<1
        if(!mesh.visible)continue
        const u=i/(stars.length-1)-.5
        mesh.position.set(bunny.position.x+u*(.65+4.6*p),2.19+arc(p)*(1.53-u*u*2.9)-.53*p,
          bunny.position.z-.29+.33*Math.cos(i*11))
        mesh.rotation.set(-.64,0,p*4+i)
        mesh.scale.setScalar(.15*Math.sin(Math.PI*p)**.53)
      }
    })
  }
  return {step,reset,collect,pay}
}
