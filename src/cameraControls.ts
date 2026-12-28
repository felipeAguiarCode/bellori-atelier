import { createMemories, cameraName } from './memories'
import type { Bindings } from './bindings'
import { type createRig, shots } from './camera'
import { type CameraEditor, notice, $, showSequenceStatus, drawSequenceRail } from './ui'
import { createSequence } from './sequence'

export function createCameraControls(
  rig: ReturnType<typeof createRig>,
  keys: Bindings,
  preview: () => string,
  refresh: (reset?: boolean) => void,
  open: () => void,
  cancelInput: () => void,
) {
  const book = createMemories(keys)
  const sequence = createSequence(book, rig)
  const editor: CameraEditor = { open: false, sequence: false, edit: -1, confirm: '', pending: -1 }
  const s = book.data
  const hud = $('#shot')
  const name = $('#shotName')
  function closeEdit() {
    editor.pending = editor.edit = -1
    editor.confirm = ''
  }
  function tab(saved: boolean, timeline = false) {
    editor.sequence = timeline
    editor.open = saved
    closeEdit()
    refresh(true)
  }
  function status(ok: boolean, message: string) {
    notice(ok ? message : 'Alteração válida apenas nesta sessão.')
  }
  function store(i: number, replace = false) {
    if (i < 0) {
      notice('As nove posições estão ocupadas. Edite uma delas para substituir.')
      return
    }
    const before = s.slots[i]
    if (before && !replace) {
      editor.edit = i
      editor.confirm = 'update'
      refresh()
      return
    }
    const title = before?.name || shots[rig.mode]
    const frame = rig.snapshot()
    if (before && sequence.plan.steps.some((step) => step.camera === i)) sequence.stop()
    const ok = book.store(i, title, frame, preview())
    if (i === rig.memory && rig.switching) rig.releaseMemory()
    closeEdit()
    refresh()
    status(ok, 'Câmera ' + (i + 1) + ' salva · ' + book.hint(i) + ' ou Alt+' + (i + 1))
  }
  function take(i: number) {
    const current = s.slots[i]
    if (!current) {
      notice('Posição ' + (i + 1) + ' livre. Salve em M → Minhas câmeras.')
      return
    }
    closeEdit()
    sequence.stop()
    rig.recall(current.frame, s.smooth ? s.seconds : 0, i)
    refresh()
    update()
  }
  function change(smooth: boolean) {
    s.smooth = smooth
    status(
      book.persist(),
      smooth ? 'Transição suave · ' + s.seconds.toFixed(1).replace('.', ',') + ' s' : 'Corte seco',
    )
    refresh()
  }
  function numberChanged(input: HTMLInputElement) {
    const hold = input.dataset.seqHold
    const id = hold ?? input.dataset.seqDuration
    if (id === undefined) return false
    const step = sequence.plan.steps[+id]
    if (!step) return true
    const result = sequence.edit(
      hold !== undefined ? 'seqHold' : 'seqDuration',
      +id,
      input.valueAsNumber,
    )
    input.value = String(hold !== undefined ? step.hold : step.duration)
    if (result === false) notice('Duração válida apenas nesta sessão.')
    drawSequenceRail(sequence)
    showSequenceStatus(sequence, editor.sequence)
    return true
  }
  function action(command: string, i: number) {
    if (editor.pending !== -1 && command !== 'camkey') {
      editor.pending = -1
      refresh()
    }
    if (command.startsWith('seq')) {
      if (command === 'seqToggle' || command === 'seqStop') {
        if (command === 'seqStop') sequence.stop()
        else if (!sequence.plan.steps.length) {
          open()
          tab(false, true)
          notice('Adicione um plano para iniciar a sequência.')
          return true
        } else {
          sequence.toggle()
          if (sequence.state === 'waiting')
            notice('Segure ' + keys.talkLabel + ' e fale para mover a câmera.')
        }
        update()
        return true
      }
      const saved = sequence.edit(command, i)
      if (saved === false) notice('Sequência válida apenas nesta sessão.')
      refresh()
      if (command === 'seqUp' || command === 'seqDown') {
        const destination = i + (command === 'seqUp' ? -1 : 1)
        document
          .querySelector('[data-seq-row="' + destination + '"]')
          ?.scrollIntoView({ block: 'nearest' })
      }
      return true
    }
    switch (command) {
      case 'timeline':
        open()
        tab(false, true)
        break
      case 'controls':
        tab(false)
        break
      case 'bank':
        tab(true)
        break
      case 'cut':
      case 'smooth':
        change(command === 'smooth')
        break
      case 'storeNext':
        store(book.free)
        break
      case 'store':
        store(i)
        break
      case 'take':
        take(i)
        break
      case 'camkey':
        cancelInput()
        editor.pending = editor.pending === i ? -1 : i
        editor.confirm = ''
        refresh()
        if (editor.pending >= 0) notice('Pressione uma tecla livre ou Shift + letra. Esc cancela.')
        break
      case 'editcam':
        editor.edit = editor.edit === i ? -1 : i
        editor.confirm = ''
        refresh()
        if (editor.edit === i)
          document.querySelector('[data-rename]')?.scrollIntoView({ block: 'nearest' })
        break
      case 'rename': {
        const el = $<HTMLInputElement>('[data-rename]')
        const value = cameraName(el.value)
        if (!value) {
          notice('Digite um nome para a câmera.')
          el.focus()
          break
        }
        status(book.rename(i, value), 'Câmera renomeada.')
        closeEdit()
        refresh()
        break
      }
      case 'delete':
      case 'update':
        editor.edit = i
        editor.confirm = command
        refresh()
        break
      case 'cancelCam':
        editor.confirm = ''
        refresh()
        break
      case 'replace':
        if (editor.confirm === 'update' && editor.edit === i) store(i, true)
        break
      case 'erase':
        if (editor.confirm === 'delete' && editor.edit === i) {
          if (sequence.plan.steps.some((step) => step.camera === i)) sequence.stop()
          if (rig.memory === i) rig.releaseMemory()
          status(book.erase(i), 'Posição ' + (i + 1) + ' liberada.')
          closeEdit()
          refresh()
        }
        break
      default:
        return false
    }
    return true
  }
  function cancelKey() {
    if (editor.pending < 0) return
    editor.pending = -1
    refresh()
  }
  function handleKey(e: KeyboardEvent) {
    if (
      e.target instanceof HTMLInputElement &&
      e.target.type === 'number' &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey &&
      e.shiftKey &&
      /^Digit[789]$/.test(e.code)
    ) {
      e.target.blur()
    } else if (e.target instanceof HTMLInputElement && e.target.type === 'number') {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault()
        if (e.key === 'Escape') {
          const id = Number(e.target.dataset.seqHold ?? e.target.dataset.seqDuration)
          const step = sequence.plan.steps[id]
          if (step)
            e.target.value = String(e.target.dataset.seqHold !== undefined ? step.hold : step.duration)
        }
        e.target.blur()
      }
      return true
    }
    if (e.target instanceof HTMLInputElement && e.target.dataset.rename !== undefined) {
      if (e.code === 'Escape') {
        e.preventDefault()
        closeEdit()
        refresh()
      } else if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        action('rename', +e.target.dataset.rename)
      }
      return true
    }
    if (e.ctrlKey || e.metaKey || e.isComposing) return false
    const key = e.code
    if (editor.pending >= 0) {
      if (key === 'Tab') {
        cancelKey()
        return true
      }
      e.preventDefault()
      if (e.repeat || e.altKey || key.startsWith('Shift')) return true
      if (key === 'Escape') {
        cancelKey()
        return true
      }
      const i = editor.pending
      const code = key === 'Delete' || key === 'Backspace' ? '' : (e.shiftKey ? 'Shift+' : '') + key
      const changed = book.assign(i, code)
      if (changed === 'reserved') {
        notice('Tecla em uso ou reservada. Tente Shift + letra.')
        return true
      }
      cancelKey()
      const message = changed === 'swapped' ? 'Atalhos trocados. ' : ''
      status(changed !== 'temporary', message + 'Câmera ' + (i + 1) + ' · ' + book.hint(i))
      return true
    }
    if (e.target instanceof HTMLSelectElement) return false
    if (e.target instanceof HTMLInputElement && key.startsWith('Arrow')) return false
    if (!e.altKey && e.shiftKey && /^Digit[789]$/.test(key)) {
      e.preventDefault()
      if (!e.repeat)
        action(key === 'Digit7' ? 'timeline' : key === 'Digit8' ? 'seqToggle' : 'seqStop', -1)
      return true
    }
    if (!e.altKey && e.shiftKey && (key === 'KeyC' || key === 'KeyM' || key === 'Enter')) {
      e.preventDefault()
      if (e.repeat) return true
      if (key === 'KeyM') {
        open()
        tab(true)
      }
      if (key === 'KeyC') change(!s.smooth)
      if (key === 'Enter') store(book.free)
      return true
    }
    const index = book.lookup(key, e.shiftKey, e.altKey)
    if (index < 0) return false
    e.preventDefault()
    if (!e.repeat) take(index)
    return true
  }
  let wasSwitching = false
  function update() {
    showSequenceStatus(sequence, editor.sequence)
    const i = rig.memory
    const saved = s.slots[i]
    const active = saved?.name || shots[rig.mode]
    name.textContent = active
    name.title = saved ? active + ' · ' + book.hint(i) + ' · Alt+' + (i + 1) : active
    hud.dataset.memory = String(i)
    hud.dataset.switching = String(rig.switching)
    $('#index').textContent = saved ? 'C' + (i + 1) : String(rig.mode + 1).padStart(2, '0')
    $('#lens').textContent = rig.lens + ' MM'
    if (editor.open) {
      document.querySelectorAll<HTMLElement>('[data-cam]').forEach((row) => {
        const on = Number(row.dataset.cam) === i
        row.classList.toggle('chosen', on)
        if (on) row.style.setProperty('--progress', rig.progress * 100 + '%')
      })
    } else if (!editor.sequence && wasSwitching && !rig.switching && i >= 0) refresh()
    wasSwitching = rig.switching
  }
  return { book, sequence, numberChanged, editor, update, action, handleKey, cancelKey, closeEdit }
}
