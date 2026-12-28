import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { applyRelief, relief, triplanar } from './pbr'
import { fabric, grain, lampshade, lightField, nameplate, parquet, patternPlates } from './salonTextures'

type Geo = T.BufferGeometry
type Mat = T.Material
type Point = [number, number, number]
type Hue = string | T.Color
const PI = Math.PI
const WALNUT = '#694332'
const DARK = '#38231c'
const MID = '#825035'
const HONEY = '#9f6e47'
const BRASS = '#c19151'
const LIGHT = '#f6d79c'
const INK = '#170f0d'
const OLIVE = '#515048'
const SUEDE = '#332720'
const WHITE = '#ffffff'
const sides = [-1, 1]
const clamp = (a: number) => Math.min(1, Math.max(0, a))

export function createSalon(): T.Group {
  let seed = 457
  function rnd() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const grainMap = grain(rnd)
  const weave = fabric(rnd)
  const diffuse = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.79 })
  const wood = new T.MeshStandardMaterial({
    map: grainMap,
    vertexColors: true,
  })
  // French-polished timber. Open pores stay matte between the varnished ribs.
  applyRelief(wood, relief(grainMap, { depth: 1.1, smooth: 0.33, rough: 0.62 }), 0.7)
  const gold = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.23, metalness: 1 })
  const bronze = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.4,
    metalness: 1,
  })
  triplanar(gold, 'metal', { scale: 7, bump: 0.1, polish: 0.3, cavity: 0.12 })
  triplanar(bronze, 'metal', { scale: 5, bump: 0.18, polish: 0.5, cavity: 0.35 })
  triplanar(diffuse, 'plaster', { scale: 1.6, bump: 0.35, polish: 0.2, cavity: 0.14 })
  const cloth = new T.MeshStandardMaterial({
    map: weave,
    vertexColors: true,
    roughness: 0.92,
    side: T.DoubleSide,
  })
  triplanar(cloth, 'wool', { scale: 9, bump: 0.45, polish: 0.12, cavity: 0.22 })
  const luminous = new T.MeshBasicMaterial({ vertexColors: true })
  const linen = new T.MeshBasicMaterial({
    vertexColors: true,
    map: lampshade(),
    side: T.DoubleSide,
  })
  // Lamps are drawn within display range. The probe sees their real power.
  luminous.userData.radiance = 7
  linen.userData.radiance = 2.6
  const rays = new T.MeshBasicMaterial({
    vertexColors: true,
    map: lightField(),
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const floorMap = parquet(grainMap, rnd)
  const flooring = new T.MeshStandardMaterial({
    map: floorMap,
    vertexColors: true,
  })
  applyRelief(flooring, relief(floorMap, { depth: 0.9, smooth: 0.3, rough: 0.64, size: 2048 }), 0.75)
  const letters = new T.MeshStandardMaterial({
    vertexColors: true,
    map: nameplate(),
    transparent: true,
    depthWrite: false,
    emissiveMap: null,
    metalness: 1,
    roughness: 0.33,
    emissive: '#7a4d1e',
  })
  const drawings = new T.MeshStandardMaterial({
    vertexColors: true,
    map: patternPlates(),
    roughness: 0.65,
  })
  const group = new T.Group()
  group.name = 'Sartoria · marcenaria e arquitetura'
  const batches = new Map<Mat, Geo[]>()
  const basis = new T.Matrix4()
  const spotlightTint = new T.Color('#ffddab')
  function wall(x: number, z: number, angle: number) {
    basis.makeRotationY(angle).setPosition(x, 0, z)
  }

  function add(
    g: Geo,
    m: Mat,
    col: Hue,
    x = 0,
    y = 0,
    z = 0,
    shade?: (x: number, y: number, z: number) => number,
  ) {
    const base = new T.Color(col)
    const p = g.getAttribute('position')
    const colors = new Float32Array(p.count * 3)
    for (let j = 0; j < p.count; j++) {
      const f = shade ? shade(p.getX(j), p.getY(j), p.getZ(j)) : 1
      colors[3 * j] = base.r * f
      colors[3 * j + 1] = base.g * f
      colors[3 * j + 2] = base.b * f
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    g.translate(x, y, z)
    g.applyMatrix4(basis)
    if (!batches.has(m)) batches.set(m, [])
    batches.get(m)!.push(g)
  }

  function board(
    m: Mat,
    col: Hue,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
  ) {
    const g = new T.BoxGeometry(w, h, d)
    if (m === wood || m === cloth) {
      const v = g.attributes.uv
      const p = g.attributes.position
      const horizontal = w >= h
      const s = rnd(),
        t = rnd()
      const k = m === wood ? 0.84 : 3
      for (let i = 0; i < v.count; i++) {
        const a = p.getX(i),
          b = p.getY(i),
          c = p.getZ(i)
        const u = horizontal ? a : b
        const r = horizontal ? b : a
        v.setXY(i, s + k * (u + c * 0.45), t + k * (2 * r + c))
      }
    }
    if (angle) g.rotateZ(angle)
    add(g, m, col, x, y, z)
  }

  function cyl(
    m: Mat,
    col: Hue,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    axis: 'x' | 'y' | 'z' = 'y',
    rt = r,
    n = 16,
  ) {
    const g = new T.CylinderGeometry(rt, r, h, r < 0.022 ? Math.min(n, 8) : n)
    if (axis === 'x') g.rotateZ(-PI / 2)
    if (axis === 'z') g.rotateX(PI / 2)
    add(g, m, col, x, y, z)
  }

  function sphere(m: Mat, col: Hue, x: number, y: number, z: number, r: number, h = r, d = r) {
    add(new T.SphereGeometry(1, 10, 7).scale(r, h, d), m, col, x, y, z)
  }

  function tube(m: Mat, col: Hue, points: Point[], r: number, count = 10) {
    const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    add(new T.TubeGeometry(line, count, r, r < 0.01 ? 4 : 6, false), m, col)
  }

  function glow(x: number, y: number, z: number, w: number, h: number, k: number) {
    add(new T.PlaneGeometry(w, h), rays, spotlightTint.clone().multiplyScalar(k), x, y, z)
  }

  // The front face of the host panel is at z. Each profile protrudes toward +Z.
  function frame(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    width: number,
    depth: number,
    m: Mat,
    color: Hue,
  ) {
    for (const side of sides) {
      board(m, color, x + (side * (w - width)) / 2, y, z + depth / 2, width, h, depth)
      board(m, color, x, y + (side * (h - width)) / 2, z + depth / 2, w - 2 * width, width, depth)
    }
  }

  function raised(x: number, y: number, z: number, w: number, h: number, trim = 1) {
    frame(x, y, z, w, h, 0.033 * trim, 0.011 * trim, wood, DARK)
    frame(
      x,
      y,
      z + 0.009 * trim,
      w - 0.019 * trim,
      h - 0.019 * trim,
      0.017 * trim,
      0.016 * trim,
      wood,
      MID,
    )
    frame(
      x,
      y,
      z + 0.012 * trim,
      w - 0.051 * trim,
      h - 0.051 * trim,
      0.007 * trim,
      0.008 * trim,
      wood,
      HONEY,
    )
    frame(x, y, z, w - 0.061 * trim, h - 0.061 * trim, 0.014 * trim, 0.01 * trim, wood, DARK)
    board(wood, WALNUT, x, y, z + 0.004, w - 0.085 * trim, h - 0.085 * trim, 0.013)
  }

  function bead(x: number, y: number, z: number, w: number, r = 0.006, col: Hue = BRASS) {
    cyl(gold, col, x, y, z, r, w, 'x')
  }

  // Only the horizontal plane receives the shadow of the surrounding walls.
  function layFloor() {
    const pg = new T.PlaneGeometry(10, 8, 24, 26).rotateX(-PI / 2)
    const u = pg.attributes.uv

    const px = [
      -5, -4.955, -4.91, -4.82, -4.71, -4.51, -4.26, -3.8, -3.1, -2.1, -1.64, -1.38, 0, 1.38, 1.64, 2.1,
      3.1, 3.8, 4.26, 4.51, 4.71, 4.82, 4.91, 4.955, 5,
    ]
    const pz = [
      -4, -3.82, -3.69, -3.56, -3.38, -3.3, -3.22, -3.1, -2.98, -2.77, -2.5, -2.1, -1.6, -1, 0, 1, 1.6,
      2.1, 2.5, 2.8, 3.2, 3.5, 3.71, 3.82, 3.91, 3.955, 4,
    ]
    for (let i = 0; i < u.count; i++) {
      const x = px[i % px.length],
        z = pz[Math.floor(i / px.length)]
      pg.attributes.position.setXYZ(i, x, 0, z)
      u.setXY(i, (5 + x) / 3.5, (4 - z) / 3.5)
    }
    add(pg, flooring, '#997450', 0, 0, 0, (x, _y, z) => {
      const d = Math.min(5 - Math.abs(x), 4 - z, z + (Math.abs(x) < 1.48 ? 3.88 : 3.38))
      return (0.2 + 0.8 * clamp(d / 0.42) ** 0.52) * (0.66 + 0.34 * clamp(d / 1.45))
    })
    for (const s of sides) {
      for (const [offset, size, color] of [
        [0.28, 0.02, DARK],
        [0.32, 0.011, HONEY],
        [0.36, 0.012, WALNUT],
      ] as const) {
        board(wood, color, s * (5 - offset), 0.0017, 0, size, 0.001, 8 - offset * 2 + size)
        board(wood, color, 0, 0.0017, s * (4 - offset), 10 - offset * 2 - size, 0.001, size)
      }
    }
  }

  function crown(w: number) {
    for (const [y, h, d, color] of [
      [3.598, 0.104, 0.255, DARK],
      [3.536, 0.028, 0.216, MID],
      [3.515, 0.024, 0.19, WALNUT],
      [3.495, 0.019, 0.176, HONEY],
      [3.424, 0.134, 0.15, WALNUT],
      [3.35, 0.025, 0.168, MID],
      [3.316, 0.05, 0.116, DARK],
      [3.283, 0.022, 0.094, WALNUT],
    ] as const) {
      board(wood, color, 0, y, d / 2, w, h, d)
    }
    bead(0, 3.476, 0.153, w)
    bead(0, 3.303, 0.119, w, 0.004)
    for (let i = -w / 2 + 0.12; i < w / 2 - 0.08; i += 0.118)
      board(wood, MID, i, 3.442, 0.165, 0.055, 0.05, 0.045)
  }

  function wainscot(x: number, w: number, n: number, h = 0.9) {
    board(wood, WALNUT, x, h / 2, 0.03, w, h, 0.06)
    const pw = w / n
    for (let i = 0; i < n; i++)
      raised(x - w / 2 + (i + 0.5) * pw, h / 2 + 0.036, 0.062, pw - 0.112, h - 0.28)
    for (const [y, hh, d, col] of [
      [0.07, 0.14, 0.11, DARK],
      [0.149, 0.018, 0.102, MID],
      [0.175, 0.025, 0.084, WALNUT],
      [h - 0.055, 0.052, 0.075, MID],
      [h - 0.018, 0.017, 0.1, DARK],
      [h + 0.016, 0.053, 0.13, WALNUT],
      [h + 0.05, 0.017, 0.1, HONEY],
    ] as const) {
      board(wood, col, x, y, d / 2, w, hh, d)
    }
    bead(x, h - 0.031, 0.096, w, 0.0048)
  }

  function wallPanel(x: number, w: number) {
    frame(x, 2.113, 0.008, w, 2.13, 0.029, 0.018, wood, DARK)
    frame(x, 2.113, 0.023, w - 0.01, 2.12, 0.013, 0.009, bronze, '#85603c')
    frame(x, 2.113, 0.002, w - 0.07, 2.06, 0.011, 0.009, wood, WALNUT)
  }

  function sconce(x: number, y: number) {
    glow(x, y + 0.33, 0.045, 1.6, 1.3, 0.52)
    glow(x, y - 0.23, 0.045, 0.87, 1.2, 0.24)
    cyl(bronze, '#86603e', x, y - 0.08, 0.073, 0.097, 0.067, 'z', 0.081, 34)
    cyl(gold, BRASS, x, y - 0.08, 0.111, 0.073, 0.024, 'z', 0.064, 30)
    tube(
      gold,
      BRASS,
      [
        [x, y - 0.08, 0.102],
        [x, y - 0.15, 0.23],
        [x, y - 0.144, 0.29],
        [x, y - 0.073, 0.33],
        [x, y + 0.02, 0.33],
      ],
      0.013,
    )
    cyl(gold, BRASS, x, y - 0.032, 0.33, 0.041, 0.041, 'y', 0.056)
    sphere(gold, LIGHT, x, y - 0.071, 0.33, 0.032, 0.044)
    cyl(linen, WHITE, x, y + 0.144, 0.33, 0.177, 0.29, 'y', 0.116, 36)
    for (const yy of [0, 0.29])
      cyl(bronze, BRASS, x, y + yy, 0.33, yy ? 0.12 : 0.18, 0.008, 'y', yy ? 0.12 : 0.18, 36)
    cyl(luminous, '#ffebb4', x, y - 0.0045, 0.33, 0.165, 0.002, 'y', 0.165, 32)
    glow(x, y + 0.129, 0.516, 0.74, 0.71, 0.18)
  }

  function makeDoor() {
    board(wood, DARK, 0, 1.28, 0.062, 1.94, 2.56, 0.124)
    frame(0, 1.29, 0.12, 1.9, 2.6, 0.068, 0.043, wood, MID)
    frame(0, 1.27, 0.15, 1.8, 2.54, 0.019, 0.026, wood, WALNUT)
    frame(0, 1.27, 0.153, 1.755, 2.54, 0.007, 0.009, bronze, BRASS)
    for (const s of sides) {
      const x = 0.425 * s
      board(wood, MID, x, 1.233, 0.122, 0.836, 2.466, 0.029)
      raised(x, 1.61, 0.142, 0.63, 1.41, 1.36)
      raised(x, 0.462, 0.142, 0.63, 0.59, 1.36)
      frame(x, 1.61, 0.159, 0.492, 1.272, 0.008, 0.008, gold, BRASS)
      frame(x, 0.462, 0.159, 0.492, 0.452, 0.008, 0.008, gold, BRASS)
      board(bronze, '#875730', s * 0.085, 1.0, 0.174, 0.073, 0.253, 0.025)
      cyl(gold, BRASS, s * 0.085, 1.03, 0.211, 0.034, 0.058, 'z', 0.017)
      sphere(gold, LIGHT, s * 0.085, 1.03, 0.244, 0.041)
      cyl(diffuse, INK, s * 0.085, 0.936, 0.189, 0.009, 0.01, 'z')
    }
    board(wood, WALNUT, 0, 2.6, 0.106, 2.05, 0.1, 0.22)
    board(wood, HONEY, 0, 2.657, 0.106, 2.1, 0.023, 0.245)
    board(wood, DARK, 0, 2.69, 0.108, 2.13, 0.04, 0.262)
    bead(0, 2.588, 0.215, 2.04)
    for (const s of sides) bead(s * 0.72, 0.035, 0.198, 0.34)
    const disk = new T.CylinderGeometry(0.19, 0.19, 0.045, 48).rotateX(PI / 2)
    add(disk, bronze, BRASS, 0, 2.982, 0.029)
    cyl(diffuse, SUEDE, 0, 2.982, 0.058, 0.179, 0.02, 'z', 0.179, 60)
    for (let i = 0; i < 60; i++) {
      const angle = (i * PI) / 30
      const k = i % 5 === 0
      board(
        gold,
        LIGHT,
        0.15 * Math.sin(angle),
        2.982 + 0.15 * Math.cos(angle),
        0.071,
        k ? 0.006 : 0.002,
        k ? 0.024 : 0.01,
        0.003,
        -angle,
      )
    }
    board(gold, LIGHT, -0.047, 3.012, 0.076, 0.118, 0.011, 0.008, -0.57)
    board(gold, LIGHT, 0.058, 3.016, 0.079, 0.153, 0.008, 0.004, 0.53)
    cyl(gold, BRASS, 0, 2.982, 0.087, 0.014, 0.02, 'z')
  }

  function plaster(width: number, color: string) {
    const g = new T.PlaneGeometry(width, 3.65, 40, 24)
    add(g, diffuse, color, 0, 1.825, 0, (x, y) => {
      const corner = clamp((width / 2 - Math.abs(x)) * 1.35)
      const ceiling = clamp((1.59 - y) * 1.54)
      const wall = clamp((y + 0.892) * 3.26)
      const uneven = 1 + 0.021 * Math.sin(x * 5 + Math.cos(8.3 * y)) + 0.027 * Math.cos(y * 5 - x * 0.29)
      return (0.43 + 0.57 * corner) * (0.38 + 0.62 * ceiling) * (0.54 + 0.46 * wall) * uneven
    })
  }

  function makeWalls() {
    wall(5, 0, -PI / 2)
    plaster(8, OLIVE)
    wainscot(0, 8, 7)
    wallPanel(1, 3.946)
    wallPanel(-2.748, 1.84)
    wallPanel(-1.395, 0.566)
    wallPanel(3.436, 0.592)
    sconce(-1.395, 1.88)
    sconce(3.436, 1.88)
    crown(8)

    wall(0, 4, PI)
    plaster(10, '#544e42')
    for (const s of sides) {
      wainscot(2.97 * s, 4.06, 4)
      wallPanel(2.173 * s, 1.94)
      wallPanel(3.586 * s, 0.59)
      wallPanel(4.422 * s, 0.783)
      sconce(3.586 * s, 1.88)
      for (let k = 0; k < 3; k++) {
        const z = 0.06
        const w = k === 1 ? 0.456 : 0.393
        const x = 2.173 * s + (k - 1) * 0.549
        const y = k === 1 ? 2.18 : 1.99
        const h = k === 1 ? 0.86 : 0.624
        board(wood, DARK, x, y, z, w, h, 0.047)
        frame(x, y, z + 0.024, w, h, 0.018, 0.014, bronze, BRASS)
        board(diffuse, '#b5a482', x, y, z + 0.023, w - 0.038, h - 0.038, 0.008)
        const sheet = new T.PlaneGeometry(w - 0.095, h - 0.105)
        const uv = sheet.attributes.uv
        for (let j = 0; j < uv.count; j++) uv.setX(j, (k + uv.getX(j)) / 3)
        add(sheet, drawings, WHITE, x, y, z + 0.031)
        frame(x, y, z + 0.028, w - 0.086, h - 0.096, 0.005, 0.006, bronze, '#71543a')
      }
    }
    makeDoor()
    crown(10)
  }

  function drape(s: number) {
    const g = new T.PlaneGeometry(1, 1, 46, 21)
    const p = g.attributes.position
    const uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const t = uv.getX(i),
        v = uv.getY(i)
      const wave =
        Math.sin(t * 12 * PI + 0.5 * Math.sin(5 * v + t * 2)) + 0.18 * Math.cos(t * 24 * PI - v)
      const tuck = Math.exp(-((v - 0.41) ** 2) * 66)
      const width = 0.763 + 0.18 * v - 0.56 * tuck
      const x = s * (3.57 - t * width + 0.15 * tuck)
      const z =
        0.283 +
        0.107 * clamp((0.27 - v) * 7) +
        0.085 * wave * (1 - 0.65 * tuck) +
        0.067 * v +
        0.082 * Math.cos(t * 4 + v * 3)
      p.setXYZ(i, x, 0.044 + v * 3.119 + 0.024 * (1 - v) * wave, z)
      uv.setXY(i, 4 * t, 11 * v)
    }
    g.computeVertexNormals()
    add(g, cloth, '#723025', 0, 0, 0, (_x, y, z) => 0.34 + 0.68 * clamp((z - 0.2) / 0.24) * clamp(y * 2))
    const sash: Point[] = [
      [s * 3.25, 1.4, 0.3],
      [s * 3.29, 1.39, 0.407],
      [s * 3.48, 1.366, 0.452],
      [s * 3.7, 1.41, 0.358],
      [s * 3.74, 1.45, 0.24],
    ]
    tube(gold, BRASS, sash, 0.019)
    tube(
      bronze,
      LIGHT,
      sash.map(([x, y, z]) => [x, y - 0.028, z]),
      0.012,
    )
    tube(
      gold,
      BRASS,
      [
        [s * 3.32, 1.378, 0.44],
        [s * 3.34, 1.265, 0.44],
        [s * 3.3, 1.225, 0.467],
      ],
      0.008,
    )
    sphere(bronze, BRASS, s * 3.3, 1.205, 0.467, 0.029, 0.037)
    cyl(bronze, BRASS, s * 3.3, 1.1, 0.467, 0.049, 0.158, 'y', 0.017)
    for (let i = 0; i < 9; i++) {
      add(
        new T.TorusGeometry(0.043, 0.006, 4, 10).rotateY(PI / 2),
        gold,
        BRASS,
        s * (3.54 - i * 0.113),
        3.191,
        0.337,
      )
    }
  }

  function makeWindows() {
    wall(-5, 0, PI / 2)
    for (const s of sides) {
      board(wood, DARK, s * 3.635, 1.825, 0, 0.73, 3.65, 0.178)
      board(wood, MID, s * 3.25, 1.825, 0.074, 0.102, 3.65, 0.18)
      board(wood, DARK, s * 3.17, 1.825, 0.066, 0.067, 3.65, 0.146)
    }
    board(wood, DARK, 0, 3.386, 0, 6.56, 0.532, 0.161)
    board(wood, DARK, 0, 0.215, 0, 6.56, 0.43, 0.161)
    wainscot(0, 7.65, 7, 0.379)
    for (const [y, h, d, col] of [
      [0.412, 0.047, 0.38, MID],
      [0.45, 0.056, 0.35, DARK],
      [0.49, 0.023, 0.23, MID],
      [2.523, 0.082, 0.243, DARK],
      [2.577, 0.026, 0.247, WALNUT],
      [2.473, 0.026, 0.247, WALNUT],
      [3.088, 0.103, 0.312, DARK],
      [3.156, 0.055, 0.338, MID],
    ] as const) {
      board(wood, col, 0, y, 0.02, 6.633, h, d)
    }
    bead(0, 0.457, 0.191, 6.51)
    bead(0, 2.529, 0.142, 6.51, 0.0036)
    for (const x of [-2.106, 0, 2.106]) {
      board(wood, DARK, x, 1.762, 0.04, 0.1, 2.64, 0.158)
      board(wood, MID, x, 1.746, 0.117, 0.066, 2.593, 0.041)
      board(wood, DARK, x, 1.746, 0.145, 0.041, 2.588, 0.021)
      board(bronze, BRASS, x, 1.746, 0.157, 0.005, 2.588, 0.007)
      for (const yy of [0.531, 2.47, 2.6, 3.034]) board(wood, MID, x, yy, 0.075, 0.14, 0.068, 0.197)
    }
    for (let i = -3; i <= 3; i++) board(wood, DARK, i * 0.84, 2.812, 0.036, 0.027, 0.462, 0.091)
    bead(0, 3.203, 0.338, 7.54, 0.021)
    for (const s of sides) {
      sphere(gold, BRASS, s * 3.798, 3.203, 0.338, 0.052)
      drape(s)
    }
    crown(8)
  }

  function medallion(x: number, z: number, y: number, r: number) {
    for (const [scale, thick, col] of [
      [1, 0.048, DARK],
      [0.956, 0.055, WALNUT],
      [0.83, 0.071, MID],
      [0.78, 0.082, DARK],
      [0.76, 0.087, WALNUT],
      [0.64, 0.071, DARK],
      [0.43, 0.096, MID],
      [0.37, 0.131, DARK],
      [0.314, 0.152, BRASS],
    ] as const) {
      cyl(col === BRASS ? bronze : wood, col, x, y - thick / 2, z, r * scale, thick, 'y', r * scale, 52)
    }
    for (let i = 0; i < 32; i++) {
      const a = (i * PI) / 16
      const g = new T.SphereGeometry(1, 8, 5).scale(0.026, 0.014, 0.119).rotateY(a)
      add(g, bronze, '#956136', x + r * 0.571 * Math.sin(a), y - 0.089, z + r * 0.571 * Math.cos(a))
    }
  }

  function chandelier() {
    medallion(0, 0, 3.65, 0.715)
    cyl(bronze, BRASS, 0, 3.302, 0, 0.022, 0.474)
    for (const y of [3.36, 3.247, 3.08]) sphere(gold, BRASS, 0, y, 0, 0.042, 0.062)
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3
      const v = Math.cos(a),
        u = Math.sin(a)
      tube(
        gold,
        BRASS,
        [
          [0, 3.357, 0],
          [0.14 * u, 3.205, 0.14 * v],
          [0.501 * u, 3.119, 0.501 * v],
        ],
        0.007,
      )
      tube(
        bronze,
        BRASS,
        [
          [0, 3.081, 0],
          [0.15 * u, 3.018, 0.15 * v],
          [0.41 * u, 2.912, 0.41 * v],
        ],
        0.013,
      )
    }
    for (const [r, y, h, n] of [
      [0.506, 3.126, 0.281, 64],
      [0.383, 2.89, 0.137, 45],
      [0.234, 2.771, 0.094, 32],
    ]) {
      cyl(bronze, '#a17348', 0, y, 0, r, 0.039, 'y', r, 68)
      cyl(linen, '#ffe6bb', 0, y - h / 2, 0, r - 0.041, h - 0.032, 'y', r - 0.041, 64)
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * PI) / n
        const x = (r - 0.018) * Math.cos(a),
          z = (r - 0.018) * Math.sin(a)
        const k = 0.74 + 0.43 * rnd()
        const col = new T.Color('#ffeace').multiplyScalar(k)
        const w = ((2 * PI * r) / n) * 0.367
        cyl(luminous, col, x, y - h * 0.494, z, w, h, 'y', w * 0.87, 5)
        if (i % 3 === 0) cyl(gold, BRASS, x, y - h - 0.007, z, 0.014, 0.038, 'y', 0.004, 7)
      }
      cyl(bronze, BRASS, 0, y - h, 0, r, 0.023, 'y', r, 64)
      cyl(luminous, '#ffe3a1', 0, y - h - 0.013, 0, r - 0.024, 0.006, 'y', r - 0.024, 64)
    }
    sphere(gold, BRASS, 0, 2.628, 0, 0.038, 0.069)
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3
      const halo = new T.PlaneGeometry(1.72, 1.4).translate(0, 0, 0.56).rotateY(a)
      add(halo, rays, new T.Color('#ffba71').multiplyScalar(0.086), 0, 2.929, 0)
    }
  }

  function makeCeiling() {
    wall(0, 0, 0)
    add(
      new T.PlaneGeometry(10, 8, 24, 20).rotateX(PI / 2),
      diffuse,
      '#98795d',
      0,
      3.65,
      0,
      (x, _y, z) => 0.44 + 0.56 * clamp(Math.min(5 - Math.abs(x), 4 - Math.abs(z))),
    )
    for (const s of sides) {
      for (const [o, a, b, c] of [
        [0.376, 0.057, 0.04, WALNUT],
        [0.443, 0.026, 0.018, MID],
        [0.529, 0.019, 0.017, BRASS],
        [1.207, 0.024, 0.019, MID],
        [1.268, 0.013, 0.012, BRASS],
      ] as const) {
        board(c === BRASS ? gold : wood, c, s * (5 - o), 3.649 - b / 2, 0, a, b, 8 - 2 * o + a)
        board(c === BRASS ? gold : wood, c, 0, 3.649 - b / 2, s * (4 - o), 10 - 2 * o - a, b, a)
      }
    }
    for (const x of [-4.194, -2.412, 0, 2.412, 4.194])
      for (const z of [-3.13, 3.18]) {
        cyl(wood, DARK, x, 3.622, z, 0.098, 0.049, 'y', 0.125, 24)
        cyl(gold, BRASS, x, 3.594, z, 0.102, 0.017, 'y', 0.105, 24)
        cyl(luminous, '#ffe5af', x, 3.583, z, 0.081, 0.009, 'y', 0.081, 24)
      }
    chandelier()
  }

  // Cross sections run from the shoulders toward the hem, so each folded
  // sleeve keeps a small crease as its width varies.
  type Ring = [number, number, number, number, number]
  function tailoredShape(
    x: number,
    y: number,
    z: number,
    color: Hue,
    sections: Ring[],
    crease: number,
    n = 11,
  ) {
    const g = new T.PlaneGeometry(1, 1, n, sections.length - 1)
    const p = g.attributes.position,
      uv = g.attributes.uv
    const angle = rnd() * PI * 2
    sections.forEach(([h, rx, rz, dx, dz], j) => {
      for (let i = 0; i <= n; i++) {
        const a = (i * 2 * PI) / n
        const k = 1 + crease * (Math.sin(5 * a + angle + j * 0.12) + Math.cos(3 * a + j * 0.25))
        const index = j * (n + 1) + i
        p.setXYZ(index, dx + rx * Math.sin(a) * k, h, dz + rz * Math.cos(a) * k)
        uv.setXY(index, (i * 3) / n, h * 5)
      }
    })
    g.computeVertexNormals()
    add(
      g,
      cloth,
      color,
      x,
      y,
      z,
      (_x, h, d) => (0.5 + clamp(h + 0.93) * 0.88) * (0.5 + 0.61 * clamp((d + 0.13) * 3.3)),
    )
  }

  function displayJacket(x: number, c: string, s: number) {
    const y = 2.01,
      z = 0.325 + (rnd() - 0.5) * 0.027
    const l = 0.866 + rnd() * 0.121
    const dx = (rnd() - 0.5) * 0.047
    const a = new T.Color(c)
    tube(
      gold,
      BRASS,
      [
        [x, y + 0.028, z],
        [x, y + 0.086, z],
        [x, y + 0.121, z - 0.041],
        [x, y + 0.171, z - 0.018],
        [x, y + 0.16, z + 0.033],
        [x, y + 0.128, z + 0.038],
      ],
      0.006,
      13,
    )
    tube(
      wood,
      HONEY,
      [
        [x, y - 0.06, z - 0.19],
        [x, y + 0.004, z - 0.057],
        [x, y + 0.033, z],
        [x, y + 0.004, z + 0.057],
        [x, y - 0.06, z + 0.19],
      ],
      0.014,
      8,
    )
    tailoredShape(
      x,
      y,
      z,
      c,
      [
        [0.023, 0.012, 0.012, 0, 0],
        [0.014, 0.043, 0.1, 0, 0],
        [-0.036, 0.053, 0.197, 0, 0],
        [-0.083, 0.061, 0.218, 0, 0],
        [-0.24, 0.047, 0.201, 0, 0],
        [-0.43, 0.046, 0.18, dx * 0.3, 0.004],
        [-0.67, 0.041, 0.183, dx * 0.7, -0.002],
        [-l, 0.034, 0.186, dx, 0.01],
      ],
      0.043,
    )
    tailoredShape(
      x,
      y,
      z,
      a.clone().multiplyScalar(0.78),
      [
        [0.031, 0.035, 0.075, 0, 0],
        [0.021, 0.059, 0.101, 0, 0],
        [-0.02, 0.065, 0.122, 0, 0],
        [-0.063, 0.059, 0.135, 0, 0],
      ],
      0.01,
      10,
    )
    const length = l * 0.754
    const sleeveX = dx - 0.014 * s
    tailoredShape(
      x,
      y,
      z,
      a.clone().multiplyScalar(1.15),
      [
        [-0.038, 0.021, 0.041, 0, 0.152],
        [-0.056, 0.047, 0.063, 0, 0.173],
        [-0.109, 0.054, 0.075, 0, 0.184],
        [-0.29, 0.043, 0.067, 0, 0.192],
        [-0.343, 0.041, 0.069, dx, 0.193],
        [-0.363, 0.045, 0.065, dx, 0.189],
        [-0.383, 0.041, 0.066, dx, 0.191],
        [-length + 0.026, 0.032, 0.059, sleeveX, 0.184],
        [-length, 0.033, 0.057, sleeveX, 0.184],
      ],
      0.02,
      9,
    )
    for (let j = 0; j < 3; j++)
      cyl(
        bronze,
        '#746450',
        x + sleeveX + 0.007 * s,
        y - length + 0.023 + j * 0.018,
        z + 0.245,
        0.0064,
        0.005,
        'z',
        0.006,
        7,
      )
    tube(
      wood,
      a.clone().multiplyScalar(0.85),
      [
        [x, y - 0.045, z + 0.194],
        [x + 0.02 * s, y - 0.069, z + 0.239],
        [x + 0.016 * s, y - 0.13, z + 0.252],
        [x + dx, y - 0.327, z + 0.256],
      ],
      0.0026,
      8,
    )
  }

  function foldBolt(x: number, y: number, z: number, col: string, w: number, h: number, d: number) {
    const g = new T.PlaneGeometry(1, 1, 12, 4)
    const p = g.attributes.position,
      uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const a = ((i % 13) * 2 * PI) / 12,
        row = Math.floor(i / 13)
      const t = Math.sin(a),
        r = Math.cos(a)
      const u = row / 4
      const k = Math.sin(u * PI) * 0.009
      const rr = Math.sign(r) * Math.pow(Math.abs(r), 0.56)
      const tt = Math.sign(t) * Math.pow(Math.abs(t), 0.6)
      p.setXYZ(i, (u - 0.5) * w, rr * h * 0.479 + k * 0.48, tt * (d * 0.48 + k))
      uv.setXY(i, u * w * 4, a * 0.3)
    }
    g.computeVertexNormals()
    add(
      g,
      cloth,
      col,
      x,
      y + h / 2,
      z,
      (_u, v, t) => 0.51 + 0.38 * clamp(v / h + 0.5) + 0.23 * clamp(t / d + 0.5),
    )
    board(cloth, col, x, y + h * 0.5, z, w, 0.81 * h, 0.901 * d)
    if (rnd() > 0.66)
      board(diffuse, '#ceb78f', x + w * 0.291, y + h * 0.46, z + d * 0.486, 0.066, 0.021, 0.005)
  }

  function bolts(x: number, y: number, width: number, n: number, count: number) {
    const colors = [
      '#302a2a',
      '#8b7056',
      '#855f43',
      '#a6835a',
      '#654637',
      '#333e4a',
      '#847e69',
      '#6a716e',
      '#b3ad9f',
      '#e1d7bd',
      '#ceba97',
      '#6b7361',
      '#5f2b32',
      '#45424b',
      '#3b3a36',
      '#768493',
    ]
    const step = width / n
    for (let j = 0; j < n; j++) {
      let h = y
      const num = count - Math.round(rnd() * 2)
      const base = Math.floor(rnd() * colors.length)
      for (let k = 0; k < num; k++) {
        const height = 0.053 + rnd() * 0.027
        const col = colors[(base + Math.floor(k * 0.7 + rnd())) % colors.length]
        foldBolt(
          x - width / 2 + (j + 0.5) * step + rnd() * 0.03,
          h,
          0.344 + rnd() * 0.03,
          col,
          step * (0.76 + 0.12 * rnd()),
          height,
          0.38 + rnd() * 0.04,
        )
        h += height
      }
    }
  }

  function ties(x: number, y: number, width: number) {
    const colors = [
      '#902439',
      '#812732',
      '#ba723f',
      '#bc883b',
      '#c49969',
      '#225548',
      '#203c65',
      '#244669',
      '#171e25',
      '#18171c',
      '#992939',
    ]
    bead(x, y, 0.43, width, 0.017)
    for (const s of sides) cyl(bronze, BRASS, x + (width / 2 - 0.044) * s, y, 0.279, 0.015, 0.3, 'z')
    colors.forEach((col, i) => {
      const dx = x + (i - 5) * 0.103
      const len = 0.727 + rnd() * 0.091
      cyl(cloth, col, dx, y, 0.43, 0.024, 0.05, 'x', 0.024, 12)
      const g = new T.PlaneGeometry(1, 1, 4, 8)
      const p = g.attributes.position
      const uv = g.attributes.uv
      const drift = rnd() * 0.01
      for (let n = 0; n < p.count; n++) {
        const u = uv.getX(n) - 0.5,
          v = 1 - uv.getY(n)
        p.setXYZ(
          n,
          u * (0.05 + 0.042 * v) + drift * v,
          -v * len + (v === 1 ? Math.abs(u) * 0.099 : 0),
          0.005 * Math.cos(u * PI) + 0.015 * Math.sin(v * 2),
        )
        uv.setXY(n, u * 0.6, v * 5)
      }
      g.computeVertexNormals()
      add(g, cloth, col, dx, y, 0.453, (_x, h, d) => 0.46 + 0.3 * (1 + h) + 0.45 * clamp(d * 74))
      if (i % 3 === 0 || i === 7) {
        for (let j = 0; j < 6; j++) {
          const v = 0.075 + 0.15 * j
          const z = 0.459 + 0.015 * Math.sin(v * 2)
          const stripe = i === 0 || i === 6 ? '#c5955c' : '#dfcfad'
          board(diffuse, stripe, dx + drift * v, y - v * len, z, 0.051 + 0.04 * v, 0.008, 0.003, -0.348)
          board(
            diffuse,
            stripe,
            dx + drift * v,
            y - v * len - 0.014,
            z,
            0.051 + 0.04 * v,
            0.002,
            0.002,
            -0.348,
          )
        }
      }
    })
  }

  function drawer(x: number, y: number, w: number, h: number) {
    board(wood, MID, x, y, 0.539, w - 0.008, h - 0.007, 0.077)
    frame(x, y, 0.58, w - 0.038, h - 0.036, 0.011, 0.006, wood, WALNUT)
    board(bronze, BRASS, x, y, 0.59, 0.149, 0.053, 0.014)
    board(diffuse, '#b69970', x, y, 0.598, 0.112, 0.028, 0.006)
    for (const s of sides)
      cyl(gold, BRASS, x + s * 0.086, y - 0.005, 0.603, 0.019, 0.046, 'z', 0.011, 10)
    bead(x, y - 0.007, 0.627, 0.193, 0.009)
  }

  function stackOfCases(x: number, y: number, w: number, count: number) {
    const colors = ['#77402c', '#44302c', '#995d36', '#574237', '#6e5137']
    let h = y
    for (let k = 0; k < count; k++) {
      const height = 0.155 + rnd() * 0.042,
        width = w - k * 0.059
      const c = colors[Math.floor(rnd() * colors.length)]
      board(wood, c, x, h + height / 2, 0.334, width, height, 0.36)
      board(wood, DARK, x, h + height * 0.728, 0.334, width + 0.004, 0.012, 0.367)
      for (const s of sides) {
        board(
          bronze,
          '#603a25',
          x + s * 0.34 * width,
          h + height / 2,
          0.335,
          0.029,
          height + 0.002,
          0.376,
        )
        board(gold, BRASS, x + s * 0.34 * width, h + 0.5 * height, 0.526, 0.041, 0.045, 0.006)
        board(wood, DARK, x + s * 0.34 * width, h + 0.5 * height, 0.531, 0.027, 0.03, 0.005)
        board(gold, BRASS, x + s * 0.16 * width, h + 0.595 * height, 0.519, 0.045, 0.052, 0.009)
      }
      tube(
        bronze,
        '#945e39',
        [
          [x - 0.081, h + 0.49 * height, 0.516],
          [x - 0.071, h + 0.43 * height, 0.557],
          [x + 0.071, h + 0.43 * height, 0.557],
          [x + 0.081, h + 0.49 * height, 0.516],
        ],
        0.011,
        7,
      )
      h += height + 0.005
    }
  }

  function hat(x: number, y: number, color: string) {
    cyl(cloth, color, x, y + 0.016, 0.369, 0.206, 0.024, 'y', 0.212, 28)
    cyl(cloth, color, x, y + 0.104, 0.369, 0.133, 0.177, 'y', 0.111, 28)
    cyl(cloth, INK, x, y + 0.053, 0.369, 0.139, 0.049, 'y', 0.13, 28)
    board(diffuse, '#2b1c19', x + 0.019, y + 0.055, 0.501, 0.094, 0.043, 0.016)
    board(wood, WALNUT, x + 0.019, y + 0.055, 0.516, 0.025, 0.043, 0.021)
  }

  function architrave(x: number, w: number, y: number) {
    board(wood, DARK, x, y, 0.316, w, 0.123, 0.624)
    board(wood, MID, x, y, 0.616, w, 0.061, 0.037)
    bead(x, y - 0.016, 0.636, w, 0.005)
    board(luminous, '#ffdb95', x, y - 0.063, 0.528, w - 0.134, 0.008, 0.014)
  }

  function downlight(x: number, y: number, z: number) {
    cyl(bronze, '#88715c', x, y, z, 0.072, 0.024, 'y', 0.065, 24)
    cyl(luminous, '#ffdf96', x, y - 0.013, z, 0.055, 0.005, 'y', 0.055, 24)
    glow(x, y - 0.046, z + 0.027, 0.44, 0.246, 0.41)
  }

  function pillar(x: number, w: number) {
    board(wood, DARK, x, 1.691, 0.346, w, 3.382, 0.552)
    board(wood, WALNUT, x, 1.689, 0.614, w * 0.88, 3.374, 0.05)
    for (const s of sides) {
      board(wood, MID, x + s * w * 0.324, 1.68, 0.641, 0.01, 3.038, 0.012)
      board(bronze, '#815333', x + s * w * 0.321, 1.68, 0.648, 0.003, 2.987, 0.003)
    }
    for (const [y, h, k] of [
      [0.09, 0.18, 1.18],
      [0.181, 0.028, 1.29],
      [0.746, 0.093, 1.15],
      [0.802, 0.022, 1.29],
      [2.315, 0.076, 1.22],
      [2.369, 0.024, 1.19],
      [3.145, 0.085, 1.11],
      [3.217, 0.057, 1.29],
    ]) {
      board(wood, MID, x, y, 0.592, w * k, h, 0.108)
      bead(x, y + h * 0.366, 0.645, w * k, 0.005)
    }
  }

  function cabinet(x: number, w: number, outer: boolean, s: number) {
    const bodyWidth = w - 0.107
    board(wood, DARK, x, 0.379, 0.306, w, 0.758, 0.553)
    board(wood, WALNUT, x, 0.065, 0.342, w, 0.115, 0.547)
    bead(x, 0.119, 0.617, w)
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 3; i++)
        drawer(x + (j - 0.5) * bodyWidth * 0.5, 0.221 + i * 0.197, bodyWidth / 2, 0.197)
    architrave(x, w, 0.764)
    architrave(x, w, 2.321)
    for (let j = 0; j < 3; j++) glow(x + (j - 1) * w * 0.26, 2.093, 0.103, w * 0.76, 1.1, 0.261)
    for (const k of sides) downlight(x + k * w * 0.263, 2.245, 0.415)
    if (!outer) {
      bead(x, 2.146, 0.327, w, 0.019)
      const swatches = [
        '#1f2127',
        '#343539',
        '#464249',
        '#3d4144',
        '#595445',
        '#98755a',
        '#ae906c',
        '#c5ac90',
        '#e1d4ba',
        '#968976',
        '#746956',
        '#333d47',
        '#2d3844',
        '#31373b',
        '#3e4548',
        '#55554f',
      ]
      for (let j = 0; j < 16; j++)
        displayJacket(x + s * (j - 7.5) * 0.107, swatches[s < 0 ? j : (j + 5) % 16], s)
      board(wood, MID, x, 2.812, 0.333, w, 0.049, 0.554)
      stackOfCases(x + 0.469 * s, 2.389, 0.725, 2)
      hat(x - 0.554 * s, 2.392, s < 0 ? '#917360' : '#454441')
      hat(x - 0.129 * s, 2.392, s < 0 ? '#393437' : '#b69062')
      bolts(x, 2.849, bodyWidth, 4, 4)
    } else {
      if (s > 0) {
        ties(x, 1.774, w - 0.1)
        board(wood, MID, x, 1.834, 0.343, w, 0.036, 0.54)
        bolts(x, 1.859, bodyWidth, 3, 5)
      } else {
        for (let j = 0; j < 3; j++) {
          const base = 0.833 + j * 0.469
          if (j) board(wood, MID, x, base - 0.026, 0.338, w, 0.038, 0.558)
          bolts(x, base, bodyWidth, 3, 6)
          glow(x, base + 0.32, 0.101, w * 1.23, 0.5, 0.18)
        }
      }
      stackOfCases(x - 0.304 * s, 2.393, 0.53, 3)
      bolts(x + 0.321 * s, 2.39, 0.52, 1, 7)
    }
    glow(x, 2.947, 0.104, w * 1.48, 1, 0.3)
  }

  function fittings() {
    wall(0, -4, 0)
    board(wood, DARK, 0, 1.825, -0.05, 10, 3.65, 0.1)
    for (const s of sides) {
      board(wood, DARK, s * 3.25, 1.585, 0.05, 3.5, 3.17, 0.099)
      cabinet(2.515 * s, 1.895, false, s)
      cabinet(4.206 * s, 1.455, true, s)
      pillar(1.576 * s, 0.125)
      pillar(3.459 * s, 0.111)
      pillar(4.894 * s, 0.16)
    }
    for (const x of [-1, 0, 1]) {
      const g = new T.PlaneGeometry(0.999, 2.39, 20, 26)
      for (let i = 0; i < g.attributes.uv.count; i++) {
        const uv = g.attributes.uv
        uv.setXY(i, uv.getY(i) * 1.337, uv.getX(i) * 1.75 + x * 0.13)
      }
      add(g, wood, '#bf804d', x, 1.195, 0.12, (u, v) => {
        const dist = 1.17 - v,
          width = 0.11 + 0.21 * dist
        const f = 0.23 + 1.66 * Math.exp(-((u / width) ** 2) - dist * 0.691)
        return f * (0.61 + 0.39 * clamp(7 * (0.5 - Math.abs(u)))) * clamp(3 * (1.2 + v))
      })
      frame(x, 1.148, 0.125, 0.917, 2.199, 0.032, 0.014, wood, WALNUT)
      frame(x, 1.148, 0.14, 0.883, 2.165, 0.006, 0.006, gold, BRASS)
      glow(x, 1.874, 0.145, 0.953, 1.31, 0.24)
      downlight(x, 2.252, 0.455)
    }
    for (const x of [-1.49, -0.5, 0.5, 1.49]) board(wood, DARK, x, 1.13, 0.135, 0.025, 2.26, 0.039)
    architrave(0, 3.11, 2.329)
    board(wood, DARK, 0, 2.822, 0.345, 3.15, 0.862, 0.51)
    board(wood, WALNUT, 0, 2.815, 0.605, 3, 0.742, 0.017)
    frame(0, 2.815, 0.615, 2.948, 0.647, 0.024, 0.01, wood, HONEY)
    frame(0, 2.815, 0.621, 2.902, 0.601, 0.005, 0.012, gold, BRASS)
    for (const s of sides) board(bronze, BRASS, s * 1.246, 2.825, 0.635, 0.066, 0.066, 0.016, PI / 4)
    add(new T.PlaneGeometry(2.188, 0.395), letters, WHITE, 0, 2.822, 0.634)
    for (const [y, h, d, col] of [
      [3.19, 0.062, 0.641, DARK],
      [3.238, 0.043, 0.679, MID],
      [3.277, 0.046, 0.698, WALNUT],
      [3.323, 0.031, 0.719, DARK],
      [3.399, 0.137, 0.568, WALNUT],
      [3.49, 0.06, 0.606, MID],
      [3.58, 0.135, 0.649, DARK],
    ] as const) {
      board(wood, col, 0, y, d / 2, 10, h, d)
    }
    bead(0, 3.228, 0.679, 10, 0.005)
    bead(0, 3.48, 0.608, 10, 0.007)
  }

  layFloor()
  makeWalls()
  makeWindows()
  makeCeiling()
  fittings()

  // Different trim colours share one shader and one draw per surface type.
  for (const [material, parts] of batches) {
    const batch = mergeGeometries(parts, false)
    const mesh = new T.Mesh(batch, material)
    mesh.receiveShadow = material instanceof T.MeshStandardMaterial
    mesh.castShadow = false
    // Shade the walls last, only where the figure and furniture leave them visible.
    if (!material.transparent) mesh.renderOrder = 1
    group.add(mesh)
    for (const g of parts) g.dispose()
  }
  return group
}
