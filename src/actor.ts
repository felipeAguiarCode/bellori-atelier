import type { Gait } from './gait'
import { makeHand } from './hand'
import * as T from 'three'
import type { MocapPose } from './mocap'
import { relief, skinMaterial } from './pbr'
import { bindGarment, girdle, JOINTS, limitWrist, pivot, shoeWeights, torsoWeights } from './skeleton'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const wardrobe = {
  jacket: [
    { name: 'Marinho três peças', color: '#232e44' },
    { name: 'Risca de giz', color: '#33353c' },
    { name: 'Jaquetão de linho', color: '#d8c7a8' },
    { name: 'Príncipe de Gales', color: '#80796f' },
    { name: 'Veludo bordô', color: '#59202c' },
    { name: 'Smoking preto', color: '#19191e' },
    { name: 'Sem paletó', color: '#e1ddd2' },
  ],
  pants: [
    { name: 'Marinho', color: '#232e44' },
    { name: 'Risca de giz', color: '#33353c' },
    { name: 'Linho cru', color: '#d8c7a8' },
    { name: 'Príncipe de Gales', color: '#80796f' },
    { name: 'Chumbo', color: '#4b4c51' },
    { name: 'Preto', color: '#19191e' },
  ],
  shirt: [
    { name: 'Branco óptico', color: '#f7f7ef' },
    { name: 'Azul névoa', color: '#aec9e0' },
    { name: 'Rosa antigo', color: '#dfb4ad' },
    { name: 'Marfim', color: '#e9dbbb' },
    { name: 'Ônix', color: '#27282c' },
  ],
  tie: [
    { name: 'Vinho em seda', color: '#752431' },
    { name: 'Regimental azul', color: '#203c65' },
    { name: 'Ouro velho', color: '#bc883b' },
    { name: 'Verde inglês', color: '#225548' },
    { name: 'Preto acetinado', color: '#18171c' },
    { name: 'Poá carmim', color: '#ae3138' },
    { name: 'Sem gravata', color: '#d9d7cf' },
  ],
  knot: [
    { name: 'Simples', color: '#afa193' },
    { name: 'Meio Windsor', color: '#b89a70' },
    { name: 'Windsor duplo', color: '#d5b889' },
    { name: 'Borboleta', color: '#232226' },
  ],
}

export type Wardrobe = { [K in keyof typeof wardrobe]: number }
export type ActorPose = {
  mocap?: MocapPose
  gait?: Gait
  body?: {
    bend: number
    yaw: number
    roll: number
    nod: number
    shake: number
    slant: number
    cross: number
  }
  time: number
  walk: number
  phase: number
  sit: number
  tie: number
  gaze?: number
  tilt?: number
  dress: number
  hands?: (
    s: number,
    target: T.Vector3,
    direction: T.Vector3,
  ) => { grip: number; turn: number; point: number } | undefined
}

type Row = number[]
type Mat = T.MeshStandardMaterial
const FIBRE = new T.Color('#ffffff')
const V = T.Vector3
const { PI, abs, sin, cos, pow, sqrt, min, max, hypot } = Math
const { lerp, clamp, smoothstep } = T.MathUtils
const HIP = 0.94
const DOWN = new V(0, -1, 0)
const BASE_SKIN = '#ac775a'
const sides = [-1, 1]
const LAST_JACKET = wardrobe.jacket.length - 1
const LAST_TIE = wardrobe.tie.length - 1

// Section coordinates are in metres. Each table is ordered by its first column.
function sample(rows: Row[], y: number, col: number) {
  if (y <= rows[0][0]) return rows[0][col]
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i]
    if (y <= b[0]) return lerp(a[col], b[col], (y - a[0]) / (b[0] - a[0]))
  }
  return rows[rows.length - 1][col]
}

function fabric(pattern = 'plain') {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(512, 512)
  let seed = 913
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (1664525 * seed + 1013904223) >>> 0
    const x = (i >> 2) % 512,
      y = i >> 11
    // Alternating warp direction creates a small herringbone weave.
    const slant = (x >> 3) % 2 ? x : -x
    let lum =
      224 +
      (seed / 4294967296 - 0.5) * 37 +
      sin(((slant + y) * PI) / 2) * 7 +
      sin(((x + y) * PI) / 8) * 3
    if (pattern === 'herringbone') lum += 19 * cos(((slant * 2 + y) * PI) / 6)
    if (pattern === 'stripe') lum -= 28
    if (pattern === 'windowpane') {
      const a = x % 64,
        b = y % 64
      if (a < 16 || b < 16) lum -= 21
      if (a < 3 || b < 3 || a === 17 || b === 17 || a === 41 || b === 41) lum -= 45
      if ((a + b) % 8 < 4) lum -= 12
    }
    img.data[i] = img.data[i + 1] = img.data[i + 2] = lum
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  if (pattern === 'dot') {
    ctx.fillStyle = '#fff4db'
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 16; j++) {
        ctx.beginPath()
        ctx.arc(8 + 16 * (j % 2) + 32 * i, 16 + 32 * j, 4, 0, 2 * PI)
        ctx.fill()
      }
  }
  if (pattern === 'regimental') {
    for (let i = -512; i < 1024; i += 128) {
      ctx.lineWidth = 16
      ctx.strokeStyle = '#b69a64'
      ctx.beginPath()
      ctx.moveTo(i, 512)
      ctx.lineTo(i + 512, 0)
      ctx.stroke()
      ctx.lineWidth = 4
      ctx.strokeStyle = '#fff7de'
      ctx.beginPath()
      ctx.moveTo(i + 22, 512)
      ctx.lineTo(i + 534, 0)
      ctx.stroke()
    }
  }
  if (pattern === 'stripe') {
    ctx.fillStyle = '#fbfaf7'
    for (let i = 0; i < 512; i += 8) ctx.fillRect(i, 0, 1, 512)
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.anisotropy = 4
  return texture
}

function material(color: string, roughness = 0.75, metalness = 0, map?: T.Texture) {
  return new T.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    map: map || null,
    side: T.DoubleSide,
  })
}

// Fibres scatter light at grazing angles. Wool returns a broad matte sheen,
// while silk keeps a tight coloured lobe.
function textile(color: string, roughness: number, sheen: number, spread: number, map: T.Texture) {
  return new T.MeshPhysicalMaterial({
    color,
    roughness,
    map,
    side: T.DoubleSide,
    sheen,
    sheenRoughness: spread,
    sheenColor: new T.Color(color).lerp(new T.Color('#ffffff'), 0.35),
  })
}

function group(parent: T.Object3D) {
  const child = new T.Group()
  parent.add(child)
  return child
}

function mesh(parent: T.Object3D, geo: T.BufferGeometry, mat: Mat) {
  if (!mat.vertexColors && geo.hasAttribute('color')) geo.deleteAttribute('color')
  if (mat.vertexColors && !geo.hasAttribute('color')) {
    const white = new Float32Array(geo.getAttribute('position').count * 3).fill(1)
    geo.setAttribute('color', new T.BufferAttribute(white, 3))
  }
  const m = new T.Mesh(geo, mat)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

function oval(
  parent: T.Object3D,
  mat: Mat,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
) {
  const m = mesh(parent, new T.SphereGeometry(1, 16, 10), mat)
  m.scale.set(rx, ry, rz)
  m.position.set(x, y, z)
  return m
}

function line(parent: T.Object3D, mat: Mat, radius: number, points: number[][]) {
  const curve = new T.CatmullRomCurve3(points.map(([x, y, z]) => new V(x, y, z)))
  return mesh(parent, new T.TubeGeometry(curve, points.length * 3, radius, 6), mat)
}

function grid(nx: number, ny: number, map: (u: number, v: number) => number[]) {
  const tones: number[] = []
  let shaded = false
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const u = i / nx,
        v = j / ny
      const [x, y, z, s, t, tone] = map(u, v)
      shaded ||= tone !== undefined
      tones.push(tone ?? 1, tone ?? 1, tone ?? 1)
      pos.push(x, y, z)
      uv.push(s ?? u, t ?? v)
      const a = j * (nx + 1) + i,
        b = a + nx + 1
      if (i < nx && j < ny) idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (shaded) geo.setAttribute('color', new T.Float32BufferAttribute(tones, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// Merge static sewing details by material. Fingers are interpolated separately.
function batch(g: T.Group) {
  const byMat = new Map<Mat, T.BufferGeometry[]>()
  for (const child of g.children.slice()) {
    if (!(child instanceof T.Mesh)) continue
    const mat = child.material as Mat
    if (!byMat.has(mat)) byMat.set(mat, [])
    child.updateMatrix()
    child.geometry.applyMatrix4(child.matrix)
    byMat.get(mat)!.push(child.geometry)
    g.remove(child)
  }
  byMat.forEach((geos, mat) => {
    mesh(g, mergeGeometries(geos)!, mat)
    geos.forEach((geo) => geo.dispose())
  })
}

// A ring is [height, half-width, front depth, back depth, lateral offset, sagittal offset].
function rings(parent: T.Object3D, mat: Mat, sections: Row[], n = 32, exponent = 1, repeat = 1) {
  const power = (v: number) => Math.sign(v) * pow(abs(v), exponent)
  const geo = grid(n, sections.length - 1, (u, v) => {
    const [y, rx, f, b = f, x = 0, z = 0] = sections[Math.round(v * (sections.length - 1))]
    const theta = PI * (u * 2 - 1)
    return [
      x + rx * power(sin(theta)),
      y,
      z + (cos(theta) > 0 ? f : b) * power(cos(theta)),
      u * repeat,
      y,
    ]
  })
  return mesh(parent, geo, mat)
}

// Chest, blades, waist and seat, measured over the shirt.
const BODY = [
  [0.77, 0.191, 0.139, 0.139],
  [0.85, 0.19, 0.146, 0.143],
  [0.91, 0.188, 0.148, 0.139],
  [0.985, 0.176, 0.138, 0.126],
  [1.04, 0.17, 0.133, 0.117],
  [1.1, 0.169, 0.13, 0.112],
  [1.16, 0.174, 0.133, 0.116],
  [1.235, 0.187, 0.146, 0.125],
  [1.3, 0.199, 0.159, 0.133],
  [1.355, 0.208, 0.165, 0.14],
  [1.405, 0.218, 0.158, 0.14],
  [1.46, 0.226, 0.134, 0.13],
  [1.477, 0.227, 0.124, 0.124],
  [1.49, 0.213, 0.115, 0.117],
  [1.501, 0.18, 0.108, 0.111],
  [1.516, 0.128, 0.096, 0.099],
  [1.535, 0.085, 0.083, 0.086],
  [1.548, 0.074, 0.077, 0.078],
]
const OPENING = [
  [0.77, 0.061],
  [0.777, 0.037],
  [0.798, 0.022],
  [0.867, 0.008],
  [0.94, -0.004],
  [1.038, -0.01],
  [1.113, -0.001],
  [1.154, 0.015],
  [1.25, 0.039],
  [1.37, 0.062],
  [1.475, 0.073],
  [1.545, 0.065],
]
const gaussian = (x: number, width: number) => Math.exp(-(x * x) / (width * width))
const surfaceZ = (x: number, y: number, offset = 0) => {
  const rx = sample(BODY, y, 1) + offset
  return (sample(BODY, y, 2) + offset) * pow(max(0, 1 - pow(abs(x / rx), 2.28)), 1 / 2.28)
}

function shell(parent: T.Group, mat: Mat, jacket: boolean) {
  const delta = jacket ? 0.009 : -0.009
  const ys = jacket ? [0.77, 0.777, 0.79, 0.81, 0.835, 0.877, 0.9, 0.924, 0.962] : [0.982]
  ys.push(
    1,
    1.05,
    1.1,
    1.125,
    1.15,
    1.19,
    1.235,
    1.3,
    1.355,
    1.405,
    1.46,
    1.483,
    1.5,
    1.518,
    1.535,
    1.548,
  )
  if (jacket) {
    // Closely spaced rings retain the break of the skirt and the folds between the blades.
    for (let i = ys.length - 1; i > 0; i--) {
      const n = Math.ceil((ys[i] - ys[i - 1]) / 0.014)
      const inserted = Array.from({ length: n - 1 }, (_, j) => lerp(ys[i - 1], ys[i], (j + 1) / n))
      ys.splice(i, 0, ...inserted)
    }
  }
  const tint: number[] = []
  const geo = grid(104, ys.length - 1, (u, v) => {
    // Two narrow rows on either side of the centre back seam.
    if (jacket) {
      const k = Math.abs(104 * u - 52)
      const d = k <= 3 ? k * 0.00148 : 0.00444 + (k - 3) * (0.49556 / 49)
      u = 0.5 + Math.sign(u - 0.5) * d
    }
    const y = ys[Math.round(v * (ys.length - 1))],
      rx = sample(BODY, y, 1) + delta
    const cut = jacket ? Math.asin(clamp(sample(OPENING, y, 1) / rx, -1, 1)) : 0
    const a = cut + (2 * PI - 2 * cut) * u
    const r = abs(sin(a)),
      c = cos(a)
    const x = rx * sin(a)
    const back = sample(BODY, y, 3) + delta + (jacket ? 0.022 * (1 - smoothstep(y, 0.95, 1.15)) : 0)
    let z = c >= 0 ? surfaceZ(x, y, delta) : -back * pow(max(0, 1 - pow(r, 2.28)), 1 / 2.28)
    const fold = Math.exp(-pow((y - 1.135) / 0.13, 2))
    const wrinkle = (0.0015 + 0.002 * fold) * sin(a * 11 + y * 9) * r
    z += wrinkle + (jacket && u < 0.1 ? 0.003 * (1 - u * 10) : 0)
    if (!jacket) {
      const front = smoothstep(c, 0, 0.75)
      const blouse = gaussian(y - 1.093, 0.081)
      const chestFold =
        sin(74 * a + sin(8 * y)) * gaussian(abs(x) - 0.039, 0.036) * gaussian(y - 1.4, 0.08)
      z += 0.0023 * chestFold + 0.004 * blouse * sin(y * 118 + sin(19 * x) + x * 27) * front
      const shadow = 0.48 * smoothstep(y, 1.392, 1.555) * front + 0.27 * gaussian(y - 1.014, 0.018)
      const value = 1 - shadow - 0.082 * abs(chestFold) - 0.09 * blouse
      tint.push(value, value, value)
    }
    if (jacket) {
      const rear = 1 - smoothstep(c, -0.6, -0.06)
      const blade = Math.exp(-(((abs(x) - 0.105) / 0.09) ** 2) - ((y - 1.353) / 0.13) ** 2)
      const sideFold = Math.exp(-(((abs(x) - 0.105) / 0.068) ** 2) - ((y - 1.178) / 0.121) ** 2)
      const press = sin(84 * y + abs(x) * 34 + sin(28 * y)) * 0.0028
      const dart = Math.exp(-((abs(x) - 0.113 - (y - 1.17) * 0.084) ** 2) / 0.000043)
      const seam = Math.exp(-((u - 0.5) ** 2) / 0.00000095)
      const vent = (1 - smoothstep(y, 0.917, 0.956)) * (u > 0.5 ? 1 : 0)
      z += rear * (-0.008 * blade + press * sideFold + 0.0017 * dart + 0.0018 * seam - 0.0032 * vent)
      const front = smoothstep(c, 0.12, 0.78)
      const left = x < 0 ? -1 : 1
      const tension = gaussian(y - 1.11 - 0.21 * abs(x), 0.054) * sin(y * 148 - 25 * abs(x) + left * 0.4)
      const underarm =
        gaussian(y - 1.314 - 0.37 * (abs(x) - 0.16), 0.074) * gaussian(abs(x) - 0.163, 0.05)
      const drape = sin(y * 74 - abs(x) * 27 + left * 0.4) * underarm
      const sideDart =
        gaussian(abs(x) - 0.104 - 0.61 * (y - 1.125) ** 2, 0.005) * gaussian(y - 1.143, 0.129)
      z += front * (0.0024 * tension + 0.0035 * drape - 0.0021 * sideDart)
      const underlap =
        gaussian(abs(x) - (0.004 + 0.49 * (y - 1.11)), 0.027) *
        smoothstep(y, 1.127, 1.27) *
        (1 - smoothstep(y, 1.432, 1.488))
      const pocket = gaussian(y - 0.973, 0.013) * smoothstep(abs(x), 0.051, 0.082)
      const joint = gaussian(abs(x) - 0.197, 0.035) * gaussian(y - 1.412, 0.108)
      const shade =
        front * (0.27 * underlap + 0.29 * pocket + 0.13 * sideDart + 0.12 * underarm - 0.06 * tension) +
        0.21 * joint
      const occlusion =
        0.093 * sideFold + 0.044 * dart + 0.38 * seam + 0.082 * smoothstep(y, 1.45, 1.542)
      const value = 1 - rear * occlusion - 0.17 * pow(abs(sin(a)), 11) * smoothstep(y, 1.19, 1.42)
      const brightness = max(0.28, value - shade)
      tint.push(brightness, brightness, brightness)
    }
    const width = jacket ? 1 + 0.066 * (1 - smoothstep(y, 0.768, 0.955)) : 1
    const height = !jacket ? y - 0.03 * smoothstep(c, 0.38, 0.98) * smoothstep(y, 1.475, 1.55) : y
    return [x * width, height, z, a / (2 * PI), y]
  })
  if (jacket) {
    mat = mat.clone()
    mat.vertexColors = true
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  return mesh(parent, geo, mat)
}

// Draped patch. The two horizontal boundaries follow the actual front of the coat.
function patch(parent: T.Group, mat: Mat, side: number, rows: Row[], offset: number, roll = 0.002) {
  const geo = grid(12, rows.length - 1, (u, v) => {
    const [y, left, right, raise = 0] = rows[Math.round(v * (rows.length - 1))]
    const x = side * lerp(left, right, u)
    const z = surfaceZ(x, y, offset) + roll * (1 - u * u) + raise
    return [x, y, z, x, y]
  })
  return mesh(parent, geo, mat)
}

function addButton(g: T.Group, mat: Mat, edge: Mat, x: number, y: number, r: number) {
  const z = surfaceZ(x, y, 0.016)
  oval(g, edge, x, y, z, r, r, 0.003)
  oval(g, mat, x, y, z + 0.0017, r * 0.82, r * 0.82, 0.002)
  for (const s of sides) oval(g, edge, x + s * r * 0.27, y, z + 0.0035, r * 0.12, r * 0.1, 0.0008)
}

function coatCollar(coat: T.Group, jacket: Mat) {
  const sections = [
    [1.507, 0.176, 0.103, 0.128],
    [1.515, 0.16, 0.102, 0.121],
    [1.528, 0.127, 0.101, 0.115],
    [1.537, 0.109, 0.092, 0.108],
    [1.55, 0.094, 0.09, 0.099],
    [1.553, 0.088, 0.084, 0.091],
    [1.552, 0.079, 0.079, 0.077],
  ]
  const geo = grid(48, sections.length - 1, (u, v) => {
    const [y, rx, front, back] = sections[Math.round(v * (sections.length - 1))]
    const start = lerp(0.52, 0.873, v)
    const a = lerp(start, PI * 2 - start, u)
    return [
      sin(a) * rx,
      y,
      (cos(a) > 0 ? front : back) * cos(a),
      0.26 + 0.48 * u,
      y,
      0.61 + 0.39 * sin(v * PI),
    ]
  })
  mesh(coat, geo, jacket)
}

// Curved panels have a rolled inner edge, a raised wool face and a dark return.
function facing(
  g: T.Group,
  mat: Mat,
  side: number,
  rows: Row[],
  offset: number,
  roll: number,
  slope = 0,
) {
  const steps: Row[] = []
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i]
    const n = Math.max(1, Math.ceil((b[0] - a[0]) / 0.009))
    for (let j = 0; j < n; j++) steps.push(a.map((val, k) => lerp(val, b[k], j / n)))
  }
  steps.push(rows[rows.length - 1])
  const geo = grid(25, steps.length - 1, (u, v) => {
    const [height, left, right] = steps[Math.round(v * (steps.length - 1))]
    const t = clamp((25 * u - 1) / 23, 0, 1)
    const x = side * lerp(left, right, t)
    const y = height + slope * (abs(x) - 0.112)
    const wall = u === 0 || u === 1
    const drop = wall ? -0.006 : 0
    const drape = roll * (0.79 * sin(PI * (t + 0.04) * 0.95) + 0.58 * (1 - t))
    const z = surfaceZ(x, y, offset) + drape + drop
    const shade = wall
      ? 0.29
      : 0.91 + 0.12 * sin(t * PI) - 0.29 * gaussian(t, 0.083) - 0.14 * gaussian(t - 1, 0.025)
    return [x, y, z, x, y, shade]
  })
  return mesh(g, geo, mat)
}

function waistcoat(parent: T.Group, mat: Mat, horn: Mat, trim: Mat) {
  const vest = group(parent)
  for (const s of sides) {
    const geo = grid(26, 42, (u, v) => {
      const y = lerp(0.992, 1.46, v)
      const edge = Math.max(s < 0 ? -0.009 : -0.012, (y - 1.344) * 0.56)
      const x = lerp(edge, 0.083, u) * s
      const roll = gaussian(u - 0.047, 0.043)
      const tension = gaussian(y - 1.224, 0.127) * sin(y * 114 - abs(x) * 34 + s * 0.3)
      const z =
        surfaceZ(x, y, 0.004) +
        0.0025 * roll +
        0.0014 * tension +
        (s > 0 ? 0.002 : 0) -
        0.008 * smoothstep(u, 0.57, 1)
      return [
        x,
        y,
        z,
        x,
        y,
        0.91 - 0.58 * smoothstep(u, 0.11, 0.69) + 0.12 * tension - 0.26 * gaussian(u, 0.026),
      ]
    })
    mesh(vest, geo, mat)
    const points = [
      [1.337, -0.002],
      [1.363, 0.012],
      [1.4, 0.034],
      [1.447, 0.062],
    ]
    line(
      vest,
      trim,
      0.00085,
      points.map(([y, x]) => [x * s, y, surfaceZ(x, y, 0.0087)]),
    )
  }
  for (const y of [1.167, 1.219, 1.271, 1.323]) {
    const z = surfaceZ(0, y, 0.011)
    oval(vest, horn, 0.002, y, z, 0.0074, 0.0074, 0.0023)
    oval(vest, trim, 0.002, y, z + 0.0017, 0.0058, 0.0058, 0.0013)
    for (const s of sides) oval(vest, horn, 0.002 + s * 0.0016, y, z + 0.003, 0.00077, 0.00077, 0.0006)
  }
  batch(vest)
  return vest
}

function coatDetails(
  parent: T.Group,
  lapel: Mat,
  jacket: Mat,
  thread: Mat,
  horn: Mat,
  gold: Mat,
  pearl: Mat,
  dbl: boolean,
) {
  const g = group(parent)
  for (const s of sides) {
    const lapelRows = [
      [1.102, -0.005, 0.001],
      [1.145, 0.008, 0.018],
      [1.18, 0.016, 0.033],
      [1.235, 0.029, 0.06],
      [1.3, 0.043, 0.093],
      [1.355, 0.052, 0.12],
      [1.404, 0.061, 0.146],
      [1.436, 0.066, 0.16],
      [1.455, 0.068, 0.17],
      [1.47, 0.069, 0.177],
      [1.482, 0.07, 0.181],
    ]
    if (dbl) {
      lapelRows[0] = [1.094, -0.014, 0.002]
      lapelRows[2][2] += 0.012
      lapelRows[3][2] += 0.013
      lapelRows[4][2] += 0.011
    }
    // Ascending peak cut, with a line of shadow under the turned collar.
    lapelRows.splice(-2, 2, [1.462, 0.068, 0.128], [1.477, 0.069, 0.095], [1.485, 0.07, 0.071])
    facing(g, lapel, s, lapelRows, 0.016, 0.0095)
    facing(
      g,
      lapel,
      s,
      [
        [1.463, 0.128, 0.13],
        [1.468, 0.108, 0.136],
        [1.481, 0.07, 0.15],
        [1.497, 0.069, 0.129],
        [1.515, 0.066, 0.102],
        [1.531, 0.068, 0.086],
        [1.538, 0.068, 0.077],
      ],
      0.018,
      0.009,
    )
    const tip = [
      [0.123, 1.36],
      [0.144, 1.398],
      [0.159, 1.433],
      [0.17, 1.455],
      [0.13, 1.462],
      [0.105, 1.472],
    ]
    line(
      g,
      thread,
      0.00072,
      tip.map(([x, y]) => [s * x, y, surfaceZ(x, y, 0.0174)]),
    )
    const notch = [
      [0.126, 1.464],
      [0.109, 1.471],
      [0.086, 1.48],
      [0.072, 1.486],
    ]
    line(
      g,
      thread,
      0.001,
      notch.map(([x, y]) => [s * x, y, surfaceZ(x, y, 0.0248)]),
    )
    const dart = [
      [1.024, 0.117],
      [1.089, 0.105],
      [1.15, 0.103],
      [1.195, 0.106],
      [1.245, 0.112],
      [1.305, 0.124],
    ]
    line(
      g,
      thread,
      0.00067,
      dart.map(([y, x]) => [s * x, y, surfaceZ(x, y, 0.01)]),
    )
    facing(
      g,
      thread,
      s,
      [
        [0.967, 0.081, 0.156],
        [0.972, 0.067, 0.162],
        [1.016, 0.065, 0.163],
      ],
      0.014,
      0.001,
      0.064,
    )
    facing(
      g,
      jacket,
      s,
      [
        [0.973, 0.075, 0.157],
        [0.976, 0.069, 0.161],
        [0.991, 0.067, 0.162],
        [1.015, 0.067, 0.162],
      ],
      0.017,
      0.002,
      0.064,
    )
    line(
      g,
      thread,
      0.0014,
      [0.067, 0.094, 0.127, 0.151, 0.161].map((x) => [
        x * s,
        1.014 + 0.064 * (x - 0.112),
        surfaceZ(x, 1.014, 0.02),
      ]),
    )
  }
  const pocketSlope = 0.19
  // Three folds in the pocket square.
  for (let i = 0; i < 3; i++) {
    const x = 0.106 + 0.016 * i
    const high = [1.34, 1.346, 1.342][i]
    facing(
      g,
      pearl,
      1,
      [
        [1.309, x, x + 0.033],
        [1.329, x + 0.002, x + 0.032],
        [high, x + 0.02, x + 0.027],
      ],
      0.015 + 0.001 * i,
      0.002,
      pocketSlope,
    )
  }
  facing(
    g,
    thread,
    1,
    [
      [1.297, 0.099, 0.176],
      [1.326, 0.099, 0.176],
    ],
    0.015,
    0.001,
    pocketSlope,
  )
  facing(
    g,
    jacket,
    1,
    [
      [1.299, 0.099, 0.175],
      [1.325, 0.099, 0.175],
    ],
    0.02,
    0.003,
    pocketSlope,
  )
  line(g, thread, 0.0011, [
    [0.107, 1.415, surfaceZ(0.107, 1.415, 0.029)],
    [0.123, 1.423, surfaceZ(0.123, 1.423, 0.028)],
  ])
  for (const s of dbl ? sides : [0]) {
    for (const y of dbl ? [1.19, 1.1, 1.014] : [1.107, 1.025])
      addButton(g, horn, dbl ? gold : thread, s * (0.059 + (y - 1.08) * 0.079), y, 0.0098)
  }
  batch(g)
  return g
}

// A standing band wraps the neck. Each separate wing rolls down over the silk knot.
function shirtDetails(parent: T.Group, shirt: Mat, pearl: Mat, seam: Mat) {
  const g = group(parent)
  shell(g, shirt, false)
  const stand = grid(72, 14, (u, v) => {
    const a = u * 2 * PI
    const front = smoothstep(cos(a), 0, 1)
    const y = lerp(1.514 - 0.034 * front, 1.5775 - 0.043 * max(0, cos(a)) ** 1.65, v)
    const x = sin(a) * lerp(0.089, 0.065, v)
    const z = cos(a) * lerp(0.102, 0.068, v) + 0.007
    return [x, y, z, u * 0.46, y, 0.61 + 0.225 * v - 0.204 * front]
  })
  mesh(g, stand, shirt)
  for (const s of sides) {
    const corner = (u: number, v: number) => {
      const theta = (u * PI) / 2
      const x = lerp(0.053 + 0.034 * u, 0.0004 + 0.065 * sin(theta), v)
      const y = lerp(1.449 + 0.066 * u, 1.534 + 0.044 * (1 - cos(theta) ** 1.65), v)
      const edge = sin(u * PI)
      const z =
        lerp(0.148 - 0.06 * u, 0.007 + 0.069 * cos(theta) + 0.02 * gaussian(u, 0.19), v) +
        0.014 * edge +
        0.011 * sin(v * PI)
      return [s * x, y, z]
    }
    const wing = grid(30, 30, (u, v) => {
      const [x, y, z] = corner(u, v)
      const shadow =
        0.9 +
        0.094 * sin(v * PI) -
        0.33 * gaussian(u, 0.1) -
        0.38 * gaussian(u - 1, 0.26) -
        0.27 * gaussian(v - 1, 0.15) -
        0.04 * gaussian(v, 0.063)
      return [x, y, z, x, y, shadow]
    })
    mesh(g, wing, shirt)
    const points = Array.from({ length: 11 }, (_, i) => corner(0, i / 10))
    line(
      g,
      seam,
      0.00068,
      points.map(([x, y, z]) => [x, y, z - 0.0002]),
    )
    line(
      g,
      seam,
      0.00096,
      Array.from({ length: 11 }, (_, i) => corner(i / 10, 0)),
    )
    line(
      g,
      shirt,
      0.00079,
      Array.from({ length: 11 }, (_, i) => corner(i / 10, 1)),
    )
    // Broad occlusion where the pressed wings return to the shirt front.
    const under = grid(16, 5, (u, v) => {
      const [x, y, z] = corner(u, 0)
      return [x, y - 0.008 * (1 - v), z - 0.014 * (1 - v), x, y, 0.54 + 0.128 * v]
    })
    mesh(g, under, shirt)
  }
  patch(
    g,
    shirt,
    1,
    [
      [1.012, -0.016, 0.016],
      [1.11, -0.016, 0.016],
      [1.23, -0.016, 0.016],
      [1.305, -0.016, 0.016],
      [1.355, -0.016, 0.016],
      [1.405, -0.016, 0.016],
      [1.46, -0.016, 0.016],
      [1.51, -0.016, 0.016],
    ],
    -0.007,
  )
  const buttons = group(g)
  for (let y = 1.064; y < 1.52; y += 0.079)
    oval(buttons, pearl, 0, y, surfaceZ(0, y, -0.003), 0.005, 0.005, 0.002)
  batch(g)
  batch(buttons)
  return buttons
}

function neckwear(parent: T.Group, silk: Mat, gold: Mat, index: number) {
  const g = group(parent)
  if (index === 3) {
    for (const s of sides) {
      const geo = grid(16, 18, (u, v) => {
        const x = s * (0.008 + 0.052 * v)
        const a = u * PI * 2
        const y = 1.501 + (0.011 + 0.017 * v) * sin(a)
        const z = 0.135 + (0.008 + 0.006 * v) * cos(a) - 0.008 * v
        return [x, y, z, v * 0.36, u * 0.27]
      })
      mesh(g, geo, silk)
    }
    oval(g, silk, 0, 1.501, 0.136, 0.015, 0.017, 0.013)
  } else {
    const w = [0.022, 0.024, 0.028][index]
    const skew = [0.004, 0.0015, 0][index]
    const length = [0.045, 0.042, 0.038][index]
    const low = 1.53 - length
    const knot = rings(
      g,
      silk,
      [
        [low - 0.001, 0.011, 0.006, 0.005, skew, 0.126],
        [low + 0.004, 0.012, 0.009, 0.009, skew, 0.128],
        [1.512, w * 0.94, 0.011, 0.012, 0, 0.119],
        [1.524, w, 0.011, 0.013, -skew * 0.3, 0.111],
        [1.53, w * 0.95, 0.01, 0.009, -skew * 0.6, 0.108],
        [1.533, w * 0.79, 0.008, 0.009, -skew * 0.6, 0.105],
        [1.534, w * 0.59, 0.003, 0.008, 0, 0.1],
      ],
      32,
      0.55,
      0.33,
    )
    const p = knot.geometry.getAttribute('position') as T.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i),
        x = p.getX(i)
      const angle = index === 2 ? 0 : x * (index === 1 ? 0.075 : 0.155)
      p.setY(i, y + angle)
    }
    knot.geometry.computeVertexNormals()
    const geo = grid(16, 48, (u, v) => {
      const y = lerp(1.013, low + 0.004, v)
      const w = sample(
        [
          [1.013, 0.0001],
          [1.043, 0.037],
          [1.144, 0.035],
          [1.365, 0.034],
          [1.455, 0.022],
          [low, 0.012],
        ],
        y,
        1,
      )
      const x = w * (2 * u - 1) + skew * v
      const knotFold = pow(v, 13)
      const z =
        surfaceZ(x, y, -0.0005) +
        0.004 * sin(u * PI) +
        0.003 * knotFold -
        0.007 * knotFold * cos(u * 4 * PI)
      return [
        x,
        y,
        z,
        x * 3.2,
        y * 3.2,
        1 - 0.31 * knotFold * gaussian(u - 0.5, 0.088) - 0.23 * pow(abs(2 * u - 1), 6),
      ]
    })
    const blade = mesh(group(g), geo, silk)
    const bladePos = geo.getAttribute('position') as T.BufferAttribute
    const base = bladePos.array.slice()
    g.userData.tuck = (tucked: boolean) => {
      for (let i = 0; i < bladePos.count; i++) {
        const y = base[i * 3 + 1]
        if (y < 1.115) bladePos.setY(i, tucked ? 1.115 : y)
      }
      bladePos.needsUpdate = true
      blade.geometry.computeVertexNormals()
    }
    line(g, gold, 0.0027, [
      [-0.024, 1.282, 0.153],
      [0.003, 1.285, 0.154],
      [0.024, 1.287, 0.152],
    ])
  }
  batch(g)
  return g
}

// A two-bone solve keeps the wrists on the knot and the soles on the floor.
function elbow(start: T.Vector3, end: T.Vector3, pole: T.Vector3, a: number, b: number) {
  const axis = end.clone().sub(start)
  const length = max(0.001, axis.length())
  axis.normalize()
  const h = clamp((length * length + a * a - b * b) / (2 * length), 0, a)
  const radius = sqrt(max(0, a * a - h * h))
  pole.addScaledVector(axis, -pole.dot(axis)).normalize()
  return start.clone().addScaledVector(axis, h).addScaledVector(pole, radius)
}

const SLEEVE = [
  [-0.109, 0.001, 0.001],
  [-0.105, 0.019, 0.029],
  [-0.097, 0.033, 0.042],
  [-0.084, 0.044, 0.056],
  [-0.069, 0.052, 0.063],
  [-0.045, 0.059, 0.071],
  [-0.018, 0.065, 0.078],
  [0.028, 0.068, 0.081],
  [0.09, 0.068, 0.079],
  [0.146, 0.065, 0.076],
  [0.219, 0.062, 0.071],
  [0.316, 0.057, 0.065],
  [0.387, 0.055, 0.061],
  [0.452, 0.054, 0.058],
  [0.49, 0.055, 0.058],
  [0.516, 0.055, 0.057],
  [0.55, 0.054, 0.057],
  [0.611, 0.055, 0.058],
  [0.675, 0.054, 0.057],
  [0.755, 0.05, 0.054],
  [0.82, 0.046, 0.051],
  [0.893, 0.044, 0.049],
  [0.936, 0.045, 0.049],
  [0.944, 0.045, 0.049],
  [0.948, 0.044, 0.048],
  [0.948, 0.035, 0.036],
]
const TROUSER = [
  [-0.071, 0.085, 0.101],
  [0, 0.093, 0.109],
  [0.061, 0.095, 0.108],
  [0.105, 0.094, 0.105],
  [0.192, 0.09, 0.098],
  [0.275, 0.084, 0.092],
  [0.358, 0.079, 0.083],
  [0.43, 0.074, 0.078],
  [0.475, 0.073, 0.075],
  [0.516, 0.074, 0.076],
  [0.558, 0.072, 0.074],
  [0.602, 0.071, 0.077],
  [0.668, 0.072, 0.078],
  [0.71, 0.07, 0.076],
  [0.8, 0.066, 0.071],
  [0.852, 0.064, 0.069],
  [0.918, 0.063, 0.069],
  [0.946, 0.063, 0.067],
  [0.97, 0.064, 0.068],
  [0.992, 0.065, 0.07],
  [0.999, 0.065, 0.07],
  [1, 0.064, 0.069],
  [1, 0.058, 0.065],
]

// Curved cross sections bridge the elbow and knee, avoiding a visible joint seam.
function limb(g: T.Group, mat: Mat, arm: boolean, side: number) {
  const source = arm ? SLEEVE : TROUSER
  const sections: Row[] = []
  for (let j = 1; j < source.length; j++) {
    const start = source[j - 1],
      end = source[j]
    const count = max(1, Math.ceil((end[0] - start[0]) / (arm ? 0.016 : 0.019)))
    for (let k = 0; k < count; k++) sections.push(start.map((v, i) => lerp(v, end[i], k / count)))
  }
  sections.push(source[source.length - 1])
  const segments = 36
  const geo = grid(segments, sections.length - 1, (u, v) => [
    0,
    0,
    0,
    u * (arm ? 0.345 : 0.49),
    -sections[Math.round(v * (sections.length - 1))][0] * (arm ? 0.58 : 0.882),
  ])
  const pos = geo.getAttribute('position') as T.BufferAttribute
  pos.setUsage(T.DynamicDrawUsage)
  const tube = mesh(g, geo, mat)
  tube.frustumCulled = false
  const axis = new V(),
    center = new V(),
    local = new V(),
    rot = new T.Quaternion()
  const circle = Array.from({ length: segments + 1 }, (_, i) => {
    const theta = PI - (i * PI * 2) / segments
    return [sin(theta), cos(theta), theta]
  })
  // Compute the cloth folds once in the local frame of each section. The bend
  // increases the amplitude on the inside of the elbow and the back of the knee.
  const tint: number[] = []
  const drape = sections.map(([t]) =>
    circle.map(([s, ca, theta]) => {
      const outer = s * side
      const roll = arm ? smoothstep(ca, -0.9, 0.5) : 1 - smoothstep(ca, -0.9, 0.62)
      const bias = t + 0.024 * outer - 0.014 * ca + 0.007 * side
      const elbowFold =
        gaussian(t - 0.489, 0.134) * roll * (sin(106 * bias) + 0.42 * sin(194 * t + 5 * theta))
      const stretch = gaussian(t - 0.405, 0.126) * roll * sin(51 * bias + 2.4 * ca)
      const seam = gaussian(ca + 0.101, 0.083) * smoothstep(outer, 0.76, 1)
      const line = arm ? 0 : 0.009 * pow(abs(ca), 43)
      const ankle = arm
        ? 0
        : gaussian(t - 0.918, 0.052) * sin(103 * t + 3 * s + ca) * (0.002 + 0.003 * max(0, ca))
      const thigh = arm ? 0 : gaussian(t - 0.144, 0.073) * sin(77 * t + 3 * outer) * 0.0025
      const crown = arm
        ? gaussian(t - 0.078, 0.105) * (0.84 + 0.16 * cos(25 * t)) * sin(theta * 7 + 6 * t) * 0.0013
        : 0
      const taper = arm ? 1 - 0.52 * gaussian(t, -0.083) : 1
      const pleat = arm ? 0 : pow(abs(ca), 5) * 0.19
      const folds =
        taper *
        (0.0012 * sin(theta * 6 + side * t * 6) +
          0.0018 * stretch -
          0.0012 * seam +
          ankle +
          thigh +
          crown)
      const shade = arm
        ? 0.42 * smoothstep(-outer, 0.19, 0.99) * gaussian(t - 0.147, 0.24) +
          0.11 * gaussian(t - 0.49, 0.13)
        : 0.49 * (1 - smoothstep(t, 0.127, 0.345)) + 0.19 * gaussian(t - 0.51, 0.096) * roll
      const hemShade = arm ? 0.62 * smoothstep(t, 0.944, 0.948) : 0.13 * gaussian(t - 0.995, 0.006)
      const value = clamp(1 - shade - 0.19 * seam - 0.074 * elbowFold - hemShade, 0.235, 1.09)
      tint.push(value, value, value)
      return { folds, elbowFold, line, pleat }
    }),
  )
  geo.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  const deform = (a: T.Vector3, b: T.Vector3, c: T.Vector3, fit = 1) => {
    const upper = b.clone().sub(a),
      lower = c.clone().sub(b)
    const angle = upper.angleTo(lower)
    const blend = 0.109 + 0.05 * angle
    const rotUpper = new T.Quaternion().setFromUnitVectors(DOWN, upper.clone().normalize())
    const rotLower = new T.Quaternion()
      .setFromUnitVectors(upper.clone().normalize(), lower.clone().normalize())
      .multiply(rotUpper)
    // A raised arm carries the crown of the sleeve with it. Hold only the
    // first centimetres upright, and draw them into the armhole.
    const raised = arm ? smoothstep(DOWN.angleTo(upper), 0.55, 1.65) : 0
    const crownEnd = lerp(0.12, 0.05, raised)
    for (let j = 0; j < sections.length; j++) {
      const [t, sx, sz] = sections[j]
      const gather = arm ? 1 - 0.24 * raised * (1 - smoothstep(t, -0.06, 0.13)) : 1
      const mix = smoothstep(t, 0.5 - blend, 0.5 + blend)
      if (t <= 0.5) center.copy(a).addScaledVector(upper, t * 2)
      else center.copy(b).addScaledVector(lower, t * 2 - 1)
      const amount = pow(max(0, 1 - abs(t - 0.5) / blend), 2) * blend * 0.42
      center.addScaledVector(lower, amount).addScaledVector(upper, -amount)
      rot.slerpQuaternions(rotUpper, rotLower, mix)
      if (arm && t < crownEnd) {
        const weight = lerp(smoothstep(t, -0.05, crownEnd), 1, raised * 0.62)
        rot.slerp(new T.Quaternion(), 1 - weight)
        axis.copy(a).addScaledVector(DOWN, t * 0.64)
        center.lerp(axis, 1 - weight)
      }
      for (let i = 0; i <= segments; i++) {
        const [s, ca, theta] = circle[i]
        const { folds: base, elbowFold, line, pleat } = drape[j][i]
        const folds = base + (arm ? 0.00365 : 0.0028) * elbowFold * (0.52 + angle * 0.59)
        const hem =
          !arm && t > 0.9
            ? 0.007 * sin(theta * 3 + 0.8) * sin((t - 0.9) * 30) + 0.012 * ca * smoothstep(t, 0.93, 1)
            : 0
        local.set(s * (sx + folds) * (1 - pleat) * fit * gather, hem, ca * (sz + folds + line) * fit * gather)
        local.applyQuaternion(rot).add(center)
        if (arm && t < 0.1) local.x -= side * 0.005 * (1 - smoothstep(t, -0.084, 0.1))
        pos.setXYZ(j * (segments + 1) + i, local.x, local.y, local.z)
      }
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  }
  return { tube, deform }
}

function oxford(parent: T.Group, leather: Mat, sole: Mat, seam: Mat, side: number) {
  const g = group(parent)
  const shoe = [
    [-0.084, 0.0002, 0.036, 0.035],
    [-0.077, 0.036, 0.089, 0.033],
    [-0.056, 0.051, 0.105, 0.027],
    [-0.026, 0.055, 0.116, 0.024],
    [0.012, 0.054, 0.127, 0.025],
    [0.05, 0.051, 0.122, 0.024],
    [0.088, 0.056, 0.097, 0.023],
    [0.123, 0.061, 0.08, 0.02],
    [0.158, 0.06, 0.07, 0.02],
    [0.186, 0.056, 0.066, 0.022],
    [0.208, 0.049, 0.06, 0.025],
    [0.224, 0.037, 0.052, 0.026],
    [0.231, 0.022, 0.046, 0.031],
    [0.234, 0.0002, 0.0335, 0.033],
  ]
  // Last, welt and outsole. The upper curves in below the toe and meets the welt.
  const upper = (z: number, theta: number) => {
    const r = sample(shoe, z, 1)
    const h = sample(shoe, z, 2)
    const l = sample(shoe, z, 3)
    const x = r * sin(theta) * (0.92 + 0.072 * cos(theta))
    const wrinkle = 0.0011 * gaussian(z - 0.111, 0.029) * sin(518 * z + 8 * theta)
    const h1 = lerp(l, h, 0.28)
    const y =
      h1 +
      (cos(theta) > 0 ? h - h1 + wrinkle : h1 - l) * Math.sign(cos(theta)) * pow(abs(cos(theta)), 0.88)
    return [x, y, z]
  }
  const top = grid(48, 66, (u, v) => upper(lerp(-0.084, 0.234, v), PI - 2 * PI * u))
  mesh(g, top, leather)
  const base = grid(32, 66, (u, v) => {
    const z = lerp(-0.084, 0.234, v)
    const a = PI - u * 2 * PI
    const r = sample(shoe, z, 1)
    const x = Math.sign(sin(a)) * pow(abs(sin(a)), 0.55) * (r + 0.003 * smoothstep(r, 0, 0.012))
    const y = sample(shoe, z, 3) - 0.0065 + Math.sign(cos(a)) * 0.0108 * pow(abs(cos(a)), 0.29)
    return [x, y, z]
  })
  mesh(g, base, sole)
  for (const s of sides) {
    line(
      g,
      seam,
      0.0011,
      shoe.map(([z, r, h, l]) => [s * (r + 0.0012 * smoothstep(r, 0, 0.012)), l + 0.0019, z]),
    )
    line(
      g,
      seam,
      0.0009,
      [0.038, 0.051, 0.076, 0.101, 0.121].map((z) => upper(z, 0.47 * s)),
    )
  }
  rings(
    g,
    sole,
    [
      [0, 0.049, 0.037, 0.045, 0, -0.027],
      [0.023, 0.05, 0.04, 0.048, 0, -0.027],
    ],
    28,
    0.48,
  )
  rings(
    g,
    sole,
    [
      [0.081, 0.041, 0.045, 0.042],
      [0.15, 0.046, 0.048, 0.048],
    ],
    24,
  )
  for (let i = 0; i < 5; i++) {
    const z = 0.048 + i * 0.012
    const h = sample(shoe, z, 2)
    line(g, seam, 0.0019, [
      [-0.021, h - 0.004, z],
      [0, h + 0.001, z + 0.002],
      [0.021, h - 0.006, z + 0.005],
    ])
  }
  for (const z of [0.149, 0.152]) {
    line(
      g,
      seam,
      0.00078,
      Array.from({ length: 19 }, (_, i) => {
        const theta = (i / 9 - 1) * PI * 0.55
        const p = upper(z + 0.004 * cos(theta), theta)
        return [p[0] + 0.00029 * sin(theta), p[1] + 0.00029 * cos(theta), p[2]]
      }),
    )
  }
  batch(g)
  g.rotation.y = side * 0.112
  return g
}

function cuff(parent: T.Group, shirt: Mat, pearl: Mat, watch: Mat, trim: Mat, s: number) {
  const g = group(parent)
  rings(
    g,
    shirt,
    [
      [0.005, 0.001, 0.001],
      [0.007, 0.028, 0.034],
      [0.004, 0.035, 0.039],
      [0.005, 0.037, 0.041],
      [0.008, 0.0375, 0.041],
      [0.026, 0.039, 0.042],
      [0.0335, 0.039, 0.042],
      [0.034, 0.037, 0.04],
      [0.046, 0.036, 0.039],
    ],
    32,
    0.858,
  )
  const cufflink = new T.Mesh(new T.CylinderGeometry(0.0065, 0.0065, 0.004, 20), trim)
  cufflink.position.set(0.038 * s, 0.015, 0.003)
  cufflink.rotation.z = PI / 2
  g.add(cufflink)
  oval(g, watch, s * 0.04, 0.015, 0.003, 0.001, 0.005, 0.005)
  if (s > 0) {
    rings(
      g,
      watch,
      [
        [-0.013, 0.026, 0.032],
        [-0.012, 0.028, 0.034],
        [0.004, 0.028, 0.034],
        [0.006, 0.026, 0.032],
      ],
      36,
      0.885,
    )
    const bezel = mesh(g, new T.TorusGeometry(0.018, 0.00175, 10, 40), trim)
    bezel.rotation.y = PI / 2
    bezel.position.set(0.034, -0.005, 0)
    const face = mesh(g, new T.CylinderGeometry(0.017, 0.017, 0.0023, 44), pearl)
    face.rotation.z = -PI / 2
    face.position.set(0.033, -0.005, 0)
    oval(g, trim, 0.028, -0.005, 0, 0.0067, 0.02, 0.02)
    for (const i of [-1, 1]) {
      oval(g, trim, 0.026, -0.005, i * 0.018, 0.003, 0.009, 0.004)
      oval(g, trim, 0.031, i * 0.018 - 0.005, 0, 0.0027, 0.002, 0.003)
    }
    for (let i = 0; i < 12; i++) {
      const y = cos((i * PI) / 6),
        z = sin((i * PI) / 6)
      line(g, watch, 0.00036, [
        [0.0344, y * 0.0125 - 0.005, z * 0.0125],
        [0.0344, y * 0.015 - 0.005, z * 0.015],
      ])
    }
    line(g, watch, 0.00077, [
      [0.0345, 0.002, -0.007],
      [0.0345, -0.005, 0],
      [0.0345, 0.003, 0.0098],
    ])
    line(g, trim, 0.00037, [
      [0.0348, -0.0065, -0.002],
      [0.0348, -0.001, 0.014],
    ])
    oval(g, trim, 0.035, -0.005, 0, 0.001, 0.0016, 0.0016)
  }
  batch(g)
  return g
}

type TieAction = 'pickup' | 'retie' | 'remove'

// Each blade hangs from an actual thumb/index contact. A continuous fabric bridge
// between them becomes the crossing pass, then winds into the finished knot.
function looseTie(parent: T.Group, mat: Mat) {
  const right = new V(),
    left = new V()
  function ribbon(lengthwise: number) {
    const across = 8
    const geometry = grid(across, lengthwise, (u, v) => [0, 0, 0, u * 0.17, v * 1.05])
    const part = mesh(parent, geometry, mat)
    part.frustumCulled = false
    part.visible = false
    const pos = geometry.attributes.position as T.BufferAttribute
    pos.setUsage(T.DynamicDrawUsage)
    return {
      part,
      drape(nodes: T.Vector3[], width: number, blade: boolean, twist: number, roll = 0) {
        if (!part.visible) return
        const line = new T.CatmullRomCurve3(nodes)
        const tangent = new V(),
          centre = new V()
        const xAxis = new V(),
          zAxis = new V()
        for (let j = 0; j <= lengthwise; j++) {
          const t = j / lengthwise
          line.getPoint(t, centre)
          line.getTangent(t, tangent)
          const r = blade ? width * (0.48 + 0.52 * t) * (1 - smoothstep(t, 0.922, 1)) : width
          const angle = twist * sin(PI * t) + roll
          xAxis.set(-tangent.y, tangent.x, 0)
          if (xAxis.lengthSq() < 0.004) xAxis.set(1, 0, 0)
          xAxis.normalize().applyAxisAngle(tangent, angle)
          zAxis.crossVectors(tangent, xAxis).normalize()
          for (let i = 0; i <= across; i++) {
            const q = (2 * i) / across - 1
            const w = r * q,
              h = r * (0.19 * (1 - q * q) + 0.08 * cos(q * PI * 2) * Math.exp(-9 * t))
            pos.setXYZ(
              j * (across + 1) + i,
              centre.x + xAxis.x * w + zAxis.x * h,
              centre.y + xAxis.y * w + zAxis.y * h,
              centre.z + xAxis.z * w + zAxis.z * h,
            )
          }
        }
        pos.needsUpdate = true
        geometry.computeVertexNormals()
      },
    }
  }
  const wide = ribbon(32),
    narrow = ribbon(26),
    bridge = ribbon(32)
  function update(t: number, action: TieAction, knot: number) {
    const pickup = action === 'pickup',
      remove = action === 'remove'
    const reveal = pickup ? smoothstep(t, 0.087, 0.155) : smoothstep(t, 0.17, 0.26)
    const release = remove ? smoothstep(t, 0.67, 0.79) : smoothstep(t, 0.671, 0.775)
    const amount = reveal * (1 - release)
    wide.part.visible = narrow.part.visible = bridge.part.visible = amount > 0.0002
    if (!wide.part.visible) return
    const spread = pickup ? smoothstep(t, 0.236, 0.328) : 1
    const lift =
      (pickup ? smoothstep(t, 0.343, 0.453) : smoothstep(t, 0.178, 0.296)) *
      (remove ? 1 - smoothstep(t, 0.399, 0.545) : 1)
    const cross = remove ? 0 : smoothstep(t, 0.435, 0.574)
    const loop = remove ? 0 : smoothstep(t, 0.51, 0.695)
    const finish = remove ? 0 : smoothstep(t, 0.638, 0.793)
    const rig = new V(-0.004, lerp(1.397, 1.506, finish), lerp(0.205, 0.132, finish))
    const r = right.clone().lerp(rig, finish * 0.97)
    const l = right
      .clone()
      .add(new V(0.022, -0.025, -0.014))
      .lerp(left, spread)
      .lerp(rig, finish)
    const swing = (0.024 * sin(t * 26) + 0.035 * sin(t * 13)) * (1 - loop)
    const bow = knot === 3 ? smoothstep(t, 0.565, 0.664) : 0
    const height =
      (1 - 0.73 * bow) *
      (remove ? 0.405 : 0.438 - 0.095 * lift) *
      (0.19 + 0.81 * reveal) *
      (1 - 0.61 * release)
    const fall = (start: T.Vector3, side: number, f: number) => {
      const y = start.y - f * height * (side === 1 ? 0.8 : 1)
      const x =
        start.x * (1 - 0.72 * loop * f) +
        side * 0.031 * sin(1.6 * f) * (1 - loop) +
        swing * (0.48 * side * f + 0.84 * f * f)
      const z = start.z + f * 0.026 * sin(7 * t + side) + 0.012 * sin(f * 4 + t * 13)
      const minZ = surfaceZ(x, y, 0.031) + 0.006
      const depth = lerp(z, max(minZ, z), smoothstep(f, 0, 0.23))
      return new V(x, y, depth + (side === 1 ? -0.007 : 0.01) * sin(PI * f))
    }
    const wrap = sin(PI * loop) * 0.021
    const wideNodes = [
      r,
      fall(r, -1, 0.12).add(new V(-wrap, 0.038 * sin(PI * cross), wrap)),
      fall(r, -1, 0.34).add(new V(wrap * 0.3, 0, 0)),
      fall(r, -1, 0.67),
      fall(r, -1, 1),
    ]
    const narrowNodes = [l, fall(l, 1, 0.18), fall(l, 1, 0.57), fall(l, 1, 1)]
    const centre = r.clone().lerp(l, 0.5)
    const fold = centre.clone().add(new V(0, -0.058 * spread + 0.054 * (1 - spread), 0.014))
    if (!remove) fold.lerp(new V(0, 1.516, 0.128), lift)
    const offset = (0.013 + 0.015 * cross) * lift
    fold.z = lerp(fold.z, 0.071, lift)
    fold.y = lerp(fold.y, 1.522, lift)
    const crest = lift * (1 - finish) * 0.006
    bridge.drape(
      [
        r,
        r
          .clone()
          .lerp(fold, 0.58)
          .add(new V(-offset, crest, 0.003)),
        fold,
        l
          .clone()
          .lerp(fold, 0.58)
          .add(new V(offset, crest, -0.004)),
        l,
      ],
      0.011 * amount,
      false,
      0.29 + loop,
    )
    narrow.drape(narrowNodes, 0.018 * amount, true, -0.46 * sin(17 * t), -0.14)
    wide.drape(wideNodes, 0.032 * amount, true, 0.51 * sin(16 * t) + wrap * 12, 0.09)
  }
  return { right, left, update }
}

// Times are normalized. Keys carry a pinch location, pointing direction,
// closing fraction and axial roll. The wrist is solved backwards from the pinch.
const TIE_RIGHT = [
  [0, -0.263, 0.746, 0.094, 0, -1, 0.1, 0.21, 0],
  [0.056, -0.32, 0.94, 0.344, 0.1, -0.52, 0.93, 0.06, 0.24],
  [0.122, -0.26, 1.097, 0.513, 0.39, 0.03, 0.87, 0.22, 0.55],
  [0.156, -0.249, 1.114, 0.499, 0.52, 0.14, 0.77, 0.94, 0.65],
  [0.219, -0.193, 1.324, 0.417, 0.73, 0.57, 0.36, 0.99, 0.87],
  [0.274, -0.108, 1.421, 0.354, 0.82, 0.44, 0.16, 0.952, 0.94],
  [0.338, -0.09, 1.43, 0.322, 0.92, 0.37, -0.08, 0.95, 0.95],
  [0.421, -0.058, 1.49, 0.175, 0.746, 0.568, -0.295, 0.96, 1],
  [0.481, -0.046, 1.433, 0.189, 0.815, 0.37, -0.37, 0.91, 1],
  [0.543, 0.025, 1.415, 0.222, 0.82, 0.441, -0.301, 0.98, 1],
  [0.588, 0.016, 1.463, 0.196, 0.791, 0.56, -0.26, 0.92, 0.86],
  [0.638, -0.041, 1.425, 0.195, 0.828, 0.35, -0.42, 0.916, 1],
  [0.686, -0.01, 1.383, 0.207, 0.93, 0.225, -0.26, 0.975, 0.98],
  [0.742, -0.008, 1.311, 0.185, 0.922, 0.12, -0.334, 0.96, 1],
  [0.795, -0.015, 1.235, 0.17, 0.93, -0.17, -0.32, 0.53, 1],
  [0.86, -0.062, 1.15, 0.213, 0.77, -0.43, -0.21, 0.325, 0.81],
  [0.945, -0.193, 0.891, 0.228, 0.43, -0.84, 0.19, 0.16, 0.28],
  [1, -0.262, 0.749, 0.093, 0, -1, 0.1, 0.2, 0],
]
const TIE_LEFT = [
  [0, 0.267, 0.743, 0.102, 0, -1, 0.11, 0.17, 0],
  [0.066, 0.139, 1.228, 0.315, -0.72, 0.42, 0.07, 0.35, 0.64],
  [0.115, 0.014, 1.493, 0.145, -0.718, 0.565, -0.407, 0.917, 1],
  [0.157, 0.026, 1.44, 0.209, -0.794, 0.45, -0.32, 0.986, 1],
  [0.218, 0.16, 1.172, 0.308, -0.68, 0.12, 0.34, 0.937, 0.8],
  [0.253, 0.137, 1.218, 0.364, -0.753, 0.467, 0.04, 0.26, 0.77],
  [0.292, 0.034, 1.353, 0.349, -0.933, 0.347, -0.05, 0.4, 0.94],
  [0.332, 0.061, 1.403, 0.315, -0.85, 0.31, -0.17, 0.96, 0.926],
  [0.427, 0.052, 1.481, 0.17, -0.772, 0.479, -0.385, 0.943, 1],
  [0.475, 0.033, 1.401, 0.192, -0.87, 0.37, -0.326, 0.952, 1],
  [0.539, 0.006, 1.351, 0.178, -0.887, 0.256, -0.34, 0.97, 0.92],
  [0.594, 0.007, 1.377, 0.182, -0.922, 0.285, -0.326, 0.96, 1],
  [0.641, 0.031, 1.416, 0.171, -0.9, 0.33, -0.31, 0.96, 1],
  [0.694, 0.02, 1.445, 0.162, -0.76, 0.45, -0.41, 0.95, 1],
  [0.752, 0.01, 1.494, 0.143, -0.826, 0.49, -0.38, 0.984, 0.97],
  [0.786, 0.013, 1.503, 0.135, -0.79, 0.487, -0.31, 0.98, 1],
  [0.826, 0.054, 1.466, 0.166, -0.754, 0.526, -0.33, 0.61, 1],
  [0.872, 0.088, 1.37, 0.227, -0.881, 0.264, -0.32, 0.26, 0.89],
  [0.95, 0.21, 0.926, 0.242, -0.26, -0.84, 0.18, 0.19, 0.36],
  [1, 0.267, 0.743, 0.1, 0, -1, 0.1, 0.17, 0],
]
const RETIE = [
  [0, 0.264, 0.743, 0.1, 0, -1, 0.1, 0.21, 0],
  [0.088, 0.142, 1.182, 0.326, -0.62, 0.355, 0.17, 0.21, 0.64],
  [0.164, 0.038, 1.48, 0.156, -0.72, 0.556, -0.4, 0.77, 1],
  [0.224, 0.027, 1.449, 0.171, -0.741, 0.496, -0.37, 0.94, 1],
  [0.318, 0.056, 1.397, 0.223, -0.858, 0.267, -0.28, 0.96, 0.94],
  [0.388, 0.074, 1.446, 0.195, -0.836, 0.332, -0.35, 0.93, 0.98],
  [0.424, 0.055, 1.486, 0.173, -0.76, 0.51, -0.353, 0.94, 1],
]
const REMOVE_TIE = [
  [0.318, 0.056, 1.397, 0.223, -0.858, 0.267, -0.28, 0.96, 0.94],
  [0.399, 0.081, 1.472, 0.203, -0.841, 0.448, -0.222, 0.96, 0.94],
  [0.508, 0.107, 1.505, 0.31, -0.757, 0.504, 0.15, 0.94, 0.79],
  [0.663, 0.128, 1.224, 0.406, -0.868, 0.073, 0.28, 0.95, 0.821],
  [0.744, 0.153, 1.037, 0.379, -0.638, -0.31, 0.312, 0.86, 0.64],
  [0.801, 0.205, 0.96, 0.3, -0.356, -0.71, 0.323, 0.264, 0.488],
  [1, 0.267, 0.743, 0.1, 0, -1, 0.1, 0.17, 0],
]

const DRESS = [
  [0, 0.27, 0.88, 0.06, 0, -1, 0],
  [0.24, 0.222, 1.148, 0.182, -0.78, 0.42, -0.36],
  [0.38, 0.22, 1.312, 0.19, -0.74, 0.5, -0.39],
  [0.52, 0.195, 1.251, 0.221, -0.87, 0.19, -0.34],
  [0.67, 0.181, 1.157, 0.215, -0.91, -0.15, -0.38],
  [0.81, 0.169, 1.067, 0.21, -0.94, -0.34, -0.29],
  [1, 0.27, 0.88, 0.06, 0, -1, 0],
]
// Time-aware Hermite slopes retain velocity through neighbouring poses.
// Opposing slopes settle to a stop at an extremum and cannot overshoot it.
function sampleGesture(keys: Row[], time: number, target: T.Vector3, direction: T.Vector3, mirror = 1) {
  let i = 1
  while (i < keys.length - 1 && keys[i][0] < time) i++
  const a = keys[i - 1],
    b = keys[i],
    dt = b[0] - a[0]
  const t = clamp((time - a[0]) / dt, 0, 1)
  const slope = (row: number, k: number) => {
    if (row === 0 || row === keys.length - 1) return 0
    const prev = keys[row - 1],
      mid = keys[row],
      next = keys[row + 1]
    const p = (mid[k] - prev[k]) / (mid[0] - prev[0])
    const q = (next[k] - mid[k]) / (next[0] - mid[0])
    return p * q <= 0 ? 0 : (2 * p * q) / (p + q)
  }
  const get = (k: number) =>
    lerp(a[k], b[k], t * t * (3 - 2 * t)) +
    dt * t * (1 - t) * ((1 - t) * slope(i - 1, k) - t * slope(i, k))
  target.set(mirror * get(1), get(2), get(3))
  direction.set(mirror * get(4), get(5), get(6)).normalize()
  return { grip: a.length > 7 ? get(7) : 0.35, turn: a.length > 8 ? get(8) : 1 }
}

function limbs(
  parent: T.Group,
  chest: T.Group,
  s: number,
  mats: Record<string, Mat>,
  prop: ReturnType<typeof looseTie>,
  collarbone: T.Group,
) {
  const { pants, jacket, skin, nails, leather, sole, thread, shirt, gold, pearl } = mats
  const leg = limb(parent, pants, false, s)
  const arm = limb(chest, jacket, true, s)
  const foot = oxford(parent, leather, sole, thread, s)
  const toes = group(foot)
  toes.position.z = JOINTS.ball
  foot.updateWorldMatrix(true, true)
  bindGarment(
    foot.children.filter((o): o is T.Mesh => o instanceof T.Mesh),
    [foot, toes],
    shoeWeights,
  )
  const hand = group(chest)
  hand.scale.set(0.98, 1, 0.985)
  const curlFingers = makeHand(hand, skin, nails, s)
  const wrist = cuff(chest, shirt, pearl, leather, gold, s)
  const sleeveButtons = group(chest)
  for (let i = 0; i < 4; i++)
    oval(sleeveButtons, thread, s * 0.034, 0.036 + i * 0.014, -0.032, 0.006, 0.006, 0.005)
  batch(sleeveButtons)
  const socket = new V(s * 0.211, 1.431, -0.002),
    shoulder = socket.clone()
  const settle = pivot(collarbone, s * 0.022, 1.452, 0.02)
  let resting = false
  const lastHip = new V()
  let lastTime = -1
  const lastOrientation = new T.Quaternion()
  function pose(p: ActorPose, pelvis: T.Group, bare: boolean, action: TieAction, knot: number) {
    const { phase, walk, sit, tie, dress, time } = p
    const g = p.gait
    const lead = (g?.stride ?? cos(phase) * walk) * (1 - sit)
    const weight = (g?.sway ?? sin(phase) * walk) * (1 - sit)
    const pace = g?.pace ?? walk
    const swing = s * (lead + 0.105 * weight) * (0.83 + 0.17 * pace)
    const sole = g?.feet[s < 0 ? 0 : 1]
    const fold = smoothstep(sit, 0, 0.86)
    const ankle = new V(
      lerp(sole?.x ?? s * 0.118, s * 0.155, fold),
      0.096 + (sole?.y ?? 0) * (1 - fold),
      lerp(sole?.z ?? s * 0.031, 0.441 + 0.049 * s, fold),
    )
    const cross = (p.body?.cross || 0) * sit
    const lifted = s < 0 ? sin(PI * cross) : 0
    if (cross > 0) {
      ankle.lerp(s < 0 ? new V(0.213, 0.277, 0.508) : new V(0.066, 0.096, 0.444), cross)
      ankle.y += 0.118 * lifted
      ankle.z += 0.122 * lifted
    }
    foot.position.set(ankle.x, ankle.y - 0.096, ankle.z)
    const pitch = (sole?.pitch ?? 0) * (1 - fold)
    const yaw = lerp(sole?.yaw ?? s * 0.112, s * 0.112, fold)
    // The heel peels away while the toes stay flat on the floor. The gait
    // rolls about the tip, so bring that support back to the ball.
    const flex = max(0, pitch)
    const tip = 0.212 - JOINTS.ball
    foot.position.y -= tip * sin(flex)
    foot.position.x -= tip * (1 - cos(flex)) * sin(yaw)
    foot.position.z -= tip * (1 - cos(flex)) * cos(yaw)
    toes.rotation.x = -flex
    foot.rotation.set(pitch, yaw, 0, 'YXZ')
    const recorded = p.mocap?.sides[s < 0 ? 0 : 1],
      take = p.mocap?.weight ?? 0
    if (recorded) {
      foot.quaternion.slerp(recorded.foot, take)
      const landing = recorded.ankle.clone().sub(new V(0, 0.096, 0).applyQuaternion(recorded.foot))
      foot.position.lerp(landing, take)
      const tilt = foot.rotation.x
      toes.rotation.x = -max(0, tilt) * (1 - smoothstep(foot.position.y, 0.09, 0.2) * 0.7)
      // Neither the heel nor the ball of the foot may sink into the floor.
      const lowest = foot.position.y - (tilt > 0 ? JOINTS.ball : 0.077) * sin(abs(tilt))
      foot.position.y -= min(0, lowest) * take
    }
    ankle.set(0, 0.096, 0).applyQuaternion(foot.quaternion).add(foot.position)
    // The hip on the advancing side comes forward as the shoulder recedes.
    const start = new V(s * 0.088, 0, 0).applyQuaternion(pelvis.quaternion).add(pelvis.position)
    if (s < 0) foot.rotation.x += cross * 0.328 + 0.15 * lifted
    const kneePole = new V(s * (0.08 + 0.11 * sit) + 0.39 * sin(yaw) * walk, 0.02, 1)
    if (recorded) kneePole.lerp(recorded.knee, take)
    const knee = elbow(
      start,
      ankle,
      kneePole,
      0.426,
      0.422,
    )
    if (cross > 0) {
      knee.lerp(s < 0 ? new V(0.077, 0.711, 0.366) : new V(0.078, 0.539, 0.396), cross)
      knee.y += 0.074 * lifted
    }
    // While standing, only a visible shift of weight needs new cloth.
    const still = walk === 0 && sit === 0 && !recorded
    if (!resting || !still || lastHip.distanceToSquared(start) > 4e-8) {
      leg.deform(start, knee, ankle)
      lastHip.copy(start)
    }
    resting = still
    const idle = (1 - sit) * (1 - walk)
    const sway = sin(time * 0.72 + s) * idle
    const target = new V(
      s * (0.258 + 0.008 * walk + 0.004 * sway - 0.012 * max(0, -swing)),
      0.869 + 0.019 * swing * swing + 0.035 * max(0, -swing) + 0.004 * sway,
      0.043 - (0.172 + s * 0.007) * swing + 0.019 * s * idle,
    )
    target.z += 0.007 * sin(time * 1.46 + s * 0.77)
    const direction = new V(-s * 0.04, -1, 0.091 - 0.255 * swing + 0.054 * s * weight + 0.052 * sway)
    if (sit > 0) {
      const rest = smoothstep(sit, 0, 0.68)
      target.lerp(s === 1 ? new V(0.394, 1.14, 0.255) : new V(-0.155, 1.026, 0.261), rest)
      target.y += 0.155 * sin(PI * sit)
      target.z += 0.068 * sin(PI * sit)
      direction.lerp(s === 1 ? new V(-0.09, -0.14, 0.98) : new V(0.23, -0.245, 0.94), rest)
    }
    const neutral = target.clone(),
      relaxed = direction.clone()
    const curl = 0.281 + 0.047 * s * weight + 0.024 * swing + 0.018 * pace
    let grip = lerp(0.196, curl, walk) + 0.071 * smoothstep(sit, 0, 0.92)
    let point = 0
    let turn = -0.787 * smoothstep(sit, 0, 0.96)
    let anchor = 0
    if (tie > 0) {
      const unfastening = action === 'remove' && tie > 0.318
      const retying = action !== 'pickup' && tie < 0.424
      const keys = unfastening ? REMOVE_TIE : retying ? RETIE : s < 0 ? TIE_RIGHT : TIE_LEFT
      const pose = sampleGesture(keys, tie, target, direction, unfastening || retying ? s : 1)
      if (retying && !unfastening) {
        target.y -= s * 0.012 * sin((PI * tie) / 0.424)
        target.z -= s * 0.008 * sin((PI * tie) / 0.424)
      }
      if (action !== 'remove' && tie > 0.55) {
        const phase = smoothstep(tie, 0.55, 0.784)
        const pull = sin(phase * PI)
        // The shape of the final pass depends on the intended knot.
        if (knot === 3) {
          target.x += s * 0.046 * pull
          target.y = lerp(target.y, 1.5, pull)
          target.z = lerp(target.z, 0.16, pull)
        } else if (knot === 1 || knot === 2) {
          const loop = sin(phase * PI * (knot === 1 ? 2 : 4)) * pull
          target.x += 0.023 * loop * (s < 0 ? 1 : 0.32)
          target.y -= 0.013 * s * loop
          target.z += 0.014 * pull
        }
      }
      anchor = smoothstep(tie, 0, 0.059) * (1 - smoothstep(tie, 0.888, 1))
      grip = lerp(grip, pose.grip, anchor)
      turn = lerp(turn, pose.turn, anchor)
      direction.lerp(relaxed, 1 - anchor)
    } else if (dress > 0) {
      const weight = smoothstep(dress, 0, 0.205) * (1 - smoothstep(dress, 0.793, 1))
      sampleGesture(DRESS, dress, target, direction, s)
      grip = lerp(grip, 0.165 + 0.474 * sin(dress * PI) ** 2, weight)
      turn = lerp(turn, 0.91, weight)
      direction.lerp(relaxed, 1 - weight)
      target.z += 0.019 * weight
      target.lerp(neutral, 1 - weight)
    } else if (p.hands) {
      const pose = p.hands(s, target, direction)
      if (pose) {
        grip = lerp(pose.grip, curl, walk)
        point = pose.point
        turn = pose.turn + 0.088 * swing + 0.046 * s * weight
      }
    }
    // Tendons are never perfectly still, even in a relaxed hand.
    grip += 0.011 * sin(time * 0.83 + s * 1.3) * (1 - anchor)
    const contact = curlFingers(clamp(grip, 0, 1), point)
    direction.normalize()
    const handX = new V(1, 0, 0)
    if (turn < 0) handX.lerp(new V(0.18, s, 0), clamp(-turn, 0, 1))
    else {
      handX.lerp(new V(0.16, 0, s), clamp(turn, 0, 1))
      if (turn > 1) handX.lerp(new V(0.16, -s, 0), clamp(turn - 1, 0, 1))
    }
    const handY = direction.clone().negate()
    const handZ = new V().crossVectors(handX, handY)
    if (handZ.lengthSq() < 0.0001) handZ.crossVectors(new V(0, 0, 1), handY)
    handZ.normalize()
    handX.crossVectors(handY, handZ).normalize()
    hand.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(handX, handY, handZ))
    // Limit the angular speed through a wrist singularity or an interrupted pose.
    const dt = time - lastTime
    if (lastTime >= 0 && dt > 0 && dt < 0.15) {
      const limit = dt * (tie ? 14.8 : 10.4)
      if (lastOrientation.angleTo(hand.quaternion) > limit)
        hand.quaternion.copy(lastOrientation.rotateTowards(hand.quaternion, limit))
    }
    if (recorded) {
      target.lerp(recorded.hand, take)
      // This jacket is fuller than a motion capture suit. Slide the wrist
      // around the ribs instead of letting it pass through the cloth.
      const depth = hypot(target.x / 0.262, (target.z - 0.01) / 0.205)
      const body = 1 - smoothstep(target.y, 1.43, 1.53)
      if (depth < 1 && body > 0) {
        const out = 1 + (1 / max(0.35, depth) - 1) * take * body
        target.x *= out
        target.z = 0.01 + (target.z - 0.01) * out
      }
      hand.quaternion.slerp(recorded.handTurn, take)
      direction.set(0, -1, 0).applyQuaternion(hand.quaternion)
    }
    lastTime = time
    lastOrientation.copy(hand.quaternion)
    const delta = contact.clone().multiply(hand.scale).applyQuaternion(hand.quaternion)
    if (tie > 0) target.sub(delta).lerp(neutral, 1 - anchor)
    // The collarbone and shoulder blade share every reach with the arm.
    const { lift, swing: protract } = girdle(target, s)
    const breath = 0.006 * sin(time * 1.77 - 0.4)
    collarbone.rotation.set(0, -s * (protract - 0.03 * swing), s * (lift + breath), 'YZX')
    settle()
    shoulder.copy(socket).applyQuaternion(collarbone.quaternion).add(collarbone.position)
    const reach = target.distanceTo(shoulder)
    if (reach > 0.578) target.lerp(shoulder, 1 - 0.578 / reach)
    // As a palm crosses the sternum, the upper arm swings in front of the ribs.
    const across = 1 - smoothstep(s * target.x, -0.035, 0.134)
    const chin = smoothstep(target.y, 1.27, 1.476) * (1 - smoothstep(s * target.x, 0.09, 0.179))
    const liftArm = max(across, chin * 0.83)
    const pole = new V(
      s * lerp(0.64 + 0.21 * anchor - 0.29 * walk, 0.246, liftArm),
      -1,
      lerp(-0.92 + 0.26 * anchor, 0.57 + 0.22 * smoothstep(target.y, 1.15, 1.24), liftArm),
    )
    if (recorded) pole.normalize().lerp(recorded.elbow, take)
    const bend = elbow(shoulder, target, pole, 0.322, 0.269)
    arm.deform(shoulder, bend, target, bare ? 0.913 : 1)
    arm.tube.material = bare ? shirt : jacket
    wrist.position.copy(target)
    const forearm = target.clone().sub(bend).normalize()
    // A pinch on the tie needs the exact contact. Elsewhere the wrist has limits.
    if (tie === 0) limitWrist(hand.quaternion, direction, forearm)
    wrist.quaternion.setFromUnitVectors(direction, forearm).multiply(hand.quaternion)
    sleeveButtons.visible = !bare
    sleeveButtons.position.copy(target)
    sleeveButtons.quaternion.copy(wrist.quaternion)
    hand.position.copy(target)
    if (tie > 0) (s < 0 ? prop.right : prop.left).copy(target).add(delta)
  }
  return pose
}

export function createActor(head: T.Group) {
  const root = new T.Group()
  root.name = 'Alfaiate'
  const hips = group(root)
  const spine = group(hips)
  const chest = group(spine)
  chest.position.y = -HIP
  const cloth = fabric(),
    weave = fabric('stripe'),
    plaid = fabric('windowpane')
  const dots = fabric('dot'),
    regimental = fabric('regimental')
  const jacket = textile('#232e44', 0.8, 0.24, 0.62, cloth)
  const lapel = textile('#232e44', 0.6, 0.22, 0.5, cloth)
  const pants = textile('#232e44', 0.83, 0.22, 0.65, cloth)
  const shirt = material('#fffdfb', 0.68, 0, cloth)
  const silk = textile('#752431', 0.42, 0.7, 0.32, cloth)
  const preview = silk.clone()
  const pearl = material('#f9edda', 0.26)
  const thread = material('#191a20', 0.46)
  const stitching = material('#191a20', 0.75, 0)
  const gold = material('#d0a262', 0.24, 1)
  const skin = material(BASE_SKIN, 0.54)
  const nails = material('#c1917b', 0.49)
  const leather = new T.MeshPhysicalMaterial({
    color: '#271d1b',
    roughness: 0.46,
    side: T.DoubleSide,
    // Wax and spit polish over the matte calfskin.
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
  })
  const sole = material('#151318', 0.67)
  const horn = material('#584234', 0.3)
  const seam = material('#938d83')
  const undercoat = material('#202535', 0.72, 0, cloth)
  for (const textile of [jacket, pants, shirt, lapel, silk, undercoat]) textile.vertexColors = true
  const herringbone = fabric('herringbone')
  herringbone.repeat.set(4, 4)
  const twill = relief(herringbone, { depth: 1.5, smooth: 0.8, rough: 1, size: 512 })
  for (const textile of [jacket, pants, shirt, lapel, silk, undercoat]) {
    textile.normalMap = twill.normalMap
    textile.normalScale.setScalar(textile === shirt ? 0.12 : 0.4)
    textile.roughnessMap = twill.surfaceMap
  }
  const neck = group(chest)
  const neckSkin = skinMaterial(skin.clone())
  neckSkin.vertexColors = true
  const neckGeometry = rings(
    neck,
    neckSkin,
    [
      [1.49, 0.079, 0.076, 0.075],
      [1.54, 0.065, 0.066, 0.067],
      [1.549, 0.063, 0.067, 0.064, 0, 0.002],
      [1.555, 0.062, 0.067, 0.063, 0, 0.003],
      [1.563, 0.061, 0.066, 0.062, 0, 0.004],
      [1.569, 0.06, 0.066, 0.061, 0, 0.005],
      [1.575, 0.059, 0.066, 0.061, 0, 0.005],
      [1.579, 0.059, 0.067, 0.061, 0, 0.0055],
      [1.585, 0.059, 0.067, 0.061, 0, 0.006],
      [1.595, 0.059, 0.066, 0.062, 0, 0.008],
      [1.606, 0.06, 0.063, 0.063, 0, 0.01],
      [1.622, 0.061, 0.062, 0.062, 0, 0.014],
      [1.64, 0.059, 0.057, 0.055, 0, 0.018],
      [1.652, 0.052, 0.044, 0.039, 0, 0.022],
      [1.668, 0.042, 0.038, 0.034, 0, 0.024],
    ],
    40,
  ).geometry
  const neckPos = neckGeometry.getAttribute('position')
  const skinTint: number[] = []
  for (let i = 0; i < neckPos.count; i++) {
    const x = neckPos.getX(i),
      y = neckPos.getY(i),
      z = neckPos.getZ(i)
    const shade = 1 - 0.38 * smoothstep(y, 1.57, 1.618) - 0.27 * (1 - smoothstep(y, 1.549, 1.576))
    const tendon =
      Math.exp(-((Math.abs(x) - 0.034 - (y - 1.58) * 0.52) ** 2) / 0.000114) * smoothstep(z, -0.04, 0.05)
    const throat = gaussian(x, 0.012) * gaussian(y - 1.567, 0.009) * smoothstep(z, 0.028, 0.061)
    const muscle = gaussian(abs(x) - 0.024 - (y - 1.578) * 0.58, 0.011) * smoothstep(z, -0.01, 0.039)
    const chinShadow = gaussian(y - 1.591, 0.027) * smoothstep(z, -0.023, 0.061)
    const clavicleShade =
      (1 - smoothstep(y, 1.536 + (0.036 * abs(x)) / 0.066, 1.553 + (0.036 * abs(x)) / 0.066)) *
      smoothstep(z, -0.023, 0.061)
    neckPos.setZ(i, z + 0.00115 * tendon + 0.0015 * throat - 0.00072 * muscle)
    const tone =
      (shade + 0.118 * tendon - 0.087 * muscle - 0.26 * chinShadow - 0.17 * clavicleShade) *
      (0.65 + 0.34 * smoothstep(Math.abs(x), 0.012, 0.061))
    skinTint.push(tone, tone * 0.95, tone * 0.93)
  }
  neckGeometry.computeVertexNormals()
  neckGeometry.setAttribute('color', new T.Float32BufferAttribute(skinTint, 3))
  const skull = group(neck)
  skull.position.set(0, 1.574, 0.021)
  skull.scale.setScalar(1.055)
  skull.add(head)

  const belt = group(hips)
  rings(
    belt,
    pants,
    [
      [-0.1, 0.11, 0.093, 0.096],
      [-0.067, 0.175, 0.123, 0.135],
      [-0.012, 0.182, 0.14, 0.14],
      [0.056, 0.172, 0.126, 0.121],
      [0.083, 0.16, 0.12, 0.119],
    ],
    40,
    0.82,
  )
  rings(
    belt,
    leather,
    [
      [0.041, 0.18, 0.136, 0.132],
      [0.077, 0.17, 0.13, 0.127],
    ],
    40,
    0.84,
  )
  line(belt, gold, 0.003, [
    [-0.025, 0.073, 0.136],
    [0.025, 0.073, 0.136],
    [0.025, 0.047, 0.136],
    [-0.025, 0.047, 0.136],
    [-0.025, 0.073, 0.136],
  ])
  for (const s of sides)
    line(belt, pants, 0.008, [
      [s * 0.09, 0.031, 0.119],
      [s * 0.089, 0.062, 0.12],
      [s * 0.087, 0.084, 0.11],
    ])
  batch(belt)
  const buttons = shirtDetails(chest, shirt, pearl, seam)
  const vest = waistcoat(chest, undercoat, horn, thread)
  const coat = group(chest)
  coatCollar(coat, jacket)
  const coatMesh = shell(coat, jacket, true)

  const single = coatDetails(coat, lapel, jacket, stitching, horn, gold, pearl, false)
  const double = coatDetails(coat, lapel, jacket, stitching, horn, gold, pearl, true)
  const hems = [coatMesh, ...single.children, ...double.children]
    .map((node) => {
      const geometry = (node as T.Mesh).geometry
      const position = geometry.getAttribute('position') as T.BufferAttribute
      const indices = []
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i),
          y = position.getY(i),
          z = position.getZ(i)
        if (y >= 1.136) continue
        const front = smoothstep(z, -0.04, 0.085)
        const tail = 1 - smoothstep(y, 0.77, 0.992)
        const side = 2 * smoothstep(x, -0.05, 0.05) - 1
        const sitWeight = smoothstep(z, -0.066, 0.087) * clamp((1.136 - y) / 0.366, 0, 1)
        const lapCrease =
          gaussian(y - 0.832, 0.079) * (gaussian(abs(x) - 0.106, 0.056) - 0.48 * gaussian(x, 0.031))
        const strideWeight = tail * side * 0.05 * (z > 0 ? 1 : 0.48)
        indices.push({ i, y, z, side, sitWeight, lapCrease, strideWeight, frontTail: tail * front })
      }
      return { geometry, position, indices }
    })
    .filter((h) => h.indices.length)
  // Joints from the pelvis up. The lumbar frame stays below the ribcage and
  // the cloth of the waist bends between both.
  const lumbar = group(spine)
  lumbar.position.y = -HIP
  const cage = group(chest),
    collarbones = sides.map(() => group(chest))
  root.updateMatrixWorld(true)
  const garments: T.Mesh[] = []
  for (const part of chest.children)
    if (part !== neck)
      part.traverse((o) => {
        if (o instanceof T.Mesh) garments.push(o)
      })
  bindGarment(garments, [cage, lumbar, ...collarbones], torsoWeights)
  const tieOptions = wardrobe.knot.map((_, i) => neckwear(chest, silk, gold, i))
  const prop = looseTie(chest, preview)
  const mats = { pants, jacket, skin, nails, leather, sole, thread, shirt, gold, pearl }
  const poseLimbs = sides.map((s, i) => limbs(root, chest, s, mats, prop, collarbones[i]))
  const choosePattern = (i: number) => (i === 1 ? weave : i === 3 ? plaid : cloth)
  function setTie(mat: T.MeshPhysicalMaterial, i: number) {
    mat.color.set(wardrobe.tie[i].color)
    mat.sheenColor.copy(mat.color).lerp(FIBRE, 0.2)
    mat.map = i === 1 ? regimental : i === 5 ? dots : cloth
    if (i === 1 || i === 5) {
      mat.color.set('#ffffff')
      // Coloured silk ground, undyed threads in the pattern.
      if (!mat.map.userData.dyed) {
        const canvas = mat.map.image as HTMLCanvasElement
        const ctx = canvas.getContext('2d')!
        const img = ctx.getImageData(0, 0, 512, 512)
        const col = new T.Color(wardrobe.tie[i].color).convertLinearToSRGB()
        for (let k = 0; k < img.data.length; k += 4) {
          if (img.data[k] === img.data[k + 2]) {
            img.data[k] *= col.r
            img.data[k + 1] *= col.g
            img.data[k + 2] *= col.b
          }
        }
        ctx.putImageData(img, 0, 0)
        mat.map.needsUpdate = true
        mat.map.userData.dyed = true
      }
    }
  }
  // Rest coordinates of the chest begin at the floor, one hip height below.
  const thorax = new V(0, JOINTS.thorax, -0.012)
  function bendChest() {
    chest.position.copy(thorax).negate().multiply(chest.scale).applyQuaternion(chest.quaternion).add(thorax)
    chest.position.y -= HIP
  }
  const half = new T.Quaternion()
  const bendNeck = pivot(neck, 0, JOINTS.neck, 0)
  let activeTie = 0,
    activeKnot = 0
  let action: TieAction = 'retie'
  function wear(w: Wardrobe, previewTie?: number) {
    if (previewTie !== undefined)
      action = previewTie === LAST_TIE ? 'remove' : previewTie === w.tie ? 'retie' : 'pickup'
    jacket.color.set(wardrobe.jacket[w.jacket].color)
    jacket.map = choosePattern(w.jacket)
    vest.visible = w.jacket === 0 || w.jacket === 1
    undercoat.color.copy(jacket.color).multiplyScalar(0.883)
    undercoat.map = jacket.map
    coatMesh.material.map = jacket.map
    coatMesh.material.color.copy(jacket.color)
    stitching.color.copy(jacket.color).multiplyScalar(0.365)
    lapel.color.copy(jacket.color).multiplyScalar(1.13)
    lapel.map = jacket.map
    lapel.roughness = w.jacket >= 4 ? 0.38 : 0.68
    for (const dyed of [jacket, lapel]) dyed.sheenColor.copy(dyed.color).lerp(FIBRE, 0.35)
    if (w.jacket === 4 || w.jacket === 5) lapel.color.set('#202127')
    pants.color.set(wardrobe.pants[w.pants].color)
    pants.map = choosePattern(w.pants)
    pants.sheenColor.copy(pants.color).lerp(FIBRE, 0.35)
    shirt.color.set(wardrobe.shirt[w.shirt].color).multiplyScalar(0.93)
    seam.color.copy(shirt.color).multiplyScalar(0.51)
    setTie(silk, w.tie)
    if (previewTie !== undefined) setTie(preview, previewTie === LAST_TIE ? w.tie : previewTie)
    else if (action !== 'remove') setTie(preview, w.tie)
    activeTie = w.tie
    activeKnot = w.knot
    tieOptions.forEach((g, i) => (g.visible = w.tie !== LAST_TIE && w.knot === i))
    buttons.visible = w.tie === LAST_TIE || w.knot === 3
    single.visible = w.jacket !== 2
    double.visible = !single.visible
    coat.visible = w.jacket !== LAST_JACKET
    tieOptions.forEach((g) => {
      g.userData.tuck?.(coat.visible)
      g.userData.handTuck = coat.visible
    })
  }
  let lastSit = -1,
    lastStride = 0,
    lastSwing = 0
  function update(p: ActorPose) {
    const { time, walk, phase, sit, tie, dress } = p
    const breathing = sin(time * 1.77)
    const swing = (p.gait?.sway ?? sin(phase) * walk) * (1 - sit)
    const stride = (p.gait?.stride ?? cos(phase) * walk) * (1 - sit)
    const steer = (p.gait?.turn ?? 0) * (1 - sit)
    const pace = p.gait?.pace ?? walk
    const drive = (p.gait?.momentum ?? 0) * (1 - sit)
    const lean = sin(sit * PI)
    const down = sin(tie * PI) * 0.26 + sin(dress * PI) * 0.22
    const bob = (p.gait?.bob ?? 0) * (1 - sit)
    const rest = (1 - walk) * (1 - sit)
    const shift = rest * (0.007 * sin(time * 0.73) + 0.004 * sin(time * 0.43))
    const glance = sin(time * 0.68) + 0.32 * sin(time * 0.92)
    hips.position.set(0.027 * swing + 0.012 * steer, HIP - 0.401 * sit + bob, -0.023 * sit)
    spine.rotation.set(
      0.37 * lean - 0.068 * sit + 0.039 * pace + 0.026 * drive + 0.005 * breathing + down * 0.16,
      0.089 * stride + 0.017 * swing + 0.085 * steer + shift * 1.75,
      0.018 * swing - 0.046 * steer * pace + shift - 0.033 * sit,
    )
    skull.rotation.set(
      down + 0.017 * sin(time * 1.11) - 0.13 * lean + 0.129 * sit + 0.035,
      0.058 * glance * (1 - 0.82 * walk) - 0.079 * stride + 0.139 * steer - 0.19 * sin(tie * PI),
      0.017 * sin(time * 0.86) * (1 - walk) - shift * 0.72 - 0.014 * swing,
    )
    skull.rotation.y += (p.gaze || 0) * (1 - walk) * (1 - sin(tie * PI))
    skull.rotation.x += (p.tilt || 0) * (1 - walk) * (1 - sin(tie * PI))
    if (p.body) {
      spine.rotation.x += p.body.bend
      spine.rotation.y += p.body.yaw
      spine.rotation.z += p.body.roll
      skull.rotation.x += p.body.nod
      skull.rotation.y += p.body.shake
      skull.rotation.z += p.body.slant
    }
    // Distribute the total rotation along the column. The pelvis advances and
    // drops on the swinging side while the ribs turn against it.
    const bend = spine.rotation
    const active = 1 - sin(tie * PI) * 0.6
    hips.rotation.set(
      0.05 * lean + 0.012 * pace,
      -0.075 * stride + 0.05 * steer,
      -0.036 * swing + rest * active * (0.016 * sin(time * 0.43) + 0.55 * shift),
    )
    const x = bend.x - hips.rotation.x,
      y = bend.y - hips.rotation.y,
      z = bend.z - hips.rotation.z
    spine.rotation.set(x * 0.52, y * 0.36, z * 0.5)
    chest.rotation.set(x * 0.48, y * 0.64, z * 0.5)
    chest.scale.set(1 + 0.0015 * breathing, 1 + 0.0018 * breathing, 1 + 0.0055 * breathing)
    const m = p.mocap
    if (m) {
      hips.position.lerp(m.hip, m.weight)
      hips.quaternion.slerp(m.pelvis, m.weight)
      spine.quaternion.slerp(half.identity().slerp(m.chest, 0.5), m.weight)
      chest.quaternion.slerp(half, m.weight)
    }
    bendChest()
    // The cervical column carries a third of the look. The skull does the rest.
    const look = skull.rotation
    neck.rotation.set(look.x * 0.34, look.y * 0.38, look.z * 0.42)
    skull.rotation.set(look.x * 0.66, look.y * 0.62, look.z * 0.58)
    if (m) {
      half.identity().slerp(m.head, 0.38)
      neck.quaternion.slerp(half, m.weight)
      skull.quaternion.slerp(half.identity().slerp(m.head, 0.62), m.weight * 0.92)
    }
    bendNeck()
    for (const pose of poseLimbs) pose(p, hips, !coat.visible, action, activeKnot)
    prop.update(tie, action, activeKnot)
    const removing = action === 'remove',
      pickup = action === 'pickup'
    const leaving = pickup ? smoothstep(tie, 0.116, 0.235) : smoothstep(tie, 0.175, 0.279)
    const dressed = removing ? 0 : smoothstep(tie, 0.621, 0.801)
    const old = tie < 0.55
    const amount = old ? 1 - leaving : dressed
    tieOptions.forEach((g, i) => {
      g.visible = activeTie !== LAST_TIE && activeKnot === i && amount > 0.001
      if (!g.visible) return
      const tucked = coat.visible && amount > 0.999 && (!old || tie < 0.093)
      if (g.userData.handTuck !== tucked) {
        g.userData.tuck?.(tucked)
        g.userData.handTuck = tucked
      }
      const offset = 1 - amount
      const pivot = new V(0, 1.506, 0.122)
      const centre = pivot.clone()
      if (old && pickup) {
        centre.lerp(prop.left, smoothstep(tie, 0.093, 0.136))
      } else if (old) {
        centre.lerp(prop.right.clone().lerp(prop.left, 0.5), smoothstep(tie, 0.135, 0.217))
      } else {
        centre.set(
          0,
          lerp(1.397, 1.506, smoothstep(tie, 0.638, 0.775)),
          lerp(0.203, 0.122, smoothstep(tie, 0.642, 0.782)),
        )
      }
      if (old && pickup) centre.z += 0.032 * sin(PI * smoothstep(tie, 0.078, 0.205))
      g.scale.set(amount, old ? 1 - offset * 0.855 : 0.37 + 0.63 * amount, 1 - 0.54 * offset)
      g.rotation.z = old ? offset * (pickup ? -0.32 : 0.079) : 0.065 * offset
      g.position.copy(centre).sub(pivot.multiply(g.scale).applyQuaternion(g.quaternion))
    })
    buttons.visible = activeTie === LAST_TIE || activeKnot === 3 || amount < 0.994

    const sitReach = 0.031 * sin(PI * min(1, sit / 0.245))
    if (lastSit !== sit || lastStride !== stride || lastSwing !== swing) {
      const sitting = smoothstep(sit, 0, 0.389)
      for (const { geometry, position, indices } of hems) {
        for (const { i, y, z, side, sitWeight, lapCrease, strideWeight, frontTail } of indices) {
          const fold = sitWeight * sitting
          const swish =
            strideWeight * stride + frontTail * (0.018 + sitReach + 0.075 * max(0, -swing * side))
          position.setY(i, y + fold * (0.229 + 0.052 * lean + 0.029 * lapCrease))
          position.setZ(i, z + fold * (0.054 + 0.016 * lean) + swish)
        }
        position.needsUpdate = true
        // Static buttons and flaps are above the swinging skirt.
        if (lastSit !== sit || geometry === coatMesh.geometry) geometry.computeVertexNormals()
      }
      lastSit = sit
      lastStride = stride
      lastSwing = swing
    }
  }
  wear({ jacket: 0, pants: 0, shirt: 0, tie: 0, knot: 0 })
  update({ time: 0, walk: 0, phase: 0, sit: 0, tie: 0, dress: 0 })
  return { root, wear, update }
}
