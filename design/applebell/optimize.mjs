import { MeshoptSimplifier } from 'meshoptimizer'
import assert from 'node:assert/strict'

await MeshoptSimplifier.ready

// The Blender originals stay at authoring resolution. Reduce only dense,
// indexed triangle meshes with private, tightly packed accessors. Never
// collapse facial morph targets or modify bones, keyframes or pickup anchors.
export function gameModel(glb){
  const end=20+glb.readUInt32LE(12)
  const doc=JSON.parse(glb.toString('utf8',20,end))
  assert.equal(doc.buffers.length,1)
  const views=doc.bufferViews.map(v=>glb.subarray(end+8+(v.byteOffset||0),end+8+(v.byteOffset||0)+v.byteLength))
  const primitives=doc.meshes.flatMap(m=>m.primitives)
  const refs=primitives.flatMap(p=>[p.indices,...Object.values(p.attributes)])
  const unique=id=>{
    const a=doc.accessors[id],v=doc.bufferViews[a.bufferView]
    return !a.sparse && !a.byteOffset && !v.byteStride && refs.filter(i=>i===id).length===1 &&
      doc.accessors.filter(other=>other.bufferView===a.bufferView).length===1
  }
  let before=0,after=0,label
  for(const p of primitives){
    const ix=doc.accessors[p.indices],pos=doc.accessors[p.attributes.POSITION]
    if(!ix || p.targets || (p.mode??4)!==4 || ix.count<30000)continue
    const attrs=Object.values(p.attributes)
    if(![p.indices,...attrs].every(unique)||pos.componentType!==5126||ix.componentType!==5123)continue
    const indices=views[ix.bufferView],positions=views[pos.bufferView]
    label=doc.meshes.find(m=>m.primitives.includes(p)).name
    const source=new Uint16Array(indices.buffer,indices.byteOffset,ix.count)
    // The Blender characters have painted cheeks and striped tails. Keep
    // triangles carrying colour transitions and lock their shared boundary.
    const colors=doc.accessors[p.attributes.COLOR_0]
    const painted=colors?.componentType===5126 && colors.type==='VEC3'
    const rgb=painted?views[colors.bufferView]:null
    const different=(i,j)=>{
      if(!rgb)return false
      for(let k=0;k<12;k+=4){
        if(Math.abs(rgb.readFloatLE(i*12+k)-rgb.readFloatLE(j*12+k))>.032)return true
      }
      return false
    }
    const keep=[],rest=[]
    for(let i=0;i<source.length;i+=3){
      const a=source[i],b=source[i+1],c=source[i+2]
      const target=different(a,b)||different(a,c)||different(b,c)?keep:rest
      target.push(a,b,c)
    }
    if(!rest.length)continue
    const [reduced]=MeshoptSimplifier.simplify(
      Uint32Array.from(rest),
      new Float32Array(positions.buffer,positions.byteOffset,pos.count*3),3,
      Math.floor(rest.length*.46/3)*3,.0015,['LockBorder'])
    const simple=new Uint32Array(reduced.length+keep.length)
    simple.set(reduced)
    simple.set(keep,reduced.length)
    const [remap,count]=MeshoptSimplifier.compactMesh(simple)
    before+=ix.count/3
    after+=simple.length/3
    const oldCount=pos.count
    for(const id of attrs){
      const a=doc.accessors[id],src=views[a.bufferView]
      assert.equal(a.count,oldCount)
      const stride=src.length/oldCount
      assert(Number.isInteger(stride))
      const dst=Buffer.alloc(count*stride)
      for(let i=0;i<remap.length;i++){
        if(remap[i]<count)src.copy(dst,remap[i]*stride,i*stride,(i+1)*stride)
      }
      views[a.bufferView]=dst
      a.count=count
      if(a===pos){
        a.min=[Infinity,Infinity,Infinity]
        a.max=[-Infinity,-Infinity,-Infinity]
        for(let i=0;i<count*3;i++){
          const v=dst.readFloatLE(i*4)
          a.min[i%3]=Math.min(a.min[i%3],v)
          a.max[i%3]=Math.max(a.max[i%3],v)
        }
      }
    }
    ix.count=simple.length
    ix.min=[0];ix.max=[count-1]
    views[ix.bufferView]=Buffer.from(new Uint16Array(simple).buffer)
  }
  if(!before)return glb
  console.log(label,before,'→',after,'triangles in dense meshes')
  let length=0
  doc.bufferViews.forEach((v,i)=>{
    v.byteOffset=length
    v.byteLength=views[i].length
    length+=Math.ceil(v.byteLength/4)*4
  })
  doc.buffers[0].byteLength=length
  const json=Buffer.from(JSON.stringify(doc))
  const size=Math.ceil(json.length/4)*4
  const out=Buffer.alloc(28+size+length)
  glb.copy(out,0,0,20)
  out.writeUInt32LE(out.length,8)
  out.writeUInt32LE(size,12)
  out.fill(32,20,20+size)
  json.copy(out,20)
  out.writeUInt32LE(length,20+size)
  out.writeUInt32LE(0x004e4942,24+size)
  views.forEach((v,i)=>v.copy(out,28+size+doc.bufferViews[i].byteOffset))
  return out
}
