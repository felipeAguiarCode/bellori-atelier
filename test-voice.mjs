import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || chromium.executablePath(),
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
})
const url = pathToFileURL(resolve(process.env.HTML || 'dist/bellori.html')).href
const key = process.env.PTT_KEY || 'Space'
const live = process.env.MIC_ACTIVE_SELECTOR || '#mic[data-state=listening]'
const include = process.env.INCLUDE_ACTION || 'include'
const page = await browser.newPage({ viewport: { width: 566, height: 330 }, acceptDownloads: true })
const failures = []
page.on('pageerror', (err) => {
  console.error(err.message)
  failures.push(err.message)
})
page.on('request', (req) => {
  if (/^https?:/.test(req.url())) failures.push(req.url())
})
await page.addInitScript(() => {
  const scheduled = new Map()
  let stamp = 0,
    serial = 0
  window.requestAnimationFrame = (fn) => {
    scheduled.set(++serial, fn)
    return serial
  }
  window.cancelAnimationFrame = (id) => scheduled.delete(id)
  const q = (window.qa = {
    mode: 'deny',
    calls: 0,
    sources: [],
    recorder: null,
    recorderAnalyser: null,
    frames(n) {
      for (let j = 0; j < n; j++) {
        const callbacks = Array.from(scheduled.values())
        scheduled.clear()
        stamp += 200
        for (const f of callbacks) f(stamp)
      }
    },
    isAudible() {
      return q.sources.some((t) => t.readyState === 'live' && t.enabled)
    },
    setHidden(value) {
      Object.defineProperty(document, 'hidden', { configurable: true, value })
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: value ? 'hidden' : 'visible',
      })
      document.dispatchEvent(new Event('visibilitychange'))
    },
    rms() {
      const a = q.recorderAnalyser
      if (!a) return -1
      const bins = new Float32Array(a.fftSize)
      a.getFloatTimeDomainData(bins)
      return Math.sqrt(bins.reduce((s, v) => s + v * v, 0) / bins.length)
    },
    async sample() {
      if (!q.ctx) {
        q.ctx = new AudioContext()
        await q.ctx.resume()
      }
      const ctx = q.ctx,
        dest = ctx.createMediaStreamDestination()
      const gain = ctx.createGain()
      gain.gain.value = 0.08
      gain.connect(dest)
      for (const hz of [209, 681, 1390]) {
        const node = ctx.createOscillator()
        node.frequency.value = hz
        node.connect(gain)
        node.start()
      }
      q.sources.push(...dest.stream.getAudioTracks())
      return dest.stream
    },
  })
  Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
    configurable: true,
    value: async (constraints) => {
      q.calls++
      if (constraints.video || !constraints.audio) throw new Error('Unexpected capture request')
      if (q.mode === 'deny') throw new DOMException('Blocked', 'NotAllowedError')
      if (q.mode === 'delay')
        await new Promise((resolve) => {
          q.resolve = resolve
        })
      return q.sample()
    },
  })
  const NativeRecorder = window.MediaRecorder
  window.MediaRecorder = class extends NativeRecorder {
    constructor(stream, options) {
      super(stream, options)
      q.recorder = this
      q.recorderAnalyser = null
      if (stream.getAudioTracks().length) {
        const ctx = q.ctx || new AudioContext()
        void ctx.resume()
        const source = ctx.createMediaStreamSource(stream)
        const analyser = (q.recorderAnalyser = ctx.createAnalyser())
        analyser.fftSize = 1024
        source.connect(analyser)
        q.recorderSource = source
      }
    }
  }
})
const state = () =>
  page.evaluate(() => ({
    mic: document.querySelector('#mic')?.outerHTML,
    calls: qa.calls,
    audio: qa.isAudible(),
    level: document.querySelector('#levelText')?.innerText,
    record: qa.recorder?.state,
    nrTracks: qa.recorder?.stream.getAudioTracks().length,
    rms: qa.rms(),
    tracks: qa.sources.map((t) => [t.readyState, t.enabled]),
    panel: document.querySelector('#content')?.innerText?.slice(0, 660),
    toast: document.querySelector('#toast')?.innerText,
  }))
const wait = (fn, timeout = 10000) => page.waitForFunction(fn, undefined, { polling: 75, timeout })
const down = () => page.keyboard.down(key)
const up = () => page.keyboard.up(key)
const click = async (cmd) =>
  page.evaluate((cmd) => {
    const item = document.querySelector('[data-action="' + cmd + '"]')
    if (!item || item.disabled) throw new Error('Missing or disabled: ' + cmd)
    item.click()
  }, cmd)
const draw = (n = 1) => page.evaluate((n) => qa.frames(n), n)
async function checkLive(held) {
  await page.waitForFunction(([sel, active]) => !!document.querySelector(sel) === active, [live, held], {
    polling: 90,
    timeout: 8000,
  })
  const s = await state()
  assert.equal(s.audio, held, 'source should be disabled or stopped when PTT is released')
}
async function checkAudio(held) {
  await page.waitForTimeout(300)
  await wait(held ? () => qa.rms() > 0.01 : () => qa.rms() >= 0 && qa.rms() < 0.0001, 6000)
  const s = await state()
  assert.equal(s.record, 'recording')
  assert.equal(s.nrTracks, 1)
  console.log('Voice track', held ? 'on' : 'off', s.rms.toFixed(5))
}
try {
  await page.goto(url, { timeout: 100000 })
  await draw()
  await wait(() => document.querySelector('#veil')?.hidden, 120000)
  console.log('Ready')
  assert.equal((await state()).calls, 0, 'initial page must not ask for microphone')
  await down()
  await wait(() => qa.calls === 1)
  await up()
  await checkLive(false)
  assert.match((await state()).toast, /perm|mic|bloque|autoriz/i)
  console.log('OK denied')
  await page.evaluate(() => (qa.mode = 'delay'))
  await down()
  await wait(() => typeof qa.resolve === 'function')
  await up()
  await page.evaluate(() => {
    qa.mode = 'accept'
    qa.resolve()
  })
  await wait(() => qa.sources.length > 0)
  await page.waitForTimeout(120)
  await checkLive(false)
  console.log('OK delayed permission after release')
  await down()
  await checkLive(true)
  assert(await page.locator('#panel').isHidden(), 'PTT should not require a panel')
  const requested = (await state()).calls
  await down()
  await down()
  assert.equal((await state()).calls, requested, 'holding key must not reopen mic')
  await up()
  await checkLive(false)
  console.log('OK default hotkey, auto-repeat, release')
  await down()
  await checkLive(true)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await checkLive(false)
  await up()
  await down()
  await checkLive(true)
  await page.evaluate(() => qa.setHidden(true))
  await checkLive(false)
  await page.evaluate(() => qa.setHidden(false))
  await up()
  console.log('OK blur and visibility change')
  await page.keyboard.press('j')
  assert(!(await page.locator('#panel').isHidden()))
  await down()
  await checkLive(true)
  await page.waitForTimeout(320)
  await draw(2)
  const high = parseInt((await state()).level)
  assert(high > 5, 'voice meter should respond to test audio')
  await up()
  await checkLive(false)
  await draw(2)
  const low = parseInt((await state()).level)
  assert(low < 3, 'voice meter should settle on release')
  console.log('OK level', high, low)
  await click(include)
  await click('close')
  await page.keyboard.press('r')
  await draw(1)
  await checkAudio(false)
  await down()
  await checkLive(true)
  await checkAudio(true)
  await draw()
  await up()
  await checkLive(false)
  await checkAudio(false)
  await down()
  await checkLive(true)
  await checkAudio(true)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await checkLive(false)
  await checkAudio(false)
  await up()
  await draw()
  const download = page.waitForEvent('download', { timeout: 30000 })
  await page.keyboard.press('r')
  const recording = await download
  assert.equal(await recording.failure(), null)
  assert((await recording.path())?.length > 0)
  console.log('OK gated recording release, reactivation, blur')
  await page.keyboard.press('j')
  await click(include)
  await click('close')
  await page.keyboard.press('r')
  await down()
  await checkLive(true)
  assert.equal((await state()).nrTracks, 0, 'voice opt-out must exclude microphone')
  await up()
  await checkLive(false)
  await draw()
  await page.keyboard.press('r')
  assert.deepEqual(failures, [])
  console.log('OK opt out, no unexpected requests or JS errors')
} catch (err) {
  console.error('State on error', await state().catch(() => null))
  throw err
} finally {
  await browser.close()
}
