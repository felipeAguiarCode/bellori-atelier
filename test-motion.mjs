import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { Group, MeshStandardMaterial, Vector3 } from 'three'
const result = await build({
  stdin: {
    contents: "export * from './src/movement'; export * from './src/hand'",
    resolveDir: process.cwd(),
  },
  format: 'esm',
  bundle: true,
  write: false,
})
const { movement, makeHand } = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64')
)

// Undo the virtual roll about heel or toe and compare the world-space
// ground contact between frames, even during a 180 degree change in yaw.
function contact(foot, root) {
  const correction = (foot.pitch > 0 ? 0.212 : -0.069) * (1 - Math.cos(foot.pitch))
  return new Vector3(
    foot.x - Math.sin(foot.yaw) * correction,
    0,
    foot.z - Math.cos(foot.yaw) * correction,
  )
    .applyQuaternion(root.quaternion)
    .add(root.position)
}

const still = new Vector3()
for (const hz of [30, 60, 144]) {
  const dt = 1 / hz
  for (const scenario of ['walk', 'brisk', 'reverse', 'corner', 'curve', 'pivot', 'stop']) {
    const root = new Group()
    let sounds = 0
    root.position.z = -1.6
    const nav = movement(
      root,
      () => {},
      () => sounds++,
    )
    const previous = [null, null]
    const count = [0, 0]
    let firstSpeed = 0,
      last = 0,
      peak = 0
    for (let i = 0; i < hz * 4.5; i++) {
      const t = i * dt
      const angle =
        scenario === 'reverse' && t >= 1
          ? Math.PI
          : scenario === 'corner' && t >= 1
            ? Math.PI / 2
            : scenario === 'curve'
              ? t * 2.1
              : 0
      const held = t < (scenario === 'stop' ? 0.13 : 2.2)
      const dir = new Vector3(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(
        scenario === 'pivot' || !held ? 0 : scenario === 'brisk' ? 1.88 : 1.29,
      )
      const before = root.position.clone()
      nav.update(dt, dir, scenario === 'pivot' ? Math.PI : undefined)
      const speed = root.position.distanceTo(before) * hz
      if (!i) firstSpeed = speed
      if (held) last = root.position.z
      peak = Math.max(peak, speed)
      const g = nav.pose.gait
      const [a, b] = g.feet
      assert(a.planted || b.planted)
      assert(Math.hypot(a.x - b.x, a.z - b.z) > 0.14, scenario + ' crossed shoes')
      assert(g.bob <= 0 && g.bob > -0.09)
      for (const [j, f] of g.feet.entries()) {
        const p = contact(f, root)
        assert(f.y >= -1e-6 && f.y < 0.21)
        assert(Math.hypot(f.x, f.z) < 0.55, scenario + ' overreach at ' + t)
        if (!f.planted) count[j]++
        if (f.planted && previous[j])
          assert(previous[j].distanceTo(p) < 0.00001, scenario + ' slipping foot')
        previous[j] = f.planted ? p : null
      }
    }
    if (scenario === 'walk' || scenario === 'brisk') {
      assert(firstSpeed < 0.2 && peak >= 1.28 && peak < 1.9)
      assert(sounds >= 4 && sounds <= 9)
      assert(root.position.z > last && root.position.z - last < 0.29)
    }
    if (scenario !== 'stop') assert(count.every((frames) => frames > 0.22 * hz))
    assert.equal(nav.pose.walk, 0)
    assert.equal(nav.pose.gait.active, false)
    const settled = root.position.clone()
    nav.update(dt, still)
    assert(root.position.equals(settled))
    nav.reset()
    root.position.set(0, 0, 1)
    root.rotation.y = 0
    nav.update(dt, still)
    assert(Math.abs(nav.pose.gait.feet[0].x + 0.118) < 1e-6)
  }
}
console.log(
  'OK · arranque, passada, apoio dos sapatos, curvas, meia-volta, freio e repouso a 30, 60 e 144 Hz',
)

// The geometry and the grip do not need a GPU. Stub only the pore texture.
globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {},
      beginPath() {},
      arc() {},
      fill() {},
    }),
  }),
}
const rig = [-1, 1].map((s) => {
  const root = new Group()
  const flex = makeHand(root, new MeshStandardMaterial(), new MeshStandardMaterial(), s)
  const geo = root.children[0].geometry
  return { flex, geo }
})
for (const point of [0, 0.36, 1]) {
  let last
  for (let frame = 0; frame <= 60; frame++) {
    const [a, b] = rig.map(({ flex }) => flex(frame / 60, point).clone())
    assert(Math.abs(a.x + b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < 0.00001)
    assert(a.length() > 0.05 && a.length() < 0.21)
    if (last) assert(a.distanceTo(last) < 0.008)
    last = a
    if (frame % 10 === 0)
      for (const { geo } of rig) {
        const { position, normal } = geo.attributes
        assert(position.array.every(Number.isFinite))
        assert(normal.array.every(Number.isFinite))
        assert.equal(position.count, normal.count)
      }
  }
}
console.log('OK · pinça simétrica, flexão contínua e indicação nas duas mãos')
