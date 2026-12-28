import { createHair } from './hair'
import { outerFaces, alignLips, createSpeechRig } from './speech'
import * as T from 'three'
import { scatterSkin } from './pbr'
import data from '../assets/head.json'
import face from '../assets/face.jpg'

// Canonical topology adapted from MediaPipe. Point positions are in metres, chin at zero.
export function createHead() {
  const group = new T.Group(),
    uv: number[] = [],
    vertices: number[] = [],
    triangles = data.faces.filter(outerFaces).flat()
  const earRanges: number[][] = [],
    hairRanges: number[][] = []
  const image = new T.TextureLoader().load(face)
  image.colorSpace = T.SRGBColorSpace
  image.anisotropy = 4
  const material = new T.MeshStandardMaterial({
    map: image,
    roughness: 0.56,
    bumpMap: image,
    bumpScale: 0.00035,
    side: T.DoubleSide,
    color: 0xfff6ef,
    vertexColors: true,
  })
  // The reference is front-facing. Give the lateral jaw a second projection
  // of nearby cheek detail to avoid stretching individual texels into stripes.
  // Keep this layer off the ears, lips, hair, and moving eyelids.
  material.customProgramCacheKey = () => 'bellori-face'
  material.onBeforeCompile = (shader) => {
    // Ear cartilage and the wings of the nose let the backlight through.
    scatterSkin(
      shader,
      '.75*smoothstep(.066,.078,abs(vSkin.x))+.12*smoothstep(.074,.09,vSkin.z)*(1.-smoothstep(.004,.02,abs(vSkin.x)))',
    )
    const varying = 'varying vec3 vSkin;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vSkin = position;
    `,
      )
    shader.fragmentShader =
      varying +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float side = smoothstep(0.050,0.068,abs(vSkin.x)) *
        (1.-smoothstep(0.008,0.047,vSkin.z)) *
        smoothstep(0.012,0.042,vSkin.y) * (1.-smoothstep(0.119,0.149,vSkin.y));
      if (side>0. && vColor.r > 0.99) {
        float cheek = .106+(.012-vSkin.z)*1.85;
        vec2 lateral=vec2(.514+sign(vSkin.x)*cheek,.213+vSkin.y*1.87);
        vec3 albedo = texture2D(map,lateral).rgb * diffuse;
        diffuseColor.rgb = mix(diffuseColor.rgb,albedo,side*.93);
      }
      // Reduce the dark horizontal creases baked into the portrait without
      // smoothing away skin texture or changing the rest of the expression.
      if (vSkin.y>.148 && vSkin.z>.043) {
        float band = min(abs(vMapUv.y-.6625),abs(vMapUv.y-.7025));
        float amount = (1.-smoothstep(.002,.010,band)) * (1.-smoothstep(.10,.18,abs(vMapUv.x-.513)));
        vec3 adjacent = texture2D(map, vMapUv+vec2(.002,.012)).rgb * diffuse;
        diffuseColor.rgb=mix(diffuseColor.rgb,adjacent,amount*.90);
      }
    `,
      )
  }
  const push = (x: number, y: number, z: number, u: number, v: number) => {
    uv.push(u / 640, 1 - v / 640)
    vertices.push(x * 0.001, y * 0.001, z * 0.001)
    return vertices.length / 3 - 1
  }
  data.source.forEach(([x, y, z], i) => {
    const [u, v] = data.uv[i]
    const chin = T.MathUtils.smoothstep(-y, 3, 8)
    const side = T.MathUtils.smoothstep(Math.abs(x), 4.5, 7.6)
    const delta = chin * side
    push(
      x * (9.62 + 0.8 * delta),
      (y + 9.403) * 10.29 +
        (y > 2.65 ? 1.05 : 0) *
          Math.exp(-(((Math.abs(x) - 3.1) / 1.35) ** 2 + ((y - 2.96) / 0.41) ** 2)) +
        2.6 * (y - 2.6) * Math.exp(-(((Math.abs(x) - 3.1) / 2) ** 2 + ((y - 2.6) / 1.1) ** 2)),
      (z + 2.15) * 10.65 +
        1.5 * Math.exp(-(((Math.abs(x) - 3.1) / 1.35) ** 2 + ((y - 2.55) / 0.92) ** 2)),
      (u * 640 - 328) * (0.995 - 0.052 * delta - 0.064 * side * T.MathUtils.smoothstep(-y, 0, 2.5)) +
        328,
      v * 640,
    )
  })
  // Ease the frontal bone into the hairline. The source stops below the
  // hair, so a straight bridge would reverse its slope above the brow.
  const forehead: [number, number, number][] = [
    [151, 151, 80.4],
    [337, 108, 79.1],
    [299, 69, 74.8],
    [333, 104, 66.4],
    [298, 68, 56.0],
    [301, 71, 45.0],
    [368, 139, 34.4],
    [389, 162, 15.5],
    [10, 10, 78.8],
    [338, 109, 76.7],
    [297, 67, 71.8],
    [332, 103, 61.9],
    [284, 54, 50.9],
    [251, 21, 36.5],
  ]
  for (const [right, left, z] of forehead) {
    vertices[3 * right + 2] = vertices[3 * left + 2] = z * 0.001
  }
  alignLips(vertices)
  const faceEnd = triangles.length
  function bridge(a: number[], b: number[]) {
    for (let i = 1; i < a.length; i++) triangles.push(a[i - 1], b[i - 1], b[i], a[i - 1], b[i], a[i])
  }
  // Each row describes one half of the crown from sideburn to centre.
  const crown = [
    [74, 104, -3, 480, 187],
    [75, 121, 2, 477, 159],
    [77, 139, 7, 468, 123],
    [76, 163, 15, 436, 100],
    [71, 182, 23, 415, 75],
    [61, 201, 27, 391, 55],
    [42, 217, 35, 371, 38],
    [22, 225, 38, 350, 28],
    [0, 228, 40, 327, 25],
  ]
  const outer = [
    [78, 104, -4, 506, 263],
    [81, 127, -6, 521, 227],
    [83, 144, -6, 505, 190],
    [85, 167, -4, 495, 145],
    [80, 188, 0, 465, 126],
    [69, 209, 0, 418, 86],
    [49, 226, 0, 398, 58],
    [27, 237, 0, 385, 30],
    [0, 242, 0, 327, 9],
  ]
  const front = [
    [75, 104, 1, 493, 321],
    [77, 121, 9, 486, 282],
    [77, 143, 21, 474, 222],
    [74, 162, 36, 464, 172],
    [64, 177, 53, 451, 136],
    [55, 190, 64, 427, 108],
    [40, 202, 74, 394, 93],
    [21, 207, 78, 360, 90],
    [0, 207, 80, 327, 89],
  ]
  for (const s of [1, -1]) {
    const make = (r: number[][]) =>
      r.map(([x, y, z, u, v]) => push(s * x, y, z, s === 1 ? u : 654 - u, v))
    const base =
      s === 1 ? [454, 356, 389, 251, 284, 332, 297, 338, 10] : [234, 127, 162, 21, 54, 103, 67, 109, 10]
    const edge = make(
        front.map(([x, y, z, u, v]) => [x, y, z - 4 * (1 - T.MathUtils.smoothstep(x, 65, 76)), u, v]),
      ),
      mid = make(crown.map(([x, y, z, u, v], i) => [x, (y + outer[i][1]) * 0.5, z, u, v])),
      top = make(outer)
    // Move the outer rings behind the forehead while preserving the photographed hairline.
    for (const ring of [edge, mid, top])
      ring.forEach((id, i) => {
        if (i === 0) vertices[id * 3 + 1] = 0.103
      })
    bridge(base, edge)
    bridge(edge, mid)
    bridge(mid, top)
    // Underside of jaw, nape and back of the head.
    const jaw =
      s === 1
        ? [454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152]
        : [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152]
    const nape = [
      [73, 104, -5],
      [72, 85, -16],
      [67, 66, -25],
      [61, 50, -30],
      [56, 36, -29],
      [51, 27, -18],
      [43, 22, -5],
      [33, 18, 9],
      [23, 15, 18],
      [13, 13, 24],
      [0, 12, 27],
    ]
    const under = nape.map(([x, y, z], i) => push(s * x, y, z, 328 + s * (126 - i * 2), 395 + i * 8))
    bridge(jaw, under)
    const center = push(0, 52, -8, 429, 433)
    for (let i = 0; i < under.length - 1; i++) triangles.push(center, under[i], under[i + 1])
    // A continuous shell wraps the crown and the nape. Grooves follow a swept-back part.
    const hairStart = vertices.length / 3
    let prev: number[] = []
    for (let i = 0; i <= 112; i++) {
      const t = i / 112,
        a = t * Math.PI * 0.5
      const [cs, sn] = [Math.cos(a), Math.sin(a)]
      const ring: number[] = []
      for (let j = -8; j <= 40; j++) {
        const f = j / 5,
          k = Math.max(0, Math.min(7, Math.floor(f))),
          b = Math.max(0, f - k)
        const interp = (n: number) => outer[k][n] * (1 - b) + outer[k + 1][n] * b
        const d = Math.max(0, -f) / 1.6,
          wave = 0.42 * Math.sin(j * 3 + t * 2) + 0.53 * Math.cos(j * 1.08 + t * 2.5)
        const x = (interp(0) + wave) * cs * (1 - 0.16 * d * d)
        const y = 104 + (interp(1) - 104) * cs + (f > 1 ? wave : 0) - d * (42 + 15 * sn)
        const z = -96 * sn - (4 - k * 0.5) * cs + sn * d * d * 18
        ring.push(
          push(s * x, y, z, 329 + s * cs * (f + 1.6) * 4 + Math.sin(a * 3) * 5, 43 + t * 30 - d * 8),
        )
      }
      if (i > 0) bridge(prev, ring)
      else
        bridge(
          top,
          top.map((_, j) => ring[8 + j * 5]),
        )
      prev = ring
    }
    const back = new T.Mesh(
      new T.SphereGeometry(1, 32, 24),
      new T.MeshStandardMaterial({ color: 0x160f0d, roughness: 0.6 }),
    )
    back.scale.set(0.076, 0.092, 0.079)
    back.position.set(0, 0.136, -0.013)
    if (s === 1) group.add(back)
    hairRanges.push([hairStart, vertices.length / 3])
    const ear = push(s * 78, 86, 1, 328 + s * 175, 343)
    let last: number[] = Array(26).fill(ear)
    for (const [r, dz] of [
      [0.4, 1.4],
      [0.68, 1.2],
      [0.82, 2.7],
      [1, 1],
      [0.85, -6],
      [0, -11],
    ]) {
      const ring: number[] = []
      for (let i = 0; i <= 25; i++) {
        const a = (i / 25) * 2 * Math.PI,
          y = Math.sin(a) * r,
          x = Math.cos(a) * r * (1 + 0.14 * y)
        ring.push(
          push(
            s * (77 + 11 * x + 4 * y),
            86 + 31 * y,
            dz - x * 6,
            327 + s * (171 + 26 * x + 6 * y),
            343 - 62 * y,
          ),
        )
      }
      bridge(last, ring)
      last = ring
    }
    earRanges.push([ear, vertices.length / 3, s])
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geom.setIndex(triangles)
  // The two halves have opposite winding. Orient outward across the central head volume.
  const idx = geom.index!,
    pos = geom.getAttribute('position')
  const a = new T.Vector3(),
    b = a.clone(),
    c = a.clone(),
    n = a.clone(),
    center = new T.Vector3(0, 0.112, 0)
  for (let i = faceEnd; i < idx.count; i += 3) {
    a.fromBufferAttribute(pos, idx.getX(i))
    b.fromBufferAttribute(pos, idx.getX(i + 1))
    c.fromBufferAttribute(pos, idx.getX(i + 2))
    n.crossVectors(b.sub(a), c.sub(a))
    if (n.dot(a.sub(center)) < 0) {
      const j = idx.getX(i + 1)
      idx.setX(i + 1, idx.getX(i + 2))
      idx.setX(i + 2, j)
    }
  }
  geom.computeVertexNormals()
  const normal = geom.getAttribute('normal')
  // Give both temples and the centre seam the same smooth shading as
  // the forehead, independent of the diagonal of each crown triangle.
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * 1000,
      y = pos.getY(i) * 1000,
      z = pos.getZ(i) * 1000
    if (y < 139 || y > 212 || z < 8) continue
    const w = T.MathUtils.smoothstep(y, 139, 165) * T.MathUtils.smoothstep(z, 8, 28)
    const radial = new T.Vector3(x * 1.04, (y - 151) * 0.325, z).normalize()
    n.fromBufferAttribute(normal, i).lerp(radial, w).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
  }
  const colors = new Float32Array(pos.count * 3).fill(1)
  for (const [start, end, s] of earRanges) {
    for (let i = start; i < end; i++) {
      const sign = pos.getZ(i) < -0.005 ? -1 : 1
      const d = new T.Vector3(s * 0.62, (pos.getY(i) - 0.086) * 9, sign * 0.83).normalize()
      normal.setXYZ(i, d.x, d.y, d.z)
      colors.set([0.77, 0.68, 0.66], i * 3)
    }
  }
  for (const [start, end] of hairRanges) {
    for (let i = start; i < end; i++) {
      const tone = 0.042 + 0.082 * T.MathUtils.smoothstep(pos.getZ(i), -0.064, 0)
      colors.set([tone, tone, tone], 3 * i)
    }
  }
  geom.setAttribute('color', new T.BufferAttribute(colors, 3))
  // Eyelid vertices close towards the lower rim during a blink.
  const lids = [
    [246, 7],
    [161, 163],
    [160, 144],
    [159, 145],
    [158, 153],
    [157, 154],
    [173, 155],
    [466, 249],
    [388, 390],
    [387, 373],
    [386, 374],
    [385, 380],
    [384, 381],
    [398, 382],
  ]
  let blinkAt = 3.9,
    previous = 0
  group.userData.blink = (t: number) => {
    if (t > blinkAt + 0.19) blinkAt = t + 3.1 + Math.random() * 3.7
    const amount = t > blinkAt ? Math.sin(((t - blinkAt) / 0.19) * Math.PI) ** 2 : 0
    if (amount === 0 && previous === 0) return
    previous = amount
    for (const [u, l] of lids) {
      const top = vertices[u * 3 + 1],
        bottom = vertices[l * 3 + 1]
      pos.setY(u, top + (bottom - top) * 0.86 * amount)
      pos.setY(l, bottom + (top - bottom) * 0.11 * amount)
    }
    pos.needsUpdate = true
  }
  group.userData.speak = createSpeechRig(group, geom, vertices, data.source.length)
  const mesh = new T.Mesh(geom, material)
  mesh.receiveShadow = true
  group.add(mesh)
  group.traverse((o) => {
    o.castShadow = true
  })
  group.add(createHair())
  const highlights = new T.MeshBasicMaterial({ color: 0xffeedb, transparent: true, opacity: 0.67 })
  const glints = [-1, 1].map((s) => {
    const light = new T.Mesh(new T.SphereGeometry(0.00065, 8, 6), highlights)
    light.position.set(s * 0.0297 - 0.0017, 0.1257, 0.0669)
    group.add(light)
    return light
  })
  const blink = group.userData.blink
  group.userData.blink = (t: number) => {
    blink(t)
    glints.forEach((o) => (o.visible = previous < 0.12))
  }
  return group
}
