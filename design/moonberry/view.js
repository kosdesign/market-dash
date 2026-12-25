import {moonlight} from './moonlight.js'
import * as T from 'three'
import {stock,pads,road,express} from './rules.js'
import {starGeometry} from '../applebell/motion.js'

const {sin,cos,PI}=Math
const paint=(color,unlit=false)=>unlit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color})
function mesh(parent,geo,material,x,y,z){
  const o=new T.Mesh(geo,material)
  parent.add(o)
  o.position.set(x,y,z)
  return o
}
function decal(label,color='#fff7c7'){
  const canvas=document.createElement('canvas')
  canvas.width=256;canvas.height=80
  const g=canvas.getContext('2d')
  g.fillStyle=color;g.textAlign='center';g.textBaseline='middle'
  g.font='900 56px Outfit, sans-serif'
  g.fillText(label,128,43)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
}
function vendor(scene,snacks){
  const cart=new T.Group()
  scene.add(cart)
  const plum=paint(0x512564),gold=paint(0xffb832),red=paint(0xff4956),cream=paint(0xffedcf)
  const box=(x,y,z,w,h,d,mat)=>mesh(cart,new T.BoxGeometry(w,h,d),mat,x,y,z)
  box(0,.58,0,1.56,.72,.92,red)
  box(0,.97,0,1.66,.12,1,cream)
  box(0,.3,0,1.62,.13,.97,gold)
  for(const sign of [-1,1]){
    box(sign*.69,1.33,0,.078,1.36,.078,plum)
    for(const side of [-1,1]){
      mesh(cart,new T.CylinderGeometry(.22,.22,.13,20),plum,sign*.52,.22,side*.46).rotation.x=PI/2
      mesh(cart,new T.SphereGeometry(.102,10,8),gold,sign*.52,.22,side*.52)
    }
  }
  for(let i=-3;i<=3;i++){
    const mat=i%2?red:cream
    box(i*.26,1.95,0,.267,.16,1.19,mat)
    mesh(cart,new T.SphereGeometry(.135,12,8),mat,i*.26,1.9,.54)
  }
  for(let i=-1;i<=1;i++){
    const bun=snacks[1].clone()
    bun.position.set(i*.42,1.28,.13);bun.scale.setScalar(.45)
    cart.add(bun)
  }
  mesh(cart,starGeometry(),gold,0,.64,.48).scale.setScalar(.24)
  const warning=new T.Group()
  scene.add(warning)
  const ink=paint(0xffb529,true)
  for(let i=0;i<16;i++){
    mesh(warning,new T.PlaneGeometry(.41,.113),ink,road.left+.69*i,.31,road.z).rotation.x=-PI/2
  }
  const alert=mesh(warning,new T.PlaneGeometry(2.85,.9),decal('CART !','#fff3a1'),14,1.2,road.z)
  const badge=mesh(warning,new T.PlaneGeometry(2.51,.81),paint(0xb13150,true),14,1.2,road.z-.04)
  badge.rotation.x=-.54
  alert.rotation.x=-.54
  return c=>{
    cart.visible=!!c?.active
    warning.visible=!!c?.warning
    if(c?.active){
      cart.position.set(c.x,.26+.045*sin(c.x*9),c.z)
      cart.rotation.z=.048*sin(c.x*6)
      cart.scale.setScalar(Math.min(1,.13+2*(c.x-road.left),.13+2*(road.right-c.x)))
    }
    if(c?.warning)badge.position.x=alert.position.x=c.direction===1?road.left:road.right
  }
}

export function moonMarket(scene,goods,checkout){
  const find=name=>scene.getObjectByName(name)
  const signs=[],lights=[]
  scene.traverse(o=>{
    if(!o.isMesh)return
    const bulb=o.name.startsWith('Lantern')
    const lit=bulb||o.name==='Wheel'
    o.material=lit?new T.MeshBasicMaterial({vertexColors:true}):new T.MeshStandardMaterial({vertexColors:true,roughness:.56,side:T.DoubleSide})
    if(bulb)lights.push(o)
    if(o.name.startsWith('Sign'))signs.push(o)
  })
  const moon=find('Moon'),berry=find('Berry'),wheel=find('Wheel')
  // Only the upper arc clears the rear awnings in the Blender camera.
  wheel.material.clippingPlanes=[new T.Plane(new T.Vector3(0,1,0),-3.53)]
  const eyes=[find('Eye0'),find('Eye1')]
  eyes.forEach(o=>moon.attach(o))
  const illuminate=moonlight(scene,moon)
  const moonY=moon.position.y,berryY=berry.position.y
  const snacks=Array.from({length:6},(_,i)=>find('Snack'+i))
  snacks.forEach(o=>o.removeFromParent())
  for(const {x,z,type} of stock){
    const obj=new T.Group(),item=snacks[type].clone()
    obj.position.set(x,.25,z)
    scene.add(obj)
    const anchor=new T.Group()
    obj.add(anchor);anchor.add(item)
    item.position.set(0,.82,0)
    goods.push({obj,item,anchor,type})
  }
  const payInk=decal('PAY')
  const square=new T.Shape()
  square.moveTo(-1.31,-1.09)
  square.lineTo(1.31,-1.09);square.quadraticCurveTo(1.59,-1.09,1.59,-.81)
  square.lineTo(1.59,.81);square.quadraticCurveTo(1.59,1.09,1.31,1.09)
  square.lineTo(-1.31,1.09);square.quadraticCurveTo(-1.59,1.09,-1.59,.81)
  square.lineTo(-1.59,-.81);square.quadraticCurveTo(-1.59,-1.09,-1.31,-1.09)
  const padShape=new T.ShapeGeometry(square)
  const clerks=pads.map(({x,z},i)=>{
    checkout.push({x,z})
    const border=mesh(scene,padShape,paint(0xfff0bc,true),x,.26,z)
    border.rotation.x=-PI/2
    const pad=mesh(scene,padShape,paint(0x17bbad),x,.27,z)
    pad.scale.set(.957,.94,1)
    pad.rotation.x=-PI/2
    const label=mesh(scene,new T.PlaneGeometry(2.5,.89),payInk,x,.29,z-.26)
    label.rotation.x=-PI/2
    const clerk=find('Clerk'+(i+1))
    return {clerk,y:clerk.position.y,pad,age:10}
  })
  const moveCart=vendor(scene,snacks)
  const shaft=mesh(scene,new T.PlaneGeometry(2.2,1),decal('›››','#c5ffff'),express.x,.32,express.z)
  shaft.rotation.x=-PI/2
  const geometry=starGeometry(),gold=paint(0xffef83,true)
  const steam=new T.MeshBasicMaterial({color:0xfff7e5,transparent:true,opacity:.56,depthWrite:false})
  const puff=new T.SphereGeometry(1,8,6)
  const motes=goods.map(g=>mesh(g.anchor,geometry,gold,0,0,0))
  const clouds=goods.filter(g=>g.type===1).flatMap(g=>[0,1,2].map(()=>mesh(g.anchor,puff,steam,0,0,0)))
  const flies=new T.InstancedMesh(geometry,gold,16)
  const sparkle=new T.Object3D()
  flies.instanceMatrix.setUsage(T.DynamicDrawUsage)
  flies.frustumCulled=false
  scene.add(flies)
  let time=0
  function step(dt,behind,lane,held,race){
    time+=dt
    const t=time*PI/3
    wheel.rotation.z=-t*4/14
    moon.position.y=moonY+.08*(1-cos(3*t))
    moon.rotation.z=-.11*sin(2*t)
    illuminate(t,behind)
    const hop=(.5-.5*cos(3*t-.43))**2
    berry.position.y=berryY+.63*hop
    berry.rotation.z=-.22*sin(3*t)
    berry.scale.set(1.1-.15*hop,.87+.24*hop,1)
    for(const eye of eyes)eye.scale.y=1-.93*Math.max(0,cos(3*t-2.7))**64
    for(const o of [moon,berry,...eyes]){
      o.material.transparent=true;o.material.opacity=behind ? .17 : 1;o.material.depthWrite=!behind
    }
    for(const o of lights)o.rotation.z=.26*sin(3*t+o.position.x*.42-o.position.z*.31)
    for(const o of signs)o.rotation.z=.085*sin(3*t+o.position.x)
    goods.forEach(({item},i)=>{
      item.position.y=.89+.15*sin(3*t+i*.72)
      item.rotation.z=.113*sin(3*t+i)
      item.rotation.y=.2*sin(2*t+i)
      const m=motes[i]
      m.position.set(.58*cos(3*t+i),1.14+.31*sin(3*t+i),.46*sin(3*t+i))
      const size=.125*Math.max(0,sin(3*t+i))**3
      m.visible=size>=.008
      m.scale.setScalar(size)
    })
    clouds.forEach((o,i)=>{
      const u=(time*.88+i*.37)%1
      o.position.set(.11*sin(7*u),1.28+u*.75+.15*sin(3*t+(3+Math.floor(i/3))*.72),0)
      o.scale.setScalar(.099*sin(PI*u))
    })
    let visible=0
    for(let i=0;i<16;i++){
      const a=i*2.4+.24*sin(t+i)
      const radius=.068*(.5+.5*cos(3*t+i))
      if(radius<.008)continue
      sparkle.position.set(14+2.17*cos(a),1.67+.48*cos(3*t+i),10.73+2.17*sin(a))
      sparkle.scale.setScalar(radius)
      sparkle.updateMatrix()
      flies.setMatrixAt(visible++,sparkle.matrix)
    }
    flies.count=visible
    flies.instanceMatrix.needsUpdate=true
    clerks.forEach((c,i)=>{
      c.age+=dt
      c.clerk.position.y=c.y+.05*sin(4*t+i)+.46*sin(PI*Math.min(1,c.age/.5))
      c.pad.material.color.set(i===lane&&held?0xffb724:0x1bb8ae)
    })
    shaft.position.x=express.x+.29*sin(6*t)
    moveCart(race?.vendor)
  }
  return {step,pay:i=>clerks[i].age=0,reset(){time=0;clerks.forEach(c=>c.age=10);moveCart()}}
}
