import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { AnimationMixer, LoopOnce, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

for (const [name, cartName, details] of [
  ['Taro', 'Grape', ['Tail', 'Tuft', 'EarL', 'EarR']],
  ['Sunny', 'Honey', ['Tail', 'Tuft', 'EarL', 'EarR']],
  ['Pip', 'Tangerine', ['Tail', 'Tuft', 'EarL', 'EarR']],
  ['Boba', 'Sky', ['Goggles', 'Scarf', 'Streamer', 'Bill']],
  ['Miso', 'Berry', ['Bow', 'Pom', 'EarL', 'EarR', 'Purse']]
]) {
  const bytes = await readFile(new URL(name+'.glb', import.meta.url))
  const { scene, animations } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), ''
  )
  const clips = ['Idle', 'Run', 'TurnLeft', 'TurnRight', 'Dash', 'Pickup', 'Hit',
    'Stunned', 'Frozen', 'Jump', 'Checkout', 'Celebrate']
  assert.deepEqual(animations.map(a => a.name), clips)
  const face = scene.getObjectByName(name+'_Face')
  const body = scene.getObjectByName(name+'_Body')
  const cart = scene.getObjectByName(cartName+'_Cart')
  const bones = body.skeleton.bones
  assert.equal(bones.length, name === 'Miso' ? 24 : 23)
  for (const part of details) {
    assert.ok(bones.some(b => b.name === part), part)
    assert.ok(animations[0].tracks.some(t => t.name.startsWith(part + '.') &&
      t.values.some((v,i) => Math.abs(v - t.values[i % t.getValueSize()]) > .0001)), part)
  }
  assert.ok(face.isSkinnedMesh && cart.isSkinnedMesh)
  assert.equal(face.morphTargetInfluences.length, 14)
  const grips = ['GripL','GripR'].map(n => scene.getObjectByName(n))
  const wheels = bones.filter(b => b.name.startsWith('Wheel'))
  assert.equal(wheels.length, 4)
  const mixer = new AnimationMixer(scene)
  const expressions = new Set()
  const wrist = new Vector3()
  const loops = ['Idle','Run','Frozen','Stunned']
  const matrixData = () => bones.flatMap(b => b.matrixWorld.toArray()).concat(face.morphTargetInfluences)
  for (const clip of animations) {
    assert.ok(clip.validate())
    assert.ok(clip.tracks.some(t => t.name.endsWith('.morphTargetInfluences')))
    const action = mixer.clipAction(clip).reset().setLoop(LoopOnce, 1).play()
    action.clampWhenFinished = true
    let first, last, minY = Infinity, gripDrift = 0, boneMotion = 0
    const frames = Math.round(clip.duration * 30)
    for (let i = 0; i <= frames; i++) {
      action.time = i * clip.duration / frames
      mixer.update(0)
      scene.updateMatrixWorld(true)
      last = matrixData()
      if (!i) first = last
      assert.ok(last.every(Number.isFinite), clip.name)
      boneMotion = Math.max(boneMotion, ...last.slice(0, bones.length*16).map((x,k) => Math.abs(x - first[k])))
      for (const w of wheels) minY = Math.min(minY, w.matrixWorld.elements[13])
      for (const grip of grips) {
        grip.getWorldPosition(wrist)
        const rel = scene.getObjectByName('Cart').worldToLocal(wrist)
        gripDrift = Math.max(gripDrift, Math.abs(Math.abs(rel.x)-.333), Math.abs(rel.y-.652), Math.abs(rel.z-.847))
      }
      for (const [name, index] of Object.entries(face.morphTargetDictionary)) {
        const weight = face.morphTargetInfluences[index]
        assert.ok(weight>=-1e-5 && weight<=1.00001)
        if (weight > .1) expressions.add(name)
      }
    }
    const seam = Math.max(...last.map((v,i) => Math.abs(v-first[i])))
    assert.ok(boneMotion > .001)
    if (loops.includes(clip.name)) assert.ok(seam < .001, clip.name)
    assert.ok(minY >= .125, clip.name)
    if (clip.name !== 'Celebrate') assert.ok(gripDrift < .0001, clip.name)
    action.stop()
  }
  assert.equal(expressions.size, 14)
  console.log(name, 'All 12 clips and 14 expressions passed.')
}
