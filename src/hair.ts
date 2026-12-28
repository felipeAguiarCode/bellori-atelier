import * as T from 'three'

const { sin, cos, PI, abs, pow } = Math
const { smoothstep, lerp } = T.MathUtils
// Transverse profiles in millimetres. Each column follows a lock from
// the temple or hairline, over the crown and down into the tapered nape.
// The narrow part is column 11. The long side rolls up, across and back.
const profiles = [
  [
    [73, 91, 10],
    [73, 119, 12],
    [72, 141, 18],
    [66, 162, 34],
    [58, 177, 46],
    [50, 184, 55],
    [37, 189, 64],
    [18, 192, 71],
    [0, 191, 72],
    [17, 193, 71],
    [30, 194, 67],
    [40, 194, 64],
    [48, 192, 59],
    [58, 177, 46],
    [66, 162, 34],
    [72, 141, 18],
    [73, 119, 12],
    [73, 91, 10],
  ],
  [
    [79, 91, 14],
    [79, 116, 17],
    [78, 141, 23],
    [72, 162, 39],
    [64, 177, 51],
    [54, 185, 61],
    [40, 193, 70],
    [20, 195.6, 76],
    [0, 193.3, 78],
    [15, 197, 77],
    [30, 197, 72],
    [41, 199, 69],
    [49, 196, 65],
    [64, 177, 51],
    [72, 162, 39],
    [78, 141, 23],
    [79, 116, 17],
    [79, 91, 14],
  ],
  [
    [79, 93, 9],
    [81, 118, 9],
    [82.6, 147, 15],
    [78.6, 171, 34],
    [73.6, 188, 46],
    [66.6, 201, 57],
    [59, 206, 69],
    [40, 212, 78],
    [22, 212, 82],
    [-4, 212, 82],
    [17, 211, 77],
    [44, 203, 66],
    [58, 202, 61],
    [73.6, 188, 46],
    [78.6, 171, 34],
    [82.6, 147, 15],
    [81, 118, 9],
    [79, 93, 9],
  ],
  [
    [76, 111, 3],
    [84, 126, 3],
    [86.6, 150, 5],
    [86.6, 175, 20],
    [82.6, 197, 36],
    [75.6, 210, 48],
    [70, 219, 60],
    [55, 225, 69],
    [37, 229, 75],
    [-14, 231, 75],
    [10, 226, 69],
    [45, 214, 54],
    [61, 212, 52],
    [82.6, 197, 36],
    [86.6, 175, 20],
    [86.6, 150, 5],
    [84, 126, 3],
    [76, 111, 3],
  ],
  [
    [78, 109, -8],
    [85, 129, -6],
    [87.6, 152, -6],
    [89.6, 176, 0],
    [86.6, 198, 14],
    [79.6, 216, 27],
    [69, 233, 35],
    [56, 238, 45],
    [36, 245, 50],
    [-13, 245, 49],
    [17, 240, 44],
    [44, 225, 39],
    [61, 224, 33],
    [86.6, 198, 14],
    [89.6, 176, 0],
    [87.6, 152, -6],
    [85, 129, -6],
    [78, 109, -8],
  ],
  [
    [77, 96, -15],
    [83, 114, -20],
    [86.6, 141, -21],
    [89.6, 166, -19],
    [85.6, 185, -14],
    [76.6, 207, -9],
    [66, 226, -5],
    [49, 241, -3],
    [27, 250, -2],
    [-7, 248, 0],
    [24, 245, 1],
    [40, 235, 2],
    [56, 233, 3],
    [85.6, 185, -14],
    [89.6, 166, -19],
    [86.6, 141, -21],
    [83, 114, -20],
    [77, 96, -15],
  ],
  [
    [72, 78, -10],
    [80, 95, -30],
    [81.6, 119, -39],
    [83.6, 150, -43],
    [79.6, 177, -45],
    [69.6, 199, -45],
    [59, 217, -44],
    [44, 230, -43],
    [24, 239, -42],
    [2, 243, -40],
    [22, 240, -38],
    [37, 233, -36],
    [52, 226, -35],
    [79.6, 177, -45],
    [83.6, 150, -43],
    [81.6, 119, -39],
    [80, 95, -30],
    [72, 78, -10],
  ],
  [
    [69, 59, -9],
    [72, 78, -38],
    [76, 102, -54],
    [74, 136, -67],
    [68, 162, -69],
    [59, 183, -71],
    [48, 196, -73],
    [34, 205, -74],
    [17, 211, -74],
    [1, 213, -73],
    [18, 212, -72],
    [33, 207, -71],
    [46, 199, -70],
    [68, 162, -69],
    [74, 136, -67],
    [76, 102, -54],
    [72, 78, -38],
    [69, 59, -9],
  ],
  [
    [63, 53, -15],
    [63, 63, -41],
    [67, 85, -64],
    [61, 117, -78],
    [54, 140, -89],
    [47, 157, -92],
    [36, 169, -94],
    [25, 175, -96],
    [13, 178, -97],
    [1, 180, -96],
    [15, 178, -96],
    [27, 175, -94],
    [38, 169, -93],
    [54, 140, -89],
    [61, 117, -78],
    [67, 85, -64],
    [63, 63, -41],
    [63, 53, -15],
  ],
  [
    [59, 47, -21],
    [57, 50, -43],
    [54, 65, -64],
    [49, 78, -82],
    [41, 93, -91],
    [35, 104, -96],
    [28, 112, -99],
    [20, 118, -101],
    [11, 121, -102],
    [1, 121, -103],
    [13, 120, -102],
    [22, 117, -101],
    [30, 110, -99],
    [41, 93, -91],
    [49, 78, -82],
    [54, 65, -64],
    [57, 50, -43],
    [59, 47, -21],
  ],
  [
    [57, 41, -25],
    [53, 40, -41],
    [48, 45, -58],
    [44, 45, -68],
    [36, 46, -74],
    [30, 48, -79],
    [23, 49, -82],
    [15, 49, -83],
    [7, 49, -84],
    [2, 49, -84],
    [10, 49, -84],
    [19, 49, -83],
    [26, 49, -81],
    [36, 46, -74],
    [44, 45, -68],
    [48, 45, -58],
    [53, 40, -41],
    [57, 41, -25],
  ],
  [
    [54, 35, -25],
    [48, 35, -31],
    [44, 34, -42],
    [40, 36, -47],
    [34, 36, -54],
    [27, 36, -59],
    [21, 36, -61],
    [14, 36, -62],
    [7, 36, -63],
    [1, 36, -63],
    [9, 36, -63],
    [16, 36, -62],
    [23, 36, -61],
    [34, 36, -54],
    [40, 36, -47],
    [44, 34, -42],
    [48, 35, -31],
    [54, 35, -25],
  ],
]
function combMap(random: () => number) {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 768
  const g = c.getContext('2d')!
  g.fillStyle = '#473127'
  g.fillRect(0, 0, c.width, c.height)
  for (let j = 0; j < 3600; j++) {
    const x = random() * 2048,
      shade = random(),
      drift = random() * 15 - 7.5
    g.beginPath()
    g.moveTo(x, -1)
    g.bezierCurveTo(x + drift * 2, 115, x - drift, 193, x + drift * 0.3, 374)
    g.bezierCurveTo(x + drift, 502, x - drift * 2, 566, x, 769)
    g.strokeStyle =
      'rgba(' +
      [
        Math.round(10 + 151 * shade),
        Math.round(7 + 109 * shade),
        Math.round(4 + 82 * shade),
        0.24 + random() * 0.68,
      ].join(',') +
      ')'
    g.lineWidth = 0.4 + random() * 1.5
    g.stroke()
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function createHair() {
  let seed = 212491
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const color: number[] = [],
    positions: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const splines = profiles.map(
    (row) =>
      new T.CatmullRomCurve3(
        row.map(([x, y, z], i) => new T.Vector3(i < 9 ? -x : x, y, z)),
        false,
        'catmullrom',
        0.47,
      ),
  )
  const n = 408,
    m = 83
  for (let j = 0; j <= n; j++) {
    const u = j / n
    const path = new T.CatmullRomCurve3(
      splines.map((s) => s.getPoint(u)),
      false,
      'catmullrom',
      0.47,
    )
    const phase = (j * 17) / n
    const broad = smoothstep(phase, 3, 5) * (1 - smoothstep(phase, 10, 11))
    for (let i = 0; i <= m; i++) {
      const v = i / m,
        q = path.getPoint(v)
      const part = abs(phase - 11)
      const line = Math.exp(-((part / 0.091) ** 2)) * (1 - smoothstep(v, 0.36, 0.7))
      const turn = sin(phase * 1.62 + v * 8.5) + 0.51 * cos(phase * 2.7 - v * 4)
      const w = phase + 0.095 * turn
      const ridge =
        sin(w * 9.85 + sin(w * 2.5)) * 0.32 +
        0.19 * sin(w * 17.9 + sin(w * 3.52) * 2) +
        0.15 * sin(w * 29.7 + 0.4 * sin(phase * 1.02 + v * 9))
      const channel = Math.pow(0.5 + 0.5 * sin(phase * 7.22 + 0.52 * turn), 5)
      const arc = 0.33 * sin(phase * 3.9 + sin(v * 12)) + 0.18 * cos(phase * 16 + v * 9)
      const taper = smoothstep(v, 0.005, 0.11) * (1 - smoothstep(v, 0.78, 1))
      const lift = (ridge - 0.72 * channel + arc + 0.09 * sin(w * 57)) * (1 + 0.52 * broad) * taper
      const normal = new T.Vector3(q.x, (q.y - 134) * 0.83, q.z).normalize()
      const irregular =
        sin(phase * 44 + v) * 0.28 + 0.35 * sin(phase * 13.7 - v) + sin(phase * 61.7) * 0.25
      q.y += (sin(phase * 9.4) + 0.41 * cos(phase * 25.4)) * (1 - smoothstep(v, 0.04, 0.138))
      q.addScaledVector(normal, lift - 0.88 * line + irregular * (1 - smoothstep(v, 0.055, 0.146)))
      positions.push(q.x * 0.001, q.y * 0.001, q.z * 0.001)
      const tone =
        (0.28 + 0.09 * broad) *
        (0.89 + 0.38 * ridge - 0.41 * channel) *
        (0.6 + 0.4 * taper) *
        (1 - 0.46 * line)
      const roots =
        Math.exp(-((part / 0.045) ** 2)) * (1 - smoothstep(v, 0.35, 0.57)) * smoothstep(v, 0.045, 0.12)
      color.push(
        tone * (1 + line * 1.35) + roots * 1.2,
        tone * (1 + line * 0.59) + roots * 0.94,
        tone * (1 + line * 0.39) + roots * 0.78,
      )
      uv.push((phase + 0.055 * turn + 0.04 * sin(v * 16 + phase * 0.8) + 0.04) / 17.1, 1 - v)
      if (i > 0 && j > 0) {
        const a = j * (m + 1) + i,
          b = a - m - 1
        index.push(b - 1, a - 1, a, b - 1, a, b)
      }
    }
  }
  // Comb individual tapered strands on the surface. Broken lengths catch
  // highlights and soften the edge at the forehead and temples.
  function sample(u: number, v: number) {
    const a = T.MathUtils.clamp(u, 0, 0.99999) * n,
      b = T.MathUtils.clamp(v, 0, 0.99999) * m
    const x = Math.floor(a),
      y = Math.floor(b),
      i = x * (m + 1) + y
    function row(offset: number) {
      return new T.Vector3()
        .fromArray(positions, 3 * (i + offset))
        .lerp(new T.Vector3().fromArray(positions, 3 * (i + offset + 1)), b - y)
    }
    return row(0).lerp(row(m + 1), a - x)
  }
  for (let k = 0; k < 790; k++) {
    const u = random(),
      loose = k < 245
    const phase = random() * PI * 2
    const h = (0.1 + random() * (loose ? 1.6 : 0.82)) * 0.001
    const w = (0.056 + random() * (loose ? 0.29 : 0.39)) * 0.001
    const brightness = 0.1 + 0.52 * random(),
      bend = (random() - 0.5) * (loose ? 0.039 : 0.015)
    const begin = loose ? 0.02 + random() * 0.038 : 0.04 + random() * 0.59
    const end = Math.min(0.975, begin + (loose ? 0.155 : 0.27) * (0.45 + random()))
    const steps = loose ? 11 : 17,
      off = positions.length / 3
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        v = lerp(begin, end, t)
      const x = u + bend * sin(PI * t) + 0.002 * sin(phase + t * 6)
      const q = sample(x, v)
      const normal = new T.Vector3(q.x, q.y - 0.13, q.z).normalize()
      const side = new T.Vector3().subVectors(sample(x + 0.002, v), sample(x - 0.002, v)).normalize()
      const taper = pow(Math.max(0, sin(t * PI)), 0.68)
      if (loose) q.y -= (1 - t) * (1 - t) * 0.00145
      q.addScaledVector(normal, h * taper - 0.00021)
      for (const d of [-1, 1]) {
        const point = q.clone().addScaledVector(side, w * d * taper)
        positions.push(point.x, point.y, point.z)
        color.push(brightness, brightness, brightness)
        uv.push(u + 0.00044 * d, 1 - v)
      }
      if (i > 0) {
        const a = off + 2 * i
        index.push(a - 2, a - 1, a, a, a - 1, a + 1)
      }
    }
  }

  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const map = combMap(random)
  // Combed fibres stretch the highlight across the strands.
  const material = new T.MeshPhysicalMaterial({
    map,
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.56,
    metalness: 0,
    anisotropy: 0.6,
    specularColor: new T.Color('#ffdfbd'),
    bumpMap: map,
    bumpScale: 0.00138,
  })
  // Strands thinner than a pixel cannot resolve their highlight. Compress its
  // peaks and widen the lobe with distance instead of letting single pixels flash.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float strandBlur=smoothstep(1.5,3.4,length(vViewPosition));
        roughnessFactor=mix(roughnessFactor,.86,strandBlur);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float strandPeak=max(totalSpecular.r,max(totalSpecular.g,totalSpecular.b));
        vec3 strandLight=totalSpecular/(1.+strandPeak/mix(.5,.05,strandBlur));
        outgoingLight=clamp(outgoingLight-totalSpecular+strandLight,vec3(0.),vec3(4.));
        #include <opaque_fragment>`,
      )
  }
  material.customProgramCacheKey = () => 'bellori-hair'
  const hair = new T.Mesh(geometry, material)
  hair.name = 'Penteado com risca lateral'
  hair.receiveShadow = true
  return hair
}
