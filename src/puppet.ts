import { MathUtils as M } from 'three'

type Status = 'off' | 'waiting' | 'ready' | 'listening' | 'preview' | 'blocked'
interface Energy {
  rms: number
  low: number
  mid: number
  high: number
}
const clamp = (x: number) => M.clamp(x, 0, 1)
const silence = { rms: 0, low: 0, mid: 0, high: 0 }

// Summarise the amplitude and spectral balance. Samples remain in memory in the browser.
export function measureVoice(wave: Float32Array, bins: Float32Array, hz: number): Energy {
  let square = 0
  for (const v of wave) square += v * v
  const band = (start: number, end: number) => {
    let energy = 0
    for (
      let i = Math.max(1, Math.floor(start / hz));
      i < Math.min(bins.length, Math.ceil(end / hz));
      i++
    ) {
      energy += 10 ** (bins[i] * 0.1)
    }
    return Math.sqrt(energy)
  }
  return {
    rms: Math.sqrt(square / wave.length),
    low: band(120, 510),
    mid: band(510, 1480),
    high: band(1480, 5200),
  }
}

export function createMouth() {
  const state = { open: 0, round: 0, wide: 0, level: 0, stress: 0 }
  let floor = 0.002,
    peak = 0.046,
    prev = 0
  function update(v: Energy, dt: number, sensitivity: number) {
    const gain = 2 ** ((sensitivity - 50) / 24)
    const a = v.rms * gain
    const noise = Math.max(0.003, floor * 2.15)
    if (a < noise || a < 0.003) floor = M.damp(floor, Math.min(0.006, a), a < floor ? 3 : 0.54, dt)
    peak = Math.max(0.036, a, peak * Math.exp(-dt * 0.84))
    const power = clamp((a - noise) / (peak * 1.1))
    const level = Math.pow(power, 0.52)
    const total = v.low + v.mid + v.high + 1e-7
    const high = v.high / total,
      low = v.low / total,
      mid = v.mid / total
    // Rounded vowels carry more energy in the first band. Frication narrows the jaw.
    const round = level * clamp((low - 0.42) * 2.1) * (1 - high)
    const wide = level * clamp(high * 1.85 + 0.24 * mid)
    const jaw = level * clamp(0.78 + 0.52 * mid - 0.47 * high - 0.22 * round)
    const attack = clamp((level - prev) * 2.8)
    prev = level
    state.stress = Math.max(attack, state.stress * Math.exp(-dt * 6))
    state.level = M.damp(state.level, level, level > state.level ? 36 : 14, dt)
    state.open = M.damp(state.open, jaw, jaw > state.open ? 38 : 21, dt)
    state.round = M.damp(state.round, round, 29, dt)
    state.wide = M.damp(state.wide, wide, 24, dt)
    if (state.level < 0.0004) {
      state.level = 0
      state.open = 0
      state.round = 0
      state.wide = 0
    }
    return state
  }
  return { state, update }
}
export function createPuppet(changed: () => void, notify: (text: string) => void) {
  let status: Status = 'off',
    input: MediaStream | null = null,
    ctx: AudioContext | null = null
  let analyzer: AnalyserNode | null = null,
    token = 0,
    testTime = 0,
    error = ''
  const wave = new Float32Array(1024),
    bins = new Float32Array(512)
  let held = false
  const mouth = createMouth()
  const settings = { sensitivity: 55, includeVoice: false, autoGesture: true }
  function set(s: Status) {
    status = s
    changed()
  }
  function release() {
    token++
    const tracks = input?.getTracks() || []
    input = null
    analyzer = null
    for (const track of tracks) {
      track.onended = null
      track.stop()
    }
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {})
    ctx = null
    wave.fill(0)
    bins.fill(-Infinity)
  }
  function stop() {
    held = false
    release()
    error = ''
    settings.includeVoice = false
    set('off')
  }
  function fail(msg: string) {
    held = false
    release()
    error = msg
    settings.includeVoice = false
    set('blocked')
    notify(msg)
  }
  function connected() {
    return status === 'ready' || status === 'listening'
  }
  function gate() {
    const active = held && !document.hidden
    for (const t of input?.getAudioTracks() || []) t.enabled = active
    set(active ? 'listening' : 'ready')
  }
  function press() {
    if (held || document.hidden) return
    held = true
    if (connected()) {
      if (ctx?.state === 'suspended') void ctx.resume().catch(() => {})
      gate()
    } else if (status !== 'waiting') void activate()
  }
  function unpress() {
    held = false
    if (status === 'listening') gate()
  }
  async function activate() {
    if (status === 'waiting' || connected()) {
      stop()
      return
    }
    release()
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      fail('Abra o HTML no Chrome ou Edge. Para uso em rede, use HTTPS ou localhost.')
      return
    }
    error = ''
    set('waiting')
    const request = token
    try {
      const audioCtx = (ctx = new AudioContext({ latencyHint: 'interactive' }))
      const awake = audioCtx.resume().catch(() => {})
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      })
      // Permission can resolve after keyup or blur. Keep every track muted until gate().
      for (const track of stream.getAudioTracks()) track.enabled = false
      if (request !== token) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      input = stream
      const track = stream.getAudioTracks()[0]
      if (!track) {
        fail('Nenhum microfone disponível.')
        return
      }
      track.onended = () => {
        if (request === token) fail('O microfone foi desconectado.')
      }
      await awake
      if (request !== token) return
      const mic = audioCtx.createMediaStreamSource(stream)
      const filter = audioCtx.createBiquadFilter()
      filter.type = 'highpass'
      filter.frequency.value = 95
      analyzer = audioCtx.createAnalyser()
      analyzer.fftSize = 1024
      analyzer.smoothingTimeConstant = 0.3
      mic.connect(filter).connect(analyzer)
      // Deliberately leave the analyser disconnected from speakers to prevent feedback.
      gate()
      if (!held) notify('Microfone pronto. Segure a tecla de fala para começar.')
    } catch (e) {
      if (request !== token) return
      const name = (e as DOMException)?.name
      if (name === 'NotAllowedError' || name === 'SecurityError')
        fail('Permita o microfone no navegador e tente novamente.')
      else if (name === 'NotFoundError') fail('Conecte um microfone ou use o ensaio.')
      else fail('Não foi possível abrir o microfone. Verifique a entrada de áudio.')
    }
  }
  function preview() {
    if (connected() || status === 'waiting') return
    if (status === 'preview') {
      stop()
      return
    }
    error = ''
    testTime = 0
    set('preview')
  }
  function tick(dt: number) {
    let v = silence
    if (status === 'listening' && analyzer && ctx) {
      analyzer.getFloatTimeDomainData(wave)
      analyzer.getFloatFrequencyData(bins)
      v = measureVoice(wave, bins, ctx.sampleRate / wave.length)
    } else if (status === 'preview') {
      testTime += dt
      if (testTime > 7.6) stop()
      else {
        const p = testTime,
          w = Math.sin(p * 15.7) * 0.5 + 0.5
        const gap = Math.min(1, Math.max(0, Math.sin(p * 3.28) + 0.87) * 2.3)
        const phase = Math.floor(p * 3.2) % 3
        v = {
          rms: gap * (0.003 + 0.068 * w ** 1.2),
          low: phase === 0 ? 0.8 : 0.14,
          mid: phase === 1 ? 0.78 : 0.16,
          high: phase === 2 ? 0.68 : 0.045,
        }
      }
    }
    return mouth.update(v, dt, settings.sensitivity)
  }
  window.addEventListener('blur', unpress)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) unpress()
  })
  window.addEventListener('pagehide', stop)
  return {
    settings,
    tick,
    preview,
    activate,
    press,
    unpress,
    get connected() {
      return connected()
    },
    stop,
    get level() {
      return mouth.state.level
    },
    get status() {
      return status
    },
    get error() {
      return error
    },
    get voice() {
      return connected() && settings.includeVoice
        ? input?.getAudioTracks().find((t) => t.readyState === 'live')
        : undefined
    },
  }
}
