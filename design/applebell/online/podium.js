import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export function placements(list,cast){
  const rows=list.filter(({p,rank})=>!p.out && rank<=3)
  const center=(rows.length-1)/2
  const order=rows.map((_,i)=>i-center).sort((a,b)=>Math.abs(a)-Math.abs(b))
  return rows.map(({p,rank},i)=>({c:cast[p.id],x:order[i]*3.29,rank}))
}

// Reuse the race rigs. Equal ranks get equal heights, even in a six-way tie.
export function podium(studio){
  const scene=new T.Scene()
  for(const o of studio.children)if(o.isLight)scene.add(o.clone())
  const camera=new T.OrthographicCamera(-6,6,4.5,-4.5,.1,48)
  camera.position.set(0,6,21)
  camera.lookAt(0,2.55,0)
  const medals=[0xffb319,0x9dbad3,0xe67b42]
  const cream=new T.MeshStandardMaterial({color:0xfff4d8})
  const body=new RoundedBoxGeometry(3.08,1,2.96,3,.16)
  const plate=new RoundedBoxGeometry(3.16,.18,3.05,3,.085)
  const badge=new T.CircleGeometry(.36,32)
  const digits=medals.map((color,i)=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=128
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#fffbe4'
    ctx.beginPath();ctx.arc(64,64,64,0,Math.PI*2);ctx.fill()
    ctx.fillStyle='#154d46';ctx.textAlign='center'
    ctx.font='950 104px Outfit,sans-serif'
    ctx.fillText(String(i+1),64,100)
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    return new T.MeshBasicMaterial({map,transparent:true})
  })
  const steps=Array.from({length:6},()=>{
    const group=new T.Group()
    const block=new T.Mesh(body,new T.MeshStandardMaterial())
    const rim=new T.Mesh(plate,cream)
    const number=new T.Mesh(badge,digits[0])
    group.add(block,rim,number)
    scene.add(group)
    return {group,block,rim,number}
  })
  const confetti=new T.InstancedMesh(new T.BoxGeometry(.097,.25,.036),new T.MeshBasicMaterial(),72)
  for(let i=0;i<confetti.count;i++)confetti.setColorAt(i,new T.Color([0xffdc45,0xff7595,0x6ffee7,0xffffff][i%4]))
  confetti.frustumCulled=false
  scene.add(confetti)
  const chip=new T.Object3D()
  let time=0,slots=[]
  function arrange(list,cast){
    const rows=placements(list,cast)
    const n=rows.length
    const width=Math.max(8,n*3.35+.54)
    camera.left=-width/2;camera.right=width/2
    camera.top=width*.375;camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    time=0
    steps.forEach(o=>o.group.visible=false)
    slots=rows.map(({c,x,rank},i)=>{
      const step=steps[i]
      c.reset(true)
      scene.add(c.anchor)
      step.group.visible=true
      step.group.position.x=x
      step.block.material.color.setHex(medals[rank-1])
      step.number.material=digits[rank-1]
      return {c,step,x,rank}
    })
    return slots.map(slot=>slot.c)
  }
  function render(renderer,dt,reduced){
    time+=dt
    for(const {c,step,x,rank} of slots){
      const h=.94+(3-rank)*.46*(reduced?1:T.MathUtils.smoothstep(time,0,.62))
      step.block.scale.y=h
      step.block.position.y=h/2
      step.rim.position.y=h
      step.number.position.set(0,h*.49,1.51)
      c.step({x,z:0,yaw:-.09*x,turn:0},rank===1?'Celebrate':time<1.8?'Pickup':'Idle',dt,false)
      c.anchor.position.y=h+.11
    }
    confetti.visible=!reduced
    if(!reduced)for(let i=0;i<confetti.count;i++){
      const t=time*(1.2+i%5*.28)
      chip.position.set(Math.sin(i*52)*camera.right+.29*Math.cos(i+t),7-(t+i*2.31)%9,-2)
      chip.rotation.set(i+t,i*5+t,t*1.38)
      chip.updateMatrix()
      confetti.setMatrixAt(i,chip.matrix)
    }
    confetti.instanceMatrix.needsUpdate=true
    renderer.render(scene,camera)
  }
  return {arrange,render}
}
