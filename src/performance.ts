import { MathUtils as M, Vector3 } from 'three'
const { sin, cos, PI } = Math
export const poses = [
  'Natural',
  'Mãos unidas',
  'Braços cruzados',
  'Pensativo',
  'À vontade',
  'Atento',
  'Apresentador',
  'Confiante',
  'Mãos nas lapelas',
  'Mãos na cintura',
  'Dedos em torre',
  'Três quartos',
  'Braços abertos',
  'Mão no peito',
  'À escuta',
  'Formal',
  'Orador',
  'Relaxado',
]
export const gestures = [
  'Explicar',
  'Apresentar',
  'Apontar',
  'Cumprimentar',
  'Enfatizar',
  'Comparar',
  'Acalmar',
  'Refletir',
  'Ver as horas',
  'Concordar',
  'Discordar',
  'Sorrir',
  'Ajustar punho',
  'Tamborilar',
  'Agradecer',
  'Ajeitar lapelas',
  'Alisar paletó',
  'Ter uma ideia',
  'Medir largura',
  'Medir altura',
  'Indicar à direita',
  'Indicar à esquerda',
  'Pedir pausa',
  'Convidar',
  'Questionar',
  'Aplaudir',
  'Pedir silêncio',
  'Surpreender-se',
  'Traçar uma linha',
  'Concluir',
]
const durations = [
  3.9, 3.65, 2.65, 2.9, 3.25, 4.1, 3.05, 3.25, 3.55, 2.28, 2.2, 3.7, 4.3, 3.9, 3.45, 3.7, 3.85, 2.95,
  3.95, 3.45, 3.3, 3.3, 2.92, 3.55, 3.4, 3.65, 2.94, 2.86, 3.72, 3.42,
]
const slotsDefault = [0, 1, 2, 4, 9, 11]
const storage = 'bellori-motion-v2'
const clip = (v: number) => M.clamp(v, 0, 1)
const ease = (v: number) => M.smootherstep(clip(v), 0, 1)
const sweep = (p: number, from: number, to: number) => ease((p - from) / (to - from))
const pulse = (p: number, from: number, peak: number, to: number) =>
  p < peak ? sweep(p, from, peak) : 1 - sweep(p, peak, to)
type Hand = [number, number, number, number, number, number, number, number, number]
export type StageCue = {
  token: string
  pose: number
  gesture: number
  trigger: 'once' | 'voice' | 'repeat'
  playing: boolean
  speaking: boolean
}
type Source = 'manual' | 'voice' | 'camera'
type Settings = {
  pose: number
  onSit: number
  onVoice: number
  repeat: boolean
  speed: number
  transition: number
  slots: number[]
}

function read(): Settings {
  const initial: Settings = {
    pose: 0,
    onSit: -1,
    onVoice: -1,
    repeat: false,
    speed: 1,
    transition: 0.76,
    slots: slotsDefault.slice(),
  }
  try {
    const s = JSON.parse(localStorage.getItem(storage) || 'null')
    if (
      !s ||
      !Array.isArray(s.slots) ||
      s.slots.length !== 6 ||
      !s.slots.every((g: number) => Number.isInteger(g) && gestures[g])
    )
      return initial
    const cue = (v: number) => (Number.isInteger(v) && gestures[v] ? v : -1)
    return {
      ...initial,
      slots: s.slots,
      onSit: cue(s.onSit),
      onVoice: cue(s.onVoice),
      speed: M.clamp(+s.speed || 1, 0.6, 1.6),
      transition: M.clamp(+s.transition || 0.76, 0.3, 1.75),
    }
  } catch {
    return initial
  }
}
function hand(
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  grip = 0.23,
  turn = 0,
  point = 0,
): Hand {
  return [x, y, z, dx, dy, dz, grip, turn, point]
}
function mix(out: Hand, other: Hand, w: number) {
  for (let i = 0; i < out.length; i++) out[i] += w * (other[i] - out[i])
}
// A supporting hand can rest on the thigh when seated. Keep it out of the
// active hand's path even if the underlying pose has folded arms.
function lowHand(s: number, sit: number, breath = 0, cross = 0) {
  // A crossed knee occupies the lap. Move the free hand to the armrest.
  const armrest = sit * cross
  return hand(
    s * (0.249 - 0.078 * sit + 0.219 * armrest),
    0.88 + 0.192 * sit + breath + 0.067 * armrest,
    0.061 + 0.244 * sit - 0.056 * armrest,
    -s * (0.1 + 0.18 * sit - 0.185 * armrest),
    -0.97 + 0.81 * sit,
    0.19 + 0.76 * sit,
    0.28,
    -0.77 * sit,
  )
}
function lapel(s: number, lift: number, grip: number) {
  return hand(s * (0.161 + 0.26 * lift), 1.273 + lift, 0.226, -s * 0.71, 0.67, -0.201, grip, 0.95)
}
function heart(lift: number) {
  return hand(-0.076, 1.311 + lift, 0.211, 0.91, 0.407, 0.046, 0.151, 1)
}
function restingPose(id: number, s: number, sit: number, t: number, base: Hand) {
  const right = s < 0,
    breath = sin(t * 1.6) * 0.004
  switch (id) {
    case 1:
      return hand(
        s * 0.097,
        1.068 + 0.026 * s + breath - sit * 0.026,
        0.219 + 0.024 * s + sit * 0.062,
        -s,
        -0.28,
        0.095,
        0.39,
        0.65,
      )
    case 2:
      return right
        ? hand(0.061, 1.262 + breath, 0.246, 0.89, 0.22, -0.33, 0.28, 0.99)
        : hand(-0.058, 1.145 + breath, 0.209, -1, 0.01, -0.34, 0.42, 1.01)
    case 3:
      return right
        ? hand(-0.085, 1.46 + breath, 0.172, 0.46, 0.85, -0.37, 0.65, 0.89, 0.65)
        : hand(-0.056, 1.162, 0.242, -0.86, 0.3, -0.12, 0.33, 0.93)
    case 4:
      return hand(
        s * (0.199 + sit * 0.191),
        0.978 + sit * 0.157,
        0.09 + sit * 0.171,
        -s * 0.15,
        -0.96 + 0.78 * sit,
        0.31 + 0.66 * sit,
        0.39,
        -0.3 - 0.5 * sit,
      )
    case 5:
      return hand(
        s * 0.131,
        0.985 + 0.046 * sit,
        0.174 + 0.177 * sit,
        -s * 0.75,
        -0.47,
        0.65,
        0.28,
        -0.1 - 0.67 * sit,
      )
    case 6:
      return right ? hand(-0.19, 1.143 + breath, 0.295, 0.52, 0.38, 0.81, 0.18, 1.88) : base
    case 7:
      return right
        ? hand(-0.205, 0.963 + sit * 0.1, 0.128 + sit * 0.182, 0.32, -0.87, 0.35, 0.44, -0.33)
        : hand(0.134, 1.231 + breath, 0.214, -0.63, 0.54, -0.53, 0.48, 0.9)
    case 8:
      return lapel(s, breath - s * 0.016, 0.52 - s * 0.053)
    case 9:
      return hand(
        s * (0.217 + 0.012 * sit),
        1.083 + breath + 0.059 * sit,
        0.051 + 0.095 * sit,
        -s * (0.43 + 0.15 * sit),
        -0.64 + 0.29 * sit,
        0.65,
        0.27,
        0.32 + 0.12 * sit,
      )
    case 10:
      return hand(s * 0.11, 1.199 + 0.049 * sit + breath, 0.312, -s * 0.55, 0.793, 0.26, 0.079)
    case 11:
      return right
        ? lowHand(s, sit, breath)
        : hand(0.155, 1.098 + breath + 0.033 * sit, 0.191, -0.89, -0.32, 0.068, 0.29, 1)
    case 12:
      return hand(
        s * (0.443 - sit * 0.052),
        1.229 + s * 0.029 + breath + sit * 0.057,
        0.254 + 0.064 * sit,
        s * 0.62,
        0.15,
        0.81,
        0.134,
        1.94,
      )
    case 13:
      return right ? heart(breath) : lowHand(s, sit, breath)
    case 14:
      return right
        ? hand(-0.188, 1.464 + breath, 0.146, 0.07, 0.967, -0.269, 0.237, -0.15)
        : lowHand(s, sit, breath)
    case 15:
      return hand(
        s * (0.229 - 0.111 * sit),
        0.874 + 0.192 * sit + breath,
        0.029 + 0.269 * sit,
        -s * (0.039 + 0.17 * sit),
        -1 + 0.78 * sit,
        0.05 + 0.885 * sit,
        0.095,
        -0.95 * sit,
      )
    case 16:
      return right
        ? hand(-0.226, 1.369 + breath, 0.287, 0.085, 0.915, 0.338, 0.72, 0.49, 0.95)
        : hand(0.125, 1.127 + 0.047 * sit, 0.229, -0.85, 0.076, 0.39, 0.41, 1.36)
    case 17:
      return right
        ? hand(-0.131, 1.105 + breath + 0.1 * sit, 0.191 + 0.078 * sit, 0.76, -0.46, 0.23, 0.38, 0.94)
        : hand(
            0.255 + 0.125 * sit,
            0.894 + 0.243 * sit,
            0.021 + 0.237 * sit,
            -0.12,
            -0.94 + 0.8 * sit,
            0.21 + 0.72 * sit,
            0.381,
            -0.73 * sit,
          )
    default:
      return base
  }
}
function gesturePose(id: number, s: number, p: number, sit: number, rest: Hand, cross: number) {
  const h = s < 0,
    curve = sin(PI * p),
    beat = sin(PI * 4.5 * p + (h ? 0 : 1.2)),
    wave = cos(PI * 3 * p + (h ? 0 : 0.9))
  const z = 0.345 + sit * 0.021
  switch (id) {
    case 0:
      return h
        ? hand(
            -0.168 - 0.074 * wave,
            1.25 + 0.059 * beat,
            z + 0.041 * beat,
            0.43 + 0.2 * wave,
            0.28 + 0.37 * beat,
            0.83,
            0.215 + 0.12 * wave,
            1.72 + 0.235 * beat,
          )
        : rest
    case 1:
      return hand(
        s * (0.193 + 0.129 * curve),
        1.17 + 0.082 * curve + 0.021 * beat,
        0.324 + 0.029 * wave,
        -s * 0.073,
        0.24 + 0.11 * beat,
        0.92,
        0.13,
        1.87,
      )
    case 2:
      return h
        ? hand(
            -0.133 + 0.03 * wave,
            1.365 + 0.063 * curve,
            0.402 + 0.073 * curve,
            0.16 + 0.12 * wave,
            0.241 - 0.16 * curve,
            0.98,
            0.67,
            0.22,
            1,
          )
        : rest
    case 3:
      return h
        ? hand(
            -0.33 + 0.023 * beat,
            1.491 + 0.027 * curve,
            0.224 + 0.026 * beat,
            0.31 * beat,
            0.99,
            0.11,
            0.055,
            -0.98,
          )
        : rest
    case 4:
      return h
        ? hand(
            -0.154 - 0.033 * wave,
            1.313 + 0.086 * beat,
            0.354 - 0.032 * beat,
            0.54,
            0.46 + 0.17 * beat,
            0.69,
            0.78 + 0.15 * wave,
            0.51,
            0.29,
          )
        : rest
    case 5:
      return hand(
        s * (0.259 + 0.023 * beat),
        1.188 + s * 0.083 * wave,
        z - s * 0.058 * wave,
        -s * 0.18,
        0.34 + 0.27 * wave * s,
        0.81,
        0.21,
        1.83,
      )
    case 6:
      return hand(
        s * (0.184 + 0.044 * curve),
        1.29 - 0.145 * curve + 0.03 * beat,
        0.394,
        -s * 0.16,
        -0.14 + 0.19 * wave,
        0.96,
        0.09,
        -0.87,
      )
    case 7:
      return h
        ? hand(-0.082 + 0.018 * wave, 1.456 + 0.024 * curve, 0.162, 0.43, 0.82, -0.46, 0.54, 0.85, 0.62)
        : rest
    case 8:
      return !h
        ? hand(0.024, 1.269 + 0.024 * wave, 0.27, -0.92, 0.07, 0.29, 0.33, -0.94)
        : hand(-0.089, 1.19, 0.296, 0.82, 0.62, -0.11, 0.42, 0.81, 0.28)
    case 12: {
      const pass = sin(PI * 5 * p)
      return h
        ? hand(
            -0.029 + 0.014 * pass,
            1.164 + 0.013 * beat,
            0.326 + 0.014 * pass,
            0.82,
            0.42,
            -0.375,
            0.61 + 0.245 * beat,
            0.86,
          )
        : hand(
            0.095 + 0.014 * pass,
            1.213 + 0.012 * beat,
            0.264,
            -0.93,
            0.276,
            0.25,
            0.335 - 0.18 * beat,
            -0.81,
          )
    }
    case 13: {
      if (h) return rest
      const tap = (0.5 + 0.5 * cos(PI * 12 * p)) ** 2
      if (sit > 0.5)
        return hand(
          0.388,
          1.133 + 0.009 * tap,
          0.241,
          -0.083,
          -0.113 - 0.143 * tap,
          0.96,
          0.21 + 0.13 * tap,
          -0.84,
          0.13 + 0.26 * tap,
        )
      return hand(
        0.228,
        0.892 + 0.011 * beat,
        0.109,
        -0.25,
        -0.948,
        0.144,
        0.16 + 0.21 * tap,
        0.12,
        0.17 + 0.18 * tap,
      )
    }
    case 14:
      return h ? heart(0.024 * pulse(p, 0.08, 0.33, 0.79)) : lowHand(s, sit, 0, cross)
    case 15: {
      // Catch the two lapels in succession, tug once, then let go.
      const q = p - (h ? 0 : 0.047)
      const grasp = sweep(q, 0.17, 0.31) - sweep(q, 0.64, 0.78)
      const pull = pulse(q, 0.3, 0.49, 0.65)
      const lift = 0.061 * pulse(q, 0.1, 0.31, 0.53) - 0.031 * pull
      const at = lapel(s, lift, 0.21 + 0.486 * grasp)
      at[0] += s * 0.024 * pull
      at[2] += 0.021 * pull + 0.036 * (1 - grasp)
      return at
    }
    case 16: {
      const q = p - (h ? 0.047 : 0)
      const down = sweep(q, 0.22, 0.68)
      const release = sweep(q, 0.61, 0.81)
      return hand(
        s * (0.183 + 0.039 * down),
        1.364 - (0.326 - 0.073 * sit) * down,
        0.18 - 0.025 * down + 0.059 * release + sit * down * 0.044,
        -s * (0.804 - 0.276 * release),
        -0.49 - 0.14 * down + sit * release * 0.55,
        0.17 + 0.42 * release,
        0.097 + 0.18 * release,
        0.85 - 0.46 * release,
      )
    }
    case 17: {
      if (!h) return lowHand(s, sit, 0, cross)
      const up = sweep(p, 0.13, 0.34) - 0.33 * sweep(p, 0.56, 0.81)
      const mark = pulse(p, 0.47, 0.615, 0.76)
      return hand(
        -0.21 - 0.066 * up,
        1.286 + 0.207 * up - 0.051 * mark,
        0.309 - 0.106 * up + 0.078 * mark,
        0.19 - 0.28 * up,
        0.37 + 0.56 * up,
        0.76 - 0.52 * up + 0.21 * mark,
        0.74,
        0.35,
        sweep(p, 0.14, 0.31),
      )
    }
    case 18: {
      const width = sweep(p, 0.2, 0.49) - 0.197 * sweep(p, 0.55, 0.72)
      return hand(
        s * (0.091 + 0.294 * width),
        1.267 + 0.034 * width + s * 0.009 + sit * 0.041,
        z + 0.051 - 0.026 * width,
        -s * 0.023,
        0.18 + 0.053 * wave,
        1,
        0.137 - 0.081 * width,
        0.02,
      )
    }
    case 19: {
      const high = sweep(p, 0.19, 0.484) - 0.122 * pulse(p, 0.56, 0.69, 0.79)
      return h
        ? hand(-0.127, 1.301 + 0.236 * high, z, 0.844, 0.01, 0.56, 0.093, -0.96)
        : hand(0.13, 1.148 + 0.064 * sit - 0.037 * high, z, -0.886, 0.065, 0.437, 0.13, 1.99)
    }
    case 20:
    case 21: {
      if (h !== (id === 20)) return lowHand(s, sit, 0, cross)
      const arc = sweep(p, 0.144, 0.441) - 0.28 * sweep(p, 0.68, 0.87)
      return hand(
        s * (0.223 + (0.362 - 0.054 * sit) * arc),
        1.283 + 0.127 * arc + 0.052 * curve,
        z + 0.068 * curve - 0.184 * arc,
        s * (0.12 + 0.78 * arc),
        0.23 - 0.145 * arc,
        0.9 - 0.445 * arc,
        0.648,
        0.48,
        sweep(p, 0.163, 0.374),
      )
    }
    case 22: {
      if (h) return lowHand(s, sit, 0, cross)
      const push = sweep(p, 0.132, 0.367) - 0.49 * sweep(p, 0.58, 0.8)
      return hand(
        0.247 - 0.041 * push,
        1.271 + 0.082 * push + 0.043 * sit,
        0.292 + 0.171 * push,
        -0.14,
        0.839,
        0.37,
        0.149 - 0.135 * push,
        -1,
      )
    }
    case 23: {
      if (h) return heart(-0.042)
      const draw = pulse(p, 0.217, 0.436, 0.598) + 0.84 * pulse(p, 0.568, 0.734, 0.896)
      return hand(
        0.314 - 0.113 * draw,
        1.18 + 0.115 * draw + sit * 0.066,
        0.452 - 0.173 * draw,
        -0.186 - 0.246 * draw,
        0.088 + 0.719 * draw,
        0.967 - 0.63 * draw,
        0.124 + 0.494 * draw,
        1.93 - 0.34 * draw,
      )
    }
    case 24: {
      const shrug = pulse(p, h ? 0.161 : 0.226, h ? 0.428 : 0.52, 0.892)
      return hand(
        s * (0.281 + 0.09 * shrug),
        1.194 + 0.171 * shrug - s * 0.036 + sit * 0.053,
        z - 0.042 * shrug,
        s * (0.139 + 0.303 * shrug),
        0.296,
        0.88,
        0.269 - 0.173 * shrug,
        1.938,
      )
    }
    case 25: {
      // Three short contacts separated by slower openings. Stagger the wrists
      // so the two thumbs clear each other on impact.
      const cycle = sweep(p, 0.128, 0.83)
      const open = (0.5 + 0.5 * cos(6 * PI * clip((p - 0.161) / 0.618))) ** 0.74
      return hand(
        s * (0.041 + 0.128 * open),
        1.247 + s * 0.021 + 0.044 * cycle + 0.04 * sit,
        0.345 + s * 0.011 + open * 0.023,
        -s * (0.095 + 0.17 * open),
        0.679 + s * 0.168,
        0.735 - s * 0.136,
        0.055 + 0.064 * open,
      )
    }
    case 26: {
      if (!h) return lowHand(s, sit, 0, cross)
      const near = sweep(p, 0.164, 0.337) - sweep(p, 0.684, 0.851)
      return hand(
        -0.085 + 0.042 * near,
        1.405 + 0.065 * near,
        0.313 - 0.093 * near,
        0.28,
        0.96,
        -0.097,
        0.854,
        0.708,
        0.976,
      )
    }
    case 27: {
      const startle = pulse(p, 0.113, 0.296, 0.717)
      return hand(
        s * (0.234 + 0.07 * startle),
        1.278 + 0.211 * startle + s * 0.032,
        0.32 - 0.107 * startle,
        -s * 0.24,
        0.524 + 0.375 * startle,
        0.606 - 0.41 * startle,
        0.285 - 0.267 * startle,
        0.593 - 0.294 * startle,
      )
    }
    case 28: {
      if (!h) return lowHand(s, sit, 0, cross)
      const trace = sweep(p, 0.241, 0.711)
      return hand(
        0.105 - 0.53 * trace,
        1.364 + 0.027 * sit + 0.031 * curve,
        0.423 + 0.069 * curve,
        0.461 - 0.858 * trace,
        0.149,
        0.89,
        0.702,
        0.461,
        1,
      )
    }
    case 29: {
      const close = sweep(p, 0.249, 0.586)
      const settle = sweep(p, 0.562, 0.795)
      return hand(
        s * (0.322 - 0.201 * close),
        1.254 + 0.081 * curve - 0.171 * settle + 0.082 * sit,
        z - 0.064 * settle,
        -s * (0.19 + 0.309 * close),
        0.217 + 0.36 * close - 0.617 * settle,
        0.91 - 0.336 * close,
        0.139 + 0.144 * settle,
        1.74 - 1.54 * close,
      )
    }
    default:
      return rest
  }
}
function mixHand(list: Hand[], weights: number[]) {
  const out = [0, 0, 0, 0, 0, 0, 0, 0, 0] as Hand
  for (let j = 0; j < list.length; j++) for (let k = 0; k < 9; k++) out[k] += list[j][k] * weights[j]
  return out
}
type Expression = Partial<
  Record<'bend' | 'yaw' | 'roll' | 'nod' | 'shake' | 'slant' | 'smile' | 'brow', number>
>
// Head and chest turn independently. In a three-quarter pose the actor
// keeps eye contact, whereas a pointing gesture leads with the gaze.
const stances: Record<number, Expression> = {
  8: { bend: -0.023, yaw: -0.084, nod: -0.046, shake: 0.063, smile: 0.18 },
  9: { yaw: 0.07, roll: 0.034, nod: -0.065, shake: -0.049, slant: -0.061, brow: 0.19 },
  10: { bend: 0.064, nod: 0.063, slant: 0.033, brow: -0.14 },
  11: { yaw: 0.352, roll: -0.028, shake: -0.302, slant: 0.042, smile: 0.26 },
  12: { bend: 0.032, roll: -0.031, slant: 0.095, smile: 0.442, brow: 0.29 },
  13: { bend: 0.044, yaw: 0.059, nod: 0.051, slant: -0.063, smile: 0.265 },
  14: { bend: 0.089, yaw: 0.142, roll: 0.053, shake: 0.109, slant: 0.116, brow: 0.42 },
  15: { bend: -0.052, nod: -0.04, slant: -0.012, brow: -0.057 },
  16: { bend: 0.022, yaw: 0.107, shake: -0.127, slant: -0.044, brow: 0.337, smile: 0.11 },
  17: { bend: -0.049, yaw: -0.155, roll: -0.056, shake: 0.131, slant: 0.091, smile: 0.177 },
}
function expression(id: number, p: number, sit: number): Expression {
  switch (id) {
    case 14: {
      const bow = pulse(p, 0.192, 0.445, 0.793)
      return { bend: (0.199 - sit * 0.081) * bow, nod: 0.245 * bow, smile: 0.42, slant: 0.041 }
    }
    case 15: {
      const down = pulse(p, 0.064, 0.361, 0.719)
      return { nod: 0.264 * down - 0.04, bend: 0.049 * down, shake: 0.073 * sin(8 * p), smile: 0.154 }
    }
    case 16: {
      const down = pulse(p, 0.071, 0.441, 0.847)
      return { nod: 0.418 * down, bend: 0.084 * down, yaw: 0.074 * sin(6 * p), brow: -0.121 }
    }
    case 17: {
      const idea = pulse(p, 0.123, 0.322, 0.682)
      return {
        nod: -0.128 * idea + 0.094 * pulse(p, 0.468, 0.612, 0.792),
        roll: -0.051 * idea,
        slant: -0.066,
        brow: 0.797 * idea,
        smile: 0.367,
      }
    }
    case 18: {
      const glance = pulse(p, 0.12, 0.396, 0.813)
      return { nod: 0.212 * glance, shake: 0.213 * sin(10 * p) * glance, bend: 0.041, brow: 0.272 }
    }
    case 19:
      return { nod: 0.207 - 0.268 * sweep(p, 0.164, 0.486), roll: -0.058, slant: -0.091, brow: 0.307 }
    case 20:
    case 21: {
      const side = id === 20 ? -1 : 1
      return {
        yaw: side * (0.192 - 0.05 * sit) * pulse(p, 0.07, 0.423, 0.931),
        shake: side * 0.408 * pulse(p, 0.013, 0.296, 0.701),
        roll: -side * 0.039,
        smile: 0.203,
        brow: 0.241,
      }
    }
    case 22:
      return { bend: -0.044, yaw: -0.095, shake: 0.091, nod: -0.052, brow: 0.264 }
    case 23:
      return { bend: 0.056, yaw: 0.144, shake: -0.103, nod: 0.051 * sin(7 * PI * p), smile: 0.54 }
    case 24: {
      const ask = pulse(p, 0.126, 0.439, 0.854)
      return { roll: 0.039, slant: 0.134 * ask, nod: -0.093 * ask, brow: 0.846 * ask, smile: 0.127 }
    }
    case 25:
      return { smile: 0.749, brow: 0.36, nod: 0.052 * sin(4 * PI * p), slant: 0.053, bend: 0.051 }
    case 26:
      return { bend: 0.085, nod: -0.023, slant: -0.063, smile: 0.086, brow: 0.25 }
    case 27: {
      const surprise = pulse(p, 0.066, 0.266, 0.741)
      return {
        bend: -0.084 * surprise,
        nod: -0.093 * surprise,
        brow: surprise,
        smile: 0.251 * (1 - surprise),
      }
    }
    case 28: {
      const trace = 0.5 - sweep(p, 0.197, 0.658)
      return { yaw: 0.209 * trace, shake: 0.447 * trace, nod: 0.14, bend: 0.047 }
    }
    case 29:
      return { smile: 0.358, nod: 0.128 * pulse(p, 0.425, 0.638, 0.804), bend: 0.047, brow: 0.17 }
    default:
      return {}
  }
}
export function createDirector() {
  const settings = read()
  const body = { bend: 0, yaw: 0, roll: 0, nod: 0, shake: 0, slant: 0, cross: 0, smile: 0, brow: 0 }
  const weights = poses.map((_, i) => Number(i === 0))
  const poseTarget = weights.slice()
  const actions: {
    id: number
    t: number
    weight: number
    leaving: boolean
    source: Source
    visibility: number
    exit: number
    initial: number
  }[] = []
  let t = 0,
    sit = 0,
    walk = 0,
    speech = 0.0,
    voiceTime = 0,
    autoCooldown = 0,
    autoIndex = 0,
    sequence = -1,
    manualUntil = 0,
    gestureWeight = 0
  let busy = 0,
    busyTarget = 0,
    previous = 0,
    wasSeated = false
  let shot: StageCue | null = null
  let started = false,
    muted = false,
    gap = 0
  function currentPose() {
    return shot && poses[shot.pose] ? shot.pose : settings.pose
  }
  function hasAssignment() {
    return !!shot && (shot.gesture === -2 || !!gestures[shot.gesture])
  }
  function playing() {
    return !!shot && shot.playing && !muted && (shot.trigger !== 'voice' || shot.speaking)
  }
  // Playback is a temporary layer. Camera cuts must never write global preferences
  // or reset an action that was triggered manually by the performer.
  function stage(cue: StageCue | null) {
    if (!cue && !shot) return
    const changed =
      cue?.token !== shot?.token || cue?.gesture !== shot?.gesture || cue?.trigger !== shot?.trigger
    shot = cue ? { ...cue } : null
    if (!changed) return
    started = muted = false
    gap = 0
    for (const a of actions) {
      if (a.source === 'camera' || (a.source === 'voice' && hasAssignment())) a.leaving = true
    }
  }
  function direct(dt: number, available: boolean) {
    if (!shot || !gestures[shot.gesture] || !playing() || !available) return
    gap = Math.max(0, gap - dt)
    if (gap > 0 || (started && shot.trigger === 'once')) return
    if (sequence !== -1 || actions.some((a) => !a.leaving)) return
    begin(shot.gesture, 'camera')
    started = true
  }
  function save() {
    try {
      localStorage.setItem(storage, JSON.stringify(settings))
      return true
    } catch {
      return false
    }
  }
  function fade() {
    actions.forEach((a) => (a.leaving = true))
  }
  function stop() {
    if (shot) muted = true
    sequence = -1
    fade()
    manualUntil = t + 2.4
  }
  function begin(id: number, source: Source) {
    fade()
    actions.push({ id, t: 0, weight: 0, leaving: false, source, visibility: 1, exit: 0, initial: 0 })
  }
  function play(id: number, auto = false, part = false) {
    if (!gestures[id]) return
    if (!part) sequence = -1
    if (!auto) manualUntil = t + durations[id] + 1
    begin(id, auto ? 'voice' : 'manual')
  }
  function run() {
    sequence = 0
    play(settings.slots[0], false, true)
  }
  function pose(id: number) {
    if (poses[id]) settings.pose = id
  }
  function assign(i: number, id: number) {
    if (i < 0 || i >= 6 || !Number.isInteger(id) || !gestures[id]) return false
    settings.slots[i] = id
    return save()
  }
  function update(
    dt: number,
    seated: number,
    walking: number,
    effort: number,
    voice: number,
    emphasis: number,
    automatic: boolean,
  ) {
    t += dt
    sit = seated
    walk = walking
    busyTarget = M.damp(busyTarget, effort, effort ? 21 : 9, dt)
    busy = M.damp(busy, busyTarget, effort ? 21 : 9, dt)
    if (sit > 0.996 && !wasSeated) {
      wasSeated = true
      if (
        !hasAssignment() &&
        settings.onSit >= 0 &&
        sequence < 0 &&
        !actions.some((a) => !a.leaving && a.source === 'manual')
      )
        play(settings.onSit)
    } else if (sit < 0.5) wasSeated = false
    speech = M.damp(speech, voice, voice > speech ? 8 : 4, dt)
    voiceTime = voice > 0.08 ? Math.min(1, voiceTime + dt) : Math.max(0, voiceTime - dt * 0.52)
    const valid = (1 - walk) * (1 - busy) * (1 - sin(PI * sit) ** 2)
    const duration = settings.transition
    autoCooldown -= dt
    direct(dt, valid > 0.8 && effort === 0)
    if (
      !hasAssignment() &&
      automatic &&
      voiceTime > 0.33 &&
      autoCooldown <= 0 &&
      valid > 0.8 &&
      t > manualUntil &&
      !actions.length &&
      sequence === -1
    ) {
      const ids = sit > 0.5 ? [0, 4, 9, 5, 24, 7, 0, 6, 28, 29] : [0, 1, 4, 9, 17, 5, 6, 0, 23, 29]
      const id = settings.onVoice >= 0 ? settings.onVoice : ids[autoIndex++ % ids.length]
      play(id, true)
      autoCooldown = durations[id] + 0.86 + 1.2 * Math.random()
    }
    const blend = 1 - Math.exp((-dt * 5.55) / duration)
    const posture = currentPose()
    for (let i = 0; i < weights.length; i++) {
      poseTarget[i] = M.lerp(poseTarget[i], posture === i ? 1 : 0, blend)
      weights[i] = M.lerp(weights[i], poseTarget[i], blend)
    }
    let next = -1
    for (let i = actions.length - 1; i >= 0; i--) {
      const a = actions[i]
      // Hold the playhead through silence or a pause. Ease the hands into the
      // chosen posture and blend back from that posture when playback resumes.
      const camera = a.source === 'camera'
      const holding = camera && !a.leaving && !playing()
      if (camera) a.visibility = clip(a.visibility + ((holding ? -1 : 1) * dt) / (0.7 * duration))
      if (!holding && valid > 0.54)
        a.t = Math.min(1, a.t + (dt * (1 - a.exit) * settings.speed) / durations[a.id])
      if (a.source === 'voice' && (!automatic || voiceTime <= 0.015)) a.leaving = true
      if (a.leaving) {
        if (a.exit === 0) a.initial = a.weight
        a.exit = clip(a.exit + dt / (0.7 * duration))
        a.weight = a.initial * (1 - ease(a.exit))
      } else {
        const attack = Math.min(0.35, (0.7 * duration * (camera ? settings.speed : 1)) / durations[a.id])
        a.weight = ease(a.t / attack) * ease((1 - a.t) / Math.max(0.19, attack)) * ease(a.visibility)
      }
      if (a.leaving ? a.weight < 0.002 : a.t >= 1) {
        if (!a.leaving && camera) gap = shot?.trigger === 'voice' ? 0.84 : 0.46
        if (!a.leaving && a.source === 'manual') {
          if (sequence >= 0) {
            sequence++
            if (sequence === settings.slots.length) sequence = settings.repeat ? 0 : -1
            if (sequence >= 0) next = settings.slots[sequence]
          } else if (settings.repeat) next = a.id
        }
        actions.splice(i, 1)
      }
    }
    if (next >= 0) play(next, false, sequence >= 0)
    gestureWeight = actions.reduce((sum, a) => sum + a.weight, 0)
    const intensity = (index: number) => weights[index] * valid
    let bend =
      0.049 * intensity(3) -
      0.035 * intensity(4) +
      (0.05 + 0.14 * sit) * intensity(5) -
      0.025 * intensity(2)
    let yaw = -0.065 * intensity(7) + 0.026 * intensity(4)
    let roll = 0.035 * intensity(3) - 0.039 * intensity(6) + 0.033 * intensity(7)
    let nod = 0.105 * intensity(3) - 0.055 * intensity(5) + 0.025 * speech,
      shake = 0,
      slant = 0.067 * intensity(3) + 0.052 * intensity(4)
    let smile = 0.22 * intensity(6) + 0.105 * intensity(7),
      brow = speech * 0.5
    function apply(e: Expression, weight: number) {
      bend += (e.bend ?? 0) * weight
      yaw += (e.yaw ?? 0) * weight
      roll += (e.roll ?? 0) * weight
      nod += (e.nod ?? 0) * weight
      shake += (e.shake ?? 0) * weight
      slant += (e.slant ?? 0) * weight
      smile += (e.smile ?? 0) * weight
      brow += (e.brow ?? 0) * weight
    }
    // Let the gesture take the lead, especially for a bow or a sideways glance.
    const settle = 1 - 0.83 * clip(gestureWeight)
    for (let i = 8; i < weights.length; i++) {
      if (weights[i] > 0.0001) apply(stances[i], intensity(i) * settle)
    }
    bend += sit * settle * (0.06 * intensity(15) - 0.049 * intensity(17))
    const accent = automatic ? emphasis : 0
    for (const a of actions) {
      const w = (a.weight * valid) / Math.max(1, gestureWeight),
        phase = a.t
      const beat = sin(4 * PI * phase)
      if (a.id >= 14) apply(expression(a.id, phase, sit), w)
      if (a.id === 9) nod += 0.16 * beat * w
      if (a.id === 10) shake += 0.28 * beat * w
      if (a.id === 11) {
        smile += 0.95 * w
        brow += 0.54 * w
        slant += 0.063 * w
      }
      if (a.id === 8) {
        nod += 0.47 * w
        shake += 0.08 * w
        bend += 0.048 * w
      }
      if (a.id === 12) {
        nod += 0.33 * w
        shake += 0.13 * w
        bend += 0.05 * w
      }
      if (a.id === 13) {
        slant += 0.06 * w
        nod += 0.037 * w * beat
      }
      if (a.id === 7) {
        nod += 0.102 * w
        slant += 0.087 * w
        brow -= 0.15 * w
      }
      if (a.id === 3) {
        smile += 0.55 * w
        slant += 0.058 * w
      }
      if (a.id < 7) {
        yaw += (a.id === 5 ? 0.07 * beat : 0.045) * w
        roll += 0.018 * beat * w
        nod += 0.036 * w * beat
        bend += 0.031 * w
        smile += 0.164 * w
        brow += 0.22 * w
      }
    }
    const damp = (k: keyof typeof body, v: number, k0 = 13) => (body[k] = M.damp(body[k], v, k0, dt))
    damp('nod', nod + 0.043 * accent)
    damp('shake', shake)
    damp('slant', slant)
    damp('bend', bend + 0.018 * accent)
    damp('yaw', yaw)
    damp('roll', roll)
    damp('smile', clip(smile))
    damp('brow', brow + 0.38 * accent)
    const crossed = intensity(4) + intensity(6) + intensity(10) + intensity(17)
    damp('cross', crossed * ease((sit - 0.7) / 0.3), 5)
    previous = valid
    return body
  }
  function hands(s: number, target: Vector3, direction: Vector3) {
    const base = hand(
      target.x,
      target.y,
      target.z,
      direction.x,
      direction.y,
      direction.z,
      0.185 + 0.071 * sit,
      -0.787 * sit,
    )
    const rest = mixHand(
      poses.map((_, i) => restingPose(i, s, sit, t, base)),
      weights,
    )
    const p = rest.slice() as Hand
    if (gestureWeight > 0) {
      const g = mixHand(
        actions.map((a) => gesturePose(a.id, s, a.t, sit, rest, body.cross)),
        actions.map((a) => a.weight / gestureWeight),
      )
      mix(p, g, clip(gestureWeight))
    }
    const w = previous
    const ratio = clip(1 - weights.reduce((sum, f) => sum + f * f, 0))
    const moving = clip(gestureWeight)
    // Clear the jacket as the wrist moves from a low rest to the chest.
    p[2] += (0.057 * ratio + 0.087 * 4 * moving * (1 - moving)) * w
    mix(base, p, w)
    target.set(base[0], base[1], base[2])
    direction.set(base[3], base[4], base[5])
    // Rotate through a forward-facing palm when the incoming and outgoing
    // fingers would otherwise cancel, e.g. from a low rest to an upright index.
    if (direction.lengthSq() < 0.25) direction.z += 0.42 * (1 - direction.lengthSq() / 0.25)
    if (direction.lengthSq() < 0.01) direction.set(-s * 0.25, 0, 0.94)
    return { grip: base[6], turn: base[7], point: base[8] }
  }
  return {
    stage,
    play,
    pose,
    run,
    update,
    hands,
    settings,
    assign,
    save,
    stop,
    body,
    get activePose() {
      return currentPose()
    },
    get active() {
      return actions.find((a) => !a.leaving && (a.source !== 'camera' || playing()))?.id ?? -1
    },
    get sequence() {
      return sequence
    },
  }
}
