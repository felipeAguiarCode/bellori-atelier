import * as T from 'three'
import { skinMaterial } from './pbr'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
const { lerp, smoothstep, clamp } = T.MathUtils
const { sin, cos, sqrt, min, max, abs, PI } = Math
const V = T.Vector3
type Row = number[]
type Mat = T.MeshStandardMaterial
function sample(rows: Row[], y: number, col: number) {
  if (y <= rows[0][0]) return rows[0][col]
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i]
    if (y <= b[0]) return lerp(a[col], b[col], (y - a[0]) / (b[0] - a[0]))
  }
  return rows[rows.length - 1][col]
}

function mesh(parent: T.Object3D, geo: T.BufferGeometry, mat: Mat) {
  const m = new T.Mesh(geo, mat)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

function grid(nx: number, ny: number, map: (u: number, v: number) => number[]) {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const u = i / nx,
        v = j / ny
      const [x, y, z, s, t] = map(u, v)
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
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// Hand axes at rest: -Y extends the fingers, +Z is the thumb side and s*X the dorsum.
// Precomputed poses of the articulated phalanges let the intervening poses interpolate
// without replacing the mesh, even when a grip changes halfway through the action.
export function makeHand(parent: T.Group, skin: Mat, nails: Mat, s: number) {
  const tissue = skin.clone()
  tissue.vertexColors = true
  tissue.roughness = 0.52
  // Fingers are thin enough to glow at the edges against the window.
  skinMaterial(tissue, '.16')
  // Fine pore and freckle variation. No painted light or fixed shadows.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(256, 256)
  let seed = 14687
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = 242 + 18 * (random() + random() - 1) - (random() > 0.992 ? 48 : 0)
    pixels.data.set([n, n - 1, n - 1, 255], i)
  }
  ctx.putImageData(pixels, 0, 0)
  for (let i = 0; i < 100; i++) {
    ctx.fillStyle = 'rgba(115,50,32,.12)'
    ctx.beginPath()
    ctx.arc(random() * 256, random() * 256, random() * 1.5, 0, PI * 2)
    ctx.fill()
  }
  const detail = new T.CanvasTexture(canvas)
  detail.colorSpace = T.SRGBColorSpace
  detail.wrapS = detail.wrapT = T.RepeatWrapping
  tissue.map = tissue.bumpMap = detail
  tissue.bumpScale = 0.000075
  const bell = (n: number, width: number) => Math.exp(-(n * n) / (width * width))
  const palmRows = [
    [-0.028, 0.021, 0.022, 0.023, 0.022],
    [-0.01, 0.021, 0.022, 0.03, 0.029],
    [0, 0.021, 0.02, 0.032, 0.031],
    [0.009, 0.0195, 0.021, 0.034, 0.032],
    [0.022, 0.019, 0.023, 0.037, 0.034],
    [0.034, 0.018, 0.024, 0.04, 0.037],
    [0.053, 0.0175, 0.022, 0.044, 0.041],
    [0.069, 0.016, 0.018, 0.045, 0.042],
    [0.078, 0.016, 0.016, 0.045, 0.042],
    [0.088, 0.015, 0.014, 0.044, 0.041],
  ]
  const knuckles = [0.032, 0.01025, -0.0108, -0.0304]
  const n = 20,
    half = n / 2,
    cols = 4 * n,
    rows = 40,
    stride = cols + 1
  const bases = [0.087, 0.091, 0.088, 0.078, 0.019]
  const depths = [0.0008, 0.002, 0.0006, -0.0028, -0.005]
  const widths = [0.0098, 0.0102, 0.00955, 0.00845, 0.01225]
  const edges = [0.0428, 0.02125, -0.0004, -0.021, -0.0398]
  const webHeights = [0.09, 0.102, 0.104, 0.098, 0.082]
  const startAt = (i: number, u: number) => {
    const a = 2 * PI * (u - 0.25)
    const d = depths[i] * abs(cos(a)) + widths[i] * cos(a) * 1.19
    const z = lerp(edges[i + 1], edges[i], (1 + sin(a)) / 2)
    const h = webHeights[sin(a) > 0 ? i : i + 1]
    const y = -lerp(bases[i], h, sin(a) ** 2)
    return new V(d, y, z)
  }
  const averageNormals = (a: T.BufferAttribute, i: number, b: T.BufferAttribute, j: number) => {
    const normal = new V().fromBufferAttribute(a, i).add(new V().fromBufferAttribute(b, j)).normalize()
    a.setXYZ(i, normal.x, normal.y, normal.z)
    b.setXYZ(j, normal.x, normal.y, normal.z)
  }
  const palmTint: number[] = []
  const palm = grid(cols, rows, (u, v) => {
    const a = (u - 0.25) * PI * 2,
      c = cos(a),
      b = sin(a)
    const step = Math.min(7, Math.floor(8 * u))
    const finger = step < 4 ? 3 - step : step - 4
    const edge = startAt(finger, (u * 8 - step + (step < 4 ? 0 : 1)) * 0.5)
    const shaped = (n: number) => Math.sign(n) * Math.pow(abs(n), 0.72)
    const t = lerp(-0.028, 0.088, v)
    const webbing = 0.0037 * bell(t - 0.043, 0.023) * smoothstep(b, 0.63, 0.966)
    const z = lerp(
      shaped(b) * sample(palmRows, t, b > 0 ? 3 : 4) + webbing,
      edge.z,
      smoothstep(t, 0.056, 0.088),
    )
    const y = -t + smoothstep(t, 0.049, 0.088) * (edge.y + 0.088)
    const radius = sample(palmRows, t, c > 0 ? 1 : 2)
    let rel = radius * shaped(c)
    let knuckle = 0
    let shade = 1,
      flush = 0
    if (c > 0) {
      for (const k of knuckles) {
        const path = k * (0.57 + 0.43 * smoothstep(t, 0, 0.066))
        const ridge = bell(z - path, 0.0037) * bell(t - 0.046, 0.036)
        const joint = bell(z - k, 0.0087) * bell(t - 0.081, 0.011)
        rel += 0.00205 * ridge * c
        knuckle += 0.00275 * joint * abs(c) ** 0.67
        shade += 0.062 * ridge + 0.09 * joint
        flush += 0.12 * joint
      }
      const vessel = bell(z - 0.007 - 0.012 * sin(t * 57), 0.0021) * bell(t - 0.037, 0.032)
      rel += 0.00084 * vessel * c
      shade -= 0.074 * vessel
    } else {
      const mount = bell(z - 0.019, 0.019) * bell(t - 0.037, 0.033)
      const hollow = bell(z - 0.002, 0.014) * bell(t - 0.055, 0.023)
      const crease =
        bell(t - 0.057 + 0.5 * z, 0.0025) +
        bell(t - 0.073 + 0.3 * z, 0.002) +
        bell(z - 0.006 - 10 * (t - 0.041) ** 2, 0.0023) * bell(t - 0.037, 0.025)
      rel += (-0.008 * mount + 0.005 * hollow + 0.0011 * crease) * abs(c)
      shade += 0.065 * mount - 0.1 * hollow - 0.18 * crease
      flush += 0.06 * mount
    }
    const end = smoothstep(t, 0.061, 0.088)
    // Keep the metacarpal ridge continuous, easing into the tissue
    // between adjacent fingers only over the distal end of the palm.
    const webRadius = abs(edge.x) / 0.012
    const blend = lerp(smoothstep(t, 0.069, 0.088), end, smoothstep(webRadius, 0, 0.65))
    rel = lerp(rel, edge.x, blend) + knuckle * (1 - smoothstep(t, 0.076, 0.088))
    const web = 1 - smoothstep(abs(edge.x), 0, 0.013)
    shade *= 1 - 0.29 * web * end
    shade *= 1 - 0.21 * smoothstep(t, 0.087, 0.102) - 0.17 * (1 - smoothstep(t, -0.003, 0.016))
    palmTint.push(shade + flush * 0.46, shade - flush, shade - flush * 0.74)
    return [s * rel, y, z, z * 16 + y * 1.2 + rel * 3, y * 16 + rel * 2]
  })
  palm.setAttribute('color', new T.Float32BufferAttribute(palmTint, 3))
  // A loop of vertices cut directly from the palm forms the base of
  // the thumb. The same contour anchors every pose, including the pinch.
  const x0 = 37,
    y0 = 16,
    span = 16
  const rimLoop = Array.from({ length: 4 * span + 1 }, (_, j) => {
    const u = clamp(j - span, 0, span) - clamp(j - 3 * span, 0, span)
    const v = span - clamp(j, 0, span) + clamp(j - 2 * span, 0, span)
    return (y0 + v) * stride + x0 + u
  })
  const elements = palm.index!.array
  const kept: number[] = []
  for (let i = 0; i < elements.length; i += 6) {
    const x = elements[i] % stride,
      y = Math.floor(elements[i] / stride)
    if (x < x0 || x >= x0 + span || y < y0 || y >= y0 + span)
      for (let j = 0; j < 6; j++) kept.push(elements[i + j])
  }
  palm.setIndex(kept)
  palm.computeVertexNormals()
  const normals = palm.attributes.normal as T.BufferAttribute
  for (let i = 0; i <= rows; i++) averageNormals(normals, i * stride, normals, i * stride + cols)
  const rimPoints = rimLoop.map((k) => {
    const p = new V().fromBufferAttribute(palm.attributes.position, k)
    p.x *= s
    return p
  })
  const rimCenter = rimPoints
    .slice(1)
    .reduce((c, p) => c.add(p), new V())
    .multiplyScalar(1 / (4 * span))
  const rimControls = rimPoints.map((p, j) => {
    const normal = new V().fromBufferAttribute(normals, rimLoop[j])
    normal.x *= s
    return rimCenter.clone().sub(p).projectOnPlane(normal).multiplyScalar(0.56).add(p)
  })
  mesh(parent, palm, tissue)
  const sections = [
    // Distance along phalanx, radial dimension, joint shading.
    [0, 1.16, 0.96],
    [0.084, 1.09, 0.97],
    [0.145, 1.055, 0.975],
    [0.18, 1.045, 1],
    [0.228, 1.014, 1],
    [0.28, 0.978, 1],
    [0.32, 0.963, 0.99],
    [0.355, 0.979, 0.985],
    [0.39, 1.007, 0.97],
    [0.41, 1.031, 0.99],
    [0.422, 1.018, 0.89],
    [0.435, 1.034, 0.97],
    [0.45, 1.019, 0.91],
    [0.46, 1.023, 0.98],
    [0.49, 0.981, 1],
    [0.55, 0.914, 1],
    [0.622, 0.877, 1],
    [0.675, 0.907, 0.99],
    [0.698, 0.924, 0.965],
    [0.716, 0.904, 0.855],
    [0.738, 0.927, 0.99],
    [0.76, 0.876, 0.98],
    [0.796, 0.83, 0.985],
    [0.815, 0.821, 1],
    [0.86, 0.811, 1],
    [0.9, 0.794, 1],
    [0.934, 0.758, 1],
    [0.96, 0.683, 1],
    [0.976, 0.577, 1],
    [0.99, 0.395, 0.98],
    [0.998, 0.17, 0.98],
    [1, 0, 0.95],
  ]
  const nailTint = new T.Color().copy(nails.color).multiplyScalar(1.095)
  const indexContact = new V()
  function buildPose(grip: number, point: number) {
    const skinParts: T.BufferGeometry[] = []
    const nailParts: T.BufferGeometry[] = []
    const tips: T.Vector3[] = []
    for (let i = 0; i < 5; i++) {
      const thumb = i === 4
      const start = new V(depths[i], -bases[i], knuckles[i] ?? 0.019)
      const len = [0.089, 0.096, 0.089, 0.071, 0.098][i]
      const radius = widths[i]
      const bend = i === 0 ? min(1, grip * 1.076) * (1 - point) : lerp(grip ** (1 - 0.066 * i), 1, point)
      const spread = lerp(
        [0.089, 0.014, -0.029, -0.111, 0][i],
        [0.006, 0.004, 0.022, 0.058, 0][i],
        Math.sqrt(bend),
      )
      const alpha = lerp([0.04, 0.065, 0.084, 0.115, 0][i], [0.418, 0.61, 0.74, 0.865, 0][i], bend)
      const beta =
        alpha + lerp([0.074, 0.124, 0.156, 0.19, 0][i], [1.042, 1.23, 1.314, 1.31, 0][i], bend)
      const gamma =
        beta + lerp([0.018, 0.054, 0.062, 0.092, 0][i], [1.016, 0.775, 0.754, 0.693, 0][i], bend)
      const dir = (angle: number) => new V(-sin(angle), -cos(angle), spread).normalize()
      const dirs = [dir(alpha), dir(beta), dir(gamma)]
      const middle = start.clone().addScaledVector(dirs[0], len * 0.431)
      // Integrated smoothstep distributes each joint rotation over a short
      // length of skin. The underlying segments stay rigid between joints.
      function hinge(t: number, k: number, width: number) {
        if (t <= k - width) return 0
        if (t >= k + width) return t - k
        const f = (t - k + width) / (2 * width)
        return width * f ** 3 * (2 - f)
      }
      const deflectPIP = dirs[1].clone().sub(dirs[0])
      const deflectDIP = dirs[2].clone().sub(dirs[1])
      const web = clamp(1.065 * grip + 0.43 * point, 0, 1)
      const thumbPath = thumb
        ? new T.CatmullRomCurve3([
            start,
            new V(-0.018, -0.041, 0.035),
            new V(-0.025 - 0.012 * web, -0.06, 0.05 - 0.013 * web),
            new V(-0.032 - 0.024 * web, -0.083 + 0.004 * web, 0.06 - 0.022 * web - 0.014 * point),
            new V(-0.031 - 0.0295 * web, -0.106 + 0.0024 * web, 0.065 - 0.032 * web - 0.024 * point),
          ])
        : null
      const axisAt = (t: number) => {
        const p = thumbPath
          ? thumbPath.getPoint(t)
          : start
              .clone()
              .addScaledVector(dirs[0], len * t)
              .addScaledVector(deflectPIP, len * hinge(t, 0.431, 0.116))
              .addScaledVector(deflectDIP, len * hinge(t, 0.713, 0.093))
        const tangent = thumbPath
          ? thumbPath.getTangent(t)
          : dirs[0]
              .clone()
              .addScaledVector(deflectPIP, smoothstep(t, 0.315, 0.547))
              .addScaledVector(deflectDIP, smoothstep(t, 0.62, 0.806))
              .normalize()
        const back = thumb ? new V(-0.39 - 1.81 * web, 0, 1) : new V(-tangent.y, tangent.x, 0)
        back.addScaledVector(tangent, -back.dot(tangent)).normalize()
        if (!thumb) back.applyAxisAngle(tangent, [0.18, 0.042, -0.051, -0.18][i] * smoothstep(t, 0, 0.8))
        const radial = new V().crossVectors(tangent, back).normalize()
        return { p, back, radial }
      }
      const axes = sections.map(([t]) => axisAt(t))
      const root = axisAt(0.49)
      const tangent = thumbPath?.getTangent(0.49)
      const tint: number[] = []
      const count = thumb ? 4 * span : n
      const geo = grid(count, sections.length - 1, (u, v) => {
        const row = Math.round(v * (sections.length - 1))
        const [t, r, shade] = sections[row]
        const { p, back, radial } = axes[row]
        const a = 2 * PI * (u - 0.25),
          dorsal = cos(a),
          side = sin(a)
        const scale = thumb ? lerp(1.34, 1.036, smoothstep(t, 0.06, 0.52)) : 1
        const pad = Math.max(0, -dorsal)
        const crease = bell(t - 0.422, 0.009) + bell(t - 0.716, 0.011)
        const fingertip = bell(t - 0.892, 0.097)
        const ridge = bell(t - 0.434, 0.058) + 0.72 * bell(t - 0.713, 0.041)
        const sideWidth = radius * r * scale
        const extent =
          sideWidth *
          (1 +
            pad * (0.118 * fingertip - 0.036 * crease) +
            max(0, dorsal) * (0.039 * ridge - 0.058 * fingertip))
        const at = p
          .clone()
          .addScaledVector(back, dorsal * extent)
          .addScaledVector(radial, side * sideWidth * (1 + 0.038 * ridge))
        if (tangent && t < 0.49) {
          const j = Math.round(u * count)
          const tip = root.p
            .clone()
            .addScaledVector(root.back, dorsal * 0.0128)
            .addScaledVector(root.radial, side * 0.01275)
          const f = t / 0.49,
            g = 1 - f
          const control = tip.clone().addScaledVector(tangent, -0.012)
          at.copy(rimPoints[j])
            .multiplyScalar(g ** 3)
            .addScaledVector(rimControls[j], 3 * g * g * f)
            .addScaledVector(control, 3 * g * f * f)
            .addScaledVector(tip, f ** 3)
        }
        if (!thumb && t < 0.228) {
          const origin = startAt(i, u)
          const f = t / 0.228
          const endPos = start
            .clone()
            .lerp(middle, 0.228 / 0.431)
            .addScaledVector(back, dorsal * radius * 1.014)
            .addScaledVector(radial, side * radius * 1.014)
          at.lerpVectors(origin, endPos, f)
          at.x += 0.00135 * dorsal * sin(f * PI)
        }
        const joint = bell(t - 0.431, 0.068) + bell(t - 0.713, 0.057)
        const red = 0.14 * joint + 0.13 * smoothstep(t, 0.75, 1)
        const tone =
          shade *
          (1 - 0.12 * abs(side)) *
          (1 - (thumb ? 0.015 : 0.14) * bell(t - 0.097, 0.116)) *
          (1 - 0.16 * crease * pad)
        tint.push(tone + red * 0.61, tone - red, tone - 0.67 * red)
        return [s * at.x, at.y, at.z, 0.8 * u, t * 1.42]
      })
      geo.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
      const field = geo.attributes.normal as T.BufferAttribute
      for (let j = 0; j < sections.length; j++)
        averageNormals(field, j * (count + 1), field, j * (count + 1) + count)
      for (let j = 0; j <= count; j++) {
        const column = j <= half ? (3 - i) * half + j : cols / 2 + i * half + j - half
        const index = thumb ? rimLoop[j] : rows * stride + column
        const tintAttribute = geo.attributes.color as T.BufferAttribute
        tintAttribute.setXYZ(j, palmTint[index * 3], palmTint[index * 3 + 1], palmTint[index * 3 + 2])
        if (grip === 0) averageNormals(normals, index, field, j)
        else field.setXYZ(j, normals.getX(index), normals.getY(index), normals.getZ(index))
      }
      skinParts.push(geo)
      const nail = grid(10, 8, (u, v) => {
        const q = 2 * u - 1
        const t = lerp(0.805 + 0.024 * q * q, 0.965 - 0.018 * q ** 4, v)
        const { p, back, radial } = axisAt(t)
        const r = sample(sections, t, 1) * radius
        const w = q * radius * (0.542 + 0.026 * sin(PI * v)) * (thumb ? 1.036 : 1)
        const at = p
          .addScaledVector(
            back,
            sqrt(max(0, (r * (thumb ? 1.036 : 1)) ** 2 - w * w)) * (1 - 0.058 * bell(t - 0.892, 0.097)) +
              0.00032 +
              0.00035 * sin(PI * v) * (1 - q * q),
          )
          .addScaledVector(radial, w)
        return [s * at.x, at.y, at.z, 0.12 * u, t * 0.38]
      })
      const color: number[] = []
      for (let j = 0; j < 9; j++)
        for (let k = 0; k <= 10; k++) {
          const edge = j === 8 ? 1.55 : j === 0 || k === 10 || k === 0 ? 0.855 : j === 1 ? 1.096 : 1
          color.push(edge, edge, edge)
        }
      nail.setAttribute('color', new T.Float32BufferAttribute(color, 3))
      nailParts.push(nail)
      if (i === 0 || thumb) {
        const pt = axisAt(0.948).p
        // The thumb pad lies toward the index side of its centreline.
        if (thumb) pt.x += 0.0032 * smoothstep(grip, 0.4, 0.91)
        pt.x *= s
        tips.push(pt)
      }
    }
    const interpolated = mergeGeometries([...skinParts, ...nailParts])!
    const color = interpolated.attributes.color as T.BufferAttribute
    const begin = skinParts.reduce((l, part) => l + part.attributes.position.count, 0)
    for (let i = begin; i < color.count; i++) {
      const edge = color.getX(i)
      color.setXYZ(
        i,
        (edge * nailTint.r) / tissue.color.r,
        (edge * nailTint.g) / tissue.color.g,
        (edge * nailTint.b) / tissue.color.b,
      )
    }
    const counts = [...skinParts, ...nailParts].map((g) => 3 * g.attributes.position.count)
    for (const g of [...skinParts, ...nailParts]) g.dispose()
    return { geo: interpolated, tips, counts }
  }
  // A denser sampling near the pinch keeps fine adjustments continuous.
  const samples = [0, 0.16, 0.32, 0.48, 0.64, 0.8, 0.91, 1]
  const poses = samples.map((g) => buildPose(g, 0))
  const pointing = buildPose(1, 1)
  const dynamic = poses[0].geo.clone()
  // Only geometry streams change during speech, dressing or locomotion.
  for (const key of ['position', 'normal']) {
    const attribute = dynamic.attributes[key] as T.BufferAttribute
    attribute.setUsage(T.DynamicDrawUsage)
  }
  const fingers = mesh(parent, dynamic, tissue)
  fingers.frustumCulled = false
  // The index extends while the other fingers curl. Sampling each group
  // along its own arc avoids shortening the phalanges halfway into a point.
  const indexTip = new V(),
    thumbTip = new V()
  const counts = poses[0].counts
  const fingerEnd = counts[0]
  const thumbStart = fingerEnd + counts[1] + counts[2] + counts[3]
  const nailStart = thumbStart + counts[4]
  const firstNailEnd = nailStart + counts[5]
  const lastNailStart = firstNailEnd + counts[6] + counts[7] + counts[8]
  const lastNailEnd = lastNailStart + counts[9]
  function sampleArc(
    amount: number,
    offset: number,
    end: number,
    nailOffset: number,
    nailEnd: number,
    tip = -1,
    oppose = 0,
  ) {
    let i = 0
    while (amount > samples[i + 1]) i++
    const start = poses[i],
      finish = poses[i + 1]
    const t = (amount - samples[i]) / (samples[i + 1] - samples[i])
    const w0 = (1 - t) * (1 - oppose),
      w1 = t * (1 - oppose)
    for (const key of ['position', 'normal']) {
      const buf = dynamic.attributes[key] as T.BufferAttribute
      const a = start.geo.attributes[key].array,
        b = finish.geo.attributes[key].array
      if (oppose === 0) {
        for (let j = offset; j < end; j++) buf.array[j] = a[j] * w0 + b[j] * w1
        for (let j = nailOffset; j < nailEnd; j++) buf.array[j] = a[j] * w0 + b[j] * w1
      } else {
        const c = pointing.geo.attributes[key].array
        for (let j = offset; j < end; j++) buf.array[j] = a[j] * w0 + b[j] * w1 + c[j] * oppose
        for (let j = nailOffset; j < nailEnd; j++) buf.array[j] = a[j] * w0 + b[j] * w1 + c[j] * oppose
      }
    }
    if (tip >= 0) {
      const contact = tip === 0 ? indexTip : thumbTip
      contact.lerpVectors(start.tips[tip], finish.tips[tip], t).lerp(pointing.tips[tip], oppose)
    }
  }
  let previous = -1,
    previousPoint = -1
  function flex(grip: number, point: number) {
    grip = clamp(grip, 0, 1)
    point = clamp(point, 0, 1)
    if (abs(grip - previous) + abs(point - previousPoint) < 0.0007) return indexContact
    previous = grip
    previousPoint = point
    sampleArc(grip * (1 - point), 0, fingerEnd, nailStart, firstNailEnd, 0)
    sampleArc(lerp(grip, 1, point), fingerEnd, thumbStart, firstNailEnd, lastNailStart)
    sampleArc(lerp(grip, 1, 0.62 * point), thumbStart, nailStart, lastNailStart, lastNailEnd, 1, point)
    dynamic.attributes.position.needsUpdate = true
    dynamic.attributes.normal.needsUpdate = true
    return indexContact.lerpVectors(indexTip, thumbTip, 0.5)
  }
  return flex
}
