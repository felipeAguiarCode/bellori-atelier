import { createCameraControls } from './cameraControls'
import * as T from 'three'
import { createActor, wardrobe, type Wardrobe } from './actor'
import { createHead } from './head'
import { createSalon } from './salon'
import { createProps } from './props'
import { createFilm, lighting, film } from './film'
import { movement, chairs, deltaAngle } from './movement'
import { createRig, shots } from './camera'
import { recorder, createSound } from './capture'
import {
  $,
  initUI,
  notice,
  icon,
  format,
  cameraView,
  drawSequenceRail,
  showSequenceStatus,
  wardrobeView,
  guideView,
  puppetView,
  emoteView,
} from './ui'
import { createDirector, gestures, poses } from './performance'
import { createBindings, TALK } from './bindings'
import { createPuppet } from './puppet'
import { createPerformer, type StoredTake } from './mocap'
import takes from '../assets/mocap.json'

const V = T.Vector3
const canvas = $<HTMLCanvasElement>('#stage'),
  veil = $('#veil'),
  panel = $('#panel'),
  content = $('#content')
const keys = new Set<string>(),
  sound = createSound(),
  capture = recorder(canvas, notice)
const defaults: Wardrobe = { jacket: 0, pants: 0, shirt: 0, tie: 0, knot: 0 }
const initialPosition = new V(0.91, 0, 0.55)
const readSaved = (): Wardrobe | null => {
  try {
    const w = JSON.parse(localStorage.getItem('bellori-look') || 'null') as Wardrobe | null
    if (
      w &&
      (Object.keys(defaults) as (keyof Wardrobe)[]).every(
        (k) => Number.isInteger(w[k]) && wardrobe[k][w[k]],
      )
    )
      return w
  } catch {}
  return null
}
async function start() {
  if (
    !canvas.getContext('webgl2', { powerPreference: 'high-performance', preserveDrawingBuffer: true })
  ) {
    throw new Error('Ative o WebGL 2 e a aceleração gráfica no navegador.')
  }
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(48, 16 / 9, 0.035, 46)
  const renderer = new T.WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.info.autoReset = false
  const loaded = new Promise<void>((resolve, reject) => {
    T.DefaultLoadingManager.onLoad = resolve
    T.DefaultLoadingManager.onError = () => reject(new Error('Uma textura não pôde ser carregada.'))
  })
  const lights = lighting(scene, renderer),
    post = createFilm(renderer, scene, cam)
  scene.add(createSalon(), createProps())
  const head = createHead(),
    actor = createActor(head),
    root = actor.root
  let gaze = 0,
    tilt = 0
  root.userData.performer = true
  scene.add(root)
  root.position.copy(initialPosition)
  root.rotation.y = -0.085
  const rig = createRig(cam, root, film)
  const nav = movement(root, onTransition, sound.step)
  let time = 0,
    last = 0,
    panelName = '',
    look = { ...defaults },
    dressed = { ...defaults },
    saved = readSaved()

  const director = createDirector()
  const performer = createPerformer(takes as StoredTake[])
  type Change = { isTie: boolean; target: Wardrobe; elapsed: number; length: number; switched: boolean }
  let trick: Change | null = null,
    queuedLook: { next: Wardrobe; isTie: boolean } | null = null
  const mic = $('#mic')
  const bindings = createBindings()
  let pending = -1
  const puppet = createPuppet(updateMicrophone, notice)
  function updateMicrophone() {
    if (capture.withVoice && !puppet.voice) capture.video()
    const live = puppet.status === 'listening',
      preview = puppet.status === 'preview'
    mic.classList.toggle('live', live)
    mic.classList.toggle('rehearsal', preview)
    mic.dataset.state = puppet.status
    const voiceKey = bindings.talkLabel
    const label = {
      off: 'Segure para falar',
      ready: 'Segure para falar',
      listening: 'Falando',
      waiting: 'Permitir mic.',
      blocked: 'Verificar mic.',
      preview: 'Ensaio',
    }[puppet.status]
    mic.querySelector('span')!.textContent = label
    mic.querySelector('kbd')!.textContent = voiceKey
    mic.title = 'Marionete · Segure ' + voiceKey + ' para falar · J para configurar'
    mic.setAttribute('aria-label', label + ' · ' + mic.title)
    if (panelName === 'puppet') refresh()
  }
  updateMicrophone()
  function importTake() {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.bvh'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return
      try {
        if (file.size > 60e6) throw new Error('O arquivo BVH passa de 60 MB.')
        const name = file.name.replace(/\.bvh$/i, '').replace(/[<>&"']/g, ' ').slice(0, 32)
        const id = performer.add(await file.text(), name)
        director.stop()
        performer.play(id)
        notice('Captura “' + name + '” aplicada ao personagem.')
      } catch (e) {
        const known = e instanceof Error && /BVH/.test(e.message) && /^[OA]/.test(e.message)
        notice(known ? (e as Error).message : 'Não foi possível ler este arquivo BVH.')
      }
      refresh()
    }
    input.click()
  }
  function cameraPreview() {
    // Render without the editor's off-axis lens. Never draw an extra frame to a recording.
    const view = cam.view && { ...cam.view }
    const shifted = !capture.active && view?.enabled && (view.offsetX !== 0 || view.offsetY !== 0)
    try {
      if (shifted) {
        cam.clearViewOffset()
        post.render(time, rig.focus)
      }
      const thumb = document.createElement('canvas')
      thumb.width = 208
      thumb.height = Math.max(1, Math.min(392, Math.round((208 * canvas.height) / canvas.width)))
      const context = thumb.getContext('2d')
      if (!context) return ''
      context.imageSmoothingQuality = 'high'
      context.drawImage(canvas, 0, 0, thumb.width, thumb.height)
      return thumb.toDataURL('image/jpeg', 0.79)
    } catch {
      return ''
    } finally {
      if (shifted && view) {
        cam.setViewOffset(
          view.fullWidth,
          view.fullHeight,
          view.offsetX,
          view.offsetY,
          view.width,
          view.height,
        )
        post.render(time, rig.focus)
      }
    }
  }
  const cameras = createCameraControls(
    rig,
    bindings,
    cameraPreview,
    (reset) => {
      if (panelName === 'camera') refresh(reset)
    },
    () => {
      if (clean) setClean(false)
      if (panelName !== 'camera') route('camera')
    },
    () => {
      keys.clear()
      puppet.unpress()
    },
  )
  let repertoire = 0
  let highlight = ''
  function performanceUI() {
    if (panelName === 'emotes') {
      const label = [director.active, director.sequence, nav.sitting].join(',')
      if (highlight !== label) {
        highlight = label
        content
          .querySelectorAll<HTMLButtonElement>('[data-action^="gesture-"]')
          .forEach((b) =>
            b.classList.toggle('active', b.dataset.action === 'gesture-' + director.active),
          )
        content
          .querySelectorAll('.slots .bind')
          .forEach((b, i) => b.classList.toggle('playing', director.sequence === i))
      }
    }
    if (panelName === 'puppet') {
      const level = puppet.level
      $('.vu i').style.transform = 'scaleX(' + level + ')'
      $('#levelText').textContent = Math.round(level * 100) + '%'
      const b = $<HTMLButtonElement>('[data-action="include"]')
      if (b.disabled !== (!puppet.connected || capture.active)) refresh()
    }
  }
  let fittingCue = false
  let turn: number | undefined,
    queuedMark = -1,
    clean = false,
    guide = true,
    clickedTime = 0
  const sequenceStatus = $('#sequenceStatus')
  const seatText = $('nav [data-action=sit] span')
  const zone = () =>
    root.position.z < -2.14 || (root.position.x < -1.66 && Math.abs(root.position.z - 0.65) < 1.48)
  function refresh(reset = false) {
    const scroll = reset ? 0 : content.scrollTop
    if (panelName === 'wardrobe') content.innerHTML = wardrobeView(look, !!saved)
    if (panelName === 'camera') {
      content.innerHTML = cameraView(
        rig,
        nav.seat,
        cameras.book,
        cameras.editor,
        cameras.sequence,
        bindings.talkLabel,
      )
      if (cameras.editor.sequence) {
        drawSequenceRail(cameras.sequence)
        showSequenceStatus(cameras.sequence, true)
      }
    }
    if (panelName === 'help') content.innerHTML = guideView(bindings)
    if (panelName === 'puppet')
      content.innerHTML = puppetView(puppet, capture.active, director, bindings, pending)
    if (panelName === 'emotes') {
      content.innerHTML = emoteView(director, nav.seat >= 0, bindings, pending, repertoire, performer)
      highlight = ''
    }
    content.scrollTop = scroll
  }
  function route(name: string) {
    if (name === 'wardrobe' && nav.seat !== -1 && !nav.sitting) {
      notice('Aguarde o personagem terminar o movimento.')
      return
    }
    if (name === 'wardrobe' && panelName !== 'wardrobe') {
      nav.cancel()
      if (!nav.sitting) {
        if (root.position.z > 2.05 || Math.abs(root.position.x) > 3.75) turn = rig.centerActor()
        else {
          turn = 0.05
          rig.preset(2, 0, turn)
        }
      } else rig.preset(2, 1)
    }
    pending = -1
    cameras.closeEdit()
    cameras.editor.open = cameras.editor.sequence = false
    panelName = name
    guide = false
    panel.hidden = !name
    document.body.classList.toggle('open', !!name)
    if (name) {
      $('#section').textContent =
        name === 'camera' ? 'Direção' : name === 'wardrobe' ? 'Prova' : 'Controles'
      $('h1').textContent =
        name === 'camera' ? 'Câmera e luz' : name === 'wardrobe' ? 'Figurino' : 'Como jogar'
      if (name === 'puppet' || name === 'emotes') {
        $('#section').textContent = 'Personagem'
        $('h1').textContent = 'Atuação'
      }
      refresh(true)
    }
  }
  function toggle(name: string) {
    route(panelName === name ? '' : name)
  }
  function changeCamera(mode: number) {
    if (mode < 0 || mode >= shots.length) return
    rig.preset(mode, nav.pose.sit)
    if (panelName === 'camera') refresh()
  }
  function onTransition(event: string) {
    if (event === 'seating') {
      sound.cloth()
      if (rig.mode < 5) {
        rig.preset(4, 1, chairs[nav.seat].angle)
      }
      film.angle = -111
    } else if (event === 'up') {
      film.angle = -34
      if (rig.mode < 5) rig.preset(0)
    }
    if (panelName === 'camera' || panelName === 'emotes') refresh()
  }
  function sit(i = nav.nearest()) {
    fittingCue = false
    queuedMark = -1
    if (nav.seat < 0) {
      turn = undefined
      nav.sit(i)
      if (rig.mode < 5) {
        rig.preset(0)
        rig.drag(234, 0)
      }
    } else nav.stand()
    route('')
  }
  function mark(i: number) {
    if (i !== 0) fittingCue = false
    route('')
    turn = undefined
    if (nav.seat >= 0) {
      if (i >= 3 && i - 3 === nav.seat && nav.sitting) return
      nav.stand()
      if (nav.seat >= 0) {
        queuedMark = i
        return
      }
    }
    if (i > 2) {
      sit(i - 3)
      return
    }
    const target = [initialPosition, new V(-1.62, 0, -1.53), new V(-1.94, 0, 0.52)][i]
    const arrived = () => {
      const orientation = [-0.085, 0.49, -0.21][i]
      turn = orientation
      changeCamera(0)
      if (i !== 0) rig.drag((0.4 - [0.4, 1.2, 0.95][i]) / 0.006, 0)
      if (fittingCue && i === 0) {
        fittingCue = false
        rig.drag(0.69 / 0.006, 0)
        rig.height = 0.966
        rig.lens = 29.4
        if (look.tie !== 6) setLook(look, true, false)
      }
    }
    if (root.position.distanceTo(target) < 0.004 && nav.seat < 0) {
      nav.cancel()
      arrived()
    } else if (!nav.walk(target.clone(), arrived)) {
      fittingCue = false
      notice('Escolha um ponto livre no salão.')
    }
  }
  function beginChange(next: Wardrobe, isTie: boolean) {
    actor.wear(dressed, isTie ? next.tie : dressed.tie)
    trick = {
      isTie,
      target: { ...next },
      elapsed: -0.34,
      length: isTie ? (next.tie === 6 ? 4.65 : 5.55) : 1.8,
      switched: false,
    }
    sound.cloth()
  }
  function setLook(w: Wardrobe, isTie: boolean, frame = true) {
    look = { ...w }
    if (look.tie === 6 && isTie && w.knot !== dressed.knot) look.tie = 0
    if (trick && trick.elapsed > 0) {
      const needsTie = isTie || look.tie !== trick.target.tie || look.knot !== trick.target.knot
      queuedLook = { next: { ...look }, isTie: needsTie }
    } else {
      const keepTie =
        isTie || (!!trick?.isTie && (look.tie !== dressed.tie || look.knot !== dressed.knot))
      beginChange(look, keepTie)
    }
    if (frame && panelName === 'wardrobe') {
      rig.preset(isTie ? 3 : 2, nav.pose.sit, turn)
      if (!isTie) {
        rig.lens = 33
        rig.height = 1.12
        rig.zoom(326)
      }
    }
    refresh()
  }
  function select(k: keyof Wardrobe, i: number) {
    const w = { ...look, [k]: i }
    if (k === 'knot' && w.tie === 6) w.tie = 0
    setLook(w, k === 'tie' || k === 'knot')
    if (k === 'pants') {
      rig.height = 0.62
      rig.lens = 35
    }
  }
  function resize() {
    post.resize()
  }
  addEventListener('resize', resize)
  function setClean(value: boolean) {
    if (panelName) route('')
    clean = value
    document.body.classList.toggle('clean', clean)
    if (clean) notice('H para mostrar os controles')
  }
  function action(a: string) {
    guide = false
    const [key, val, extra] = a.split('-')
    if (pending >= 0 && key !== 'bind') {
      pending = -1
      refresh()
    }
    if (cameras.action(key, +val)) return
    switch (key) {
      case 'scene': {
        const interview = val === '1'
        director.stop()
        director.pose(interview ? 6 : 0)
        rig.settings.follow = true
        if (rig.mode >= 5 || rig.playing || rig.orbit) rig.preset(0)
        film.mood = interview ? 1 : 0
        film.focus = 0
        film.blur = interview ? 32 : 20
        film.angle = interview ? -111 : -34
        film.key = 3.4
        film.elevation = 27
        film.exposure = 1.06
        film.volume = film.bloom = film.grade = 1
        fittingCue = !interview
        if (interview && nav.sitting && nav.seat === 1) {
          route('')
          rig.preset(4, 1, chairs[1].angle)
        } else mark(interview ? 4 : 0)
        break
      }
      case 'bind':
        puppet.unpress()
        pending = pending === +val ? -1 : +val
        keys.clear()
        refresh()
        if (pending >= 0) notice('Pressione a nova tecla. Esc cancela.')
        break
      case 'defaults':
        puppet.unpress()
        notice(
          bindings.reset()
            ? 'Atalhos originais restaurados.'
            : 'Alterações válidas apenas nesta sessão.',
        )
        if (cameras.book.releaseConflicts())
          notice('Gestos restaurados. Use Alt + número nas câmeras que compartilhavam essas teclas.')
        updateMicrophone()
        refresh()
        break
      case 'listen':
        void puppet.activate()
        break
      case 'preview':
        puppet.preview()
        break
      case 'include':
        if (!capture.active && puppet.connected)
          puppet.settings.includeVoice = !puppet.settings.includeVoice
        refresh()
        break
      case 'autogesture':
        puppet.settings.autoGesture = !puppet.settings.autoGesture
        refresh()
        break
      case 'repertoire':
        repertoire = +val
        refresh(true)
        break
      case 'pose':
        director.pose(+val)
        refresh()
        break
      case 'mocap':
        if (performer.active === +val) performer.stop()
        else {
          director.stop()
          performer.play(+val)
          if (nav.sitting) notice('A captura começa quando o personagem estiver de pé.')
        }
        refresh()
        break
      case 'importTake':
        importTake()
        break
      case 'gesture':
        performer.stop()
        director.play(+val)
        break
      case 'repeat':
        director.settings.repeat = !director.settings.repeat
        refresh()
        break
      case 'run':
        performer.stop()
        director.run()
        break
      case 'stop':
        director.stop()
        if (performer.active >= 0) {
          performer.stop()
          refresh()
        }
        break
      case 'emotes':
      case 'puppet':
      case 'help':
      case 'wardrobe':
      case 'camera':
        if (clean) setClean(false)
        toggle(key)
        break
      case 'close':
        route('')
        break
      case 'hide':
        setClean(!clean)
        break
      case 'audio': {
        const on = sound.toggle(),
          el = $('[data-action=audio]')
        el.innerHTML = icon(on ? 'audio' : 'mute')
        el.setAttribute('aria-label', on ? 'Silenciar' : 'Ativar som ambiente')
        el.classList.toggle('active', on)
        break
      }
      case 'fullscreen':
        if (document.fullscreenElement) void document.exitFullscreen()
        else if (document.documentElement.requestFullscreen)
          void document.documentElement
            .requestFullscreen()
            .catch(() => notice('Use F11 para tela cheia.'))
        else notice('Use o modo de tela cheia do navegador.')
        break
      case 'reset':
        fittingCue = false
        director.stop()
        director.pose(0)
        nav.reset()
        root.position.copy(initialPosition)
        root.rotation.y = -0.085
        turn = undefined
        queuedMark = -1
        film.angle = -34
        film.focus = 0
        rig.reset()
        route('')
        break
      case 'next':
        changeCamera((rig.mode + 1) % shots.length)
        break
      case 'prev':
        changeCamera((rig.mode + shots.length - 1) % shots.length)
        break
      case 'shot':
        changeCamera(+val)
        break
      case 'sit':
        sit()
        break
      case 'mark':
        mark(+val)
        break
      case 'interact':
        if (nav.seat !== -1 || !zone()) sit()
        else toggle('wardrobe')
        break
      case 'wear':
        select(val as keyof Wardrobe, +extra)
        break
      case 'adjust':
        if (look.tie === 6) look.tie = 0
        setLook(look, true, false)
        break
      case 'saveLook':
        saved = { ...look }
        try {
          localStorage.setItem('bellori-look', JSON.stringify(saved))
          notice('Traje salvo neste navegador.')
        } catch {
          notice('Traje salvo para esta sessão.')
        }
        refresh()
        break
      case 'loadLook':
        if (saved) setLook(saved, false)
        break
      case 'original':
        setLook(defaults, false)
        break
      case 'photo':
        capture.photo()
        break
      case 'record':
        if (!capture.active && panelName) route('')
        capture.video(puppet.voice)
        break
      case 'dust':
        film.particles = !film.particles
        refresh()
        break
      case 'mood':
        film.mood = +val
        refresh()
        break
      case 'quality':
        if (capture.active) {
          notice('Encerre a gravação antes de alterar a resolução.')
          return
        }
        film.quality = [0.7, 1, 1.4][+val]
        resize()
        refresh()
        break
      case 'gaze':
        rig.settings.follow = !rig.settings.follow
        refresh()
        break
      case 'orbit':
        if (rig.mode >= 5) changeCamera(2)
        rig.orbit = !rig.orbit
        refresh()
        break
      case 'saveA':
      case 'saveB':
        rig.save(key === 'saveA' ? 'a' : 'b')
        refresh()
        break
      case 'play':
        if (!rig.play()) notice('Salve os enquadramentos A e B primeiro.')
        else route('')
        break
    }
  }
  initUI()
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-action]')
    if (b?.dataset.action) {
      b.blur()
      action(b.dataset.action)
    }
  })
  content.addEventListener('change', (e) => {
    if (e.target instanceof HTMLInputElement && cameras.numberChanged(e.target)) return
    const input = e.target as HTMLSelectElement
    const { seqPose, seqGesture, seqTrigger } = input.dataset
    const step = seqPose ?? seqGesture ?? seqTrigger
    if (step !== undefined) {
      const field = seqPose !== undefined ? 'pose' : seqGesture !== undefined ? 'gesture' : 'trigger'
      const saved = cameras.sequence.assignActing(Number(step), field, input.value)
      if (saved === false) notice('Atuação válida apenas nesta sessão.')
      input.blur()
      refresh()
      return
    }
    const cue = input.dataset.cue
    if (cue === 'onVoice' || cue === 'onSit') {
      director.settings[cue] = +input.value
      if (!director.save()) notice('Associação válida apenas nesta sessão.')
      input.blur()
      return
    }
    if (input.dataset.slot === undefined) return
    if (!director.assign(+input.dataset.slot, +input.value)) notice('Atalho válido apenas nesta sessão.')
    input.blur()
  })
  content.addEventListener('input', (e) => {
    const input = e.target as HTMLInputElement
    if (input.type !== 'range') return
    const k = input.dataset.key!,
      v = input.valueAsNumber
    if (k === 'blur' || k === 'focus') rig.releaseMemory()
    if (k === 'blend') {
      cameras.book.data.seconds = v
      if (!cameras.book.persist()) notice('Duração válida apenas nesta sessão.')
    } else if (k === 'rate' || k === 'transition') {
      director.settings[k === 'rate' ? 'speed' : 'transition'] = v
      director.save()
    } else if (k === 'sensitivity') puppet.settings.sensitivity = v
    else if (k === 'lens' || k === 'height') rig[k] = v
    else if (k === 'speed' || k === 'duration' || k === 'orbitSpeed') rig.settings[k] = v
    else if (
      k === 'exposure' ||
      k === 'blur' ||
      k === 'focus' ||
      k === 'key' ||
      k === 'angle' ||
      k === 'elevation' ||
      k === 'volume' ||
      k === 'bloom' ||
      k === 'grade'
    )
      film[k] = v
    input.parentElement!.querySelector('output')!.textContent = format(k, v, input.dataset.unit || '')
  })
  const shortcuts: Record<string, string> = {
    KeyX: 'emotes',
    KeyJ: 'puppet',
    KeyY: 'run',
    KeyZ: 'stop',
    KeyV: 'wardrobe',
    KeyC: 'next',
    KeyE: 'interact',
    KeyP: 'photo',
    KeyR: 'record',
    KeyT: 'play',
    KeyH: 'hide',
    KeyF: 'fullscreen',
    KeyM: 'camera',
    KeyB: 'gaze',
    KeyG: 'adjust',
    KeyO: 'audio',
    Slash: 'help',
    F1: 'help',
  }
  addEventListener('keydown', (e) => {
    if (pending < 0 && cameras.handleKey(e)) {
      guide = false
      return
    }
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return
    if (pending >= 0) {
      if (e.code === 'Tab') {
        pending = -1
        refresh()
        return
      }
      e.preventDefault()
      if (e.repeat || e.code.startsWith('Shift')) return
      if (e.code === 'Escape') {
        pending = -1
        refresh()
        notice('Alteração cancelada.')
        return
      }
      if (cameras.book.lookup(e.code, e.shiftKey) >= 0) {
        notice('Atalho de câmera em uso. Altere em M → Minhas câmeras.')
        return
      }
      const id = pending,
        code = (e.shiftKey ? 'Shift+' : '') + e.code,
        other = bindings.id(code)
      const result = bindings.assign(id, code)
      if (result === 'reserved' || result === 'voice') {
        notice(
          result === 'voice'
            ? 'Tecla de fala em uso. Altere em J.'
            : 'Tecla reservada. Tente outra ou Esc.',
        )
        return
      }
      pending = -1
      updateMicrophone()
      refresh()
      const name = id === TALK ? 'Fala' : gestures[id]
      const change = name + ' · ' + bindings.display(id)
      notice(
        result === 'temporary'
          ? 'Atalho válido apenas nesta sessão.'
          : result === 'swapped'
            ? change + '   /   ' + gestures[other] + ' · ' + bindings.display(other)
            : change,
      )
      return
    }
    if (e.target instanceof HTMLSelectElement && e.code !== 'Escape') return
    if (e.target instanceof HTMLInputElement && e.code.startsWith('Arrow')) return
    if (e.target instanceof HTMLButtonElement && e.code === 'Space') return
    const shifted = e.shiftKey ? bindings.id('Shift+' + e.code) : -1
    const binding = shifted >= 0 ? shifted : bindings.id(e.code)
    if (binding >= 0) {
      e.preventDefault()
      if (e.repeat) return
      guide = false
      if (binding === TALK) puppet.press()
      else {
        performer.stop()
        director.play(binding)
      }
      return
    }
    if (e.shiftKey && /^Digit[1-6]$/.test(e.code)) {
      e.preventDefault()
      if (!e.repeat) {
        performer.stop()
        director.play(director.settings.slots[+e.code.slice(-1) - 1])
      }
      return
    }
    keys.add(e.code)
    if (e.repeat) return
    if (e.code === 'Escape') {
      if (clean) setClean(false)
      else if (panelName) route('')
      else if (rig.mode >= 5 || rig.orbit) changeCamera(0)
      else nav.cancel()
      return
    }
    if (/^Digit[1-7]$/.test(e.code)) {
      changeCamera(+e.code.slice(-1) - 1)
      return
    }
    if (rig.mode === 5 && e.code === 'KeyE') return
    if (shortcuts[e.code]) {
      e.preventDefault()
      action(shortcuts[e.code])
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
      guide = false
      if (panelName === 'wardrobe' || panelName === 'help') route('')
    }
  })
  addEventListener('keyup', (e) => {
    keys.delete(e.code)
    if (e.code === bindings.talkCode) puppet.unpress()
  })
  function clearControls() {
    cameras.cancelKey()
    keys.clear()
    if (pending >= 0) {
      pending = -1
      refresh()
    }
  }
  addEventListener('blur', clearControls)
  document.addEventListener('visibilitychange', () => {
    last = 0
    if (document.hidden) clearControls()
  })
  const ray = new T.Raycaster()
  const chairBoxes = chairs.map((c) =>
    new T.Box3().setFromCenterAndSize(c.position.clone().setY(0.51), new V(1.1, 1.02, 1.09)),
  )
  const wardrobeBox = new T.Box3(new V(-4.95, 0.25, -4), new V(4.94, 2.41, -3.15))
  const ground = new T.Plane(new V(0, 1, 0), 0)
  function pick(x: number, y: number) {
    if (panelName || rig.mode === 5) return
    ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), cam)
    const point = new V()
    const hits = chairBoxes
      .map((b, i) => ({
        i,
        d: ray.ray.intersectBox(b, point) ? cam.position.distanceTo(point) : Infinity,
      }))
      .sort((a, b) => a.d - b.d)
    if (hits[0].d < Infinity) {
      mark(3 + hits[0].i)
      return
    }
    if (ray.ray.intersectBox(wardrobeBox, point) && nav.seat === -1) {
      action('wardrobe')
      return
    }
    const now = performance.now()
    if (now - clickedTime < 420 && nav.seat === -1 && ray.ray.intersectPlane(ground, point)) {
      turn = undefined
      fittingCue = false
      if (!nav.walk(point)) notice('Escolha um ponto livre no chão.')
    }
    clickedTime = now
  }
  let press: { x: number; y: number; pan: boolean; delta: number } | undefined
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId)
    press = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey, delta: 0 }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!press || !canvas.hasPointerCapture(e.pointerId)) return
    const dx = e.clientX - press.x,
      dy = e.clientY - press.y
    press.delta += Math.abs(dx) + Math.abs(dy)
    if (press.delta > 3) {
      guide = false
      rig.drag(dx, dy, press.pan)
    }
    press.x = e.clientX
    press.y = e.clientY
  })
  canvas.addEventListener('pointerup', (e) => {
    if (press && press.delta < 4 && !press.pan) pick(e.clientX, e.clientY)
    press = undefined
  })
  canvas.addEventListener('pointercancel', () => (press = undefined))
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      rig.zoom(e.deltaY)
      guide = false
    },
    { passive: false },
  )
  function updateUI() {
    cameras.update()
    const pose = String(director.activePose),
      gesture = String(director.active)
    if (sequenceStatus.dataset.pose !== pose || sequenceStatus.dataset.gesture !== gesture) {
      sequenceStatus.dataset.pose = pose
      sequenceStatus.dataset.gesture = gesture
      sequenceStatus.title = [
        poses[director.activePose],
        gestures[director.active],
        'Sequência · Shift + 7',
      ]
        .filter(Boolean)
        .join(' · ')
    }
    seatText.textContent = nav.seat === -1 ? 'Sentar' : nav.moving ? 'Cancelar' : 'Levantar'
    const context = $('#context')
    const near =
      nav.seat < 0 && (zone() || chairs.some((c) => root.position.distanceTo(c.position) < 1.52))
    context.hidden = !near || nav.moving || rig.mode === 5
    $('#context span').textContent = zone() ? 'Escolher figurino' : 'Sentar na poltrona'
    $('#guide').style.opacity = guide && time < 4.8 && context.hidden ? '1' : '0'
    performanceUI()
    capture.tick()
  }
  const k = (code: string) => Number(keys.has(code))
  function advance(dt: number, cameraTime = dt) {
    time += dt
    if (queuedMark >= 0 && nav.seat < 0) {
      const m = queuedMark
      queuedMark = -1
      mark(m)
    }
    const dir = new V()
    if (rig.mode !== 5 && !rig.playing) {
      dir.set(k('KeyD') - k('KeyA'), 0, k('KeyS') - k('KeyW'))
      if (dir.lengthSq() > 0) {
        if ((rig.mode === 2 || rig.mode === 3) && !capture.active && nav.seat < 0) changeCamera(0)
        turn = undefined
        fittingCue = false
        queuedMark = -1
        const yaw = rig.mode === 6 ? new T.Euler().setFromQuaternion(cam.quaternion, 'YXZ').y : rig.angle
        dir
          .normalize()
          .multiplyScalar(k('ShiftLeft') || k('ShiftRight') ? 1.88 : 1.29)
          .applyAxisAngle(new V(0, 1, 0), yaw)
      }
    }
    nav.update(dt, dir, turn)
    if (turn !== undefined && Math.abs(deltaAngle(root.rotation.y, turn)) < 0.0005) turn = undefined
    let tie = 0,
      dress = 0
    if (trick) {
      trick.elapsed += dt
      const t = Math.max(0, Math.min(1, trick.elapsed / trick.length))
      if (trick.isTie) tie = t
      else dress = t
      if (t >= (trick.isTie ? 0.55 : 0.39) && !trick.switched) {
        actor.wear(trick.target)
        dressed = { ...trick.target }
        trick.switched = true
        sound.cloth()
      }
      if (t >= 1) {
        trick = null
        tie = dress = 0
        if (queuedLook) {
          beginChange(queuedLook.next, queuedLook.isTie)
          queuedLook = null
        }
      }
    }
    const relative = cam.position.clone().sub(root.position)
    const facing = deltaAngle(root.rotation.y, Math.atan2(relative.x, relative.z))
    const follow = rig.settings.follow && !nav.moving && Math.abs(facing) < 1.47
    const elevation = Math.atan2(
      1.7 - nav.pose.sit * 0.41 - relative.y,
      Math.hypot(relative.x, relative.z),
    )
    gaze = T.MathUtils.damp(gaze, follow ? T.MathUtils.clamp(facing * 0.84, -0.65, 0.65) : 0, 6, dt)
    tilt = T.MathUtils.damp(
      tilt,
      follow ? T.MathUtils.clamp(elevation - 0.064, -0.23, 0.23) : 0,
      5.5,
      dt,
    )
    const voice = puppet.tick(dt)
    cameras.sequence.tick(cameraTime, puppet.status === 'listening', voice.level)
    director.stage(cameras.sequence.cue)
    const body = director.update(
      dt,
      nav.pose.sit,
      nav.pose.walk,
      Number(!!trick),
      voice.level,
      voice.stress,
      puppet.settings.autoGesture,
    )
    head.userData.blink(time)
    head.userData.speak({ ...voice, smile: body.smile, brow: body.brow })
    const free = !nav.moving && nav.pose.walk < 0.01 && nav.pose.sit < 0.01 && !trick
    const mocap = performer.update(dt, free, director.settings.speed)
    actor.update({ ...nav.pose, mocap, time, tie, dress, gaze, tilt, hands: director.hands, body })
    lights(time, root.position, nav.pose.sit)
    rig.update(dt, nav.pose.sit, keys, panel, capture.active)
  }
  function frame(stamp: number) {
    // Keep cuts aligned with recorded time even on a slow GPU. Body physics
    // still uses capped substeps. Do not skip through a take after a hidden tab.
    const elapsed = last ? Math.max(0, (stamp - last) / 1000) : 1 / 60
    let delta = Math.min(0.35, elapsed)
    const rate = delta > 0 ? elapsed / delta : 1
    last = stamp
    while (delta > 0) {
      const dt = Math.min(0.033, delta)
      advance(dt, document.hidden ? 0 : dt * rate)
      delta -= dt
    }
    updateUI()
    renderer.info.reset()
    post.render(time, rig.focus)
    requestAnimationFrame(frame)
  }
  await loaded
  await post.prepare()
  advance(0.016)
  updateUI()
  post.render(time, rig.focus)
  veil.style.opacity = '0'
  setTimeout(() => (veil.hidden = true), 660)
  requestAnimationFrame(frame)
}
requestAnimationFrame(() =>
  start().catch((e) => {
    console.error(e)
    $('#veil p').textContent = e.message || 'Não foi possível abrir a cena.'
  }),
)
