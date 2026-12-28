// KeyboardEvent.code keeps physical bindings stable across keyboard layouts.
// Shift+digits and Shift+letters stay free for favourite gestures, cameras and playback.
const additions = [
  'Comma',
  'BracketLeft',
  'BracketRight',
  'ArrowUp',
  'Minus',
  'Equal',
  'ArrowRight',
  'ArrowLeft',
  'ArrowDown',
  'Period',
  'Semicolon',
  'NumpadAdd',
  'Quote',
  'Backquote',
  'Backslash',
  'NumpadSubtract',
].map((code) => 'Shift+' + code)
const defaults = [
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
  ...additions,
  'Space',
]
export const TALK = defaults.length - 1
const STORE = 'bellori-bindings-v2'
const extra: Record<string, string> = {
  Space: 'Espaço',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Minus: '−',
  Equal: '=',
  Comma: ',',
  Period: '.',
  Backquote: '\u0060',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  NumpadAdd: 'N+',
  NumpadSubtract: 'N−',
  NumpadDivide: 'N/',
  NumpadMultiply: 'N×',
  NumpadDecimal: 'N.',
  NumpadEnter: 'N↵',
}
export function label(code: string): string {
  if (additions.includes(code)) return '⇧' + label(code.slice(6))
  if (Object.hasOwn(extra, code)) return extra[code]
  if (/^Key[UIKLN]$/.test(code)) return code.slice(3)
  if (/^Digit[890]$/.test(code)) return code.slice(5)
  if (/^Numpad\d$/.test(code)) return 'N' + code.slice(-1)
  return ''
}
function initial() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORE) || localStorage.getItem('bellori-bindings-v1') || 'null',
    )
    // Keep every old assignment, especially the voice key at the end.
    if (Array.isArray(saved) && saved.length === 15) saved.splice(14, 0, ...additions)
    if (
      Array.isArray(saved) &&
      saved.length === defaults.length &&
      new Set(saved).size === saved.length &&
      saved.every((c) => typeof c === 'string' && label(c)) &&
      !saved[TALK].startsWith('Shift+')
    )
      return saved as string[]
  } catch {}
  return defaults.slice()
}
export function createBindings() {
  let codes = initial()
  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify(codes))
      return true
    } catch {
      return false
    }
  }
  function assign(id: number, code: string) {
    if (!Number.isInteger(id) || id < 0 || id > TALK || !label(code)) return 'reserved'
    if (id === TALK && code.startsWith('Shift+')) return 'reserved'
    const other = codes.indexOf(code)
    if (other === id) return 'same'
    if (other === TALK) return 'voice'
    if (other >= 0) codes[other] = codes[id]
    codes[id] = code
    if (!save()) return 'temporary'
    return other >= 0 ? 'swapped' : 'saved'
  }
  return {
    assign,
    reset() {
      codes = defaults.slice()
      return save()
    },
    id: (code: string) => codes.indexOf(code),
    display: (id: number) => label(codes[id]),
    get talkCode() {
      return codes[TALK]
    },
    get talkLabel() {
      return label(codes[TALK])
    },
  }
}
export type Bindings = ReturnType<typeof createBindings>
