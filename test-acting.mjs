import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { Vector3 } from 'three'

const { outputFiles } = await build({
  entryPoints: ['src/performance.ts'],
  bundle: true,
  format: 'esm',
  write: false,
})
const { createDirector, poses, gestures } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64')
)
const storage = new Map()
globalThis.localStorage = {
  getItem(key) {
    return storage.get(key) ?? null
  },
  setItem(key, value) {
    storage.set(key, value)
  },
}
const dt = 1 / 60
function setup(sit = 0) {
  storage.clear()
  const d = createDirector()
  const cue = { token: '1/1', pose: 2, gesture: 2, trigger: 'once', playing: true, speaking: false }
  const actor = { sit, walk: 0, dressing: 0, voice: 0, automatic: true }
  function step(frames = 1, current = cue) {
    for (let n = 0; n < frames; n++) {
      d.stage(current && { ...current })
      d.update(dt, actor.sit, actor.walk, actor.dressing, actor.voice, 0, actor.automatic)
    }
  }
  function wrist(s = -1) {
    const target = new Vector3(0.255 * s, 0.87, 0.04)
    const direction = new Vector3(0, -1, 0.08)
    const fingers = d.hands(s, target, direction)
    assert(
      [
        ...target.toArray(),
        ...direction.toArray(),
        ...Object.values(fingers),
        ...Object.values(d.body),
      ].every(Number.isFinite),
    )
    return target
  }
  return { d, cue, actor, step, wrist }
}

for (const sit of [0, 1]) {
  const { d, cue, step, wrist } = setup(sit)
  d.pose(4)
  d.settings.repeat = true
  step(135, null)
  const base = wrist()
  assert(Math.abs(d.body.cross - sit) < 0.01)
  assert.equal(d.activePose, 4)
  step()
  assert.equal(d.activePose, 2)
  assert.equal(d.active, 2)
  assert(wrist().distanceTo(base) < 0.025)
  step(78)
  const pointing = wrist()
  assert(pointing.z > 0.36)
  cue.playing = false
  step()
  assert.equal(d.active, -1)
  assert(wrist().distanceTo(pointing) < 0.02)
  step(125)
  assert(wrist().x > 0.05)
  cue.playing = true
  step(55)
  assert.equal(d.active, 2)
  step(40)
  assert.equal(d.active, -1, 'A pause must not restart a one-shot')
  step(300)
  assert.equal(d.active, -1, 'Manual repeat must not replay the staged gesture')
  cue.token = '2/1'
  step()
  assert.equal(d.active, 2)
  step(55)
  const before = wrist()
  step(1, null)
  assert.equal(d.active, -1)
  assert(wrist().distanceTo(before) < 0.025)
  step(120, null)
  assert.equal(d.activePose, 4)
  assert(wrist().distanceTo(base) < 0.005)
  assert.equal(storage.size, 0)
}
console.log(
  'OK · emote único por plano, pausa sem reinício, volta do loop e recuperação da pose original',
)

for (const sit of [0, 1]) {
  const { d, cue, actor, step, wrist } = setup(sit)
  d.settings.onSit = 7
  d.settings.onVoice = 9
  actor.voice = 0.9
  cue.playing = false
  cue.trigger = 'voice'
  step(130)
  assert.equal(d.active, -1)
  assert(wrist().x > 0.05)
  cue.playing = true
  step(30)
  assert.equal(d.active, -1)
  actor.automatic = false
  cue.speaking = true
  cue.gesture = 3
  step(90)
  assert.equal(d.active, 3)
  assert(wrist().y > 1.4)
  cue.speaking = false
  step(80)
  assert.equal(d.active, -1)
  assert(wrist().x > 0.05)
  cue.speaking = true
  step(95)
  assert.equal(d.active, -1, 'There should be a rest between speech gestures')
  step(56)
  assert.equal(d.active, 3)
  actor.automatic = true
  cue.token = '1/2'
  cue.gesture = -2
  step(240)
  assert.equal(d.active, -1)
  cue.token = '1/3'
  cue.gesture = -1
  cue.pose = -1
  step(30)
  assert.equal(d.active, 9)
  assert.equal(d.activePose, 0)
  cue.token = '1/4'
  cue.gesture = 11
  step()
  assert.equal(d.active, 11)
}
console.log('OK · gatilho pela fala, pausa de respiração, pose sem gestos, prioridade e modo global')

{
  const { d, cue, actor, step } = setup()
  cue.trigger = 'repeat'
  actor.walk = 1
  step(80)
  assert.equal(d.active, -1)
  actor.walk = 0
  actor.dressing = 1
  step(90)
  assert.equal(d.active, -1)
  actor.dressing = 0
  actor.sit = 0.5
  step(120)
  assert.equal(d.active, -1)
  actor.sit = 1
  step(175)
  assert.equal(d.active, -1)
  step(30)
  assert.equal(d.active, 2)
  d.play(10)
  step(30)
  assert.equal(d.active, 10)
  cue.token = '1/2'
  cue.gesture = 4
  step(50)
  assert.equal(d.active, 10)
  step(60)
  assert.equal(d.active, 4)
  d.stop()
  step(240)
  assert.equal(d.active, -1)
  cue.token = '1/3'
  step()
  assert.equal(d.active, 4)
  d.run()
  step(10)
  assert.equal(d.sequence, 0)
  assert.equal(d.active, d.settings.slots[0])
  for (let n = 0; n < 1600 && d.sequence >= 0; n++) step()
  step()
  assert.equal(d.sequence, -1)
  assert.equal(d.active, 4)
}
console.log('OK · caminhada, roupa, assento, atalhos, interrupção e retomada da atuação automática')

// Rapid cuts must blend even when the hand is near the face or the arms are crossed.
for (const sit of [0, 1]) {
  const { d, cue, step, wrist } = setup(sit)
  let last = [wrist(-1), wrist(1)]
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < gestures.length; i++) {
      cue.token = pass + '/' + i
      cue.pose = (i + pass) % poses.length
      cue.gesture = i
      for (let j = 0; j < [70, 22, 11][pass]; j++) {
        step()
        assert.equal(d.active, i)
        const next = [wrist(-1), wrist(1)]
        next.forEach((point, k) => {
          const distance = point.distanceTo(last[k])
          assert(distance < 0.06, 'Unexpected wrist jump of ' + distance + ' m on gesture ' + i)
        })
        last = next
      }
    }
  }
}
console.log('OK · continuidade das mãos e do corpo entre todos os gestos e poses, em pé e sentado')
