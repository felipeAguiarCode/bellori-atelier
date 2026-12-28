import * as T from 'three'
import { applyRelief, relief, triplanar } from './pbr'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const PI = Math.PI,
  TAU = 2 * PI
const { sin, cos, abs, exp } = Math
type V3 = [number, number, number]
type V2 = [number, number]
type Mat = T.Material
type Ring = [y: number, rx: number, rz: number, cx?: number, cz?: number]
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const sPow = (x: number, p: number) => Math.sign(x) * abs(x) ** p
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}
const sides = [-1, 1]
function texture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 4
  return t
}

function weave(c: CanvasRenderingContext2D, noise: number, random: () => number) {
  const { width: w, height: h } = c.canvas
  const img = c.getImageData(0, 0, w, h),
    data = img.data
  for (let i = 0; i < w * h; i++) {
    const n =
      (random() + random() - 0.99) * noise +
      ((i % w) % 2 ? -1 : 1) * noise * 0.18 +
      (Math.floor(i / w) % 3 === 0 ? -1 : 0.5) * noise * 0.32
    for (let k = 0; k < 3; k++) data[4 * i + k] += n
  }
  c.putImageData(img, 0, 0)
}

// A knotted, mirrored pattern with four borders, a central medallion and stylized vines.
function persian(random: () => number) {
  return texture(1280, 1920, (c) => {
    const clay = '#852f23',
      amber = '#c38d52',
      linen = '#e5c188',
      sage = '#647267',
      ink = '#132a34',
      dark = '#2c1d1a'
    const flower = (x: number, y: number, r: number, n = 8, base = linen, core = clay) => {
      c.save()
      c.translate(x, y)
      c.scale(r, r)
      for (let i = 0; i < n; i++) {
        c.rotate(TAU / n)
        c.fillStyle = i % 2 ? base : amber
        c.beginPath()
        c.moveTo(0, -0.1)
        c.lineTo(-0.24, -0.58)
        c.lineTo(0, -1)
        c.lineTo(0.24, -0.58)
        c.closePath()
        c.fill()
      }
      c.fillStyle = core
      c.beginPath()
      c.arc(0, 0, 0.32, 0, TAU)
      c.fill()
      c.fillStyle = linen
      c.beginPath()
      c.arc(0, 0, 0.13, 0, TAU)
      c.fill()
      c.restore()
    }
    function border(k: number, color: string) {
      c.fillStyle = color
      c.fillRect(k, k, 1280 - 2 * k, 1920 - 2 * k)
    }
    ;[
      dark,
      linen,
      clay,
      amber,
      ink,
      linen,
      clay,
      amber,
      ink,
      amber,
      clay,
      linen,
      ink,
      amber,
      clay,
      dark,
      amber,
      clay,
    ].forEach((a, i) =>
      border([0, 6, 9, 20, 23, 47, 52, 61, 68, 149, 155, 165, 170, 193, 198, 206, 212, 216][i], a),
    )
    for (let side = 0; side < 4; side++) {
      c.save()
      c.translate([0, 1280, 1280, 0][side], [0, 0, 1920, 1920][side])
      c.rotate((PI * side) / 2)
      const w = side % 2 ? 1920 : 1280
      for (const y of [35, 181]) for (let x = y; x < w - y; x += 24) flower(x, y, 10, 6)
      for (let x = 112; x < w - 100; x += 80) {
        flower(x, 108, 36, 12, sage)
        for (const s of sides) {
          c.strokeStyle = linen
          c.lineWidth = 3
          c.beginPath()
          c.moveTo(x, 108)
          c.bezierCurveTo(x + 54, 108 + 67 * s, x + 29, 108 + 2 * s, x + 80, 108)
          c.stroke()
          flower(x + 40, 108 + 24 * s, 12, 6)
        }
      }
      c.restore()
    }
    c.translate(640, 960)
    for (const a of sides)
      for (const b of sides) {
        c.save()
        c.scale(a, b)
        for (let i = 0; i < 5; i++)
          for (let j = 0; j < 8; j++) {
            const x = i * 94,
              y = j * 94
            c.strokeStyle = amber
            c.lineWidth = 2.4
            c.beginPath()
            c.moveTo(x, y)
            c.bezierCurveTo(x + 92, y + 5, x + 5, y + 85, x + 46, y + 46)
            c.lineTo(x + 88, y + 89)
            c.stroke()
            flower(x, y, 28, 8, linen, ink)
            flower(x + 46, y + 46, 18, 6, sage)
            flower(x + 17, y + 62, 8, 6, linen)
          }
        c.fillStyle = ink
        c.strokeStyle = linen
        c.lineWidth = 5
        c.beginPath()
        c.moveTo(0, 738)
        c.lineTo(416, 738)
        c.lineTo(416, 408)
        c.bezierCurveTo(408, 610, 287, 530, 300, 614)
        c.bezierCurveTo(171, 595, 281, 727, 0, 738)
        c.stroke()
        c.fill()
        flower(355, 666, 54)
        flower(394, 592, 23)
        flower(265, 705, 24)
        c.restore()
      }
    for (let i = 0; i < 4; i++) {
      c.save()
      c.scale(1 - i * 0.077, 1.5 - i * 0.111)
      c.beginPath()
      for (let j = 0; j <= 64; j++) {
        const a = (j * TAU) / 64,
          r = 284 + cos(a * 8) * 42 + cos(a * 4) * 31 + (j % 2 ? 20 : 0)
        c.lineTo(r * sin(a), r * cos(a))
      }
      c.closePath()
      c.fillStyle = [ink, linen, clay, ink][i]
      c.fill()
      c.restore()
    }
    c.scale(1, 1.5)
    flower(0, 0, 192, 16, sage)
    for (let i = 0; i < 32; i++) {
      c.rotate(TAU / 32)
      const h = 226 + 30 * cos((i * PI) / 2) + 19 * cos((i * PI) / 4)
      flower(0, h, 11, 6, sage, ink)
    }
    for (let i = 0; i < 16; i++) {
      c.rotate(TAU / 16)
      flower(0, 183 + (i % 2 ? -18 : 12), 25, 8)
      flower(0, 104, 19, 8, clay, ink)
    }
    flower(0, 0, 80, 12)
    weave(c, 34, random)
  })
}

type Batch = { pos: number[]; uv: number[]; col: number[]; norm: number[]; idx: number[] }
type Sample = [number, number, number, number?]
export function createProps(): T.Group {
  let seed = 238492
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
  const root = new T.Group()
  root.name = 'Mobiliário da alfaiataria'
  const batches = new Map<Mat, Batch>()
  let frame = new T.Matrix4()
  function at(x: number, y: number, z: number, yaw: number, create: () => void) {
    const old = frame
    frame = old.clone().multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z))
    create()
    frame = old
  }

  // Bake the rigid scenery only once. This keeps decorative nails, turnings and seams in the material's draw call.
  function add(geo: T.BufferGeometry, mat: Mat, x = 0, y = 0, z = 0, color = 0xffffff) {
    if (!batches.has(mat)) batches.set(mat, { pos: [], uv: [], col: [], norm: [], idx: [] })
    const b = batches.get(mat)!,
      offset = b.pos.length / 3
    geo.translate(x, y, z).applyMatrix4(frame)
    if (!geo.attributes.normal) geo.computeVertexNormals()
    const { position: p, normal: n, uv: t, color: c } = geo.attributes
    const tint = new T.Color(color)
    for (let i = 0; i < p.count; i++) {
      b.pos.push(p.getX(i), p.getY(i), p.getZ(i))
      b.norm.push(n.getX(i), n.getY(i), n.getZ(i))
      b.uv.push(t?.getX(i) ?? 0, t?.getY(i) ?? 0)
      b.col.push(tint.r * (c?.getX(i) ?? 1), tint.g * (c?.getY(i) ?? 1), tint.b * (c?.getZ(i) ?? 1))
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) b.idx.push(geo.index.getX(i) + offset)
    else for (let i = 0; i < p.count; i++) b.idx.push(offset + i)
    geo.dispose()
  }
  function surface(
    nx: number,
    ny: number,
    sample: (u: number, v: number) => Sample,
    us = 1,
    vs = 1,
    reverse = false,
  ) {
    const geo = new T.BufferGeometry()
    const xyz: number[] = [],
      uv: number[] = [],
      col: number[] = [],
      idx: number[] = []
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const [x, y, z, a = 1] = sample(i / nx, j / ny)
        xyz.push(x, y, z)
        uv.push((i / nx) * us, (j / ny) * vs)
        col.push(a, a, a)
        if (i < nx && j < ny) {
          const k = j * (nx + 1) + i,
            l = k + nx + 1
          if (reverse) idx.push(k, l, k + 1, k + 1, l, l + 1)
          else idx.push(k, k + 1, l, l, k + 1, l + 1)
        }
      }
    geo.setIndex(idx)
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    geo.computeVertexNormals()
    return geo
  }
  function box(
    m: Mat,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    col = 0xffffff,
  ) {
    const geo = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)
    add(geo, m, x, y, z, col)
  }
  function ball(
    m: Mat,
    x: number,
    y: number,
    z: number,
    a: number,
    b = a,
    d = a,
    col = 0xffffff,
    n = 8,
  ) {
    add(new T.SphereGeometry(1, n, n === 6 ? 3 : Math.max(4, n / 2)).scale(a, b, d), m, x, y, z, col)
  }
  function turn(m: Mat, x: number, y: number, z: number, outline: V2[], n = 20, col = 0xffffff) {
    const geo = new T.LatheGeometry(
      outline.map(([r, h]) => new T.Vector2(r, h)),
      n,
    )
    add(geo, m, x, y, z, col)
  }
  function disk(m: Mat, x: number, y: number, z: number, r: number, h: number, col = 0xffffff, n = 24) {
    add(new T.CylinderGeometry(r, r, h, n), m, x, y, z, col)
  }
  function loop(
    m: Mat,
    x: number,
    y: number,
    z: number,
    r: number,
    gauge: number,
    col = 0xffffff,
    n = 32,
  ) {
    add(new T.TorusGeometry(r, gauge, 5, n).rotateX(-PI / 2), m, x, y, z, col)
  }
  function line(m: Mat, points: V3[], r: number, col = 0xffffff, n = points.length * 2, closed = false) {
    const geo = new T.TubeGeometry(
      new T.CatmullRomCurve3(
        points.map((a) => V(...a)),
        closed,
      ),
      n,
      r,
      5,
      closed,
    )
    add(geo, m, 0, 0, 0, col)
  }
  function loft(m: Mat, rings: Ring[], col = 0xffffff, pow = 1, n = 32, repeat = 2) {
    add(
      surface(
        n,
        rings.length - 1,
        (u, v) => {
          const [h, rx, rz, x = 0, z = 0] = rings[Math.round(v * (rings.length - 1))]
          return [x + sPow(sin(u * TAU), pow) * rx, h, z + sPow(cos(u * TAU), pow) * rz]
        },
        repeat,
        repeat * 0.7,
      ),
      m,
      0,
      0,
      0,
      col,
    )
  }
  const standard = (roughness = 0.52, metalness = 0, map: T.Texture | null = null) =>
    new T.MeshStandardMaterial({ map, vertexColors: true, roughness, metalness, side: T.DoubleSide })
  // Brass is a pure conductor. Horn and black japanned iron reflect as varnish.
  const brass = triplanar(standard(0.26, 1), 'metal', { scale: 9, bump: 0.1, polish: 0.32, cavity: 0.14 }),
    darkMetal = standard(0.24, 0),
    linen = triplanar(standard(0.86), 'wool', { scale: 10, bump: 0.3, polish: 0.1, cavity: 0.14 })
  const GOLD = 0xd49a4e,
    OLD = 0x945b26,
    IVORY = 0xf1e8cf,
    BLACK = 0x181715
  const shadowMap = texture(96, 96, (c) => {
    const a = c.createRadialGradient(48, 48, 0, 48, 48, 48)
    a.addColorStop(0, '#000')
    a.addColorStop(0.4, 'rgba(0,0,0,.82)')
    a.addColorStop(0.8, 'rgba(0,0,0,.13)')
    a.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = a
    c.fillRect(0, 0, 96, 96)
  })
  const shadow = new T.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.82,
    vertexColors: true,
  })
  function contact(x: number, y: number, z: number, w: number, d: number) {
    add(new T.PlaneGeometry(w, d).rotateX(-PI / 2), shadow, x, y + 0.001, z)
  }
  const grain = texture(512, 256, (c) => {
    c.fillStyle = '#cab198'
    c.fillRect(0, 0, 512, 256)
    for (let i = 0; i < 1600; i++) {
      const y = rand() * 256
      c.beginPath()
      for (let x = 0; x <= 512; x += 5) {
        const a = (x / 512) * TAU
        c.lineTo(
          x,
          y + 8 * sin(a + y * 0.035) + 3 * sin(3 * a + y * 0.057) + 0.7 * sin(6 * a + y * 0.08) + rand(),
        )
      }
      c.strokeStyle = rand() < 0.5 ? 'rgba(255,235,192,.13)' : 'rgba(36,11,0,.14)'
      c.lineWidth = rand() * 1.9 + 0.12
      c.stroke()
    }
    weave(c, 13, rand)
  })
  const wood = standard(1, 0, grain),
    walnut = 0x965935,
    espresso = 0x5a321f
  applyRelief(wood, relief(grain, { depth: 0.8, smooth: 0.28, rough: 0.55 }), 0.7)
  const hide = texture(256, 256, (c) => {
    c.fillStyle = '#dfd7d0'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 500; i++) {
      const x = rand() * 256,
        y = rand() * 256,
        r = rand() * 37
      const a = c.createRadialGradient(x, y, 0, x, y, r)
      a.addColorStop(0, rand() < 0.5 ? 'rgba(73,40,14,.16)' : 'rgba(255,253,221,.25)')
      a.addColorStop(1, 'rgba(200,180,153,0)')
      c.fillStyle = a
      c.fillRect(x - r, y - r, r * 2, r * 2)
    }
    weave(c, 29, rand)
  })
  // Buttoned upholstery has no useful UV near its folds.
  const leather = triplanar(standard(0.4, 0, hide), 'leather', {
    scale: 5.5,
    bump: 0.42,
    polish: 0.42,
    cavity: 0.3,
  })
  const hideTone = 0x803a24,
    edge = 0x52251a
  function chair() {
    contact(0, 0.016, 0, 1.87, 1.62)
    for (const x of [-0.384, 0.384])
      for (const z of [-0.307, 0.31]) {
        contact(x, 0.016, z, 0.29, 0.29)
        turn(
          wood,
          x,
          0.012,
          z,
          [
            [0, 0],
            [0.032, 0],
            [0.032, 0.017],
            [0.038, 0.022],
            [0.039, 0.033],
            [0.029, 0.039],
            [0.046, 0.094],
            [0.046, 0.12],
            [0.058, 0.14],
            [0.058, 0.159],
          ],
          12,
          espresso,
        )
        disk(brass, x, 0.038, z, 0.037, 0.012, OLD, 12)
      }
    box(wood, 0, 0.165, 0, 0.95, 0.071, 0.807, 0.028, espresso)
    box(leather, 0, 0.246, 0, 0.985, 0.158, 0.813, 0.057, hideTone)
    box(leather, 0, 0.311, 0.034, 0.8, 0.044, 0.721, 0.019, edge)
    for (let i = -18; i <= 18; i++) ball(brass, i * 0.024, 0.209, 0.406, 0.0073, 0.0073, 0.0049, GOLD, 6)
    for (const s of sides)
      for (let i = -12; i <= 12; i++)
        ball(brass, s * 0.493, 0.209, i * 0.026, 0.005, 0.007, 0.007, GOLD, 6)

    // A continuous upholstered tub. The button depressions are modeled into the surface.
    const rim = new T.CatmullRomCurve3([
      V(-0.419, 0, 0.344),
      V(-0.424, 0, 0.24),
      V(-0.407, 0, -0.01),
      V(-0.375, 0, -0.22),
      V(-0.28, 0, -0.316),
      V(0, 0, -0.354),
      V(0.28, 0, -0.316),
      V(0.375, 0, -0.22),
      V(0.407, 0, -0.01),
      V(0.424, 0, 0.24),
      V(0.419, 0, 0.344),
    ])
    const path = (u: number) => {
      const p = rim.getPointAt(u),
        t = rim.getTangentAt(u)
      const height =
        0.603 + 0.295 * smooth((0.45 - p.z - 0.355) / 0.45) + 0.02 * cos((u - 0.5) * TAU * 4)
      return { p, t, height }
    }
    function seatPoint(u: number, y: number): Sample {
      const { p, t, height } = path(u)
      const h = (y - 0.51) / 0.099
      const a = u * 12 - h * 0.5,
        b = u * 12 + h * 0.5
      const c1 = Math.abs(sin(a * PI)),
        c2 = Math.abs(sin(b * PI))
      const valley = Math.pow(c1 * c2, 0.43)
      const fade = smooth((y - 0.425) * 15) * smooth((height - y) * 20) * smooth(Math.min(u, 1 - u) * 17)
      const pinch = exp(-4 * (c1 * c1 + c2 * c2))
      const fold = (0.025 * (1 - valley) + 0.012 * pinch) * fade
      const d = 0.082 + 0.015 * sin(((y - 0.25) / (height - 0.25)) * PI) - fold
      const ao =
        (0.52 + 0.48 * smooth((y - 0.42) * 8)) * (1 - fade * (0.49 * (1 - valley) + 0.31 * pinch))
      return [p.x - t.z * d, y, p.z + t.x * d, ao]
    }
    const samples = 144
    add(
      surface(
        samples,
        46,
        (u, v) => {
          const { p, t, height } = path(u),
            k = Math.round(v * 46)
          if (k <= 30) return seatPoint(u, 0.227 + ((height - 0.227) * k) / 30)
          if (k <= 40) {
            const a = ((k - 30) * PI) / 10,
              d = 0.082 * cos(a)
            return [p.x - t.z * d, height + 0.082 * sin(a), p.z + t.x * d, 1 + 0.11 * sin(a)]
          }
          const f = (k - 40) / 6,
            d = -0.082 - 0.006 * sin(PI * f) + 0.014 * f
          return [p.x - t.z * d, height + (0.228 - height) * f, p.z + t.x * d, 1 - 0.27 * f]
        },
        6,
        3,
      ),
      leather,
      0,
      0,
      0,
      hideTone,
    )
    for (let j = 0; j < 4; j++)
      for (let i = 1; i < 12; i++) {
        const u = (i + (j % 2) * 0.5) / 12,
          y = 0.51 + j * 0.099
        const { height, t } = path(u)
        if (y > height - 0.024) continue
        const [x, , z] = seatPoint(u, y)
        ball(leather, x - t.z * 0.008, y, z + t.x * 0.008, 0.014, 0.014, 0.014, edge, 8)
      }
    for (const a of [0.31, 2.24]) {
      const pts: V3[] = []
      for (let i = 0; i <= 72; i++) {
        const { p, t, height } = path(i / 72),
          d = 0.082 * cos(a)
        pts.push([p.x - t.z * d, height + 0.082 * sin(a), p.z + t.x * d])
      }
      line(leather, pts, 0.0034, edge, 84)
    }
    for (const s of sides) {
      const x = s * 0.419
      box(leather, x, 0.449, 0.34, 0.167, 0.474, 0.118, 0.055, hideTone)
      ball(leather, x, 0.608, 0.345, 0.086, 0.097, 0.067, hideTone, 16)
      const pts: V3[] = []
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * TAU
        pts.push([
          x + 0.072 * sPow(sin(a), 0.48),
          0.452 + 0.217 * sPow(cos(a), 0.48),
          0.394 + 0.009 * abs(sin(a)),
        ])
      }
      line(leather, pts, 0.004, edge, 54)
      for (let i = 0; i < 13; i++)
        for (const k of sides) {
          const y = 0.262 + i * 0.029
          ball(brass, x + k * 0.056, y, 0.396, 0.007, 0.007, 0.005, GOLD, 6)
        }
      for (let i = 1; i < 7; i++) {
        const a = (PI * i) / 7
        ball(brass, x + 0.056 * cos(a), 0.61 + 0.047 * sin(a), 0.402, 0.007, 0.007, 0.005, GOLD, 6)
      }
    }

    // Soft seat pad and two corded seams, raised slightly along the front.
    const cushion = surface(60, 20, (u, v) => {
      const a = u * TAU,
        b = (v - 0.5) * PI
      const width = sPow(cos(b), 0.4)
      const x = 0.342 * sPow(sin(a), 0.39) * width,
        z = 0.064 + 0.36 * sPow(cos(a), 0.39) * width
      return [
        x,
        0.38 + 0.071 * sPow(sin(b), 0.53) - 0.008 * (x / 0.34) ** 2,
        z,
        (0.52 + 0.48 * smooth(v * 1.5)) * (1 - 0.32 * (abs(x) / 0.342) ** 7),
      ]
    })
    const { position, uv } = cushion.attributes
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i)
      uv.setXY(i, 2 * x + 1, 2 * z + 1 + y)
    }
    add(cushion, leather, 0, 0, 0, hideTone)
    for (const y of [0.338, 0.418]) {
      const pts: V3[] = []
      for (let i = 0; i < 52; i++) {
        const a = (i / 52) * TAU
        pts.push([0.335 * sPow(sin(a), 0.39), y, 0.064 + 0.355 * sPow(cos(a), 0.39)])
      }
      line(leather, pts, 0.0044, edge, 64, true)
    }
  }
  const rug = standard(0.98, 0, persian(rand))
  add(new T.PlaneGeometry(2.86, 4.29).rotateX(-PI / 2), rug, 3.04, 0.013, 0.95)
  box(linen, 3.04, 0.006, 0.95, 2.86, 0.012, 4.29, 0, 0x38251b)
  for (const s of sides)
    for (let i = 0; i < 132; i++) {
      box(
        linen,
        1.625 + i * 0.0215,
        0.008,
        0.95 + s * 2.164,
        0.015,
        0.004,
        0.046 + 0.026 * rand(),
        0,
        i % 3 ? 0xc5a678 : 0xa77f55,
      )
    }
  at(3.55, 0, -0.25, -1.25, chair)
  at(3.55, 0, 2.15, -1.89, chair)

  const shadeTexture = texture(256, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128)
    g.addColorStop(0, '#c37d36')
    g.addColorStop(0.11, '#f8b85d')
    g.addColorStop(0.52, '#ffe7aa')
    g.addColorStop(0.91, '#ffd989')
    g.addColorStop(1, '#cc893c')
    c.fillStyle = g
    c.fillRect(0, 0, 256, 128)
    c.fillStyle = 'rgba(115,65,25,.1)'
    for (let i = 0; i <= 256; i += 4) c.fillRect(i, 0, 1, 128)
    weave(c, 9, rand)
  })
  const shade = new T.MeshBasicMaterial({
    map: shadeTexture,
    side: T.DoubleSide,
    vertexColors: true,
    color: new T.Color(2.8, 2.45, 1.95),
  })
  function lamp(tall: boolean) {
    const h = tall ? 1.59 : 0.44,
      r = tall ? 0.256 : 0.17,
      d = tall ? 0.143 : 0.104
    if (tall) contact(0, 0.016, 0, 0.66, 0.66)
    else contact(0, 0, 0, 0.37, 0.37)
    turn(
      brass,
      0,
      0,
      0,
      [
        [0, 0],
        [r * 0.76, 0],
        [r * 0.77, 0.018],
        [r * 0.72, 0.027],
        [r * 0.63, 0.028],
        [r * 0.6, 0.042],
        [r * 0.45, 0.045],
        [0.048, 0.059],
        [0.037, 0.078],
        [0.039, 0.095],
        [0.023, 0.099],
        [0.022, 0.127],
        [0.016, 0.14],
        [0.012, h - 0.137],
        [0.035, h - 0.123],
        [0.032, h - 0.102],
        [0.019, h - 0.099],
        [0.015, h],
        [0, h],
      ],
      24,
      GOLD,
    )
    if (tall) {
      for (const y of [0.172, 0.218, 0.883, 1.381]) {
        disk(brass, 0, y, 0, 0.024, 0.013, GOLD)
        ball(brass, 0, y + 0.017, 0, 0.02, 0.02, 0.02, OLD, 12)
      }
    }
    add(
      surface(128, 4, (u, v) => {
        const a = u * TAU,
          radius = r * (1 - 0.38 * v) * (1 + 0.007 * cos(64 * a))
        return [sin(a) * radius, h + d * (2 * v - 1), cos(a) * radius, 0.92 + 0.08 * cos(64 * a)]
      }),
      shade,
    )
    for (const s of sides) {
      const radius = s === 1 ? r * 0.62 : r
      loop(brass, 0, h + s * d, 0, radius, 0.004, OLD)
      loop(brass, 0, h + s * (d - 0.007), 0, radius + s * 0.007, 0.0019, GOLD)
    }
    disk(brass, 0, h + d, 0, 0.006, 0.038, OLD)
    ball(brass, 0, h + d + 0.022, 0, 0.016, 0.022, 0.016, GOLD, 12)
    line(
      brass,
      [
        [0.034, h, 0],
        [0.034, h - 0.211, 0],
      ],
      0.0015,
      OLD,
      2,
    )
    ball(brass, 0.034, h - 0.211, 0, 0.006, 0.014, 0.006, GOLD)
    ball(shade, 0, h - 0.021, 0, 0.042, 0.056, 0.042, IVORY, 12)
  }
  at(4.47, 0.014, 0.95, 0, () => lamp(true))
  at(-3.31, 0.82, -0.1, 0, () => lamp(false))

  const crystal = standard(0.05)
  crystal.transparent = true
  crystal.opacity = 0.15
  crystal.depthWrite = false
  const liquid = standard(0.08)
  function drinks() {
    contact(0, 0.016, 0, 1.13, 1.13)
    turn(
      wood,
      0,
      0.014,
      0,
      [
        [0, 0],
        [0.187, 0],
        [0.202, 0.012],
        [0.202, 0.029],
        [0.187, 0.035],
        [0.183, 0.048],
        [0.17, 0.052],
        [0.151, 0.064],
        [0.138, 0.065],
        [0.092, 0.091],
        [0.089, 0.107],
        [0.067, 0.113],
        [0.056, 0.159],
        [0.066, 0.174],
        [0.065, 0.192],
        [0.063, 0.41],
        [0.077, 0.428],
        [0.077, 0.45],
        [0.12, 0.489],
        [0.159, 0.5],
        [0.168, 0.525],
        [0.276, 0.541],
        [0.301, 0.555],
        [0.301, 0.591],
        [0, 0.591],
      ],
      40,
      walnut,
    )
    for (let i = 0; i < 20; i++) {
      const a = (TAU * i) / 20
      disk(wood, 0.064 * sin(a), 0.313, 0.064 * cos(a), 0.008, 0.226, espresso, 8)
    }
    for (const [h, r] of [
      [0.047, 0.19],
      [0.119, 0.091],
      [0.19, 0.067],
      [0.437, 0.078],
      [0.579, 0.301],
      [0.6, 0.299],
      [0.614, 0.277],
    ])
      loop(brass, 0, h, 0, r, 0.004, GOLD, 56)
    disk(leather, 0, 0.606, 0, 0.281, 0.007, 0x2b201a, 48)
    const y = 0.61
    for (const s of sides) {
      const x = -0.082,
        z = s * 0.124
      contact(x, y, z, 0.212, 0.212)
      disk(leather, x, y + 0.002, z, 0.059, 0.004, 0x613324)
      turn(
        crystal,
        x,
        y + 0.004,
        z,
        [
          [0, 0],
          [0.036, 0],
          [0.041, 0.006],
          [0.045, 0.094],
          [0.042, 0.094],
          [0.038, 0.014],
          [0, 0.014],
        ],
        24,
      )
      disk(liquid, x, y + 0.028, z, 0.038, 0.028, 0x802707)
      loop(brass, x, y + 0.098, z, 0.0435, 0.00115, 0xffe4ad)
      loop(brass, x, y + 0.012, z, 0.04, 0.0021, 0xf3d5ac)
      for (let i = 0; i < 16; i++) {
        const a = (TAU * i) / 16
        add(
          new T.CylinderGeometry(0.002, 0.0034, 0.048, 4),
          crystal,
          x + 0.041 * sin(a),
          y + 0.038,
          z + 0.041 * cos(a),
        )
      }
    }
    const x = 0.084
    contact(x, y, 0, 0.23, 0.24)
    turn(
      crystal,
      x,
      y,
      0,
      [
        [0, 0],
        [0.058, 0],
        [0.066, 0.01],
        [0.067, 0.16],
        [0.063, 0.183],
        [0.026, 0.202],
        [0.022, 0.245],
        [0.03, 0.248],
        [0.03, 0.257],
        [0.019, 0.26],
        [0.018, 0.249],
      ],
      12,
    )
    turn(
      liquid,
      x,
      y + 0.011,
      0,
      [
        [0, 0],
        [0.057, 0],
        [0.061, 0.008],
        [0.061, 0.137],
        [0, 0.137],
      ],
      12,
      0x883006,
    )
    loop(brass, x, y + 0.012, 0, 0.064, 0.0024, 0xffd999, 12)
    loop(brass, x, y + 0.249, 0, 0.027, 0.003, GOLD)
    disk(brass, x, y + 0.258, 0, 0.02, 0.018, OLD)
    turn(
      crystal,
      x,
      y + 0.265,
      0,
      [
        [0, 0],
        [0.021, 0],
        [0.035, 0.017],
        [0.036, 0.041],
        [0.028, 0.055],
        [0, 0.055],
      ],
      8,
    )
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12
      line(
        crystal,
        [
          [x + 0.066 * sin(a), y + 0.013, 0.066 * cos(a)],
          [x + 0.068 * sin(a), y + 0.161, 0.068 * cos(a)],
          [x + 0.027 * sin(a), y + 0.203, 0.027 * cos(a)],
        ],
        0.0045,
        0xffffff,
        6,
      )
    }
  }
  at(3.65, 0, 0.95, 0, drinks)

  const fabric = (pattern: number) =>
    standard(
      0.84,
      0,
      texture(256, 256, (c) => {
        c.fillStyle = '#dbdad6'
        c.fillRect(0, 0, 256, 256)
        if (pattern === 1) {
          c.fillStyle = '#ffffff'
          for (let x = 0; x < 256; x += 12) c.fillRect(x, 0, 1.3, 256)
        } else if (pattern === 2) {
          for (let i = 0; i < 4; i++) {
            c.fillStyle = 'rgba(50,39,25,.23)'
            c.fillRect(i * 64, 0, 6, 256)
            c.fillRect(0, i * 64, 256, 6)
            c.fillStyle = 'rgba(255,222,167,.54)'
            c.fillRect(i * 64 + 11, 0, 1, 256)
            c.fillRect(0, i * 64 + 11, 256, 1)
          }
        }
        weave(c, 28, rand)
      }),
    )
  const fabrics = [fabric(0), fabric(1), fabric(2)].map((m) =>
    triplanar(m, 'wool', { scale: 11, bump: 0.4, polish: 0.14, cavity: 0.2 }),
  )
  function mannequin(style: number) {
    const suit = fabrics[[1, 0, 2, 2][style]],
      tone = [0x37414d, 0xf4e8d1, 0x7a746b, 0xa16d43][style]
    const tieTone = [0x802728, 0x322824, 0x304351, 0x5a181a][style]
    const trim = style === 1 ? 0xfff6ee : [0x494f5c, 0, 0x888074, 0xae7950][style]
    contact(0, 0.001, 0, 0.86, 0.73)
    turn(
      wood,
      0,
      0,
      0,
      [
        [0, 0],
        [0.16, 0],
        [0.176, 0.018],
        [0.174, 0.031],
        [0.163, 0.038],
        [0.137, 0.039],
        [0.113, 0.055],
        [0.088, 0.061],
        [0.068, 0.082],
        [0.049, 0.084],
        [0.048, 0.104],
        [0.031, 0.115],
        [0.037, 0.134],
        [0.037, 0.148],
        [0.025, 0.164],
        [0.023, 0.178],
        [0.017, 0.432],
        [0.031, 0.445],
        [0.028, 0.462],
        [0.041, 0.512],
        [0.031, 0.567],
        [0.021, 0.576],
        [0.024, 0.594],
        [0.016, 0.615],
        [0.016, 0.949],
      ],
      24,
      espresso,
    )
    loop(brass, 0, 0.033, 0, 0.167, 0.0037, OLD)
    disk(brass, 0, 0.642, 0, 0.019, 0.064, GOLD)
    turn(
      brass,
      0,
      0,
      0,
      [
        [0.024, 0.667],
        [0.028, 0.671],
        [0.026, 0.698],
        [0.019, 0.707],
        [0.014, 0.718],
        [0.013, 0.945],
      ],
      14,
      GOLD,
    )
    ball(brass, 0.029, 0.683, 0, 0.021, 0.011, 0.009, GOLD)
    const body: Ring[] = [
      [0.894, 0.011, 0.012],
      [0.895, 0.193, 0.124],
      [0.904, 0.201, 0.129],
      [0.95, 0.2, 0.129],
      [1.048, 0.18, 0.121],
      [1.121, 0.164, 0.112],
      [1.17, 0.165, 0.112],
      [1.23, 0.178, 0.122],
      [1.29, 0.196, 0.133],
      [1.37, 0.214, 0.14],
      [1.428, 0.223, 0.132],
      [1.479, 0.226, 0.115],
      [1.505, 0.213, 0.105],
      [1.537, 0.143, 0.088],
      [1.566, 0.079, 0.076],
      [1.582, 0.07, 0.067],
      [1.598, 0.065, 0.06],
      [1.6, 0.001, 0.001],
    ]
    loft(suit, body, tone, 0.86, 40, 2.25)
    turn(
      wood,
      0,
      1.56,
      0,
      [
        [0.065, 0],
        [0.066, 0.074],
        [0.076, 0.077],
        [0.078, 0.086],
        [0.07, 0.09],
        [0.067, 0.098],
        [0.045, 0.1],
        [0.021, 0.11],
        [0.016, 0.121],
        [0.009, 0.139],
        [0, 0.143],
      ],
      24,
      espresso,
    )
    loop(brass, 0, 1.648, 0, 0.072, 0.0038, GOLD)
    ball(wood, 0, 1.72, 0, 0.027, 0.037, 0.027, walnut, 14)
    ball(brass, 0, 1.758, 0, 0.009, 0.007, 0.009, GOLD)
    function front(x: number, y: number) {
      const i = Math.max(
        1,
        body.findIndex((r) => r[0] >= y),
      )
      const [y0, w0, d0] = body[i - 1],
        [y1, w1, d1] = body[i]
      const amount = clamp((y - y0) / (y1 - y0))
      const w = w0 + (w1 - w0) * amount,
        d = d0 + (d1 - d0) * amount
      return d * Math.max(0.01, 1 - (abs(x) / w) ** (2 / 0.86)) ** (0.86 / 2)
    }
    // Strips sampled against the torso keep the cut edges, ties and pockets in relief.
    function strip(m: Mat, col: number, rows: V3[], offset: number, fold = 0) {
      const shape = surface(
        6,
        (rows.length - 1) * 3,
        (u, v) => {
          const j = Math.min(rows.length - 2, Math.floor(v * (rows.length - 1)))
          const t = v * (rows.length - 1) - j
          const [y0, a0, b0] = rows[j],
            [y1, a1, b1] = rows[j + 1]
          const y = y0 + (y1 - y0) * t,
            a = a0 + (a1 - a0) * t,
            b = b0 + (b1 - b0) * t
          const x = a + (b - a) * u
          return [x, y, front(x, y) + offset + fold * sin(u * PI), 0.84 + 0.16 * sin(u * PI)]
        },
        0.56,
        1.35,
        rows[0][1] > rows[0][2],
      )
      for (let i = 0; i < shape.attributes.uv.count; i++) {
        shape.attributes.uv.setXY(
          i,
          shape.attributes.position.getX(i) * 2.3,
          shape.attributes.position.getY(i) * 2.3,
        )
      }
      add(shape, m, 0, 0, 0, col)
    }
    const bottom = style === 1 ? 1.263 : 1.201
    strip(
      linen,
      IVORY,
      [
        [bottom, -0.006, 0.006],
        [1.31, -0.048, 0.048],
        [1.4, -0.071, 0.071],
        [1.49, -0.089, 0.089],
        [1.537, -0.09, 0.09],
        [1.569, -0.064, 0.064],
        [1.59, -0.06, 0.06],
      ],
      0.005,
    )
    disk(linen, 0, 1.584, 0, 0.069, 0.056, IVORY)
    strip(
      linen,
      tieTone,
      [
        [bottom, -0.012, 0.012],
        [1.297, -0.03, 0.03],
        [1.37, -0.027, 0.027],
        [1.43, -0.021, 0.021],
        [1.5, -0.014, 0.014],
        [1.548, -0.016, 0.016],
      ],
      0.011,
      0.004,
    )
    strip(
      linen,
      tieTone,
      [
        [1.525, -0.013, 0.013],
        [1.558, -0.027, 0.027],
        [1.571, -0.019, 0.019],
      ],
      0.02,
      0.01,
    )
    if (style !== 1) box(brass, 0, 1.411, front(0, 1.411) + 0.018, 0.047, 0.004, 0.003, 0, GOLD)
    for (const s of sides) {
      strip(
        linen,
        0xfff5df,
        [
          [1.49, 0.053 * s, 0.054 * s],
          [1.539, 0.032 * s, 0.081 * s],
          [1.57, 0.016 * s, 0.066 * s],
          [1.592, 0.032 * s, 0.064 * s],
        ],
        0.016,
        0.005,
      )
      strip(
        suit,
        trim,
        [
          [bottom - 0.022, 0, 0.002 * s],
          [bottom, 0, 0.022 * s],
          [1.297, 0.03 * s, 0.069 * s],
          [1.383, 0.055 * s, 0.108 * s],
          [1.435, 0.067 * s, 0.137 * s],
          [1.48, 0.077 * s, 0.159 * s],
          [1.493, 0.08 * s, 0.114 * s],
        ],
        s === 1 ? 0.015 : 0.018,
        0.009,
      )
      strip(
        suit,
        trim,
        [
          [1.457, 0.068 * s, 0.078 * s],
          [1.493, 0.075 * s, 0.134 * s],
          [1.51, 0.075 * s, 0.144 * s],
          [1.539, 0.069 * s, 0.113 * s],
          [1.571, 0.057 * s, 0.075 * s],
        ],
        0.019,
        0.008,
      )
      strip(
        suit,
        tone,
        [
          [1.026, 0.074 * s, 0.169 * s],
          [1.047, 0.074 * s, 0.17 * s],
          [1.066, 0.073 * s, 0.168 * s],
        ],
        0.007,
        0.007,
      )
      strip(
        linen,
        0x30261c,
        [
          [1.024, 0.074 * s, 0.169 * s],
          [1.027, 0.074 * s, 0.169 * s],
        ],
        0.006,
      )
      loft(
        suit,
        [
          [0.936, 0.039, 0.044, 0.234 * s, 0.023],
          [0.939, 0.053, 0.063, 0.234 * s, 0.023],
          [1.04, 0.053, 0.062, 0.236 * s, 0.007],
          [1.138, 0.052, 0.064, 0.235 * s, -0.016],
          [1.173, 0.054, 0.066, 0.235 * s, -0.02],
          [1.191, 0.052, 0.05, 0.234 * s, -0.02],
          [1.213, 0.055, 0.066, 0.232 * s, -0.02],
          [1.269, 0.055, 0.07, 0.23 * s, -0.02],
          [1.378, 0.062, 0.079, 0.219 * s, -0.006],
          [1.446, 0.059, 0.079, 0.213 * s, 0.001],
          [1.478, 0.048, 0.069, 0.212 * s, 0.001],
          [1.5, 0.029, 0.047, 0.211 * s, 0.001],
          [1.508, 0.007, 0.019, 0.204 * s, 0.001],
        ],
        tone,
        0.94,
        18,
        1,
      )
      disk(linen, 0.234 * s, 0.934, 0.023, 0.047, 0.017, IVORY, 14)
      for (let i = 0; i < 4; i++)
        ball(darkMetal, 0.282 * s, 0.963 + i * 0.017, 0.015 - i * 0.003, 0.006, 0.006, 0.006, BLACK, 6)
    }
    strip(
      linen,
      IVORY,
      [
        [1.361, 0.101, 0.17],
        [1.379, 0.11, 0.162],
        [1.389, 0.131, 0.155],
        [1.398, 0.139, 0.14],
      ],
      0.008,
    )
    strip(
      suit,
      trim,
      [
        [1.35, 0.094, 0.179],
        [1.37, 0.095, 0.18],
      ],
      0.01,
      0.003,
    )
    if (style === 1) {
      for (const x of [-0.058, 0.058])
        for (const y of [1.091, 1.184, 1.277])
          ball(darkMetal, x, y, front(x, y) + 0.012, 0.013, 0.013, 0.006, 0x493326, 10)
    } else {
      for (const y of [1.094, 1.189])
        ball(darkMetal, 0, y, front(0, y) + 0.031, 0.013, 0.013, 0.007, 0x3b281d, 10)
    }
    const seam: V3[] = []
    for (let i = 0; i <= 10; i++) {
      const x = style === 1 ? -0.052 : 0.002,
        y = 0.904 + i * 0.027
      seam.push([x, y, front(x, y) + 0.001])
    }
    line(suit, seam, 0.0023, style === 1 ? 0x9a8473 : 0x312623, 14)
  }
  for (let i = 0; i < 3; i++) at(i - 1, 0, -3.48, (1 - i) * 0.145, () => mannequin(i))
  at(-3.55, 0, -2, 0.89, () => mannequin(3))

  function sewingMachine() {
    contact(0, 0, 0, 0.8, 0.44)
    box(wood, 0, 0.022, 0, 0.532, 0.044, 0.289, 0.009, espresso)
    box(darkMetal, 0, 0.046, 0, 0.47, 0.013, 0.222, 0.006, BLACK)
    for (const s of sides) {
      for (let i = 0; i < 2; i++) {
        box(brass, 0, 0.053, s * (0.092 - i * 0.004), 0.407, 0.0015, 0.0018, 0, GOLD)
        box(brass, s * (0.204 - i * 0.004), 0.053, 0, 0.0018, 0.0015, 0.186, 0, GOLD)
      }
    }
    const cast: Ring[] = [
      [0.052, 0.066, 0.08, 0.136],
      [0.066, 0.065, 0.073, 0.136],
      [0.077, 0.055, 0.06, 0.138],
      [0.11, 0.046, 0.047, 0.14],
      [0.213, 0.046, 0.044, 0.14],
      [0.235, 0.051, 0.044, 0.136],
      [0.253, 0.065, 0.044, 0.116],
      [0.26, 0.087, 0.044, 0.102],
      [0.265, 0.121, 0.044, 0.067],
      [0.27, 0.169, 0.044, 0.018],
      [0.276, 0.179, 0.044, 0.008],
      [0.296, 0.179, 0.044, 0.008],
      [0.315, 0.173, 0.039, 0.008],
      [0.332, 0.173, 0.026, 0.008],
      [0.338, 0.148, 0.005, 0.008],
    ]
    loft(darkMetal, cast, 0x151511, 0.47, 24, 1)
    turn(
      darkMetal,
      -0.142,
      0.161,
      0,
      [
        [0, 0],
        [0.024, 0],
        [0.029, 0.006],
        [0.031, 0.021],
        [0.024, 0.035],
        [0.031, 0.076],
        [0.043, 0.109],
        [0.044, 0.151],
        [0.037, 0.165],
        [0, 0.172],
      ],
      16,
      BLACK,
    )
    line(
      brass,
      [
        [-0.142, 0.059, 0],
        [-0.142, 0.233, 0],
      ],
      0.004,
      0xc2b69e,
      2,
    )
    line(
      brass,
      [
        [-0.13, 0.054, 0.009],
        [-0.13, 0.158, 0.009],
      ],
      0.0026,
      0xc2b69e,
      2,
    )
    box(brass, -0.142, 0.056, 0, 0.066, 0.004, 0.064, 0.002, 0xb1a280)
    box(brass, -0.13, 0.061, 0.01, 0.015, 0.003, 0.032, 0, 0xbbb2a3)
    for (const y of [0.177, 0.185, 0.24, 0.309])
      loop(brass, -0.142, y, 0, y < 0.23 ? 0.03 : y < 0.25 ? 0.036 : 0.044, 0.002, GOLD, 16)
    for (const s of sides) {
      const z = 0.044 * s
      line(
        brass,
        [
          [-0.125, 0.308, z],
          [-0.03, 0.31, z],
          [0.078, 0.309, z],
          [0.121, 0.28, z],
          [0.137, 0.218, z],
          [0.137, 0.124, z],
        ],
        0.0015,
        GOLD,
        22,
      )
      for (let i = 0; i < 8; i++) {
        add(new T.TorusGeometry(0.008, 0.0011, 4, 12), brass, -0.085 + i * 0.021, 0.288, z, GOLD)
        ball(brass, -0.085 + i * 0.021, 0.288, z, 0.003, 0.003, 0.002, GOLD, 6)
      }
      ball(brass, 0.141, 0.262, z, 0.019, 0.029, 0.003, GOLD, 10)
      ball(darkMetal, 0.141, 0.262, z * 1.08, 0.013, 0.023, 0.003, BLACK, 10)
    }
    loop(brass, 0.137, 0.088, 0, 0.055, 0.0026, GOLD, 16)
    add(
      new T.CylinderGeometry(0.028, 0.028, 0.078, 14).rotateZ(PI / 2),
      darkMetal,
      0.208,
      0.291,
      0,
      BLACK,
    )
    add(new T.TorusGeometry(0.088, 0.011, 8, 36).rotateY(PI / 2), darkMetal, 0.227, 0.291, 0, BLACK)
    add(new T.TorusGeometry(0.09, 0.0032, 4, 36).rotateY(PI / 2), brass, 0.237, 0.291, 0, 0xccc1a4)
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6
      line(
        darkMetal,
        [
          [0.227, 0.291, 0],
          [0.227, 0.291 + 0.085 * sin(a), 0.085 * cos(a)],
        ],
        0.0044,
        BLACK,
        3,
      )
    }
    disk(brass, 0.112, 0.379, 0, 0.003, 0.103, GOLD, 8)
    disk(linen, 0.112, 0.374, 0, 0.021, 0.058, IVORY, 16)
    for (const y of [0.346, 0.405]) disk(wood, 0.112, y, 0, 0.025, 0.006, walnut, 14)
    line(
      linen,
      [
        [0.096, 0.387, 0],
        [-0.027, 0.376, 0],
        [-0.158, 0.365, 0],
        [-0.182, 0.3, 0.033],
        [-0.152, 0.156, 0.013],
      ],
      0.0009,
      IVORY,
      20,
    )
    line(
      brass,
      [
        [-0.162, 0.309, 0],
        [-0.157, 0.371, 0],
        [-0.142, 0.367, 0],
      ],
      0.0021,
      OLD,
      8,
    )
  }

  function scissors() {
    for (const s of sides) {
      at(0.01, 0, 0, 0.16 * s, () => {
        const blade = new T.Shape()
        blade.moveTo(-0.056, -0.007)
        blade.lineTo(0.044, -0.007)
        blade.lineTo(0.159, 0.004)
        blade.lineTo(-0.056, 0.007)
        blade.closePath()
        add(
          new T.ExtrudeGeometry(blade, { depth: 0.003, bevelEnabled: false }).rotateX(-PI / 2),
          brass,
          0,
          0.002 * s + 0.004,
          0,
          0xeae3d3,
        )
        add(
          new T.TorusGeometry(0.021, 0.005, 6, 20).scale(s === 1 ? 1.5 : 1, 1, 1).rotateX(PI / 2),
          brass,
          -0.079,
          0.006,
          0,
          GOLD,
        )
      })
    }
    disk(brass, 0.013, 0.01, 0, 0.009, 0.009, GOLD)
    box(darkMetal, 0.013, 0.015, 0, 0.011, 0.0008, 0.0018, 0, BLACK)
  }
  function cuttingTable() {
    contact(0, 0, 0, 2.9, 1.51)
    box(wood, 0, 0.783, 0, 2.2, 0.074, 1, 0.014, walnut)
    box(wood, 0, 0.738, 0, 2.155, 0.033, 0.959, 0.01, espresso)
    box(wood, 0, 0.665, 0, 2.061, 0.138, 0.864, 0.007, espresso)
    box(wood, 0, 0.596, 0, 2.09, 0.029, 0.895, 0.007, walnut)
    for (const x of [-0.954, 0.954])
      for (const z of [-0.367, 0.367]) {
        contact(x, 0, z, 0.38, 0.38)
        turn(
          wood,
          x,
          0,
          z,
          [
            [0, 0],
            [0.045, 0],
            [0.05, 0.015],
            [0.052, 0.031],
            [0.04, 0.041],
            [0.038, 0.059],
            [0.048, 0.073],
            [0.041, 0.085],
            [0.036, 0.109],
            [0.047, 0.386],
            [0.055, 0.399],
            [0.055, 0.416],
            [0.048, 0.42],
            [0.047, 0.435],
            [0.061, 0.464],
            [0.065, 0.484],
            [0.058, 0.505],
            [0.053, 0.509],
            [0.054, 0.526],
            [0.066, 0.544],
            [0.064, 0.567],
            [0.062, 0.608],
          ],
          20,
          walnut,
        )
        for (const [y, r] of [
          [0.036, 0.047],
          [0.415, 0.055],
          [0.518, 0.054],
        ])
          loop(brass, x, y, z, r, 0.004, OLD, 16)
        box(wood, x, 0.633, z, 0.146, 0.175, 0.143, 0.005, walnut)
      }
    for (const yaw of [0, PI])
      at(0, 0, 0, yaw, () => {
        for (const x of [-0.577, 0, 0.577]) {
          box(wood, x, 0.662, 0.443, 0.552, 0.11, 0.028, 0.006, walnut)
          box(wood, x, 0.662, 0.46, 0.51, 0.078, 0.013, 0.005, espresso)
          box(wood, x, 0.662, 0.467, 0.49, 0.066, 0.009, 0, walnut)
          for (const s of sides) ball(brass, x + s * 0.053, 0.678, 0.473, 0.018, 0.018, 0.008, GOLD, 10)
          line(
            brass,
            [
              [x - 0.053, 0.678, 0.477],
              [x - 0.051, 0.651, 0.491],
              [x, 0.638, 0.493],
              [x + 0.051, 0.651, 0.491],
              [x + 0.053, 0.678, 0.477],
            ],
            0.005,
            GOLD,
            14,
          )
        }
        box(brass, 0, 0.771, 0.5001, 2.162, 0.003, 0.001, 0, OLD)
      })
    at(-0.293, 0.82, 0.086, -0.055, sewingMachine)
    at(0.583, 0.82, 0.086, -0.11, () => {
      contact(0, 0, 0, 0.96, 0.78)
      for (let i = 0; i < 3; i++)
        at(0.016 * i, 0.019 + i * 0.036, 0, 0.035 * i, () => {
          box(
            fabrics[i],
            0,
            0,
            0,
            0.57 - i * 0.035,
            0.037,
            0.424 - i * 0.01,
            0.015,
            [0x45534c, 0x847765, 0x3a414b][i],
          )
        })
      at(0, 0.113, 0, 0.34, scissors)
    })
    for (let i = 0; i < 5; i++) {
      const x = -0.85 + 0.086 * i,
        z = -0.225 - 0.067 * (i % 2),
        h = 0.096 - i * 0.006
      contact(x, 0.82, z, 0.15, 0.13)
      disk(
        linen,
        x,
        0.82 + h / 2,
        z,
        0.03,
        h - 0.008,
        [0xb24f32, IVORY, 0x232425, 0x344f6c, 0xb49767][i],
        16,
      )
      for (const y of [0.006, h - 0.006]) disk(wood, x, y + 0.82, z, 0.037, 0.012, walnut, 16)
      disk(darkMetal, x, h + 0.821, z, 0.008, 0.003, BLACK, 12)
    }
    at(-0.832, 0.82, 0.082, 0.12, () => {
      contact(0, 0, 0, 0.29, 0.28)
      ball(fabrics[0], 0, 0.039, 0, 0.083, 0.04, 0.083, 0x8c2219, 16)
      ball(linen, 0, 0.076, 0, 0.036, 0.008, 0.036, 0x34452b, 10)
      for (let i = 0; i < 13; i++) {
        const x = (rand() - 0.5) * 0.1,
          z = (rand() - 0.5) * 0.076,
          y = 0.093 + rand() * 0.026
        line(
          brass,
          [
            [x * 0.71, 0.047, z * 0.71],
            [x, y, z],
          ],
          0.001,
          0xbdb2a4,
          2,
        )
        ball(linen, x, y, z, 0.004, 0.004, 0.004, [0xc61d21, IVORY, 0xd78a14][i % 3], 6)
      }
    })
    const tape = texture(1024, 32, (c) => {
      c.fillStyle = '#d4b279'
      c.fillRect(0, 0, 1024, 32)
      c.fillStyle = '#1b1813'
      c.font = '9px serif'
      for (let i = 0; i < 512; i++) {
        c.fillRect(i * 2, 0, 1, i % 10 === 0 ? 20 : i % 5 === 0 ? 12 : 6)
        if (i % 10 === 0) c.fillText(String(i / 10 + 1), i * 2 + 2, 26)
      }
    })
    const tapePath = new T.CatmullRomCurve3([
      V(-0.753, 0.824, 0.278),
      V(-0.535, 0.824, 0.373),
      V(-0.298, 0.824, 0.311),
      V(0.036, 0.824, 0.385),
      V(0.132, 0.824, 0.467),
      V(0.14, 0.82, 0.496),
      V(0.142, 0.784, 0.507),
      V(0.132, 0.645, 0.508),
      V(0.143, 0.422, 0.506),
    ])
    add(
      surface(
        94,
        1,
        (u, v) => {
          const p = tapePath.getPointAt(u),
            t = tapePath.getTangentAt(u),
            d = (v - 0.5) * 0.026
          return [p.x - (t.z - t.y) * d, p.y, p.z + t.x * d]
        },
        2.6,
        1,
        true,
      ),
      standard(0.9, 0, tape),
    )
  }
  at(-3, 0, 0.65, PI / 2, cuttingTable)
  for (const [mat, b] of batches) {
    const g = new T.BufferGeometry()
    g.setIndex(b.idx)
    g.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(b.norm, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(b.col, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2))
    const mesh = new T.Mesh(g, mat)
    mesh.castShadow = !(mat.transparent || mat === shade || mat === rug)
    mesh.receiveShadow = !mat.transparent
    if (mat === shadow) mesh.renderOrder = -1
    root.add(mesh)
  }
  return root
}
