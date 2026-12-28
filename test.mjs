import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { Group, Vector3, PerspectiveCamera } from 'three'

const out = process.env.OUT || 'dist'
const mainFile = resolve(out, 'bellori.html')
const html = readFileSync(mainFile, 'utf8')
assert(!html.includes('/*BUNDLE*/') && !html.includes('/*STYLES*/'))
assert(!/<script[^>]+src=|<link[^>]+href=/i.test(html))
assert(html.includes('data:image/jpeg;base64,'))
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/movement.ts'; export * from './src/camera.ts'; export * from './src/performance.ts'; export * from './src/puppet.ts';export * from './src/bindings.ts';export * from './src/memories.ts'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'esm',
  write: false,
})
const lib = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64')
)
const subject = new Group()
const events = []
const nav = lib.movement(
  subject,
  (event) => events.push(event),
  () => {},
)
const dt = 1 / 60
const mouth = lib.createMouth()
const vocal = { rms: 0.071, low: 0.1, mid: 0.85, high: 0.05 }
const pause = { rms: 0, low: 0, mid: 0, high: 0 }
for (let i = 0; i < 6; i++) mouth.update(vocal, dt, 55)
assert(mouth.state.open > 0.62)
for (let i = 0; i < 15; i++) mouth.update({ ...vocal, low: 0.92, mid: 0.04 }, dt, 55)
assert(mouth.state.round > 0.6)
for (let i = 0; i < 15; i++) mouth.update({ ...vocal, mid: 0.04, high: 0.86 }, dt, 55)
assert(mouth.state.wide > 0.6 && mouth.state.open < 0.5)
for (let i = 0; i < 42; i++) mouth.update(pause, dt, 55)
assert.equal(mouth.state.open, 0)
const bands = lib.measureVoice(
  Float32Array.from([0.1, -0.1]),
  Float32Array.from([-80, -12, -65, -75, -76, -75, -87, -81]),
  360,
)
assert(Math.abs(bands.rms - 0.1) < 1e-6)
assert(bands.low > bands.high)
const memory = new Map()
globalThis.localStorage = {
  getItem: (key) => memory.get(key),
  setItem: (key, val) => memory.set(key, val),
}
const keysUI = lib.createBindings()
assert.equal(lib.TALK, lib.gestures.length)
const bound = [
  'KeyU',
  'KeyI',
  'KeyK',
  'KeyL',
  'KeyN',
  'Digit8',
  'Digit9',
  'Digit0',
  'ArrowUp',
  'ArrowRight',
  'ArrowLeft',
  'ArrowDown',
  'Minus',
  'Equal',
]
bound.forEach((code, i) => assert.equal(keysUI.id(code), i))
assert.equal(keysUI.talkCode, 'Space')
assert.equal(new Set(lib.gestures.map((_, i) => keysUI.display(i))).size, lib.gestures.length)
assert.equal(keysUI.id('Shift+ArrowRight'), 20)
assert.equal(keysUI.id('Shift+Digit8'), -1)
assert.equal(keysUI.assign(lib.TALK, 'Shift+ArrowRight'), 'reserved')
const legacy = [...bound, 'Numpad0']
;[legacy[0], legacy[2]] = [legacy[2], legacy[0]]
localStorage.setItem('bellori-bindings-v1', JSON.stringify(legacy))
const migrated = lib.createBindings()
assert.equal(migrated.id('KeyK'), 0)
assert.equal(migrated.talkCode, 'Numpad0')
assert.equal(migrated.id('Shift+ArrowLeft'), 21)
memory.clear()
assert.equal(keysUI.assign(2, 'KeyW'), 'reserved')
assert.equal(keysUI.assign(2, 'Digit1'), 'reserved')
assert.equal(keysUI.assign(2, 'KeyJ'), 'reserved')
assert.equal(keysUI.assign(2, 'Space'), 'voice')
assert.equal(keysUI.assign(0, 'KeyI'), 'swapped')
assert.equal(keysUI.id('KeyU'), 1)
assert.equal(keysUI.id('KeyI'), 0)
assert.equal(keysUI.assign(lib.TALK, 'Numpad0'), 'saved')
assert.equal(lib.createBindings().talkCode, 'Numpad0')
assert.equal(lib.createBindings().id('KeyU'), 1)
keysUI.reset()
assert.equal(lib.createBindings().talkCode, 'Space')
console.log('OK · atalhos dos 30 gestos, tecla de fala, conflitos e preferências salvas')

const d = lib.createDirector()
const seatedCue = lib.createDirector()
seatedCue.settings.onSit = 13
seatedCue.update(dt, 1, 0, 0, 0, 0, false)
assert.equal(seatedCue.active, 13)
const speechCue = lib.createDirector()
speechCue.settings.onVoice = 3
for (let n = 0; n < 40; n++) speechCue.update(dt, 0, 0, 0, 1, 0, true)
assert.equal(speechCue.active, 3)
assert.equal(d.assign(0, 2), true)
assert.equal(d.assign(1, -1), false)
assert.equal(lib.createDirector().settings.slots[0], 2)
let seated = 0
const wr = (side = -1) => {
  const hand = new Vector3(0.255 * side, 0.87, 0.04)
  const dir = new Vector3(0, -1, 0.08)
  const result = d.hands(side, hand, dir)
  assert([...hand.toArray(), ...dir.toArray(), ...Object.values(result)].every(Number.isFinite))
  return hand
}
function act(t = 1, moving = 0, occupied = 0, voice = 0) {
  for (let n = 0; n < t; n++) d.update(dt, seated, moving, occupied, voice, 0, true)
}
act(30)
const rest = wr()
d.pose(2)
act(1)
assert(wr().distanceTo(rest) < 0.025)
act(90)
assert(wr().x > 0.02)
d.play(3)
act(64)
const interim = wr()
d.play(1)
act()
assert(wr().distanceTo(interim) < 0.05)
for (seated of [0, 1]) {
  for (const id of lib.poses.keys()) {
    d.pose(id)
    act(110)
    for (const gesture of lib.gestures.keys()) {
      d.play(gesture)
      for (let k = 0; k < 8; k++) {
        act(15)
        wr(1)
        wr(-1)
      }
    }
  }
  d.pose(4)
  act(120)
  assert(Math.abs(d.body.cross - seated) < 0.01)
}
d.stop()
act(150)
d.run()
assert.equal(d.sequence, 0)
assert.equal(d.active, 2)
act(180, 0, 1)
assert.equal(d.sequence, 0)
act(1300)
assert.equal(d.sequence, -1)
assert.equal(d.active, -1)
act(60, 0, 0, 0.75)
assert(d.active >= 0)
d.stop()
act(100)
assert.equal(d.active, -1)
console.log('OK · voz, repouso, 18 poses, 30 gestos em pé e sentados, transições, sequência e atalhos')

const advance = (n, dir = new Vector3()) => {
  for (let i = 0; i < n; i++) nav.update(dt, dir)
}
advance(50, new Vector3(0, 0, -1.2))
assert(subject.position.z < -0.16 && subject.position.z > -0.84)
assert(Math.abs(subject.rotation.y - Math.PI) < 0.06)
const beforeBrake = subject.position.z
advance(22)
assert(subject.position.z < beforeBrake && beforeBrake - subject.position.z < 0.15)
assert.equal(nav.walk(new Vector3(-3, 0, 0.75)), false)
assert.equal(nav.walk(new Vector3(-4.21, 0, 1.1)), true)
advance(500)
assert(subject.position.distanceTo(new Vector3(-4.21, 0, 1.1)) < 0.01)
for (let i = 0; i < 2; i++) {
  nav.sit(i)
  advance(760)
  assert(nav.sitting)
  assert.equal(nav.seat, i)
  assert.equal(nav.pose.sit, 1)
  assert(subject.position.distanceTo(lib.chairs[i].position) < 0.001)
  nav.stand()
  advance(150)
  assert.equal(nav.seat, -1)
  assert.equal(nav.pose.sit, 0)
}
assert.deepEqual(events, ['seating', 'up', 'seating', 'up'])
nav.sit(0)
nav.cancel()
assert.equal(nav.seat, -1)
subject.position.set(0.91, 0, 0.55)
subject.rotation.y = -0.085
globalThis.innerWidth = 1440
globalThis.innerHeight = 860
const cam = new PerspectiveCamera(48, 1440 / 860, 0.035, 46)
const rig = lib.createRig(cam, subject)
function roll(seconds, keys = new Set()) {
  for (let i = 0; i < seconds * 60; i++) rig.update(dt, 0, keys, { hidden: true })
  assert(cam.position.toArray().every(Number.isFinite))
  assert(cam.quaternion.toArray().every(Number.isFinite))
  assert(Number.isFinite(cam.fov) && cam.fov > 0 && cam.fov < 180)
}
assert(!rig.play())
for (let i = 0; i < lib.shots.length; i++) {
  rig.preset(i)
  roll(1)
}
rig.preset(0)
roll(2)
const a = cam.position.clone()
rig.save('a')
rig.preset(2)
roll(2)
rig.save('b')
const b = cam.position.clone()
assert(a.distanceTo(b) > 0.1)
assert(rig.play())
roll(dt)
assert(a.distanceTo(cam.position) < 1e-5)
roll(7)
assert(!rig.playing)
assert(b.distanceTo(cam.position) < 1e-4)
rig.preset(5)
roll(0.5, new Set(['KeyW', 'KeyQ']))
assert(cam.position.distanceTo(b) > 0.1)
rig.preset(6)
const tripod = cam.position.clone()
subject.position.x -= 2
roll(1)
assert(cam.position.distanceTo(tripod) < 1e-5)
console.log('OK · arquivo offline, colisões, trajeto, duas poltronas, câmeras, A/B e tripé')

{
  const actor = new Group()
  const lensCam = new PerspectiveCamera(46, 16 / 9, 0.035, 46)
  const optics = { focus: 0, blur: 20 }
  const camera = lib.createRig(lensCam, actor, optics)
  const panel = { hidden: false, offsetWidth: 320, offsetHeight: 640 }
  const tick = (t, recording = true) => camera.update(t, 0, new Set(), panel, recording)
  const near = (actual, expected) =>
    assert(Math.abs(actual - expected) < 1e-7, `${actual} ≠ ${expected}`)
  function sameAs(expected) {
    const now = camera.snapshot()
    for (const key of ['mm', 'focus', 'blur']) near(now[key], expected[key])
    for (const key of ['position', 'rotation']) now[key].forEach((n, i) => near(n, expected[key][i]))
    assert.equal(now.auto, expected.auto)
  }
  tick(dt, false)
  const original = JSON.parse(JSON.stringify(camera.snapshot()))
  assert.equal(lensCam.view.offsetX, 160)
  const front = { position: [0, 1.5, 2], rotation: [0, 0, 0, 1], mm: 32, focus: 2, blur: 20, auto: true }
  const back = {
    position: [0, 1.5, -2],
    rotation: [0, 1, 0, 0],
    mm: 68,
    focus: 4,
    blur: 40,
    auto: false,
  }
  camera.recall(front, 0, 0)
  sameAs(front)
  assert.equal(camera.mode, 6)
  assert.equal(camera.memory, 0)
  assert.equal(camera.switching, false)
  tick(dt)
  assert.equal(lensCam.view.offsetX, 0)
  sameAs(front)
  camera.recall(back, 1, 1)
  assert(!camera.playing && camera.switching)
  assert.equal(camera.memory, 1)
  near(camera.progress, 0)
  tick(0.5)
  near(camera.progress, 0.5)
  near(lensCam.position.x, 2)
  near(lensCam.getWorldDirection(new Vector3()).x, -1)
  near(camera.snapshot().mm, 50)
  near(optics.focus, 3)
  near(optics.blur, 30)
  const midpoint = camera.snapshot()
  camera.recall(original, 0.6, 2)
  sameAs(midpoint)
  for (let i = 0; i < 36; i++) tick(dt)
  sameAs(original)
  assert(!camera.switching)
  near(camera.progress, 1)
  camera.recall(front, 2, 0)
  tick(0.35)
  camera.recall(back, 0, 1)
  sameAs(back)
  actor.position.x = 1.3
  tick(0.5)
  sameAs(back)
  camera.recall(front, 1, 0)
  tick(0.35)
  const stop = camera.snapshot()
  camera.releaseMemory()
  assert.equal(camera.memory, -1)
  assert(!camera.switching)
  sameAs(stop)
  camera.recall(back, 2, 1)
  tick(0.1)
  camera.drag(8, 0)
  assert(!camera.switching && camera.memory === -1)
  camera.recall(front, 0, 0)
  camera.zoom(40)
  assert.equal(camera.memory, -1)
  camera.recall(front, 0, 0)
  camera.preset(3)
  assert.equal(camera.memory, -1)
  console.log('OK · corte instantâneo, foco e lente, arco, duração, interrupção, edição e gravação')
}

{
  const b = lib.createBindings()
  const memories = lib.createMemories(b)
  assert.equal(memories.free, 0)
  assert.equal(memories.count, 0)
  for (let i = 0; i < 9; i++) {
    assert.equal(memories.lookup('Digit' + (i + 1), false, true), i)
    assert.equal(memories.lookup('Numpad' + (i + 1)), i)
    assert(memories.store(i, 'Enquadramento ' + i, rig.snapshot(), ''))
  }
  assert.equal(memories.free, -1)
  assert.equal(memories.count, 9)
  assert.equal(memories.assign(0, 'Space'), 'reserved')
  assert.equal(memories.assign(0, 'KeyU'), 'reserved')
  assert.equal(memories.assign(0, 'Shift+KeyC'), 'reserved')
  assert.equal(memories.assign(0, 'Shift+KeyM'), 'reserved')
  assert.equal(memories.assign(0, 'Shift+KeyV'), 'saved')
  assert.equal(memories.assign(0, 'Numpad4'), 'swapped')
  assert.equal(memories.lookup('KeyV', true), 3)
  assert.equal(memories.lookup('Numpad4'), 0)
  assert.equal(memories.lookup('Digit1', false, true), 0)
  assert.equal(memories.lookup('Digit1', true, false), -1)
  memories.data.smooth = true
  memories.data.seconds = 2.8
  assert(memories.rename(4, ' Perfil '))
  const reopened = lib.createMemories(b)
  assert.deepEqual(reopened.data, memories.data)
  assert.equal(reopened.data.slots[4].name, 'Perfil')
  assert(reopened.erase(0))
  assert.equal(lib.createMemories(b).free, 0)
  const bad = { ...rig.snapshot(), rotation: [0, 0, 0, 0] }
  assert(!reopened.store(0, 'Inválido', bad, ''))
  assert.equal(reopened.free, 0)
  console.log('OK · nove câmeras, atalhos alternativos, persistência, edição e remoção')
}

if (process.env.CHROMIUM) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 704, height: 430 }, acceptDownloads: true })
    const failures = [],
      network = []
    page.on('pageerror', (e) => failures.push(e.message))
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) network.push(r.url())
    })
    const ready = 'document.querySelector("#veil").hidden'
    const action = (name) =>
      page.evaluate((n) => document.querySelector('[data-action="' + n + '"]').click(), name)
    // Advance on demand, including under slow headless WebGL.
    const step = () => page.evaluate(() => window.runBelloriFrame())
    await page.addInitScript(() => {
      let stamp = 0
      const callbacks = new Map()
      let id = 0
      window.requestAnimationFrame = (fn) => {
        callbacks.set(++id, fn)
        return id
      }
      window.cancelAnimationFrame = (n) => callbacks.delete(n)
      window.runBelloriFrame = () => {
        const list = Array.from(callbacks.values())
        callbacks.clear()
        stamp += 180
        for (const fn of list) fn(stamp)
      }
      // Do not touch the device in tests. Simulate an explicit permission denial.
      if (navigator.mediaDevices)
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
          configurable: true,
          value: async () => {
            throw new DOMException('Denied', 'NotAllowedError')
          },
        })
    })
    await page.goto(pathToFileURL(mainFile).href, { timeout: 100000 })
    await step()
    await page.waitForFunction(ready, null, { polling: 160, timeout: 100000 })
    await action('wardrobe')
    await action('wear-jacket-2')
    await action('wear-knot-2')
    await action('wear-tie-1')
    await action('saveLook')
    assert.equal(await page.locator('.sw.active').count(), 4)
    await action('close')
    await page.keyboard.press('x')
    assert.equal(await page.locator('[data-action^="pose-"]').count(), lib.poses.length)
    assert.equal(await page.locator('[data-action^="gesture-"]').count(), lib.gestures.length)
    const activeGesture = async () =>
      page.evaluate(() => document.querySelector('[data-action^="gesture-"].active')?.dataset.action)
    await action('repertoire-1')
    await action('pose-16')
    await page.keyboard.press('Shift+ArrowRight')
    await step()
    assert.equal(await activeGesture(), 'gesture-20')
    await action('repertoire-0')
    await page.keyboard.press('u')
    await step()
    assert.equal(await activeGesture(), 'gesture-0')
    await action('bind-0')
    await page.keyboard.press('i')
    assert.equal(await page.locator('[data-action="bind-1"]').textContent(), 'U')
    await page.keyboard.press('u')
    await step()
    assert.equal(await activeGesture(), 'gesture-1')
    await action('bind-0')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('[data-action="bind-0"]').textContent(), 'I')
    await action('defaults')
    await action('pose-2')
    assert(await page.locator('[data-action="pose-2"]').evaluate((b) => b.classList.contains('active')))
    await page.evaluate(() => {
      const select = document.querySelector('select[data-slot="0"]')
      select.value = '6'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await page.keyboard.press('Shift+1')
    await step()
    assert.equal(await activeGesture(), 'gesture-6')
    await action('close')
    await page.keyboard.press('h')
    await page.keyboard.press('k')
    await page.keyboard.press('Space')
    await page.waitForFunction(() => document.querySelector('#mic')?.dataset.state === 'blocked', null, {
      polling: 75,
    })
    assert(await page.locator('#panel').isHidden())
    await page.keyboard.press('h')
    await page.keyboard.press('x')
    await step()
    assert.equal(await activeGesture(), 'gesture-2')
    await page.keyboard.press('j')
    assert(await page.locator('[data-action="include"]').isDisabled())
    await action('bind-' + lib.TALK)
    await page.keyboard.press('Numpad0')
    assert.equal(await page.locator('#mic kbd').textContent(), 'N0')
    await page.keyboard.press('Numpad0')
    await page.waitForSelector('#content p[role="alert"]', { state: 'attached', timeout: 30000 })
    assert(await page.locator('[data-action="include"]').isDisabled())
    await action('preview')
    assert(await page.locator('#mic').evaluate((b) => b.classList.contains('rehearsal')))
    await action('preview')
    assert(!(await page.locator('#mic').evaluate((b) => b.classList.contains('rehearsal'))))
    await action('close')
    await page.keyboard.press('m')
    assert.equal(await page.locator('[data-action^="scene-"]').count(), 2)
    await action('bank')
    assert.equal(await page.locator('[data-cam]').count(), 9)
    await action('store-0')
    assert(await page.locator('[data-action=take-0] img').count())
    await action('editcam-0')
    await page.evaluate(() => {
      const input = document.querySelector('[data-rename]')
      input.focus()
      input.value = 'Perfil lateral'
    })
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('[data-action=take-0] strong').textContent(), 'Perfil lateral')
    await action('camkey-0')
    await page.keyboard.press('Shift+v')
    assert.equal(await page.locator('[data-action=camkey-0]').textContent(), '⇧ V')
    await page.keyboard.press('Shift+v')
    assert.equal(await page.locator('#shotName').textContent(), 'Perfil lateral')
    await action('smooth')
    await page.keyboard.press('Shift+c')
    assert(await page.locator('[data-action=cut]').evaluate((b) => b.classList.contains('active')))
    await action('editcam-0')
    await action('delete-0')
    await action('erase-0')
    assert.equal(await page.locator('[data-action=take-0]').count(), 0)
    await action('controls')
    await action('shot-2')
    await action('saveA')
    await action('shot-0')
    await step()
    await action('saveB')
    await action('play')
    assert(await page.locator('#panel').isHidden())
    await page.keyboard.press('h')
    assert(await page.evaluate(() => document.body.classList.contains('clean')))
    await page.keyboard.press('h')
    const download = page.waitForEvent('download', { timeout: 45000 })
    await page.keyboard.press('p')
    const png = await download
    assert(png.suggestedFilename().endsWith('.png'))
    assert(readFileSync(await png.path()).length > 16000)
    assert.deepEqual(failures, [])
    assert.deepEqual(network, [])
    console.log(
      'OK · Chromium, figurino, atalhos, bloqueio do microfone, ensaio, direção de câmera, interface, exportação PNG e zero requisições externas',
    )
  } finally {
    await browser.close()
  }
}
