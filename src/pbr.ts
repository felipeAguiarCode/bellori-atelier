import * as T from 'three'

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const wrap = (x: number, n: number) => ((x % n) + n) % n

function noise(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// ---------------------------------------------------------------------------
// Relief derived from a painted colour map. The colour stays in the albedo,
// while height, cavity and polish each reach the BRDF through their own map.
export function relief(
  source: T.Texture,
  { depth = 2, smooth = 0.4, rough = 0.7, cavity = 0.4, size = 1024 } = {},
) {
  const image = source.image as HTMLCanvasElement
  const w = Math.min(size, image.width),
    h = Math.min(size, image.height)
  const board = document.createElement('canvas')
  board.width = w
  board.height = h
  const c = board.getContext('2d', { willReadFrequently: true })!
  c.drawImage(image, 0, 0, w, h)
  const paint = c.getImageData(0, 0, w, h).data
  const height = new Float32Array(w * h)
  let mean = 0
  for (let i = 0; i < height.length; i++) {
    height[i] = (paint[4 * i] * 0.3 + paint[4 * i + 1] * 0.59 + paint[4 * i + 2] * 0.11) / 255
    mean += height[i] / height.length
  }
  const normals = c.createImageData(w, h),
    surface = c.createImageData(w, h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const dx = (height[y * w + ((x + 1) % w)] - height[y * w + ((x + w - 1) % w)]) * depth
      const dy = (height[((y + 1) % h) * w + x] - height[((y + h - 1) % h) * w + x]) * depth
      const n = 127 / Math.hypot(dx, dy, 1)
      normals.data.set([128 - dx * n, 128 + dy * n, 128 + n, 255], 4 * i)
      // Pores and joints below the average height hold less polish.
      const polish = clamp(0.5 + (height[i] - mean) * 1.9)
      const open = 1 - cavity * clamp((mean - height[i]) * 3)
      surface.data.set([255 * open, 255 * (rough + (smooth - rough) * polish), 0, 255], 4 * i)
    }
  function finish(data: ImageData) {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d')!.putImageData(data, 0, 0)
    const map = new T.CanvasTexture(canvas)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.copy(source.repeat)
    map.anisotropy = 4
    return map
  }
  return { normalMap: finish(normals), surfaceMap: finish(surface) }
}

/** Connects the derived maps. Metalness remains a property of the material. */
export function applyRelief(
  material: T.MeshStandardMaterial,
  maps: ReturnType<typeof relief>,
  strength = 1,
) {
  material.normalMap = maps.normalMap
  material.normalScale.setScalar(strength)
  material.roughnessMap = material.aoMap = maps.surfaceMap
  material.roughness = 1
}

// ---------------------------------------------------------------------------
// Triplanar detail for upholstery, metal, plaster and bolts of cloth. These
// shapes are turned, lofted or folded, so their UVs stretch. One RGBA tile
// stores the slope in RG, roughness in B and cavity in A: three reads in all.
export type Detail = 'leather' | 'metal' | 'plaster' | 'wool'
const TILE = 256
const tiles = new Map<Detail, T.DataTexture>()

function lattice(cells: number, random: () => number) {
  const grid = Float32Array.from({ length: cells * cells }, random)
  return (x: number, y: number) => {
    const u = (x / TILE) * cells,
      v = (y / TILE) * cells
    const a = Math.floor(u),
      b = Math.floor(v)
    const s = (u - a) ** 2 * (3 - 2 * (u - a)),
      t = (v - b) ** 2 * (3 - 2 * (v - b))
    const at = (i: number, j: number) => grid[wrap(j, cells) * cells + wrap(i, cells)]
    return (at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) + (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t
  }
}

function heights(kind: Detail) {
  const random = noise(7193)
  const field = new Float32Array(TILE * TILE)
  const broad = lattice(5, random),
    medium = lattice(17, random),
    fine = lattice(64, random)
  const cells = 26
  const seeds = Array.from({ length: cells * cells }, () => [random(), random()])
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      let h = 0
      if (kind === 'leather') {
        // The distance between the two closest cells draws the pebbled grain.
        const u = (x / TILE) * cells,
          v = (y / TILE) * cells
        let near = 9,
          next = 9
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++) {
            const a = Math.floor(u) + i,
              b = Math.floor(v) + j
            const [p, q] = seeds[wrap(b, cells) * cells + wrap(a, cells)]
            const d = Math.hypot(a + p - u, b + q - v)
            if (d < near) [near, next] = [d, near]
            else if (d < next) next = d
          }
        h = 0.72 * Math.sqrt(clamp((next - near) * 1.9)) + 0.16 * medium(x, y) + 0.12 * fine(x, y)
      } else if (kind === 'wool') {
        const twill = 0.5 + 0.5 * Math.sin(((x + y) * Math.PI) / 4)
        const yarn = 0.5 + 0.5 * Math.cos((x * Math.PI) / 2)
        h = 0.45 * twill + 0.15 * yarn + 0.25 * fine(x, y) + 0.15 * random()
      } else if (kind === 'metal') h = 0.5 * broad(x, y) + 0.3 * medium(x, y) + 0.2 * fine(x, y)
      else h = 0.45 * broad(x, y) + 0.3 * medium(x, y) + 0.25 * fine(x, y)
      field[y * TILE + x] = h
    }
  if (kind === 'metal')
    // Hairline scratches from decades of polishing.
    for (let k = 0; k < 150; k++) {
      const angle = random() * Math.PI * 2,
        length = 12 + random() * 60
      let x = random() * TILE,
        y = random() * TILE
      for (let i = 0; i < length; i++) {
        x += Math.cos(angle)
        y += Math.sin(angle)
        field[wrap(Math.floor(y), TILE) * TILE + wrap(Math.floor(x), TILE)] -= 0.1
      }
    }
  return field
}

function tile(kind: Detail) {
  const known = tiles.get(kind)
  if (known) return known
  const field = heights(kind),
    data = new Uint8Array(TILE * TILE * 4)
  const at = (x: number, y: number) => field[wrap(y, TILE) * TILE + wrap(x, TILE)]
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++)
      data.set(
        [
          255 * clamp(0.5 - (at(x + 1, y) - at(x - 1, y))),
          255 * clamp(0.5 - (at(x, y + 1) - at(x, y - 1))),
          255 * clamp(1 - at(x, y)),
          255 * clamp(at(x, y) * 1.7),
        ],
        4 * (y * TILE + x),
      )
  const map = new T.DataTexture(data, TILE, TILE)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 2
  map.needsUpdate = true
  tiles.set(kind, map)
  return map
}

/** `scale` is the number of tiles per metre. Use only on geometry at rest. */
export function triplanar(
  material: T.MeshStandardMaterial,
  kind: Detail,
  { scale = 6, bump = 1, polish = 0.3, cavity = 0.3 } = {},
) {
  const detail = { value: tile(kind) },
    amount = { value: new T.Vector4(scale, bump, polish, cavity) }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.triDetail = detail
    shader.uniforms.triAmount = amount
    shader.vertexShader =
      'varying vec3 vTri;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvTri=(modelMatrix*vec4(transformed,1.)).xyz;',
      )
    shader.fragmentShader =
      'varying vec3 vTri;\nuniform sampler2D triDetail;\nuniform vec4 triAmount;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
      // The flat face normal chooses the planes, before any perturbation.
      vec3 triAxis=normalize(inverseTransformDirection(normalize(vNormal),viewMatrix));
      vec3 triW=pow(abs(triAxis),vec3(5.));
      triW/=triW.x+triW.y+triW.z;
      vec3 triP=vTri*triAmount.x;
      vec4 triX=texture2D(triDetail,triP.zy);
      vec4 triY=texture2D(triDetail,triP.xz);
      vec4 triZ=texture2D(triDetail,triP.xy);
      vec4 triSum=triX*triW.x+triY*triW.y+triZ*triW.z;
      diffuseColor.rgb*=mix(1.,triSum.a,triAmount.w);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+(triSum.b-.5)*triAmount.z,.05,1.);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
      // Each plane contributes its slope along its own two world axes.
      vec3 triSlope=vec3(0.,triX.g-.5,triX.r-.5)*triW.x
        +vec3(triY.r-.5,0.,triY.g-.5)*triW.y
        +vec3(triZ.r-.5,triZ.g-.5,0.)*triW.z;
      triSlope-=triAxis*dot(triSlope,triAxis);
      normal=normalize(normal+(viewMatrix*vec4(triSlope*2.*triAmount.y,0.)).xyz);`,
        )
  }
  material.customProgramCacheKey = () => 'bellori-triplanar'
  return material
}

// ---------------------------------------------------------------------------
// Subsurface scattering for skin. Red light travels farthest under the skin,
// so its terminator is widest. The wrapped lobe is normalized, which moves
// energy past the terminator rather than adding it. `thin` lets light through.
export function scatterSkin(
  shader: { fragmentShader: string },
  thin = '0.',
) {
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <lights_physical_pars_fragment>',
      `#include <lights_physical_pars_fragment>
      float skinThin=0.;
      void RE_Direct_Skin(const in IncidentLight directLight,const in vec3 geometryPosition,
        const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,
        const in PhysicalMaterial material,inout ReflectedLight reflectedLight) {
        RE_Direct_Physical(directLight,geometryPosition,geometryNormal,geometryViewDir,
          geometryClearcoatNormal,material,reflectedLight);
        float n=dot(geometryNormal,directLight.direction);
        const vec3 reach=vec3(.36,.13,.07);
        vec3 lobe=clamp((n+reach)/((1.+reach)*(1.+reach)),0.,1.)-saturate(n);
        float through=pow(saturate(dot(geometryViewDir,-normalize(directLight.direction+geometryNormal*.35))),3.);
        lobe+=vec3(1.,.27,.12)*skinThin*(.55*through+.12*saturate(-n));
        reflectedLight.directDiffuse+=directLight.color*lobe*BRDF_Lambert(material.diffuseColor);
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Skin`,
    )
    .replace('#include <lights_fragment_begin>', `skinThin=${thin};\n#include <lights_fragment_begin>`)
    .replace(
      '#include <opaque_fragment>',
      'outgoingLight=max(outgoingLight,vec3(0.));\n#include <opaque_fragment>',
    )
}

export function skinMaterial(material: T.MeshStandardMaterial, thin = '0.') {
  material.onBeforeCompile = (shader) => scatterSkin(shader, thin)
  material.customProgramCacheKey = () => 'bellori-skin:' + thin
  return material
}

// ---------------------------------------------------------------------------
// The reflection probe is captured at one point. Intersecting the reflected
// ray with the walls keeps windows and lamps anchored as the camera travels.
export const PROBE = new T.Vector3(0, 1.5, 0.3)
let corrected = false
export function correctParallax() {
  if (corrected) return
  corrected = true
  const line = 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );'
  const chunk = T.ShaderChunk.envmap_physical_pars_fragment
  if (!chunk.includes(line)) throw new Error('A sonda de reflexos não reconhece esta versão do Three.js.')
  T.ShaderChunk.envmap_physical_pars_fragment = chunk.replace(
    line,
    line +
      `
      vec3 probeFrom=cameraPosition-inverseTransformDirection(vViewPosition,viewMatrix)*length(vViewPosition);
      vec3 probeRay=reflectVec+vec3(equal(reflectVec,vec3(0.)))*1e-5;
      vec3 probeFar=max((vec3(-5.,0.,-3.9)-probeFrom)/probeRay,(vec3(5.,3.65,4.)-probeFrom)/probeRay);
      float probeHit=max(0.,min(min(probeFar.x,probeFar.y),probeFar.z));
      vec3 probeDir=probeFrom+probeRay*probeHit-vec3(${PROBE.x.toFixed(2)},${PROBE.y.toFixed(2)},${PROBE.z.toFixed(2)});
      // Rough lobes cover a wide angle, where the box adds little information.
      reflectVec=normalize(mix(normalize(probeDir+vec3(1e-5)),reflectVec,roughness*roughness));`,
  )
}
