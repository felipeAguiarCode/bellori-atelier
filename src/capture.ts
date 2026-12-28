export function recorder(canvas: HTMLCanvasElement, notice: (s: string) => void) {
  const btn = document.querySelector<HTMLButtonElement>('#record')!
  const label = btn.querySelector('span')!
  let recording: MediaRecorder | null = null,
    started = 0
  function save(blob: Blob, extension: string) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.download =
      'Bellori-' + new Date().toISOString().slice(0, 19).replaceAll(':', '-') + '.' + extension
    a.href = url
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
  function photo() {
    canvas.toBlob((blob) => {
      if (blob) save(blob, 'png')
      else notice('A foto não pôde ser salva.')
    }, 'image/png')
    document.querySelector('#flash')!.animate([{ opacity: 0.44 }, { opacity: 0 }], { duration: 360 })
  }
  function video(voice?: MediaStreamTrack) {
    if (recording) {
      if (recording.state === 'recording') recording.stop()
      return
    }
    if (!window.MediaRecorder || !canvas.captureStream) {
      notice('Este navegador não suporta captura. Use Chrome ou Edge.')
      return
    }
    const types = voice
      ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t))
    if (!mimeType) {
      notice('Sem formato de vídeo compatível.')
      return
    }
    const chunks: Blob[] = []
    const stream = canvas.captureStream(30)
    try {
      // The puppet owns the audio track. Sharing it ensures keyup also mutes the recording.
      if (voice) stream.addTrack(voice)
      recording = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 12500000,
        audioBitsPerSecond: 128000,
      })
      recording.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      recording.onerror = () => notice('Falha ao gravar. Tente uma resolução menor.')
      recording.onstop = () => {
        stream.getVideoTracks().forEach((t) => t.stop())
        if (chunks.length)
          save(new Blob(chunks, { type: mimeType }), mimeType.includes('webm') ? 'webm' : 'mp4')
        else notice('Nenhum quadro foi capturado.')
        recording = null
        btn.classList.remove('on')
        label.textContent = 'Gravar'
      }
      recording.start(1000)
      btn.classList.add('on')
      started = performance.now()
      notice(
        voice
          ? 'Gravando a cena com sua voz. R para encerrar.'
          : 'Gravando a cena sem som. R para encerrar.',
      )
    } catch {
      stream.getVideoTracks().forEach((t) => t.stop())
      recording = null
      notice('Não foi possível iniciar a captura de vídeo.')
    }
  }
  function tick() {
    if (!recording) return
    const secs = Math.floor((performance.now() - started) / 1000)
    label.textContent = [Math.floor(secs / 60), secs % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':')
  }
  window.addEventListener('beforeunload', (e) => {
    if (recording) {
      e.preventDefault()
      e.returnValue = true
    }
  })
  return {
    photo,
    video,
    tick,
    get withVoice() {
      return !!recording?.stream.getAudioTracks().length
    },
    get active() {
      return !!recording
    },
  }
}

// Local, non-musical foley. The ambience is optional and stays out of the video track.
export function createSound() {
  let ac: AudioContext | undefined,
    bus: GainNode,
    noise: AudioBuffer,
    enabled = false
  function source(cut: number, level: number, duration: number, filter: BiquadFilterType = 'lowpass') {
    if (!ac || !enabled) return
    const s = ac.createBufferSource(),
      f = ac.createBiquadFilter(),
      g = ac.createGain()
    s.buffer = noise
    f.type = filter
    f.frequency.value = cut
    f.Q.value = 0.62
    const t = ac.currentTime
    g.gain.value = 0.0001
    g.gain.exponentialRampToValueAtTime(level, t + Math.min(0.055, duration * 0.09))
    if (duration) {
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    } else s.loop = true
    s.connect(f).connect(g).connect(bus)
    s.start(t, Math.random() * 1.5)
    if (duration) s.stop(t + duration)
  }
  function toggle() {
    enabled = !enabled
    if (!ac) {
      ac = new AudioContext()
      bus = ac.createGain()
      bus.connect(ac.destination)
      noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      source(235, 0.13, 0)
      source(710, 0.009, 0, 'bandpass')
    }
    void ac.resume()
    bus.gain.setTargetAtTime(enabled ? 1 : 0, ac.currentTime, 0.12)
    return enabled
  }
  function step() {
    source(265 + Math.random() * 38, 0.72, 0.215)
    source(1380, 0.09, 0.082)
  }
  function cloth() {
    source(2400, 0.025, 0.6, 'bandpass')
    source(950, 0.059, 0.42, 'bandpass')
  }
  return { toggle, step, cloth }
}
