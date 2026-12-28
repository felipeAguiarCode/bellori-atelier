import { getTotal, getTravel, HOLD, MOVE, MAX_STEPS, type Sequence, type Step } from './sequence'
import type { Memories } from './memories'
import { wardrobe, type Wardrobe } from './actor'
import { shots, type createRig } from './camera'
import { film } from './film'
import type { Performer } from './mocap'
import { gestures, poses, type createDirector } from './performance'
import type { createPuppet } from './puppet'
import { TALK, type Bindings } from './bindings'
const paths: Record<string, string> = {
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  puppet: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4m-4 0h8',
  emotes:
    'M7 11V5a1.5 1.5 0 0 1 3 0v5-6.5a1.5 1.5 0 0 1 3 0V10 5a1.5 1.5 0 0 1 3 0v6-3.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-.4c-2.9 0-4.4-1.4-6.1-4L2 12a1.6 1.6 0 0 1 2.5-1.8L7 13Z',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.8c-1 .5-1 1.2-1 2.2M12 17h.01',
  fullscreen: 'M3 9V4h5M16 4h5v5M21 15v5h-5M3 15v5h5',
  hide: 'M2 12Q12 -3 22 12Q12 27 2 12ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  mute: 'M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5',
  audio: 'M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6M19 6q6 6 0 12',
  wardrobe:
    'M9.8 6.5a2.3 2.3 0 1 1 3.6 1.9q-1.4.8-1.4 2.1L2.6 17a1 1 0 0 0 .6 1.8h17.6a1 1 0 0 0 .6-1.8L12 10.5',
  sit: 'M5 10V7q0-3 3-3h8q3 0 3 3v3M7 14h10v-1a2.5 2.5 0 1 1 5 0v3a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-3a2.5 2.5 0 1 1 5 0ZM5 19v2m14-2v2',
  camera: 'M3 5h11q1 0 1 1v12q0 1-1 1H3q-1 0-1-1V6Q2 5 3 5ZM15 10l7-4v12l-7-4',
  photo: 'M4 7h3l2-3h6l2 3h3q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  prev: 'M14.5 6l-6 6 6 6',
  next: 'M9.5 6l6 6-6 6',
  close: 'M6 6l12 12M6 18 18 6',
}
export const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!
export function icon(k: string) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" aria-hidden="true"><path d="' +
    paths[k] +
    '"/></svg>'
  )
}
export function initUI() {
  document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((b) => {
    const name = b.dataset.action!
    if (name in paths && b.id !== 'shotName')
      b.insertAdjacentHTML('afterbegin', icon(name === 'audio' ? 'mute' : name))
  })
}
let timer = 0
export function notice(message: string) {
  clearTimeout(timer)
  $('#toast').hidden = false
  $('#toast').textContent = message
  timer = window.setTimeout(() => ($('#toast').hidden = true), 2700)
}
function button(action: string, label: string, active = false, disabled = false) {
  return (
    '<button data-action="' +
    action +
    '" class="' +
    (active ? 'active' : '') +
    '" ' +
    (disabled ? 'disabled' : '') +
    '>' +
    label +
    '</button>'
  )
}
function field(heading: string, text: string) {
  return '<fieldset><legend>' + heading + '</legend>' + text + '</fieldset>'
}
const row = (...items: string[]) => '<div class="btns">' + items.join('') + '</div>'
function slider(
  key: string,
  name: string,
  value: number,
  min: number,
  max: number,
  step: number,
  unit = '',
) {
  return (
    '<label class="slider">' +
    name +
    '<output>' +
    format(key, value, unit) +
    '</output><input type="range" aria-label="' +
    name +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    value +
    '" data-key="' +
    key +
    '" data-unit="' +
    unit +
    '"></label>'
  )
}
export function format(key: string, v: number, unit: string) {
  if (key === 'focus' && !v) return 'Automático'
  return +v.toFixed(2) + unit
}
const labels = { jacket: 'Paletó', pants: 'Calça', shirt: 'Camisa', tie: 'Gravata', knot: 'Tipo de nó' }
export function wardrobeView(w: Wardrobe, hasSave: boolean) {
  const options = (Object.keys(labels) as (keyof Wardrobe)[])
    .map((key) => {
      const i = w[key],
        values = wardrobe[key]
      if (key === 'knot')
        return field(
          labels[key],
          row(
            ...values.map(({ name }, j) =>
              button('wear-' + key + '-' + j, name, j === i && w.tie !== 6),
            ),
          ),
        )
      const swatches = values
        .map(({ name, color }, j) => {
          const style = name.startsWith('Sem ')
            ? 'linear-gradient(135deg,#363331 47%,#cbb89c 48%,#cbb89c 52%,#363331 53%)'
            : name.includes('Risca')
              ? 'repeating-linear-gradient(90deg,' + color + ' 0 5px,#a6a099 5px 6px)'
              : name.includes('Regimental')
                ? 'repeating-linear-gradient(135deg,' + color + ' 0 7px,#ccb58c 7px 10px)'
                : name.includes('Príncipe')
                  ? 'repeating-linear-gradient(45deg,' + color + ' 0 4px,#50493d 4px 6px)'
                  : color
          return (
            '<button aria-label="' +
            name +
            '" title="' +
            name +
            '" data-action="wear-' +
            key +
            '-' +
            j +
            '" class="sw ' +
            (j === i ? 'active' : '') +
            '" style="--swatch:' +
            style +
            '"></button>'
          )
        })
        .join('')
      return (
        '<fieldset><div class="option"><strong>' +
        labels[key] +
        '</strong><em>' +
        values[i].name +
        '</em></div><div class="row">' +
        swatches +
        '</div></fieldset>'
      )
    })
    .join('')
  return (
    options +
    field(
      'Composição',
      row(
        button('saveLook', 'Salvar traje'),
        button('loadLook', 'Usar salvo', false, !hasSave),
        button('original', 'Original'),
      ),
    ) +
    '<button class="block gold" data-action="close">Concluir</button>'
  )
}
type Rig = ReturnType<typeof createRig>
export type CameraEditor = {
  open: boolean
  sequence: boolean
  edit: number
  confirm: '' | 'update' | 'delete'
  pending: number
}
const htmlText = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
function cameraTabs(editor: CameraEditor) {
  return (
    '<div class="btns switch camSwitch">' +
    button('controls', 'Direção', !editor.open && !editor.sequence) +
    button('bank', 'Minhas câmeras', editor.open) +
    button('timeline', 'Sequência', editor.sequence) +
    '</div>'
  )
}
function cameraRow(book: Memories, editor: CameraEditor, rig: Rig, i: number) {
  const slot = book.data.slots[i],
    on = rig.memory === i
  const n = String(i + 1).padStart(2, '0')
  const where = 'Alt+' + (i + 1)
  const title = slot ? htmlText(slot.name) : 'Posição ' + n
  const key =
    '<button class="rebind camKey ' +
    (editor.pending === i ? 'waiting' : '') +
    '" data-action="camkey-' +
    i +
    '" aria-label="Alterar atalho da câmera ' +
    n +
    '" title="Alterar atalho. ' +
    where +
    ' sempre funciona.">' +
    (editor.pending === i ? '…' : htmlText(book.hint(i))) +
    '</button>'
  if (!slot)
    return (
      '<div class="camRow vacant" data-cam="' +
      i +
      '"><button class="emptyCam" data-action="store-' +
      i +
      '"><b>' +
      n +
      '</b><span>+ Salvar aqui</span></button>' +
      key +
      '</div>'
    )
  let details = ''
  if (editor.edit === i) {
    const confirm = editor.confirm
    details =
      '<div class="camDetails">' +
      (confirm
        ? '<p>' +
          (confirm === 'delete'
            ? book.data.sequence.steps.some((step) => step.camera === i)
              ? 'Excluir este enquadramento e todas as suas ocorrências na sequência?'
              : 'Excluir este enquadramento?'
            : 'Substituir pelo enquadramento atual?') +
          '</p>' +
          row(
            button('cancelCam', 'Cancelar'),
            button(
              confirm === 'delete' ? 'erase-' + i : 'replace-' + i,
              confirm === 'delete' ? 'Excluir' : 'Substituir',
              true,
            ),
          )
        : '<div class="camRename"><input type="text" autocomplete="off" maxlength="24" aria-label="Nome da câmera ' +
          n +
          '" data-rename="' +
          i +
          '" value="' +
          title +
          '"><button data-action="rename-' +
          i +
          '">Renomear</button></div>' +
          row(button('update-' + i, 'Atualizar posição'), button('delete-' + i, 'Excluir')) +
          '<p>' +
          where +
          ' também chama esta câmera.</p>') +
      '</div>'
  }
  return (
    '<div class="camRow ' +
    (on ? 'chosen' : '') +
    '" data-cam="' +
    i +
    '">' +
    '<button class="camRecall" data-action="take-' +
    i +
    '" title="Usar ' +
    title +
    ' · ' +
    where +
    '"><span class="camPhoto">' +
    (slot.image ? '<img alt="" src="' + slot.image + '">' : '') +
    '<b>' +
    n +
    '</b></span><span class="camText"><strong>' +
    title +
    '</strong><small>' +
    Math.round(slot.frame.mm) +
    ' mm · ' +
    (slot.frame.auto ? 'Auto' : slot.frame.focus.toFixed(1).replace('.', ',') + ' m') +
    '</small></span></button>' +
    key +
    '<button class="moreCam" data-action="editcam-' +
    i +
    '" aria-expanded="' +
    (editor.edit === i) +
    '" aria-label="Editar câmera ' +
    n +
    '" title="Renomear, atualizar ou excluir">' +
    (editor.edit === i ? '×' : '•••') +
    '</button>' +
    details +
    '</div>'
  )
}
function savedCameras(r: Rig, book: Memories, editor: CameraEditor) {
  const s = book.data
  return (
    '<div class="camBank">' +
    '<button class="block gold saveCamera" data-action="storeNext" ' +
    (book.free < 0 ? 'disabled' : '') +
    '>' +
    (book.free < 0 ? 'Nove posições salvas' : 'Salvar enquadramento <kbd>⇧ Enter</kbd>') +
    '</button>' +
    field(
      'Troca de câmera',
      '<div class="btns cutType">' +
        button('cut', 'Corte seco', !s.smooth) +
        button('smooth', 'Suave', s.smooth) +
        '</div>' +
        (s.smooth ? slider('blend', 'Duração', s.seconds, 0.2, 8, 0.1, ' s') : '') +
        '<p><b>Shift + C</b> alterna o tipo de troca durante a gravação.</p>',
    ) +
    field(
      'Enquadramentos · ' + book.count + ' de 9',
      '<p class="cameraHint">Use <b>Alt + 1 a 9</b> ou o teclado numérico. Clique na tecla de cada câmera para trocar o atalho.</p>' +
        (editor.pending >= 0
          ? '<p class="keyHelp">Pressione uma tecla livre ou Shift + letra. Esc cancela. Delete libera o atalho extra.</p>'
          : '') +
        '<div class="camList">' +
        s.slots.map((_, i) => cameraRow(book, editor, r, i)).join('') +
        '</div>' +
        '<p>O enquadramento fica fixo no espaço. Para gravar, use a mesma proporção de janela em que você o salvou.</p>',
    ) +
    '</div>'
  )
}

function timeLabel(value: number) {
  const tenths = Math.max(0, Math.round(value * 10))
  const minutes = Math.floor(tenths / 600)
  const seconds = (tenths % 600) / 10
  if (!minutes) return String(seconds).replace('.', ',') + ' s'
  return minutes + ' min' + (seconds ? ' ' + String(seconds).replace('.', ',') + ' s' : '')
}
const serial = (i: number) => String(i + 1).padStart(2, '0')
const readyText = (sequence: Sequence) =>
  sequence.state === 'paused'
    ? 'Retomar'
    : sequence.active
      ? 'Pausar'
      : sequence.plan.mode === 'voice'
        ? 'Preparar'
        : 'Iniciar'

function seqNumber(key: 'hold' | 'duration', i: number, value: number) {
  const range = key === 'hold' ? HOLD : MOVE
  const label = key === 'hold' ? 'Tempo em cena' : 'Duração da transição'
  return `<label class="seqNumber" title="${label} · ${timeLabel(range.min)} a ${timeLabel(range.max)}">
   <input type="number" inputmode="decimal" aria-label="${label} do plano ${i + 1} em segundos" min="${range.min}" max="${range.max}" step="0.1" data-seq-${key}="${i}" value="${value}"><span>s</span></label>`
}
function actingFields(step: Step, i: number) {
  const option = (value: number | string, text: string, selected: number | string) =>
    `<option value="${value}"${selected === value ? ' selected' : ''}>${text}</option>`
  const select = (id: string, label: string, choices: string) =>
    `<label><span>${label}</span><select data-seq-${id}="${i}" aria-label="${label} do plano ${i + 1}">${choices}</select></label>`
  const pose =
    option(-1, 'Pose atual', step.pose) + poses.map((name, n) => option(n, name, step.pose)).join('')
  const gesture =
    option(-1, 'Padrão de fala', step.gesture) +
    option(-2, 'Sem gesto', step.gesture) +
    gestures.map((name, n) => option(n, name, step.gesture)).join('')
  const when =
    option('voice', 'Ao falar', step.trigger) +
    option('once', 'Uma vez ao entrar', step.trigger) +
    option('repeat', 'Repetir no plano', step.trigger)
  return `<div class="seqActing">
    ${select('pose', 'Pose', pose)}
    ${select('gesture', 'Gesto', gesture)}
    ${step.gesture >= 0 ? select('trigger', 'Executar', when) : ''}
  </div>`
}
function sequenceCard(book: Memories, sequence: Sequence, i: number) {
  const { steps, mode } = sequence.plan
  const step = steps[i]
  const slot = book.data.slots[step.camera]!
  const final = i === steps.length - 1
  const control = (action: string, help: string, path: string, disabled = false) =>
    `<button data-action="${action}-${i}" title="${help}" aria-label="${help} · plano ${i + 1}" ${disabled ? 'disabled' : ''}>${icon(path)}</button>`
  const link =
    final && mode === 'once'
      ? ''
      : `<div class="seqLink">
    <span>${final ? 'Volta' : 'Saída'}</span>
    <div class="btns">${button('seqCut-' + i, 'Corte', !step.smooth)}${button('seqSmooth-' + i, 'Suave', step.smooth)}</div>
    ${step.smooth ? seqNumber('duration', i, step.duration) : ''}
    </div>`
  return `<div class="seqCard" data-seq-row="${i}">
    <div class="seqHeading"><b>${serial(i)}</b><strong title="${htmlText(slot.name)}">${htmlText(slot.name)}</strong>
    ${control('seqUp', 'Mover para cima', 'up', i === 0)}
    ${control('seqDown', 'Mover para baixo', 'down', final)}
    ${control('seqRemove', 'Remover da sequência', 'close')}</div>
    <div class="seqHold"><span>Câm. ${step.camera + 1} · ${Math.round(slot.frame.mm)} mm</span><span>Em cena</span>${seqNumber('hold', i, step.hold)}</div>
    ${actingFields(step, i)}
    ${link}</div>`
}

function sequenceView(book: Memories, seq: Sequence, talkKey: string) {
  const { steps, mode } = seq.plan
  if (!book.count)
    return `<div class="seqEmpty">${icon('camera')}<h2>Seu primeiro plano</h2>
    <p>Ajuste a câmera no salão e pressione <b>Shift + Enter</b> para salvar o enquadramento. Repita de outro ângulo para criar uma troca.</p>
    <button class="block gold" data-action="storeNext">Salvar enquadramento atual</button></div>`
  const hint =
    mode === 'voice'
      ? `Com a sequência preparada, segure <b>${talkKey}</b> e fale. Solte para pausar. Fale de novo para retomar.`
      : mode === 'loop'
        ? 'O último plano volta ao primeiro. Escolha a transição em <b>Volta</b>.'
        : 'A sequência termina no último enquadramento.'
  const thumbs = book.data.slots
    .map((slot, i) => {
      if (!slot) return ''
      const title = htmlText(slot.name)
      return `<button data-action="seqAdd-${i}" data-seq-add="${i}" title="Adicionar ${title}" aria-label="Adicionar câmera ${i + 1} · ${title}" ${steps.length >= MAX_STEPS ? 'disabled' : ''}>
      <span class="camPhoto">${slot.image ? '<img alt="" src="' + slot.image + '">' : ''}<b>${serial(i)}</b><i>+</i></span><span>${title}</span>
    </button>`
    })
    .join('')
  const controls = `<div class="seqPlayback">
    <div class="btns seqModes">${button('seqOnce', 'Uma vez', mode === 'once')}${button('seqLoop', 'Loop', mode === 'loop')}${button('seqVoice', 'Loop ao falar', mode === 'voice')}</div>
    <p>${hint}</p>
    <div class="seqTransport">
      <button class="block gold" data-action="seqToggle" ${!steps.length ? 'disabled' : ''}><span id="seqPlay">${readyText(seq)}</span><kbd>⇧ 8</kbd></button>
      <button class="block" data-action="seqStop" ${!seq.active ? 'disabled' : ''}>Parar <kbd>⇧ 9</kbd></button>
    </div>
    <div class="seqReadout"><span id="seqInfo"></span><span id="seqClock"></span></div>
    <div id="seqRail"></div>
  </div>`
  const add = field(
    'Adicionar plano',
    `<div class="seqSources">${thumbs}</div>
      <p>${steps.length >= MAX_STEPS ? 'Limite de ' + MAX_STEPS + ' planos. Remova um para adicionar outro.' : 'Clique para adicionar. Repita a câmera se quiser.'}</p>`,
  )
  const lineup = !steps.length
    ? ''
    : field(
        'Sequência · ' + steps.length + (steps.length === 1 ? ' plano' : ' planos'),
        '<p class="seqHint">Defina a pose e o gesto de cada plano. O padrão de fala segue suas opções em J.</p><div class="seqList">' +
          steps.map((_, i) => sequenceCard(book, seq, i)).join('') +
          '</div>',
      )
  return `<div class="sequenceEditor">${controls}${add}${lineup}</div>`
}

export function drawSequenceRail(seq: Sequence) {
  const rail = document.getElementById('seqRail')
  if (!rail) return
  rail.innerHTML = seq.plan.steps
    .map((step, i) => {
      const travel = getTravel(seq.plan, i)
      return (
        `<i style="flex:${step.hold}" title="Plano ${i + 1} · ${timeLabel(step.hold)}"></i>` +
        (travel
          ? `<i class="travel" title="Transição · ${timeLabel(travel)}" style="flex:${travel}"></i>`
          : '')
      )
    })
    .join('')
}

export function showSequenceStatus(seq: Sequence, editing: boolean) {
  const hud = $('#sequenceStatus')
  const { state, phase, index, plan, remaining } = seq
  const moving = phase === 'move'
  const label =
    state === 'waiting'
      ? 'Aguardando voz'
      : state === 'paused'
        ? 'Em pausa'
        : state === 'ended'
          ? 'Concluída'
          : state === 'idle'
            ? 'Duração'
            : moving
              ? 'Transição'
              : 'Plano'
  const position = serial(index) + '/' + serial(plan.steps.length - 1)
  const short = label + ' · ' + position + ' · ' + timeLabel(Math.ceil(remaining * 10 - 1e-8) / 10)
  hud.hidden = !seq.active
  hud.dataset.state = state
  hud.dataset.phase = phase
  hud.dataset.index = String(index)
  hud.dataset.remaining = remaining.toFixed(4)
  if (seq.active && hud.textContent !== short) hud.textContent = short
  if (!editing || !document.getElementById('seqPlay')) return
  const total = getTotal(plan)
  const progress = seq.elapsed
  const stamp = (t: number) => {
    const ticks = Math.round(t * 10)
    return (
      Math.floor(ticks / 600) +
      ':' +
      String(Math.floor((ticks % 600) / 10)).padStart(2, '0') +
      ',' +
      (ticks % 10)
    )
  }
  const clock = seq.active ? stamp(progress) + ' / ' + stamp(total) : timeLabel(total)
  const info = seq.active
    ? label + ' · ' + position
    : state === 'idle'
      ? plan.steps.length + (plan.steps.length === 1 ? ' plano' : ' planos')
      : label
  const setText = (id: string, value: string) => {
    const node = $(id)
    if (node.textContent !== value) node.textContent = value
  }
  setText('#seqInfo', info)
  setText('#seqClock', clock)
  setText('#seqPlay', readyText(seq))
  $<HTMLButtonElement>('[data-action="seqStop"]').disabled = !seq.active
  const rail = $('#seqRail')
  rail.style.setProperty('--elapsed', (total ? (100 * progress) / total : 0) + '%')
  document.querySelectorAll<HTMLElement>('[data-seq-row]').forEach((row) => {
    row.classList.toggle('playing', seq.active && +row.dataset.seqRow! === index)
  })
}

export function cameraView(
  r: Rig,
  seat: number,
  book: Memories,
  editor: CameraEditor,
  sequence: Sequence,
  talkKey: string,
) {
  const tabs = cameraTabs(editor)
  if (editor.sequence) return tabs + sequenceView(book, sequence, talkKey)
  if (editor.open) return tabs + savedCameras(r, book, editor)
  return (
    tabs +
    field(
      'Cenas prontas',
      row(button('scene-0', 'Prova ao entardecer'), button('scene-1', 'Entrevista à noite')),
    ) +
    field('Enquadramento', row(...shots.map((n, i) => button('shot-' + i, n, r.mode === i)))) +
    field(
      'Posições em cena',
      row(
        ...['Salão', 'Vitrine', 'Bancada', 'Poltrona I', 'Poltrona II'].map((n, i) =>
          button('mark-' + i, n, i > 2 && i - 3 === seat),
        ),
      ),
    ) +
    field(
      'Objetiva',
      slider('lens', 'Distância focal', r.lens, 16, 115, 1, ' mm') +
        slider('height', r.mode >= 5 ? 'Altura' : 'Altura do alvo', r.height, 0.12, 3.3, 0.01, ' m') +
        slider('blur', 'Desfoque', film.blur, 0, 90, 1, '%') +
        slider('focus', 'Distância de foco', film.focus, 0, 10, 0.05, ' m'),
    ) +
    field(
      'Movimento',
      row(
        button('orbit', r.orbit ? 'Parar órbita' : 'Girar ao redor', r.orbit),
        button('shot-5', 'Livre', r.mode === 5),
        button('shot-6', 'Fixar', r.mode === 6),
        button(
          'gaze',
          r.settings.follow ? 'Olhar para a lente ✓' : 'Olhar para a lente',
          r.settings.follow,
        ),
      ) +
        '<p>Arraste para girar. Use o botão direito para deslocar a câmera. Em modo livre, use WASD para mover e Q / E para descer ou subir.</p>' +
        '<div style="margin-top:14px">' +
        slider('speed', 'Velocidade livre', r.settings.speed, 0.25, 4, 0.05, ' m/s') +
        slider('orbitSpeed', 'Velocidade de giro', r.settings.orbitSpeed, -25, 25, 0.5, '°/s') +
        '</div>',
    ) +
    field(
      'Trajetória',
      row(
        button('saveA', r.hasA ? 'A salva ✓' : 'Salvar A', r.hasA),
        button('saveB', r.hasB ? 'B salva ✓' : 'Salvar B', r.hasB),
      ) +
        '<p style="margin-bottom:12px">Salve dois enquadramentos. Tecle T para viajar de A até B, inclusive durante a gravação.</p>' +
        slider('duration', 'Duração', r.settings.duration, 2, 24, 1, ' s') +
        '<button class="block gold" data-action="play">Percorrer A → B</button>',
    ) +
    field(
      'Iluminação',
      row(...['Tarde', 'Noite', 'Estúdio'].map((n, i) => button('mood-' + i, n, i === film.mood))) +
        '<div style="margin-top:14px">' +
        slider('exposure', 'Exposição', film.exposure, 0.45, 2.2, 0.01) +
        slider('volume', 'Luz volumétrica', film.volume, 0, 3, 0.05) +
        slider('bloom', 'Brilho das luzes (bloom)', film.bloom, 0, 3, 0.05) +
        slider('grade', 'Cor de cinema', film.grade, 0, 1, 0.01) +
        slider('key', 'Potência da luz principal', film.key, 0, 11, 0.1) +
        slider('angle', 'Posição da luz', film.angle, -180, 180, 1, '°') +
        slider('elevation', 'Elevação da luz', film.elevation, 0, 80, 1, '°') +
        row(
          button(
            'dust',
            film.particles ? 'Partículas e feixes ligados' : 'Ativar partículas e feixes',
            film.particles,
          ),
        ) +
        '</div>',
    ) +
    field(
      'Resolução de renderização',
      row(
        ...[0.7, 1, 1.4].map((v, i) =>
          button('quality-' + i, ['Leve', 'Padrão', 'Alta'][i], film.quality === v),
        ),
      ) +
        '<p>Grave em R. O vídeo sai sem menus. Para incluir sua voz, abra Marionete com J antes de gravar.</p>',
    )
  )
}
export function guideView(keys: Bindings) {
  const section = (n: string, data: string[][]) =>
    field(
      n,
      data
        .map(([label, key]) => '<div class="menuLine">' + label + '<kbd>' + key + '</kbd></div>')
        .join(''),
    )
  return (
    section('Personagem', [
      ['Caminhar', 'W A S D'],
      ['Acelerar o passo', 'Shift'],
      ['Sentar ou levantar', 'E'],
      ['Trocar de roupa', 'V'],
      ['Repetir ajuste da gravata', 'G'],
    ]) +
    '<p style="margin:0 0 18px">Dê dois cliques no chão para caminhar. Clique em uma poltrona para sentar ou nos ternos para se vestir.</p>' +
    section('Atuação', [
      ['Poses, gestos e atalhos', 'X'],
      ['Marionete e microfone', 'J'],
      ['Segure para falar', keys.talkLabel],
      ...gestures.map((name, i) => [name, keys.display(i)]),
      ['Favoritos', 'Shift + 1 a 6'],
      ['Executar sequência', 'Y'],
      ['Parar gestos', 'Z'],
    ]) +
    section('Minhas câmeras', [
      ['Abrir câmeras salvas', 'Shift + M'],
      ['Salvar em posição livre', 'Shift + Enter'],
      ['Chamar câmera', 'Alt + 1 a 9'],
      ['Corte seco ou suave', 'Shift + C'],
    ]) +
    section('Sequência de câmeras', [
      ['Montar sequência', 'Shift + 7'],
      ['Iniciar, pausar ou retomar', 'Shift + 8'],
      ['Parar sequência', 'Shift + 9'],
    ]) +
    section('Câmera', [
      ['Olhar para a lente', 'B'],
      ['Girar', 'Arrastar'],
      ['Deslocar', 'Botão direito'],
      ['Aproximar', 'Roda do mouse'],
      ['Escolher câmera', '1 a 7'],
      ['Próxima câmera', 'C'],
      ['Direção e luz', 'M'],
      ['Subir ou descer em câmera livre', 'E / Q'],
      ['Percorrer trajetória salva', 'T'],
    ]) +
    section('Gravação', [
      ['Gravar ou finalizar vídeo', 'R'],
      ['Salvar foto PNG', 'P'],
      ['Ocultar ou mostrar interface', 'H'],
      ['Tela cheia', 'F'],
      ['Som ambiente', 'O'],
      ['Sair do painel', 'Esc'],
    ]) +
    '<button class="block" data-action="reset">Voltar à posição inicial</button>'
  )
}

type Director = ReturnType<typeof createDirector>
type Puppet = ReturnType<typeof createPuppet>
const modes = (mic: boolean) =>
  '<div class="btns switch">' +
  button('emotes', 'Poses e gestos', !mic) +
  button('puppet', icon('puppet') + 'Marionete', mic) +
  '</div>'
const repertoireGroups = [
  { label: 'Todos', poses: poses.map((_, i) => i), motions: gestures.map((_, i) => i) },
  {
    label: 'Apresentar',
    poses: [0, 6, 10, 11, 12, 16],
    motions: [0, 1, 2, 4, 5, 17, 18, 19, 20, 21, 28, 29],
  },
  {
    label: 'Conversar',
    poses: [1, 3, 4, 5, 13, 14, 17],
    motions: [3, 6, 7, 9, 10, 11, 14, 22, 23, 24, 25, 26, 27],
  },
  { label: 'Estilo', poses: [2, 7, 8, 9, 15], motions: [8, 12, 13, 15, 16] },
]
function palette(list: string[], key: string, current: number, ids: number[]) {
  return (
    '<div class="btns palette">' +
    ids.map((i) => button(key + '-' + i, list[i], current === i)).join('') +
    '</div>'
  )
}
function cue(key: string, title: string, id: number, skip: string) {
  const options = [skip, ...gestures]
    .map(
      (label, i) =>
        '<option value="' +
        (i - 1) +
        '" ' +
        (i - 1 === id ? 'selected' : '') +
        '>' +
        label +
        '</option>',
    )
    .join('')
  return (
    '<label class="bind cue">' +
    title +
    '<select data-cue="' +
    key +
    '">' +
    options +
    '</select></label>'
  )
}
function keycap(keys: Bindings, id: number, pending: number) {
  const name = id === TALK ? 'fala' : gestures[id]
  const selected = id === pending
  return (
    '<button class="rebind ' +
    (selected ? 'waiting' : '') +
    '" aria-label="Alterar tecla de ' +
    name +
    '" title="Trocar tecla de ' +
    name +
    '" data-action="bind-' +
    id +
    '">' +
    (selected ? '…' : keys.display(id)) +
    '</button>'
  )
}
function gestureKeys(keys: Bindings, pending: number, active: number, ids: number[]) {
  return (
    '<div class="gestureGrid">' +
    ids
      .map(
        (i) =>
          '<div class="pair">' +
          button('gesture-' + i, gestures[i], i === active) +
          keycap(keys, i, pending) +
          '</div>',
      )
      .join('') +
    '</div>'
  )
}
export function emoteView(
  d: Director,
  seated: boolean,
  keys: Bindings,
  pending: number,
  filter: number,
  performer: Performer,
) {
  const group = repertoireGroups[filter] || repertoireGroups[0]
  const s = d.settings
  const shortcuts = s.slots
    .map((id, i) => {
      const options = gestures
        .map(
          (label, j) =>
            '<option value="' + j + '" ' + (id === j ? 'selected' : '') + '>' + label + '</option>',
        )
        .join('')
      return (
        '<label class="bind"><kbd>⇧ ' +
        (i + 1) +
        '</kbd><select aria-label="Shift + ' +
        (i + 1) +
        '" data-slot="' +
        i +
        '">' +
        options +
        '</select></label>'
      )
    })
    .join('')
  return (
    modes(false) +
    '<div class="btns repertoire" aria-label="Filtrar repertório">' +
    repertoireGroups.map(({ label }, i) => button('repertoire-' + i, label, i === filter)).join('') +
    '</div>' +
    field(
      (seated ? 'Posturas na poltrona' : 'Posturas') + ' · ' + group.poses.length,
      palette(poses, 'pose', s.pose, group.poses) +
        '<p>' +
        (seated
          ? 'À vontade, Apresentador, Dedos em torre e Relaxado cruzam as pernas.'
          : 'As poses também se adaptam às poltronas.') +
        '</p>' +
        (seated
          ? row(button('sit', 'Levantar'))
          : row(button('mark-3', 'Sentar na I'), button('mark-4', 'Sentar na II'))) +
        cue('onSit', 'Ao sentar', s.onSit, 'Sem gesto'),
    ) +
    field(
      'Captura de movimento',
      row(...performer.takes.map((t, i) => button('mocap-' + i, t.name, performer.active === i))) +
        '<p>Atuações gravadas com atores reais. Funcionam em pé e cedem lugar à caminhada, à poltrona e aos gestos.</p>' +
        '<button class="block" data-action="importTake">Importar arquivo BVH</button>',
    ) +
    field(
      'Gestos e teclas · ' + group.motions.length,
      gestureKeys(keys, pending, d.active, group.motions) +
        '<p>Clique no gesto para executar ou na tecla para trocar. ⇧ indica Shift. A sequência e os atalhos incluem todos os gestos.</p>' +
        '<button class="resetKeys" data-action="defaults">Restaurar teclas de gestos e fala</button>' +
        '<div class="btns spaced">' +
        button('repeat', 'Repetir', s.repeat) +
        button('stop', 'Parar · Z') +
        '</div>',
    ) +
    field(
      'Sequência e atalhos',
      '<div class="slots">' +
        shortcuts +
        '</div>' +
        '<p>Use Shift + 1 a 6 para acionar um gesto. A sequência executa os seis na ordem escolhida.</p>' +
        '<button class="block gold" data-action="run">Executar sequência · Y</button>',
    ) +
    field(
      'Ritmo',
      slider('rate', 'Velocidade', s.speed, 0.6, 1.6, 0.05, '×') +
        slider('transition', 'Transição', s.transition, 0.3, 1.75, 0.01, ' s'),
    )
  )
}
export function puppetView(p: Puppet, recording: boolean, d: Director, keys: Bindings, pending: number) {
  const s = p.settings,
    preview = p.status === 'preview',
    waiting = p.status === 'waiting'
  const status = {
    off: 'Aguardando a primeira fala',
    ready: 'Microfone em espera',
    listening: 'Microfone aberto',
    waiting: 'Aguardando permissão',
    blocked: 'Sem acesso ao microfone',
    preview: 'Ensaio sem microfone',
  }[p.status]
  return (
    modes(true) +
    field(
      'Segure para falar',
      '<div class="talkKey"><span>Tecla de fala</span>' +
        keycap(keys, TALK, pending) +
        '</div>' +
        '<p>Segure <b>' +
        keys.talkLabel +
        '</b> para falar e solte para silenciar. Funciona mesmo com a interface oculta. Clique na tecla acima para alterá-la.</p>' +
        '<button class="resetKeys" data-action="defaults">Restaurar teclas de gestos e fala</button>' +
        '<div class="menuLine micStatus">' +
        status +
        '<span id="levelText">0%</span></div><div class="vu"><i></i></div>' +
        (p.error ? '<p role="alert">' + p.error + '</p>' : '') +
        '<button class="block ' +
        (p.connected || waiting ? '' : 'gold') +
        '" data-action="listen">' +
        icon('puppet') +
        (p.connected ? 'Desconectar microfone' : waiting ? 'Cancelar pedido' : 'Preparar microfone') +
        '</button>' +
        (!p.connected && !waiting
          ? '<button class="block" data-action="preview">' +
            (preview ? 'Encerrar ensaio' : 'Ensaiar sem microfone') +
            '</button>'
          : '') +
        '<p>A abertura dos lábios acompanha o volume. O timbre muda o formato da boca. Pressione 3 para ver o rosto de perto.</p>',
    ) +
    field(
      'Interpretação',
      slider('sensitivity', 'Sensibilidade', s.sensitivity, 0, 100, 1, '%') +
        row(
          button('autogesture', s.autoGesture ? 'Gestos ao falar ✓' : 'Gestos ao falar', s.autoGesture),
          button('shot-2', 'Retrato'),
        ) +
        (s.autoGesture ? cue('onVoice', 'Ao falar', d.settings.onVoice, 'Variar gestos') : '') +
        '<p>Os gestos automáticos dão espaço aos que você aciona com os atalhos.</p>',
    ) +
    field(
      'Áudio do vídeo',
      row(
        button(
          'include',
          s.includeVoice ? 'Incluir minha voz ✓' : 'Incluir minha voz',
          s.includeVoice,
          !p.connected || recording,
        ),
      ) +
        '<p>' +
        (recording
          ? s.includeVoice
            ? 'Soltar a tecla silencia a voz. Desconectar o microfone encerra a gravação.'
            : 'Encerre o vídeo para alterar essa opção.'
          : 'Prepare o microfone e marque esta opção antes de gravar com R. A voz entra apenas enquanto a tecla estiver pressionada.') +
        '</p>',
    ) +
    '<p>O áudio é processado localmente. O microfone fica conectado e mudo entre as falas. Desconecte-o aqui para liberar o dispositivo.</p>'
  )
}
