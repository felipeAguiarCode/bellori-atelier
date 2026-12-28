import * as T from 'three'

export interface SpeechPose {
  open: number
  round: number
  wide: number
  smile: number
  brow: number
}
const UPPER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308]
const LOWER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]
const rim = new Set([...UPPER, ...LOWER])
export const outerFaces = (f: number[]) => !f.every((i) => rim.has(i))

// Close the photographed neutral lips at rest. Separate the two contours for speech.
export function alignLips(vertices: number[]) {
  for (let j = 1; j < 10; j++) {
    const a = UPPER[j] * 3,
      b = LOWER[j] * 3
    const x = (vertices[a] + vertices[b]) * 0.5
    const y = (vertices[a + 1] + vertices[b + 1]) * 0.5
    const z = (vertices[a + 2] + vertices[b + 2]) * 0.5 + 0.0009
    vertices[a] = vertices[b] = x
    vertices[a + 1] = y + 0.00021
    vertices[b + 1] = y - 0.00021
    vertices[a + 2] = vertices[b + 2] = z
  }
}

export function createSpeechRig(g: T.Group, face: T.BufferGeometry, base: number[], faceCount: number) {
  const pos = face.getAttribute('position') as T.BufferAttribute
  const normals = face.getAttribute('normal') as T.BufferAttribute
  const baseNormals = normals.array.slice(0, faceCount * 3)
  const moved = Array.from({ length: faceCount }, (_, i) => {
    const x = base[i * 3],
      y = base[i * 3 + 1],
      z = base[i * 3 + 2]
    const w = Math.abs(x),
      u = 1 - T.MathUtils.smoothstep(w, 0.017, 0.058)
    const jaw = (1 - T.MathUtils.smoothstep(y, 0.035, 0.067)) * T.MathUtils.smoothstep(z, -0.022, 0.062)
    const band = Math.exp(-(((y - 0.053) / 0.013) ** 2))
    const radial = Math.exp(-(((w - 0.023) / 0.013) ** 2)) * band
    const lower = LOWER.includes(i),
      upper = UPPER.includes(i)
    const down = (lower && !upper) || (!upper && y < 0.0525)
    const edge = T.MathUtils.smoothstep(w, 0.004, 0.023)
    const lip = Math.max(band, upper || lower ? 1 : 0) * u
    const jawWeight =
      lip * (down ? 0.92 * (1 - edge * 0.54) : upper && lower ? 0.25 : -0.13 * (1 - edge)) +
      (1 - lip) * jaw
    return { i, x, y, z, lip, radial, jawWeight, jaw, down, u }
  }).filter((p) => p.y < 0.099 || (p.y > 0.129 && p.y < 0.17))
  const interior = new T.BufferGeometry()
  const rows = 9,
    n = 11
  const points = new T.BufferAttribute(new Float32Array(rows * n * 3), 3)
  const colors = new T.BufferAttribute(new Float32Array(rows * n * 3), 3)
  const indices: number[] = []
  for (let r = 0; r < rows - 1; r++)
    for (let i = 0; i < n - 1; i++) {
      const k = r * n + i
      indices.push(k, k + n, k + 1, k + 1, k + n, k + n + 1)
    }
  interior.setIndex(indices)
  interior.setAttribute('position', points)
  interior.setAttribute('color', colors)
  const mouth = new T.Mesh(interior, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
  mouth.frustumCulled = false
  g.add(mouth)
  const offsets = [0, 0.07, 0.13, 0.31, 0.45, 0.66, 0.8, 0.92, 1]
  const pigments = [
    0x391414, 0x662b23, 0xd5bd9c, 0xe4d0b6, 0x2b0f0c, 0x160708, 0x5c211f, 0x35100d, 0x401010,
  ].map((h) => new T.Color(h))
  // Narrow off-white enamel surfaces are segmented along a curved dental arch.
  const enamel = new T.Group()
  const teeth = new T.MeshStandardMaterial({ color: 0xdbc5aa, roughness: 0.54 })
  for (let i = 0; i < 8; i++) {
    const tooth = new T.Mesh(new T.SphereGeometry(1, 10, 8), teeth)
    const t = (i - 3.5) * 0.00455
    tooth.position.set(t, 0.055, 0.0766 - t * t * 28)
    tooth.scale.set(0.00256, 0.00326, 0.0015)
    tooth.rotation.y = t * 45
    tooth.receiveShadow = true
    enamel.add(tooth)
  }
  g.add(enamel)
  let previous = -1
  return (amount: SpeechPose) => {
    const { open, round, wide, smile, brow } = amount
    const aperture = 0.014 * open
    const shift = open + round + wide + smile + brow
    if (shift === 0 && previous === 0) return
    previous = shift
    for (const p of moved) {
      const { i, x, y, z, lip, radial, jawWeight, jaw, u, down } = p
      if (y > 0.129) {
        const forehead =
          Math.exp(-(((y - 0.144) / 0.009) ** 2)) * Math.exp(-(((Math.abs(x) - 0.032) / 0.025) ** 2))
        pos.setY(i, y + forehead * brow * 0.0036)
        continue
      }
      const pull = lip * (wide * 0.097 - round * 0.205) + smile * radial * 0.14
      pos.setXYZ(
        i,
        x * (1 + pull),
        y - aperture * jawWeight + smile * radial * 0.0044 + wide * radial * 0.0016,
        z +
          lip * (round * 0.005 - wide * 0.0018) -
          jaw * aperture * 0.2 +
          (down ? -0.0002 : 0.0004) * open * lip,
      )
      if (lip > 0.045) {
        normals.setXYZ(
          i,
          baseNormals[i * 3],
          baseNormals[i * 3 + 1] + (down ? 1 : -1) * open * lip * 0.21,
          baseNormals[i * 3 + 2],
        )
      }
    }
    normals.needsUpdate = true
    pos.needsUpdate = true
    enamel.visible = open > 0.27
    for (let i = 0; i < 8; i++) {
      const tooth = enamel.children[i]
      const x = (i - 3.5) * 0.00435
      tooth.position.x = x * (1 - 0.21 * round + 0.045 * wide)
      tooth.position.y = 0.0548 + 0.0018 * open + (0.00095 * Math.abs(i - 3.5)) / 3.5
      tooth.position.z = 0.0761 - x * x * 28 + round * 0.0021
      tooth.scale.x = 0.00232 * (1 - 0.21 * round + 0.045 * wide)
      tooth.scale.y = 0.00308 * Math.min(1, open * 1.6)
    }
    for (let i = 0; i < n; i++) {
      const a = UPPER[i],
        b = LOWER[i]
      const f = Math.sin((Math.PI * i) / (n - 1))
      for (let row = 0; row < rows; row++) {
        const j = row * n + i,
          t = offsets[row],
          r = Math.sin(Math.PI * t)
        const x = T.MathUtils.lerp(pos.getX(a), pos.getX(b), t)
        const y = T.MathUtils.lerp(pos.getY(a), pos.getY(b), t)
        const z = T.MathUtils.lerp(pos.getZ(a), pos.getZ(b), t)
        points.setXYZ(j, x, y, z - r * 0.0065 * f)
        const v =
          row === 2 || row === 3
            ? Math.pow(f, 3) * T.MathUtils.smoothstep(open, 0.065, 0.55) * 0.56
            : 0.7
        const color = pigments[row]
        colors.setXYZ(j, Math.max(0.006, color.r * v), color.g * v, color.b * v)
      }
    }
    points.needsUpdate = colors.needsUpdate = true
  }
}
