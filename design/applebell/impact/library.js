import * as T from 'three'

// The rounded shell and bubble need a clear face from both the fixed arena
// camera and the lower reaction camera. Keep a bright candy rim at grazing angles.
function glass(ice){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{ice:{value:ice}},
    vertexShader:`varying vec3 n;
      varying vec3 local;
      void main(){
        n=normalize(normalMatrix*normal);
        local=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 n;
      varying vec3 local;
      uniform bool ice;
      void main(){
        vec3 v=normalize(n);
        float r=1.-abs(v.z);
        float edge=smoothstep(.38,.91,r);
        float rim=pow(r,1.8);
        float spot=smoothstep(.974,.996,dot(v,normalize(vec3(-.56,.8,.59))));
        float glint=smoothstep(.994,.999,dot(v,normalize(vec3(-.72,.49,.66))));
        float base=smoothstep(.32,1.,-local.y);
        vec3 hue=ice?vec3(.08,.73,1.):mix(vec3(.11,1.,.89),vec3(.31,.76,1.),.5+.5*v.y);
        float f=ice?.19+.29*base:.05;
        vec3 col=mix(hue,vec3(.94,1.,1.),clamp(spot+glint+edge*.94,0.,1.));
        gl_FragColor=vec4(col,clamp(f+1.66*rim+.75*spot+glint,0.,1.));
      }`
  })
}

export function impactLibrary(glb){
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.41,side:T.DoubleSide})
  const lit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  const ice=glass(true),shield=glass(false)
  glb.scene.traverse(o=>{
    if(!o.isMesh)return
    o.material=o.name==='IceWindow'?ice:o.name==='Dome'?shield:
      /Glow|Gleam|Trim|Fissure|Stars|Rays|Snowlace|Alert/.test(o.name)?lit:paint
  })
  const tracks=glb.animations.flatMap(a=>a.tracks).map(t=>t.clone().shift(-t.times[0]))
  const clips=new Map()
  for(const source of glb.scene.children){
    // Fissures are stepped by the remaining freeze time, including when paused.
    const keys=tracks.filter(t=>!t.name.startsWith('Fissure') && source.getObjectByName(t.name.split('.')[0]))
    if(keys.length)clips.set(source.name,new T.AnimationClip(source.name,2.4,keys))
  }
  function make(name){
    const obj=glb.scene.getObjectByName(name).clone()
    const clip=clips.get(name)
    if(clip){
      const mixer=new T.AnimationMixer(obj)
      mixer.clipAction(clip).play()
      obj.animate=dt=>mixer.update(dt)
    }
    return obj
  }
  return make
}
