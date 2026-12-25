const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const center = {x:14, z:10.73}
const radius = 3.68
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

// Slide along the normal, without losing the component parallel to the obstacle.
function push(p,nx,nz,depth) {
  p.x+=nx*depth
  p.z+=nz*depth
  const inward=p.vx*nx+p.vz*nz
  if(inward<0) {
    p.vx-=nx*inward
    p.vz-=nz*inward
    if(inward < -3) p.dash=0
  }
}
function circle(p,x,z,r){
  const dx=p.x-x, dz=p.z-z
  const d=Math.hypot(dx,dz)
  if(d<r) push(p,d ? dx/d : 1,d ? dz/d : 0,r-d)
}
export function confine(p,r) {
  circle(p,center.x,center.z,radius)
  if(r?.moonberry){
    // Kiosk counters follow the angled awnings in the Blender scene.
    for(const side of [-1,1]){
      for(const [cx,cz,dx,dz,half] of [[13.28,7.95,.225, .974,2.86],[12.45,15.32,.438,.899,2.66]]){
        const x=14+side*cx
        const along=clamp(dx*side*(p.x-x)+dz*(p.z-cz),-half,half)
        circle(p,x+side*dx*along,cz+dz*along,2.05)
      }
      circle(p,14+side*12.7,12.16,1.34)
    }
    if(p.x<2.52)push(p,1,0,2.52-p.x)
    if(p.x>25.48)push(p,-1,0,p.x-25.48)
    if(p.z<4.24)push(p,0,1,4.24-p.z)
    if(p.z>17.65)push(p,0,-1,p.z-17.65)
    return
  }
  for(const side of [-1,1]){
    const x=14+11.54*side
    const along=clamp(.602*(p.x-x)-.799*side*(p.z-12.42),-1.14,1.14)
    circle(p,x+.602*along,12.42-.799*along*side,2.24)
    circle(p,14+12.9*side,18.99,2)
  }
  if(p.x<1.55)push(p,1,0,1.55-p.x)
  if(p.x>26.45)push(p,-1,0,p.x-26.45)
  if(p.z<3.29)push(p,0,1,3.29-p.z)
  if(p.z>18.5)push(p,0,-1,p.z-18.5)
}

// The scale splits the open floor. Pick the shorter tangent route around its
// rim, then aim straight for the destination as soon as the segment is clear.
export function route(p,target) {
  const dx=target.x-p.x, dz=target.z-p.z
  const d=Math.hypot(dx,dz)
  const t=clamp(((14-p.x)*dx+(center.z-p.z)*dz)/(d*d||1),0,1)
  if(Math.hypot(p.x+t*dx-14,p.z+t*dz-center.z)>radius+.12 || t===0 || t===1)
    return {x:dx,z:dz,d,cost:d,clear:true}
  const a=Math.atan2(p.z-center.z,p.x-14)
  const b=Math.atan2(target.z-center.z,target.x-14)
  const delta=wrap(b-a)
  const tangent=Math.acos(Math.min(1,(radius+.12)/distance(center,p)))
  const theta=a+Math.sign(delta)*Math.min(Math.abs(delta),Math.max(.42,tangent))
  const x=14+(radius+.61)*Math.cos(theta)-p.x
  const z=center.z+(radius+.61)*Math.sin(theta)-p.z
  return {x,z,d:Math.hypot(x,z),cost:d+1.5*Math.abs(delta),clear:false}
}
