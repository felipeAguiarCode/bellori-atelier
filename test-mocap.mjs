import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { Bone, Quaternion, Vector3, MathUtils } from 'three'
const result = await build({
  stdin: { contents: "export * from './src/mocap'; export * from './src/skeleton'", resolveDir: process.cwd() },
  format: 'esm',
  bundle: true,
  write: false,
})
const lib = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64')
)
const stored = JSON.parse(readFileSync('assets/mocap.json', 'utf8'))
const performer = lib.createPerformer(stored)
assert.equal(performer.takes.length, stored.length)
const dt = 1 / 60
assert.equal(performer.update(dt, true), undefined)
for (let id = 0; id < stored.length; id++) {
  performer.play(id)
  let last,
    slip = 0,
    planted = 0
  // Past the end of each take, to include the seam of the loop.
  const count = Math.ceil((stored[id].frames / 30 + 2) / dt)
  for (let i = 0; i < count; i++) {
    const p = performer.update(dt, true)
    if (!p || p.weight < 1) continue
    for (const q of [p.pelvis, p.chest, p.head]) assert(Math.abs(q.length() - 1) < 1e-5)
    assert(p.hip.y > 0.55 && p.hip.y < 0.945, stored[id].name + ' hip ' + p.hip.y)
    assert(Math.hypot(p.hip.x, p.hip.z) < 0.6)
    p.sides.forEach((s, k) => {
      assert(s.ankle.y > 0.09, stored[id].name + ' foot in the floor')
      assert(s.hand.distanceTo(new Vector3((k ? 1 : -1) * 0.211, 1.431, 0)) < 0.7)
      if (!last) return
      // Four m/s is a fast wrist. Anything above is a broken frame.
      assert(s.hand.distanceTo(last[k].hand) < 6 * dt, stored[id].name + ' hand jumped')
      assert(s.handTurn.angleTo(last[k].turn) < 0.45, stored[id].name + ' wrist flipped')
      if (s.ankle.y < 0.0965 && last[k].ankle.y < 0.0965) {
        planted++
        if (s.ankle.distanceTo(last[k].ankle) > 0.0035) slip++
      }
    })
    last = p.sides.map((s) => ({ hand: s.hand.clone(), turn: s.handTurn.clone(), ankle: s.ankle.clone() }))
  }
  assert(planted > count * 0.4 && slip / planted < 0.05, stored[id].name + ' slipping: ' + slip + '/' + planted)
}
// Walking or sitting interrupts a take and hands the body back gradually.
let steps = 0,
  before = 1
for (let p; (p = performer.update(dt, false)); steps++) {
  assert(p.weight <= before && before - p.weight < 0.08)
  before = p.weight
}
assert(steps > 15 && steps < 60)

assert.throws(() => lib.bake('HIERARCHY\nROOT Box\n{\nOFFSET 0 0 0\nCHANNELS 3 Xrotation Yrotation Zrotation\nEnd Site\n{\nOFFSET 0 1 0\n}\n}\nMOTION\nFrames: 1\nFrame Time: 0.03\n0 0 0\n', 'x'), /BVH/)
const copy = lib.pack(performer.takes[0])
assert.equal(copy.data, stored[0].data)
console.log('OK · captura de movimento, apoio dos pés, continuidade, repetição, interrupção e arquivo inválido')

// Joints: weights always add up and the wrist approaches its limit smoothly.
for (let y = 0.7; y < 1.6; y += 0.02)
  for (let x = -0.25; x <= 0.25; x += 0.025) {
    const parts = lib.torsoWeights(x, y)
    assert(parts.length <= 4 && parts.every(([, w]) => w >= 0))
    assert(parts.reduce((s, [, w]) => s + w, 0) > 0.5)
  }
let previous = 0
for (let a = 0; a < 3; a += 0.02) {
  const forearm = new Vector3(0, -1, 0),
    pointing = new Vector3(Math.sin(a), -Math.cos(a), 0)
  lib.limitWrist(new Quaternion(), pointing, forearm)
  const angle = pointing.angleTo(forearm)
  assert(angle >= previous - 1e-6 && angle - previous < 0.021 && angle <= lib.JOINTS.wrist + 1e-6)
  previous = angle
}
for (const s of [-1, 1]) {
  const low = lib.girdle(new Vector3(s * 0.26, 0.87, 0.04), s),
    high = lib.girdle(new Vector3(s * 0.3, 1.7, 0.3), s)
  assert(Math.abs(low.lift) < 0.01 && Math.abs(low.swing) < 0.02 && high.lift > 0.1)
}
console.log('OK · coluna, clavículas e limite natural dos punhos')
