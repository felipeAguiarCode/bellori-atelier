import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || chromium.executablePath(),
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
})
const page = await browser.newPage({
  viewport: { width: 512, height: 288 },
  deviceScaleFactor: 0.625,
  acceptDownloads: true,
})
const failures = []
page.on('pageerror', (e) => failures.push(e.message))
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) failures.push(r.url())
})

await page.addInitScript(() => {
  // Advance the actual game in known time steps, including on software WebGL.
  const pending = new Map()
  let id = 0,
    stamp = 0
  window.requestAnimationFrame = (callback) => {
    pending.set(++id, callback)
    return id
  }
  window.cancelAnimationFrame = (id) => pending.delete(id)
  window.step = (ms) => {
    const callbacks = [...pending.values()]
    pending.clear()
    stamp += ms
    for (const callback of callbacks) callback(stamp)
  }

  // Start in silence. No real device or permission dialog is involved.
  Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
    value: async ({ audio, video }) => {
      if (video || !audio) throw Error('Unexpected media request')
      const context = new AudioContext()
      await context.resume()
      const output = context.createMediaStreamDestination()
      const tone = context.createOscillator()
      tone.frequency.value = 215
      const gate = context.createGain()
      gate.gain.value = 0
      tone.connect(gate).connect(output)
      tone.start()
      window.speak = (enabled) => {
        gate.gain.value = enabled ? 0.12 : 0
      }
      window.micTrack = output.stream.getAudioTracks()[0]
      return output.stream
    },
  })
  const Recorder = window.MediaRecorder
  window.MediaRecorder = class extends Recorder {
    constructor(stream, options) {
      super(stream, options)
      window.recording = this
    }
  }
})
const press = (key) => page.keyboard.press(key)
const click = (selector) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel)
    if (!el || el.disabled) throw Error('Missing or disabled control ' + sel)
    el.click()
  }, selector)
const action = (name) => click('[data-action="' + name + '"]')
const acting = [
  { pose: '16', gesture: '18', trigger: 'voice' },
  { pose: '10', gesture: '29', trigger: 'once' },
]
const actingField = (i, key) => 'select[data-seq-' + key + '="' + i + '"]'
const assignActing = (i, key, value) =>
  page.evaluate(
    ([selector, option]) => {
      const select = document.querySelector(selector)
      if (!select || select.disabled) throw Error('Missing or disabled control ' + selector)
      select.value = option
      if (select.value !== option) throw Error('Missing option ' + option + ' in ' + selector)
      select.dispatchEvent(new Event('change', { bubbles: true }))
    },
    [actingField(i, key), value],
  )
const edit = (key, seconds) =>
  page.evaluate(
    ([sel, value]) => {
      const input = document.querySelector('input[data-seq-' + sel + ']')
      if (!input || input.disabled) throw Error('Missing input ' + sel)
      input.value = String(value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
    },
    [key, seconds],
  )
const draw = (ms = 350) => page.evaluate((ms) => window.step(ms), ms)
const wait = (fn) => page.waitForFunction(fn, undefined, { polling: 80, timeout: 120000 })
const load = async () => {
  await draw()
  await wait(() => document.querySelector('#veil').hidden)
  await draw()
}
const state = () =>
  page.evaluate(() => {
    const d = document.querySelector('#sequenceStatus')?.dataset || {}
    return {
      state: d.state,
      phase: d.phase,
      pose: d.pose,
      gesture: d.gesture,
      index: Number(d.index),
      remaining: Number(d.remaining),
      lens: parseInt(document.querySelector('#lens').textContent),
      mic: document.querySelector('#mic').dataset.state,
      live: window.micTrack?.enabled,
      recording: window.recording?.state,
      clean: document.body.classList.contains('clean'),
    }
  })
const check = async (expected) => {
  const s = await state()
  for (const [key, value] of Object.entries(expected)) assert.equal(s[key], value, key)
  return s
}
const closeTo = (a, b, margin = 0.1) => assert(Math.abs(a - b) <= margin, a + ' ≠ ' + b)
const talk = async () => {
  await page.keyboard.down('Space')
  await wait(() => window.micTrack.enabled)
  await page.waitForTimeout(200)
}
try {
  await page.goto(pathToFileURL(resolve(process.env.HTML || 'dist/bellori.html')).href, {
    timeout: 120000,
  })
  await load()
  await press('Shift+Enter')
  await press('3')
  await draw()
  await draw()
  await press('Shift+Enter')
  await press('Shift+7')
  await click('[data-seq-add="0"]')
  await click('[data-seq-add="1"]')
  await action('seqVoice')
  await edit('hold="0"', 1)
  await edit('hold="1"', 1.5)
  await action('seqSmooth-0')
  await edit('duration="0"', 1)
  for (const [index, settings] of acting.entries()) {
    for (const [key, value] of Object.entries(settings)) await assignActing(index, key, value)
  }
  assert.equal(await page.evaluate(() => !!window.micTrack), false)
  console.log('OK · duas câmeras e sequência com tempos diferentes, sem acesso ao microfone')

  // Re-open the exact same local URL. Edits must persist, playback must not.
  await page.reload({ timeout: 120000 })
  await load()
  await check({ state: 'idle' })
  await press('Shift+7')
  const values = await page.evaluate(() =>
    ['hold="0"', 'hold="1"', 'duration="0"'].map((key) =>
      Number(document.querySelector('input[data-seq-' + key + ']')?.value),
    ),
  )
  assert.deepEqual(values, [1, 1.5, 1])
  for (const [index, settings] of acting.entries()) {
    for (const [key, expected] of Object.entries(settings)) {
      const field = actingField(index, key)
      const saved = await page.evaluate((sel) => document.querySelector(sel)?.value, field)
      assert.equal(saved, expected, field)
    }
  }
  console.log('OK · pose, gesto e gatilho de cada plano persistem após recarregar')
  await press('Escape')
  // Choose a non-default base pose to distinguish restoration from a reset.
  await press('x')
  await action('pose-7')
  await action('close')
  await draw()
  await check({ state: 'idle', pose: '7' })
  await press('Shift+8')
  await draw()
  await check({ state: 'waiting', index: 0, phase: 'hold', lens: 27 })
  assert.equal(await page.evaluate(() => !!window.micTrack), false)
  console.log('OK · configurações preservadas, modo ao falar aguarda a voz')

  await press('j')
  await action('listen')
  await wait(() => document.querySelector('#mic').dataset.state === 'ready')
  await action('include')
  await action('close')
  await press('h')
  await press('r')
  assert.equal(await page.evaluate(() => window.recording.stream.getAudioTracks().length), 1)
  await talk()
  await draw()
  const silent = await check({ state: 'waiting', live: true, clean: true, recording: 'recording' })
  closeTo(silent.remaining, 1)
  assert.equal(silent.gesture, '-1')
  await page.evaluate(() => window.speak(true))
  await page.waitForTimeout(200)
  await draw()
  const playing = await check({ state: 'running', phase: 'hold', index: 0, lens: 27 })
  closeTo(playing.remaining, 0.65)
  await draw()
  await check({ state: 'running', index: 0, pose: '16', gesture: '18' })
  await draw()
  await draw()
  const moving = await check({ state: 'running', phase: 'move', index: 0 })
  assert(moving.lens > 27 && moving.lens < 45)
  closeTo(moving.remaining, 0.6)
  await page.keyboard.up('Space')
  await draw()
  const frozen = await check({
    state: 'waiting',
    phase: 'move',
    index: 0,
    live: false,
    lens: moving.lens,
  })
  closeTo(frozen.remaining, moving.remaining, 0.001)
  console.log('OK · silêncio, fala, movimento de câmera e pausa ao soltar a tecla')

  await talk()
  await draw()
  await draw()
  const second = await check({ state: 'running', phase: 'hold', index: 1, lens: 45 })
  closeTo(second.remaining, 1.4, 0.15)
  await draw(300)
  await check({ state: 'running', index: 1, pose: '10', gesture: '29' })
  for (let i = 0; i < 3; i++) await draw(300)
  await check({ state: 'running', phase: 'hold', index: 1, lens: 45 })
  await draw()
  const loop = await check({
    state: 'running',
    phase: 'hold',
    index: 0,
    lens: 27,
    recording: 'recording',
  })
  closeTo(loop.remaining, 0.85, 0.15)
  assert.equal(loop.pose, '16')
  await press('Shift+8')
  await draw()
  closeTo((await check({ state: 'paused', live: true })).remaining, loop.remaining, 0.001)
  await press('Shift+8')
  await draw()
  await check({ state: 'running' })
  await press('Alt+2')
  await draw()
  await check({ state: 'idle', lens: 45, clean: true, live: true, recording: 'recording' })
  await check({ pose: '7' })
  console.log('OK · gestos distintos nos dois planos, retorno do loop e restauração da pose manual')
  await page.keyboard.up('Space')
  console.log('OK · retomada, corte seco no loop, pausa manual e controle direto na gravação')

  const download = page.waitForEvent('download', { timeout: 60000 })
  await press('r')
  const file = await download
  assert.equal(await file.failure(), null)
  assert.match(file.suggestedFilename(), /\.(webm|mp4)$/i)
  assert((await stat(await file.path())).size > 1000)
  // Verify Chromium can actually decode the exported video, not just its audio.
  await page.evaluate(
    (url) =>
      new Promise((resolve, reject) => {
        const video = document.createElement('video')
        const canvas = document.querySelector('#stage')
        const timeout = setTimeout(() => reject(Error('Video decode timeout')), 20000)
        video.muted = true
        video.onloadeddata = () => {
          clearTimeout(timeout)
          if (video.videoWidth !== canvas.width || video.videoHeight !== canvas.height) {
            reject(Error('Unexpected frame size'))
          } else resolve()
        }
        video.onerror = () => reject(Error('Invalid exported video'))
        video.src = url
      }),
    file.url(),
  )
  await press('Shift+8')
  await draw()
  await check({ state: 'waiting', live: false })
  await press('Shift+9')
  await draw()
  await check({ state: 'idle' })
  assert.deepEqual(failures, [])
  console.log('OK · vídeo exportado e decodificado, parada e nenhuma requisição externa')
} catch (e) {
  console.error('Falha', await state().catch(() => null), failures)
  throw e
} finally {
  await browser.close()
}
