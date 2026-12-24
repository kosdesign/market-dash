import * as T from 'three'
import { fivePoint } from '../reactions/effects.js'

// Shared geometry and instance buffers keep simultaneous attacks bounded.
export function particles(scene,make){
  const batches={},active=[],tmp=new T.Object3D(),tint=new T.Color()
  let seed=67
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  for(const key of ['Puff','Plume','Snowlace','Icicle','star','heart']){
    const {geometry,material}=key==='heart'?make('Charm').getObjectByName('CharmBeat'):
      key==='star'?{geometry:fivePoint,material:new T.MeshBasicMaterial({color:0xffe33f})}:make(key)
    const batch=new T.InstancedMesh(geometry,material,112)
    batch.count=0
    batch.frustumCulled=false
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(batch)
    batches[key]=batch
  }
  function spray(kind,p,n,y,scale=1){
    const smoke=kind==='smoke',dust=kind==='dust',ash=kind==='ash'
    const feather=kind==='Plume',flake=kind==='Snowlace'
    const key=smoke||dust||ash?'Puff':kind
    for(let i=0;i<n && active.length<340;i++){
      const a=2*Math.PI*(i+random())/n
      const radius=flake?1.34:feather?.54:ash?.46:.16
      const speed=(flake?.52:smoke?.36:dust?1:ash?2.2:4.9)*(.48+.74*random())
      const size=(key==='star'?.144:key==='heart'?.223:flake?.43:feather?.445:smoke?.38:ash?.24:dust?.23:.56)*scale*(.52+.69*random())
      const gravity=flake?3:feather?9:smoke||dust?0:kind==='Puff'?3:16
      const lift=(flake?.36:feather?5.52:smoke?1.62:ash?4:dust?.96:kind==='Puff'?2.39:5)*(.66+.44*random())
      active.push({key,x:p.x+radius*Math.cos(a),y:y+(flake?random()*2:.31*random()),z:p.z+radius*Math.sin(a),
        vx:speed*Math.cos(a),vz:speed*Math.sin(a),lift,gravity,size,
        color:smoke?0x66527c:ash?0x473458:0xffffff,age:0,spin:random()*6.28,
        life:(flake||feather?1.16:smoke?.81:dust?.33:kind==='Puff'?.51:.79)*(.72+.46*random())})
    }
  }
  const meshes=Object.values(batches)
  function step(dt){
    for(const b of meshes)b.count=0
    for(let i=active.length-1;i>=0;i--){
      const o=active[i],t=o.age+=dt,u=t/o.life
      const y=o.y+o.lift*t-.5*o.gravity*t*t
      if(u>=1||y<.26){
        active[i]=active[active.length-1]
        active.pop()
        continue
      }
      const b=batches[o.key]
      if(b.count===b.instanceMatrix.count)continue
      const soft=o.key==='Puff',wave=Math.sin(t*9+o.spin)
      tmp.position.set(o.x+o.vx*t+(o.key==='Plume'?.25*wave:0),y,o.z+o.vz*t)
      tmp.rotation.set(o.key==='Icicle'?t*6:-.51,.49*wave,o.key==='heart'?.5*wave:o.spin+t*(soft?1.8:5))
      tmp.scale.setScalar(o.size*(soft?1+u:.95)*Math.min(1,(1-u)*2.14))
      tmp.updateMatrix()
      b.setMatrixAt(b.count,tmp.matrix)
      b.setColorAt(b.count++,tint.set(o.color))
    }
    for(const b of meshes)if(b.count){
      b.instanceMatrix.needsUpdate=true
      b.instanceColor.needsUpdate=true
    }
  }
  return {step,spray,clear(){active.length=0;step(0)}}
}
