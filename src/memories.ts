import { readPlan, type Plan } from './sequence'
import type { CameraFrame } from './camera'
import { label, type Bindings } from './bindings'

export const CAMERA_COUNT = 9
const STORE = 'bellori-cameras-v1'
export type Memory = { name: string; image: string; frame: CameraFrame }
type Data = {
  slots: (Memory | null)[]
  keys: string[]
  smooth: boolean
  seconds: number
  sequence: Plan
}

export function prettyKey(key: string) {
  if (key.startsWith('Shift+Key')) return '⇧ ' + key.slice(-1)
  if (/^Numpad[0-9]$/.test(key)) return 'Num ' + key.slice(-1)
  return label(key) || key
}
export function cameraName(value: string) {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 24)
}

function available(code: string, bindings: Bindings) {
  if (/^Shift\+Key[BFGHIJKLNOPRTUVXYZ]$/.test(code)) return true
  if (/^F[2489]$/.test(code)) return true
  return code !== 'Space' && !!label(code) && bindings.id(code) < 0
}
function inRange(n: unknown, lo: number, hi: number): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi
}
function validFrame(f: CameraFrame) {
  return (
    f &&
    Array.isArray(f.position) &&
    f.position.length === 3 &&
    f.position.every((n) => inRange(n, -9, 9)) &&
    Array.isArray(f.rotation) &&
    f.rotation.length === 4 &&
    f.rotation.every((n) => inRange(n, -1.001, 1.001)) &&
    Math.abs(Math.hypot(...f.rotation) - 1) < 0.001 &&
    inRange(f.focus, 0, 15) &&
    inRange(f.blur, 0, 90) &&
    inRange(f.mm, 0.01, 120) &&
    typeof f.auto === 'boolean'
  )
}
function safeImage(image: unknown): string {
  return typeof image === 'string' &&
    image.length < 75000 &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image)
    ? image
    : ''
}
function read(bindings: Bindings) {
  const data: Data = {
    slots: Array(CAMERA_COUNT).fill(null),
    keys: Array.from({ length: CAMERA_COUNT }, (_, i) => {
      const code = 'Numpad' + (i + 1)
      return available(code, bindings) ? code : ''
    }),
    smooth: false,
    seconds: 1.2,
    sequence: { mode: 'once', steps: [] },
  }
  try {
    const input = JSON.parse(localStorage.getItem(STORE) || 'null')
    if (!input) return data
    data.smooth = input.smooth === true
    if (inRange(input.seconds, 0.2, 8)) data.seconds = input.seconds
    if (Array.isArray(input.keys) && input.keys.length === CAMERA_COUNT) {
      data.keys = input.keys.map((code: unknown, i: number) =>
        typeof code === 'string' && available(code, bindings) && input.keys.indexOf(code) === i
          ? code
          : '',
      )
    }
    for (let i = 0; i < CAMERA_COUNT; i++) {
      const slot = input.slots?.[i]
      if (slot && typeof slot.name === 'string' && cameraName(slot.name) && validFrame(slot.frame)) {
        data.slots[i] = { name: cameraName(slot.name), image: safeImage(slot.image), frame: slot.frame }
      }
    }
    data.sequence = readPlan(input.sequence, data.slots)
  } catch {}
  return data
}
export function createMemories(bindings: Bindings) {
  const data = read(bindings)
  function persist() {
    try {
      localStorage.setItem(STORE, JSON.stringify(data))
      return true
    } catch {
      try {
        const compact = data.slots.map((slot) => (slot ? { ...slot, image: '' } : null))
        localStorage.setItem(STORE, JSON.stringify({ ...data, slots: compact }))
        return true
      } catch {
        return false
      }
    }
  }
  function assign(index: number, code: string) {
    if (!Number.isInteger(index) || index < 0 || index >= CAMERA_COUNT) return 'reserved'
    if (code && !available(code, bindings)) return 'reserved'
    const other = code ? data.keys.indexOf(code) : -1
    if (other >= 0) data.keys[other] = data.keys[index]
    data.keys[index] = code
    if (!persist()) return 'temporary'
    return other >= 0 && other !== index ? 'swapped' : 'saved'
  }
  function releaseConflicts() {
    const lost = data.keys.some((code) => code && !available(code, bindings))
    if (lost) {
      data.keys = data.keys.map((code) => (available(code, bindings) ? code : ''))
      persist()
    }
    return lost
  }
  function lookup(code: string, shift = false, alt = false) {
    if (alt) return !shift && /^Digit[1-9]$/.test(code) ? Number(code.slice(-1)) - 1 : -1
    if (!code) return -1
    return data.keys.indexOf(shift ? 'Shift+' + code : code)
  }
  return {
    data,
    assign,
    lookup,
    releaseConflicts,
    persist,
    get free() {
      return data.slots.indexOf(null)
    },
    get count() {
      return data.slots.filter(Boolean).length
    },
    store(i: number, name: string, frame: CameraFrame, preview: string) {
      if (!validFrame(frame) || !Number.isInteger(i) || i < 0 || i >= CAMERA_COUNT) return false
      data.slots[i] = { name: cameraName(name) || 'Câmera ' + (i + 1), frame, image: safeImage(preview) }
      return persist()
    },
    erase(i: number) {
      data.slots[i] = null
      const steps = data.sequence.steps
      for (let n = steps.length - 1; n >= 0; n--) if (steps[n].camera === i) steps.splice(n, 1)
      return persist()
    },
    rename(i: number, name: string) {
      const slot = data.slots[i]
      if (!slot || !cameraName(name)) return false
      slot.name = cameraName(name)
      return persist()
    },
    hint(i: number) {
      return data.keys[i] ? prettyKey(data.keys[i]) : 'Alt+' + (i + 1)
    },
  }
}
export type Memories = ReturnType<typeof createMemories>
