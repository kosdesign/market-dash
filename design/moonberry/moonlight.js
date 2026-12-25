import * as T from 'three'

// The camera is fixed. Project the emitting triangles once onto a plane behind
// the crescent and cache two blur radii instead of filtering the whole screen.
const span=6.8, back=-.47, slope=(24.95-2.62)/36
function bloomMap({attributes:{position,color},index}){
  const size=256
  function canvas(){
    const c=document.createElement('canvas')
    c.width=c.height=size
    return c.getContext('2d')
  }
  const mask=canvas(), glow=canvas()
  mask.fillStyle='#fff'
  mask.beginPath()
  for(let i=0;i<index.count;i+=3){
    if(color.getY(index.getX(i))<.3)continue
    const points=[]
    for(let j=0;j<3;j++){
      const v=index.getX(i+j)
      points.push([position.getX(v),position.getY(v)-position.getZ(v)*slope])
    }
    const [a,b,c]=points
    if((b[0]-a[0])*(c[1]-a[1])<(b[1]-a[1])*(c[0]-a[0]))continue
    mask.moveTo(size*(.5+a[0]/span),size*(.5-a[1]/span))
    for(const p of [b,c])mask.lineTo(size*(.5+p[0]/span),size*(.5-p[1]/span))
    mask.closePath()
  }
  mask.fill()
  for(const [radius,weight] of [[23,.69],[7,.97]]){
    glow.shadowColor='#fff'
    glow.shadowBlur=radius*2
    glow.shadowOffsetX=size
    glow.globalAlpha=weight
    glow.drawImage(mask.canvas,-size,0)
  }
  return new T.CanvasTexture(glow.canvas)
}

export function moonlight(scene,moon){
  const surface=moon.material
  surface.emissive.setHex(0xffd31c)
  // The mouth and blush are part of this mesh. Only gold vertices emit.
  surface.toneMapped=false
  surface.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 crescent;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n crescent=position;')
    shader.fragmentShader='varying vec3 crescent;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float gold = smoothstep(0.26,0.42,vColor.g);
      float edge = pow(1.0-max(0.0,dot(normal,normalize(vViewPosition))),2.0);
      float sky = max(0.0,normal.y);
      float arc = smoothstep(-1.6,1.5,crescent.y - .25*crescent.x);
      float shine = pow(max(0.0,dot(normal,normalize(vec3(-.48,.71,.55)))),26.0);
      totalEmissiveRadiance = gold*(totalEmissiveRadiance*(0.65+0.39*arc+0.15*sky)
        + vec3(.22,.36,.62)*edge + vec3(.18,.16,.075)*sky + vec3(.4,.45,.54)*shine);
    `).replace('#include <opaque_fragment>',`
      // Keep the light source from illuminating its own face.
      outgoingLight = mix(vColor.rgb*0.86, totalEmissiveRadiance + diffuseColor.rgb*0.12, gold);
      #include <opaque_fragment>
    `)
  }
  const bloom=new T.Mesh(new T.PlaneGeometry(span,span),new T.MeshBasicMaterial({
    map:bloomMap(moon.geometry),color:0xffcd30,transparent:true,depthWrite:false,toneMapped:false
  }))
  bloom.position.set(0,back*slope,back)
  bloom.renderOrder=-1
  moon.add(bloom)

  // A real light for passing players and the berry. The garden and tiles are
  // baked into the background, so give them a matching pool of light.
  const light=new T.PointLight(0xffae43,19,6.6,2)
  light.position.set(-.45,-.21,.14)
  moon.add(light)
  const c=document.createElement('canvas')
  c.width=c.height=128
  const ctx=c.getContext('2d'),gradient=ctx.createRadialGradient(64,64,0,64,64,64)
  gradient.addColorStop(0,'#fff395')
  gradient.addColorStop(.44,'#ffb53091')
  gradient.addColorStop(.72,'#ff97272f')
  gradient.addColorStop(1,'#ff8b1900')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,128,128)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  const wash=new T.Mesh(new T.PlaneGeometry(9.8,9.8),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending
  }))
  wash.rotation.x=-Math.PI/2
  wash.position.set(moon.position.x,.28,moon.position.z)
  wash.renderOrder=-2
  scene.add(wash)
  return (t,behind)=>{
    const pulse=1+.07*Math.sin(2*t)
    surface.emissiveIntensity=1.14*pulse
    light.intensity=24*pulse
    bloom.material.opacity=behind ? .06 : .92*pulse
    wash.material.opacity=behind ? .12 : .29*pulse
  }
}
