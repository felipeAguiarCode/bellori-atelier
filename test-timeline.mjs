import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { Group, PerspectiveCamera } from 'three'

const bundle = await build({
  stdin: {
    contents: ['bindings', 'memories', 'camera', 'sequence']
      .map((name) => `export * from './src/${name}.ts'`)
      .join('\n'),
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'esm',
  write: false,
})
const { createBindings, createMemories, createRig, createSequence, getTotal, MAX_STEPS } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64')
)

const storage = new Map()
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
}
globalThis.innerWidth = 1280
globalThis.innerHeight = 720

const near = (actual, expected) =>
  assert(Math.abs(actual - expected) < 1e-7, `Esperava ${expected}, recebi ${actual}`)
const load = () => createMemories(createBindings())

// Drive both clocks exactly as the game does. The projection update must not
// advance an automated transition a second time, even when the UI is open.
function fixture() {
  storage.clear()
  const book = load()
  const camera = new PerspectiveCamera(48, 16 / 9, 0.035, 46)
  const rig = createRig(camera, new Group())
  const timeline = createSequence(book, rig)
  const keys = new Set()
  const panel = { hidden: false, offsetWidth: 320, offsetHeight: 600 }
  function tick(dt, live = false, level = 0) {
    timeline.tick(dt, live, level)
    rig.update(dt, 0, keys, panel, true)
    assert.equal(camera.view.offsetX, 0)
  }
  for (const [i, x] of [0, 2, -2].entries()) {
    const frame = {
      position: [x, 1.5, 3],
      rotation: [0, 0, 0, 1],
      mm: [30, 70, 45][i],
      focus: 3,
      blur: 20,
      auto: false,
    }
    assert(book.store(i, 'Plano ' + (i + 1), frame, ''))
  }
  const { edit } = timeline
  edit('seqAdd', 0)
  edit('seqAdd', 1)
  edit('seqHold', 0, 1)
  edit('seqHold', 1, 1.5)
  edit('seqSmooth', 0)
  edit('seqDuration', 0, 0.8)
  return { timeline, book, rig, camera, tick, edit }
}

{
  const { timeline, rig, camera, tick, edit } = fixture()
  edit('seqAdd', 2)
  edit('seqHold', 2, 0.7)
  edit('seqSmooth', 2)
  near(getTotal(timeline.plan), 4)
  timeline.toggle()
  assert.equal(rig.memory, 0)
  tick(0.99)
  near(timeline.remaining, 0.01)
  assert(!rig.switching)
  tick(0.41)
  assert.equal(timeline.phase, 'move')
  near(camera.position.x, 1)
  near(rig.snapshot().mm, 50)
  near(rig.progress, 0.5)
  tick(0.4)
  assert.equal(timeline.phase, 'hold')
  near(timeline.remaining, 1.5)
  near(camera.position.x, 2)
  tick(1.5)
  assert.equal(timeline.index, 2)
  assert(!rig.switching)
  near(camera.position.x, -2)
  tick(2)
  assert.equal(timeline.state, 'ended')
  assert(!timeline.active)
  near(timeline.elapsed, 4)
  near(camera.position.x, -2)
  timeline.toggle()
  assert.equal(timeline.cycle, 1)
  near(timeline.elapsed, 0)
  near(camera.position.x, 0)
}
console.log('OK · durações independentes, corte, passagem suave, fim e reinício')

{
  const { timeline, camera, tick, edit } = fixture()
  edit('seqLoop')
  edit('seqSmooth', 1)
  edit('seqDuration', 1, 0.4)
  near(getTotal(timeline.plan), 3.7)
  timeline.toggle()
  tick(3.5)
  near(camera.position.x, 1)
  near(timeline.remaining, 0.2)
  tick(0.23)
  near(timeline.elapsed, 0.03)
  near(camera.position.x, 0)
  const jitter = [13, 27, 9, 31, 22, 19, 8]
  let ms = 3700 * 200
  for (let n = 0; ms > 0; n++) {
    const interval = Math.min(ms, jitter[n % jitter.length])
    tick(interval / 1000)
    ms -= interval
  }
  assert.equal(timeline.cycle, 202)
  near(timeline.elapsed, 0.03)
  near(timeline.remaining, 0.97)
}
console.log('OK · transição de retorno e 200 voltas com tempos de quadro variáveis')

{
  const { timeline, rig, camera, tick, edit } = fixture()
  edit('seqVoice')
  timeline.toggle()
  tick(0.2, false, 1)
  tick(0.3, true, 0)
  assert.equal(timeline.state, 'waiting')
  near(timeline.elapsed, 0)
  tick(0.6, true, 0.65)
  tick(0.2, true, 0)
  assert.equal(timeline.state, 'running')
  near(timeline.elapsed, 0.8)
  tick(0.6, true, 0.7)
  near(camera.position.x, 1)
  tick(0.1, false, 0.7)
  tick(0.5, true, 0)
  assert.equal(timeline.state, 'waiting')
  near(timeline.elapsed, 1.4)
  near(rig.progress, 0.5)
  near(camera.position.x, 1)
  tick(0.4, true, 0.5)
  near(camera.position.x, 2)
  tick(1.2, true, 0)
  assert.equal(timeline.state, 'waiting')
  const left = timeline.remaining
  assert(left > 0 && left < 1.5)
  tick(0.3, true, 0)
  near(timeline.remaining, left)
  tick(left + 0.05, true, 0.6)
  assert.equal(timeline.cycle, 2)
  near(timeline.elapsed, 0.05)
  near(camera.position.x, 0)
}
console.log('OK · fala, respiração, soltura da tecla no meio da transição, retomada e silêncio')

{
  const { timeline, camera, rig, book, tick, edit } = fixture()
  timeline.toggle()
  tick(1.4)
  timeline.toggle()
  tick(1)
  assert.equal(timeline.state, 'paused')
  near(camera.position.x, 1)
  timeline.toggle()
  tick(0.2)
  const x = camera.position.x
  assert(x > 1 && x < 2)
  timeline.stop()
  tick(0.4)
  near(camera.position.x, x)
  assert(!rig.switching)
  assert.equal(timeline.state, 'idle')
  timeline.toggle()
  tick(1.25)
  rig.recall(book.data.slots[2].frame, 0.5, 2)
  tick(0.25)
  assert.equal(timeline.state, 'idle')
  near(rig.progress, 0.5)
  tick(0.25)
  near(camera.position.x, -2)
  timeline.toggle()
  rig.drag(3, 0)
  tick(0.1)
  assert(!timeline.active)
  timeline.toggle()
  edit('seqCut', 0)
  assert(!timeline.active)
  near(getTotal(timeline.plan), 2.5)
}
console.log('OK · pausa, retomada, parada, edição e controle manual durante a sequência')

{
  const { timeline, book, edit } = fixture()
  const order = () => timeline.plan.steps.map((s) => s.camera)
  edit('seqVoice')
  edit('seqAdd', 0)
  edit('seqUp', 1)
  assert.deepEqual(order(), [1, 0, 0])
  near(timeline.plan.steps[1].duration, 0.8)
  edit('seqDown', 0)
  edit('seqRemove', 1)
  assert.deepEqual(order(), [0, 0])
  edit('seqAdd', 2)
  assert.deepEqual(load().data.sequence, timeline.plan)
  book.erase(0)
  assert.deepEqual(order(), [2])
  assert.deepEqual(load().data.sequence, timeline.plan)
  edit('seqRemove', 0)
  timeline.toggle()
  assert(!timeline.active)
  const key = 'bellori-cameras-v1'
  const saved = JSON.parse(storage.get(key))
  delete saved.sequence
  storage.set(key, JSON.stringify(saved))
  assert.equal(load().count, 2)
  assert.deepEqual(load().data.sequence, { mode: 'once', steps: [] })
  saved.sequence = {
    mode: 'bad',
    steps: [
      null,
      {},
      { camera: 0 },
      { camera: '1' },
      { camera: -1 },
      { camera: 42 },
      { camera: 2, hold: -20, duration: 999, smooth: 'no', pose: 899, gesture: 666, trigger: 'wrong' },
      { camera: 1, hold: '20', duration: null, smooth: true },
    ],
  }
  storage.set(key, JSON.stringify(saved))
  assert.deepEqual(load().data.sequence, {
    mode: 'once',
    steps: [
      { camera: 2, hold: 0.5, duration: 8, smooth: false, pose: -1, gesture: -1, trigger: 'voice' },
      { camera: 1, hold: 5, duration: 1.2, smooth: true, pose: -1, gesture: -1, trigger: 'voice' },
    ],
  })
  saved.sequence.steps = Array(MAX_STEPS + 5).fill({ camera: 1 })
  storage.set(key, JSON.stringify(saved))
  assert.equal(load().data.sequence.steps.length, MAX_STEPS)
  storage.set(key, '{bad')
  assert.equal(load().data.sequence.steps.length, 0)
}
console.log('OK · edição, persistência, exclusão de câmeras, migração e dados inválidos')

{
  const { timeline, tick, edit } = fixture()
  assert.equal(timeline.cue, null)
  const assign = timeline.assignActing
  assign(0, 'pose', '6')
  assign(0, 'gesture', '0')
  assign(1, 'pose', '4')
  assign(1, 'gesture', '-2')
  assign(1, 'trigger', 'once')
  edit('seqAdd', 0)
  assign(2, 'pose', '5')
  assign(2, 'gesture', '9')
  assign(2, 'trigger', 'repeat')
  assert.deepEqual(load().data.sequence, timeline.plan)
  // The same saved camera can have two different performances.
  const acting = () => timeline.plan.steps.map((s) => [s.camera, s.pose, s.gesture, s.trigger])
  assert.deepEqual(acting(), [
    [0, 6, 0, 'voice'],
    [1, 4, -2, 'once'],
    [0, 5, 9, 'repeat'],
  ])
  edit('seqUp', 2)
  assert.deepEqual(acting()[1], [0, 5, 9, 'repeat'])
  edit('seqDown', 1)
  timeline.toggle()
  const first = timeline.cue
  assert(first.playing && !first.speaking)
  tick(0.1, true, 0.4)
  assert(timeline.cue.speaking)
  tick(0.6, true, 0)
  assert(timeline.cue.speaking)
  tick(0.4, true, 0)
  assert(!timeline.cue.speaking)
  assert.equal(timeline.cue.token, first.token)
  tick(0.7)
  assert.notEqual(timeline.cue.token, first.token)
  assert.equal(timeline.cue.gesture, -2)
  tick(1.5)
  assert.equal(timeline.cue.pose, 5)
  timeline.stop()
  assert.equal(timeline.cue, null)
  timeline.toggle()
  assert.notEqual(timeline.cue.token, first.token)
  timeline.stop()
}
console.log('OK · atuação individual por etapa, repetição da mesma câmera, fala e reordenação')

{
  const { timeline } = fixture()
  timeline.assignActing(0, 'pose', '17')
  timeline.assignActing(0, 'gesture', '29')
  timeline.assignActing(0, 'trigger', 'repeat')
  const saved = load().data.sequence.steps[0]
  assert.equal(saved.pose, 17)
  assert.equal(saved.gesture, 29)
  assert.equal(saved.trigger, 'repeat')
}
console.log('OK · novos gestos e posturas persistem em planos de câmera')
