import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const ease=t=>T.MathUtils.smoothstep(t,0,1)
const cream=0xfff3cd, teal=0x087765, coral=0xf54c39, gold=0xffba22
const sides=[-1,1]

// Batch the building by shape. Only the mascot and the glass doors move.
function facade(stage){
  const shapes=new Map(),paint=new T.MeshStandardMaterial({roughness:.76})
  const cube=new RoundedBoxGeometry(1,1,1,2,.105)
  const sphere=new T.SphereGeometry(.5,16,12)
  const flat=new T.BoxGeometry()
  function piece(shape,color,x,y,z,w,h,d,angle=0,parent=stage){
    const obj=new T.Object3D()
    obj.position.set(x,y,z)
    obj.rotation.z=angle
    obj.scale.set(w,h,d)
    if(parent!==stage){
      const mesh=new T.Mesh(shape,new T.MeshStandardMaterial({color}))
      mesh.position.copy(obj.position)
      mesh.rotation.copy(obj.rotation)
      mesh.scale.copy(obj.scale)
      parent.add(mesh)
      return
    }
    obj.updateMatrix()
    if(!shapes.has(shape))shapes.set(shape,[])
    shapes.get(shape).push([obj.matrix,color])
  }
  const box=(...v)=>piece(cube,...v),ball=(...v)=>piece(sphere,...v)
  piece(flat,0xf1b57a,0,-.15,0,24,.22,32)
  for(let i=-7;i<=7;i++)for(let j=-4;j<=9;j++)
    piece(flat,(i+j)%2?0xffdfaa:0xffe8be,i*1.55,-.04,j*1.55,1.53,.08,1.53)
  piece(flat,0xffc864,0,4,-5.1,22,9,.7)
  box(teal,0,6.87,-4.47,22,.45,.6)
  // Recessed shelves behind the sliding doors.
  piece(flat,0xffe3a3,0,2,-4.69,5.6,4.2,.08)
  for(const s of sides){
    for(let j=0;j<3;j++){
      const y=.74+j*.71
      box(0xdb8041,s*1.88,y,-4.46,1.43,.13,.22)
      for(let k=0;k<4;k++){
        const x=s*(1.36+k*.35)
        box([0x65bcec,coral,0x7dba36][j],x,y+.29,-4.49,.29,.45,.18)
        box(cream,x,y+.34,-4.39,.28,.14,.03)
      }
    }
  }
  for(let i=-4;i<=4;i++){
    ball(i%2?cream:gold,i*.56,3.57,-4.51,.31,.31,.31)
    box(i%2?coral:cream,i*.56,3.13,-4.49,.56,.36,.19)
  }
  box(0xffdd7c,0,.018,-3.9,5.4,.04,2)
  const doors=sides.map(s=>{
    const door=new T.Group()
    stage.add(door)
    box(teal,0,2,-4.23,2.55,4,.29,0,door)
    box(0x72dadd,0,2.13,-4.07,2.34,3.5,.07,0,door)
    box(0xc4ffff,-.35,2.65,-4,.18,1.85,.06,-.47,door)
    box(0xc4ffff,.04,2.65,-4,.07,1.85,.06,-.47,door)
    box(teal,0,1.73,-3.96,2.5,.23,.13,0,door)
    box(gold,-s*.98,1.76,-3.85,.17,.86,.2,0,door)
    box(teal,s*6.15,2.3,-4.55,6.78,4.42,.5)
    box(0x78d6db,s*6.15,2.36,-4.26,6.42,3.83,.2)
    for(let i=0;i<3;i++){
      const x=s*(4+i*2.12)
      box(0xc0f6ee,x,2.73,-4.14,.21,1.68,.08,-.5)
      box(cream,x+1.04,2.4,-4.07,.14,3.84,.18)
      box(cream,x,1.33,-3.72,2.1,.23,1.05)
      for(let j=0;j<5;j++){
        const fx=x+(j%3-1)*.53+(j>2?.25:0),y=j>2?2.05:1.67
        ball([coral,gold,0x87c444][i],fx,y,-3.69,.57,.55,.57)
        ball(0x398a31,fx+.1,y+.28,-3.7,.28,.13,.17,.52)
      }
    }
    box(cream,s*2.77,2.2,-4.03,.45,4.4,.7)
    for(let i=0;i<6;i++){
      const x=s*(3.35+i*1.1)
      box(i%2?cream:coral,x,4.22,-3.91,1.12,.96,2.2)
      ball(i%2?cream:coral,x,3.8,-2.98,1.11,.68,.45)
    }
    box(0xe18b35,s*6.1,1.12,-3.89,6.28,.19,1.17)
    for(let i=0;i<12;i++)box(0xffda77,s*(3.18+i*.53),.58,-3.66,.48,.94,.22)
    box(teal,s*6.7,5.05,-4.5,7.4,.42,.43)
    for(let i=0;i<9;i++)ball(cream,s*(3.6+i*.76),5.07,-4.24,.23,.23,.23)
    for(let i=0;i<4;i++){
      const x=s*(8.6+.41*i)
      ball(i%2?0x5ec24f:0x399851,x,.86,-2.2,1.13,1.75+.6*Math.sin(i),1.35)
      ball(gold,x,1.26,-1.6,.27,.27,.24)
    }
    box(0xd17538,s*9,.32,-2,1.72,.64,1.36)
    box(cream,s*9,.66,-2,1.85,.18,1.48)
    return door
  })
  box(0x104536,0,5.35,-3.76,8.16,1.9,1)
  box(gold,0,5.39,-3.37,8.1,1.85,.43)
  box(teal,0,5.42,-3.31,8,1.78,.47)
  const canvas=document.createElement('canvas')
  canvas.width=1536;canvas.height=320
  const ctx=canvas.getContext('2d')
  ctx.font='900 162px Outfit, sans-serif'
  ctx.shadowColor='#053b31'
  ctx.shadowOffsetY=13
  ctx.textBaseline='middle'
  ctx.fillStyle='#fff7d8'
  ctx.fillText('Applebell',38,165,826)
  ctx.fillStyle='#ffda53'
  ctx.fillText('Market',876,165,608)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const sign=new T.Mesh(new T.PlaneGeometry(6.12,1.36),new T.MeshBasicMaterial({map,transparent:true}))
  sign.position.set(.83,5.44,-3.05)
  stage.add(sign)
  const apple=new T.Group()
  stage.add(apple)
  apple.position.set(-3.14,5.48,-2.9)
  for(const s of sides){
    ball(0xed2439,s*.24,0,0,1.18,1.41,1.18,s*.27,apple)
    ball(0x472434,s*.23,.01,.595,.109,.17,.068,0,apple)
    ball(0xff8992,s*.4,-.11,.566,.19,.105,.073,0,apple)
  }
  ball(0xffb6b5,-.41,.35,.51,.19,.105,.06,.6,apple)
  ball(0x492323,0,-.115,.572,.135,.095,.069,0,apple)
  box(0x783818,0,.72,0,.1,.45,.11,-.24,apple)
  ball(0x70d431,.28,.84,0,.61,.28,.3,.31,apple)
  for(const [shape,list] of shapes){
    const batch=new T.InstancedMesh(shape,paint,list.length)
    list.forEach(([matrix,color],i)=>{
      batch.setMatrixAt(i,matrix)
      batch.setColorAt(i,new T.Color(color))
    })
    stage.add(batch)
  }
  return (time,open)=>{
    apple.rotation.z=.12*Math.sin(time*2.4)
    apple.position.y=5.48+.075*Math.cos(time*3)
    doors.forEach((d,i)=>d.position.x=sides[i]*(1.27+open*2.59))
  }
}

export function storefront(studio,pool,scene){
  const stage=new T.Scene()
  for(const light of studio.children)if(light.isLight)stage.add(light.clone())
  const camera=new T.OrthographicCamera(-9.3,9.3,5.23125,-5.23125,.1,48)
  camera.position.set(0,7,20)
  camera.lookAt(0,2.75,0)
  const animate=facade(stage)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const spots=pool.map((c,i)=>({id:i,x:(i-2.5)*2.98,z:0,yaw:0,vx:0,vz:0,parked:0}))
  let time=0,launch=null,active=false
  function update(players,seat){
    spots.forEach((p,i)=>{
      const c=pool[i],player=players.find(v=>v.avatar===i)
      if(!active){
        stage.add(c.anchor)
        c.reset(true)
        c.anchor.visible=true
        c.label.hidden=true
      }
      if(player?.online && (!p.owner?.online || player.seat!==p.owner.seat)){
        p.arrival=time
        p.jump=null
      }
      if(!player?.ready || !player.online)p.jump=null
      else if(!p.owner?.ready)p.jump=Math.max(time,p.arrival+.77)
      p.owner=player
      p.me=player?.seat===seat
    })
    active=true
  }
  function leave(){
    if(!active)return
    for(const p of spots){
      const c=pool[p.id]
      scene.add(c.anchor)
      c.anchor.scale.setScalar(1)
      p.arrival=p.jump=p.owner=null
    }
    active=false
    launch=null
  }
  function start(players){
    if(!active||reduced.matches){leave();return}
    launch=performance.now()
    for(const p of spots){
      const c=pool[p.id]
      c.anchor.visible=players.some(v=>v.avatar===p.id)
      c.label.hidden=true
    }
  }
  function render(renderer,dt){
    if(!active)return false
    const t=launch===null?0:(performance.now()-launch)/1000
    if(t>=1.28){leave();return false}
    time+=dt
    const travel=ease((t-.23)/1.06)
    animate(reduced.matches?0:time,ease(t/.55))
    for(const p of spots){
      const c=pool[p.id],s=p.id-2.5,side=Math.sign(s)
      if(!c.anchor.visible)continue
      const arriving=!launch && p.owner?.online && p.arrival!=null && !reduced.matches?1-ease((time-p.arrival)/.78):0
      const jump=p.jump==null?2:time-p.jump
      const idle=reduced.matches?0:.12*Math.sin(time*1.63+p.id*3.3)
      p.x=s*2.98*(1-.87*travel)
      p.z=2.6*arriving-travel*(7.45-Math.abs(s)*1.5)
      p.yaw=-s*.085+idle+side*2.65*arriving-side*ease(t/.31)*(Math.PI-.22*Math.abs(s))
      const run=arriving>.03||t>.08
      p.vz=run?3:0
      const pose=run?'Run':jump>=0 && jump<1.48?'Celebrate':p.owner?.online && time-p.arrival<1.85?'Pickup':'Idle'
      c.step(p,pose,dt,p.me&&!launch)
      c.anchor.position.y=.015+(jump>=0&&jump<.54&&!reduced.matches&&!launch ? .37*Math.sin(jump*Math.PI/.54):0)
      c.anchor.scale.setScalar(1-.3*arriving)
    }
    camera.zoom=1+travel*1.21
    camera.updateProjectionMatrix()
    renderer.render(stage,camera)
    return true
  }
  return {update,render,leave,start}
}
