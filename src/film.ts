import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { createAtmosphere, type Air } from './atmosphere'
import { correctParallax, PROBE } from './pbr'
import streetUrl from '../assets/street.jpg'
import portraitUrl from '../assets/salon.jpg'

export const film = {
  exposure: 1.06,
  blur: 20,
  mood: 0,
  key: 3.4,
  angle: -34,
  elevation: 27,
  focus: 0,
  particles: true,
  volume: 1,
  bloom: 1,
  grade: 1,
  quality: 1,
}
const V = T.Vector3
function texture(src: string) {
  const map = new T.TextureLoader().load(src)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function halo() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!,
    grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [n, a] of [
    [0, 1],
    [0.28, 0.6],
    [0.65, 0.14],
    [1, 0],
  ])
    grad.addColorStop(n, 'rgba(255,255,255,' + a + ')')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(c)
}
function photograph(scene: T.Scene) {
  const frame = new T.Group()
  frame.rotation.y = -Math.PI / 2
  frame.position.set(4.945, 2.067, 1)
  function layer(w: number, h: number, d: number, color: number, metalness: number) {
    const m = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshStandardMaterial({ color, metalness, roughness: 0.42 }),
    )
    m.position.z = d / 2
    frame.add(m)
  }
  layer(1.27, 1.603, 0.045, 0x291008, 0.16)
  layer(1.225, 1.56, 0.053, 0xcf904b, 0.7)
  layer(1.2, 1.54, 0.057, 0x2e180d, 0.16)
  layer(1.14, 1.48, 0.061, 0xd2b684, 0.6)
  layer(1.11, 1.45, 0.063, 0xe4d3b9, 0.02)
  const map = texture(portraitUrl)
  map.offset.set(0.497, 0.255)
  map.repeat.set(0.307, 0.74)
  const photo = new T.MeshStandardMaterial({ map, color: 0xeddbbb })
  photo.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.rgb=vec3(1.12,1.,.81)*dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));',
    )
  }
  const pic = new T.Mesh(new T.PlaneGeometry(0.922, 1.253), photo)
  pic.position.set(0, 0.017, 0.064)
  frame.add(pic)
  scene.add(frame)
}

// Lighting and lens share the position of the subject and the direction
// to the brightest practical source, independently for each scene.
const setups = new WeakMap<T.Scene, { subject: T.Vector3; accent: T.Vector3; radiance: T.Color; air: Air }>()
export function lighting(scene: T.Scene, renderer: T.WebGLRenderer) {
  correctParallax()
  const pm = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment()
  // A neutral studio lights the first bounce of the real probe, which is
  // captured from the finished salon in bakeProbe().
  for (const [x, y, z, w, h] of [
    [-2, 1.1, -0.45, 0.76, 1.63],
    [1.62, 1.14, 0.46, 0.18, 1.1],
  ]) {
    const radiance = new T.MeshBasicMaterial({ side: T.DoubleSide })
    radiance.color.setRGB(29, 20, 11)
    const panel = new T.Mesh(new T.PlaneGeometry(w, h), radiance)
    panel.position.set(x, y, z)
    panel.lookAt(0, 0, 0)
    room.add(panel)
  }
  const studioProbe = pm.fromScene(room, 0.025).texture
  scene.environment = studioProbe
  room.dispose()
  scene.background = new T.Color('#947762')
  const streetMat = new T.MeshBasicMaterial({ map: texture(streetUrl), fog: false })
  const street = new T.Mesh(new T.PlaneGeometry(32, 16), streetMat)
  street.position.set(-13, 5.6, 0)
  street.rotation.y = Math.PI / 2
  scene.add(street)
  photograph(scene)
  const glow = halo()
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.11, 0.77),
    new T.MeshBasicMaterial({
      map: glow,
      transparent: true,
      depthWrite: false,
      opacity: 0.87,
      color: 0x080401,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  scene.add(shadow)
  const hemi = new T.HemisphereLight(0xffe8ca, 0xd19275, 0.69)
  scene.add(hemi)
  const sun = new T.DirectionalLight(0xffd899, 3.8)
  sun.position.set(-9, 1.7, -3.02)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(2048)
  Object.assign(sun.shadow.camera, {
    left: -5.55,
    right: 5.55,
    bottom: -1.8,
    top: 5.2,
    near: 1.6,
    far: 18.5,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00014
  sun.shadow.normalBias = 0.0058
  sun.shadow.radius = 2
  scene.add(sun)
  // The shadow casters match the real window mouldings.
  const mask = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  function shutter(y: number, z: number, h: number, w: number) {
    const plane = new T.Mesh(new T.BoxGeometry(0.04, h, w), mask)
    plane.position.set(-4.99, y, z)
    plane.castShadow = true
    scene.add(plane)
  }
  shutter(5.04, 0, 4, 22)
  shutter(0.21, 0, 0.52, 9)
  shutter(2.52, 0, 0.026, 9)
  for (const z of [-2.106, 0, 2.106]) shutter(1.75, z, 3, 0.208)
  for (const z of [-6.2, 6.2]) shutter(1.7, z, 4, 6.5)
  function point(x: number, y: number, z: number, power: number, range: number) {
    const light = new T.PointLight(0xffbd74, power, range, 1.78)
    light.position.set(x, y, z)
    scene.add(light)
    return light
  }
  // Shelf lamps sit in front of the hanging cloth. Their short throw leaves
  // the back wall in shade and picks up the upper curves of each shoulder.
  for (const x of [-2.73, 2.73]) point(x, 2.24, -3.16, 0.73, 1.75)
  point(3.94, 0.99, 0.82, 0.66, 1.31)
  const lamp = point(4.34, 1.56, 0.94, 2.5, 3.6)
  const desk = point(-3.2, 1.22, -0.11, 1.26, 2.8)
  const pendant = point(0, 2.69, -0.18, 1.42, 4.4)
  for (const x of [-1, 0, 1]) point(x, 2.11, -3.17, 1.11, 1.63)
  // A movable portrait light follows the subject, independent of the lens angle.
  const key = new T.PointLight(0xffe2bf, 3.4, 4, 2)
  scene.add(key)
  const geo = new T.BufferGeometry(),
    p = new Float32Array(550 * 3)
  for (let i = 0; i < p.length; i += 3) {
    p[i] = -4.83 + Math.random() * 8.8
    p[i + 1] = Math.random() * 3.42
    p[i + 2] = Math.random() * 7 - 3.5
  }
  geo.setAttribute('position', new T.BufferAttribute(p, 3))
  const dust = new T.Points(
    geo,
    new T.PointsMaterial({
      map: glow,
      color: 0xffe8b6,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
      blending: T.AdditiveBlending,
      size: 0.012,
    }),
  )
  scene.add(dust)
  // Practical lamps also light the air around them. The shades and spots
  // shape the glow, aligned with the bulbs rather than the fill lights.
  const glowing: [number, number, number, number, number, number, T.PointLight | null][] = [
    [4.47, 1.6, 0.95, 1.9, 1, 1.15, lamp],
    [-3.31, 1.25, -0.1, 1.5, 1, 1.1, desk],
    [0, 2.78, 0, 2.3, 0, 0.55, pendant],
  ]
  for (const x of [-1, 0, 1]) glowing.push([x, 2.23, -3.545, 1.9, 2, 1.5, null])
  for (const x of [-4.194, -2.412, 2.412]) glowing.push([x, 3.56, 3.18, 2.4, 2, 1.1, null])
  const air: Air = {
    sun,
    lamps: glowing.map(([x, y, z, reach]) => new T.Vector4(x, y, z, reach)),
    power: glowing.map(() => new T.Vector4()),
  }
  const setup = { subject: new V(), accent: new V(), radiance: new T.Color(), air }
  // Each time of day is captured once. Metal, varnish and leather then
  // reflect this window and these lamps instead of a generic studio.
  const probes: T.Texture[] = []
  function bakeProbe() {
    const hidden: T.Object3D[] = [],
      boosted = new Map<T.MeshBasicMaterial, T.Color>()
    scene.traverse((o) => {
      if (o.visible && (o === dust || o === shadow || o.userData.performer)) {
        o.visible = false
        hidden.push(o)
      }
      const m = (o as T.Mesh).material as T.MeshBasicMaterial | undefined
      if (m?.userData?.radiance && !boosted.has(m)) {
        boosted.set(m, m.color.clone())
        m.color.multiplyScalar(m.userData.radiance)
      }
    })
    const power = key.intensity
    key.intensity = 0
    const probe = pm.fromScene(scene, 0, 0.1, 30, { position: PROBE }).texture
    key.intensity = power
    hidden.forEach((o) => (o.visible = true))
    boosted.forEach((color, m) => m.color.copy(color))
    return probe
  }
  setups.set(scene, setup)
  const dayLights = [
    new T.Color(3.0, 2.74, 2.44),
    new T.Color(0.17, 0.31, 0.69),
    new T.Color(1.85, 2.05, 2.28),
  ]
  return (time: number, pos: T.Vector3, sit: number) => {
    const evening = film.mood === 1,
      studio = film.mood === 2
    setup.subject.copy(pos)
    const relative = sit * sit * (3 - 2 * sit)
    setup.accent
      .set(-0.89 + relative * 1.5, 0.26, -0.34 + relative * (pos.z > 0.95 ? -0.48 : 1.16))
      .normalize()
    setup.radiance
      .setRGB(1, 0.54, 0.229)
      .multiplyScalar(studio ? 0.013 : evening ? 0.034 : 0.138 - 0.11 * relative)
    streetMat.color.copy(dayLights[film.mood])
    sun.intensity = evening ? 0.26 : studio ? 1.15 : 10.1
    sun.color.set(evening ? 0xa5c4ff : studio ? 0xe3efff : 0xffc282)
    hemi.intensity = evening ? 0.1 : studio ? 0.6 : 0.15
    hemi.color.set(evening ? 0x969abe : studio ? 0xfff4e7 : 0xffe9cf)
    lamp.intensity = evening ? 2.42 : 1.92
    const a = (film.angle * Math.PI) / 180,
      b = (film.elevation * Math.PI) / 180
    key.position
      .set(
        1.55 * Math.sin(a) * Math.cos(b),
        1.37 + 1.55 * Math.sin(b) - sit * 0.43,
        1.55 * Math.cos(a) * Math.cos(b),
      )
      .add(pos)
    key.intensity = film.key * (studio ? 1.0 : evening ? 1.12 : 0.95)
    key.color.set(studio ? 0xfff6ef : 0xffdeb7)
    glowing.forEach(([, , , , shape, gain, light], i) => {
      const level = gain * (light ? light.intensity : 1) * (evening ? 1.25 : studio ? 0.55 : 1)
      air.power[i].set(level, level * 0.56, level * 0.24, shape)
    })
    if (scene.environment !== probes[film.mood]) {
      if (!probes[film.mood]) {
        scene.environment = studioProbe
        scene.environmentIntensity = 0.12
        probes[film.mood] = bakeProbe()
      }
      scene.environment = probes[film.mood]
    }
    scene.environmentIntensity = evening ? 0.62 : studio ? 0.6 : 0.5
    dust.visible = film.particles
    dust.position.set(
      0.09 * Math.sin(time * 0.3),
      0.14 * Math.sin(time * 0.21),
      0.11 * Math.sin(time * 0.18),
    )
    dust.rotation.y = Math.sin(time * 0.08) * 0.078
    shadow.position.set(pos.x, 0.005, pos.z)
  }
}

const toes: [number, number, number][] = [
  [0.05, 0.036, 0.052],
  [0.026, 0.042, 0.056],
  [0.04, 0.038, 0.046],
]
const shoulders: [number, number, number][] = [
  [1.03, 0.98, 0.86],
  [1.02, 0.98, 0.88],
  [1.0, 0.985, 0.92],
]

// The final fullscreen pass combines air, occlusion, focus, bloom, film
// response, colour grading and fine grain.
export function createFilm(renderer: T.WebGLRenderer, scene: T.Scene, cam: T.PerspectiveCamera) {
  const rt = new T.WebGLRenderTarget(2, 2, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    depthTexture: new T.DepthTexture(2, 2),
    samples: 2,
  })
  const post = new T.Scene(),
    lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const atmosphere = createAtmosphere(renderer, rt, cam)
  const uniforms = {
    air: { value: atmosphere.air },
    shade: { value: atmosphere.shade },
    bloom: { value: atmosphere.bloom },
    halfPx: { value: new T.Vector2() },
    glow: { value: 1 },
    grade: { value: 1 },
    shadowTint: { value: new T.Color() },
    highlightTint: { value: new T.Color() },
    center: { value: new V() },
    projected: { value: new V() },
    glint: { value: new T.Color() },
    cameraRay: { value: new T.Matrix4() },
    eye: { value: cam.position },
    shaftStrength: { value: 1 },
    detail: { value: 1 },
    viewHeight: { value: 1 },
    photo: { value: rt.texture },
    depth: { value: rt.depthTexture },
    focus: { value: 3 },
    aperture: { value: 1 },
    gain: { value: 1 },
    px: { value: new T.Vector2() },
    time: { value: 0 },
    planes: { value: new T.Vector2(cam.near, cam.far) },
  }
  post.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 uv0; void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `
      varying vec2 uv0;
      uniform sampler2D photo,depth,air,shade,bloom;
      uniform vec2 halfPx;
      uniform float glow,grade;
      uniform vec3 shadowTint,highlightTint;
      uniform vec2 px,planes;
      uniform float focus,aperture,gain,time;
      uniform mat4 cameraRay;
      uniform vec3 eye, center, projected, glint;
      uniform float shaftStrength,detail,viewHeight;

      // Guard against non-finite specular peaks from edge-on, subpixel
      // triangles before they spread to neighbouring pixels in the lens filter.
      vec3 radianceAt(vec2 uv) {
        vec3 value=texture2D(photo,uv).rgb;
        if(any(isnan(value)) || any(isinf(value))) {
          value=texture2D(photo,uv+px).rgb;
          if(any(isnan(value)) || any(isinf(value))) return vec3(.03,.012,.008);
        }
        return clamp(value,vec3(0.),vec3(30.));
      }

      float metricDepth(vec2 uv) {
        float z=texture2D(depth,uv).r;
        return planes.x*planes.y/(planes.y-z*(planes.y-planes.x));
      }

      // Pair opposite samples so a sloping floor or lapel cannot occlude
      // itself. Ignore deep depth discontinuities behind silhouette edges.
      float contactPair(vec2 offset, float z, float size) {
        vec2 d=vec2(z)-vec2(metricDepth(uv0+offset),metricDepth(uv0-offset));
        vec2 ratio=d/size;
        vec2 w=1.-smoothstep(vec2(1.7),vec2(4.3),abs(ratio));
        vec2 r=clamp(ratio,-1.,1.)*w;
        return clamp(r.x+r.y-.095,0.,1.);
      }
      float obscurance(float z) {
        float unitz=viewHeight*z*px.y;
        float extent=clamp(.020/unitz,2.0,8.5);
        vec2 offset=px*extent;
        float size=unitz*extent;
        float nearAO=contactPair(vec2(offset.x,0.),z,size)+contactPair(vec2(0.,offset.y),z,size);
        offset*=1.46;
        float midAO=contactPair(offset,z,size*2.1)+contactPair(offset*vec2(-1.,1.),z,size*2.1);
        return max(.6,1.-.13*nearAO-.09*midAO);
      }

      // Join the half-resolution passes to the closest matching surface, so
      // neither light nor shade leaks around the silhouette.
      vec3 joined(sampler2D source,float z){
        vec2 p=uv0/halfPx-.5,f=fract(p);
        vec2 base=(floor(p)+.5)*halfPx;
        vec3 total=vec3(0.);float weight=0.;
        for(int i=0;i<4;i++){
          vec2 o=vec2(float(i&1),float(i>>1));
          vec4 s=textureLod(source,base+o*halfPx,0.);
          vec2 k=mix(1.-f,f,o);
          float w=(k.x*k.y+.002)*(exp(-abs(s.a-z)*26./z)+1e-4);
          total+=s.rgb*w;weight+=w;
        }
        return total/weight;
      }
      vec3 hairLight(float z) {
        vec3 ray=(cameraRay*vec4(2.*uv0-1.,1.,1.)).xyz;
        vec3 delta=eye+z*ray-center;
        float subject=(1.-smoothstep(.424,.63,length(delta.xz))) *
          smoothstep(.06,.31,delta.y)*(1.-smoothstep(1.85,2.03,delta.y));
        if(subject<.02) return vec3(0.);
        vec2 p=projected.xy*px;
        vec2 shift=p*clamp(.0049/(viewHeight*z*px.y),.9,2.75);
        float catchlight=smoothstep(.04,.27,metricDepth(uv0+shift*.55)-z);
        float diffuse=smoothstep(.06,.36,metricDepth(uv0+shift*1.85)-z);
        float side=dot(projected.xy,projected.xy)*smoothstep(.31,1.7,delta.y);
        return glint*subject*side*(.84*catchlight+.16*diffuse);
      }
      float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
      vec3 filmic(vec3 x){
        vec3 y=max(vec3(0.),x-.0018);
        return clamp((y*(2.09*y+.095))/(y*(1.96*y+.71)+.26),0.,1.);
      }
      // Print emulation measured on golden-hour street stills: restrained
      // colour, a raised plum or teal toe and a cream shoulder below white.
      vec3 cinema(vec3 c){
        float l=dot(c,vec3(.2126,.7152,.0722));
        float peak=max(c.r,max(c.g,c.b)),low=min(c.r,min(c.g,c.b));
        float saturation=(peak-low)/(peak+.02);
        c=mix(vec3(l),c,mix(.8,.62,saturation));
        c=mix(c,c*c*(3.-2.*c),.16);
        c*=mix(vec3(1.),highlightTint,smoothstep(.22,.85,l));
        float toe=(1.-l)*(1.-l);
        c=c*(1.-shadowTint*toe)+shadowTint*toe;
        return min(c,c*.35+.65*(1.-exp(-c*2.6))/.9257);
      }
      void main(){
        float z=texture2D(depth,uv0).r;
        float distanceToLens=planes.x*planes.y/(planes.y-z*(planes.y-planes.x));
        float coc=clamp(abs(1.-focus/distanceToLens)-.064,0.,1.)*aperture;
        vec3 c=radianceAt(uv0);
        float rand=hash(gl_FragCoord.xy);
        // Wide GTAO shapes the corners. The fine pair keeps seams and cuffs crisp.
        vec3 contact=vec3(1.);
        if(detail>.5){
          float wide=joined(shade,distanceToLens).r;
          wide=pow(wide,1.35)*obscurance(distanceToLens);
          // Light bounced inside a cavity takes on the colour of the timber.
          const vec3 albedo=vec3(.42,.27,.19);
          contact=max(vec3(wide),((wide*(2.0404*albedo-.3324)+(-4.7951*albedo+.6417))*wide+(2.7552*albedo+.6903))*wide);
        }
        if(coc>.38){
          vec2 dir=vec2(cos(6.283*rand),sin(6.283*rand));
          for(int i=0;i<16;i++){
            dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
            vec3 sampleLight=radianceAt(uv0+px*coc*dir*sqrt((float(i)+.5)/16.));
            c+=min(sampleLight,vec3(3.8));
          }
          c/=17.;
        }
        // Occlusion belongs to ambient light. Leave sunlit surfaces and lamps open.
        float direct=smoothstep(.25,1.6,dot(c,vec3(.2126,.7152,.0722)));
        c*=mix(vec3(1.),contact,(1.-.7*direct)*(1.-.45*smoothstep(.6,3.,coc)));
        if(shaftStrength>.5) c+=joined(air,distanceToLens);
        if(detail>.5) c+=hairLight(distanceToLens);
        // An energy-preserving veil from six scales, narrow at the filament
        // and wide enough to wrap the figure in the light of the window.
        if(glow>0.) c=mix(c,texture2D(bloom,uv0).rgb*vec3(1.08,1.,.88),min(.6,.13*glow));
        float vig=dot(uv0-.5,uv0-.5);
        c=filmic(c*gain*(1.07-1.1*vig));
        c+=vec3(.00084,.00066,.00045);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb=mix(gl_FragColor.rgb,cinema(gl_FragColor.rgb),grade);
        gl_FragColor.rgb+=(hash(gl_FragCoord.xy+mod(time,85.))-.5)*.011;
      }`,
      }),
    ),
  )
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    const k = Math.min(dpr * film.quality, 2560 / innerWidth, 1600 / innerHeight)
    const w = Math.max(2, Math.round((innerWidth * k) / 2) * 2),
      h = Math.max(2, Math.round((innerHeight * k) / 2) * 2)
    renderer.setSize(w, h, false)
    rt.samples = film.quality < 1 ? 0 : film.quality > 1 ? 4 : 2
    rt.setSize(w, h)
    uniforms.px.value.set(1 / w, 1 / h)
    atmosphere.resize(w, h)
    uniforms.halfPx.value.set(1 / Math.ceil(w / 2), 1 / Math.ceil(h / 2))
    cam.aspect = w / h
  }
  resize()
  return {
    resize,
    /** Compiles every material in parallel, for the format of the scene target. */
    async prepare() {
      renderer.setRenderTarget(rt)
      const ready = renderer.compileAsync(scene, cam)
      renderer.setRenderTarget(null)
      await ready
    },
    render(time: number, focus: number) {
      // This matrix reconstructs the camera ray in world space even with
      // an asymmetric frustum, e.g. open wardrobe or recording controls.
      const setup = setups.get(scene)
      if (setup) {
        uniforms.center.value.copy(setup.subject)
        uniforms.glint.value.copy(setup.radiance)
        uniforms.projected.value.copy(setup.accent).transformDirection(cam.matrixWorldInverse)
      }
      uniforms.cameraRay.value.extractRotation(cam.matrixWorld).multiply(cam.projectionMatrixInverse)
      uniforms.glow.value = film.bloom
      uniforms.grade.value = film.grade
      uniforms.shadowTint.value.setRGB(...toes[film.mood])
      uniforms.highlightTint.value.setRGB(...shoulders[film.mood])
      uniforms.detail.value = film.quality < 1 ? 0 : 1
      uniforms.viewHeight.value = 2 / cam.projectionMatrix.elements[5]
      uniforms.focus.value = film.focus || focus
      uniforms.aperture.value = (film.blur * 0.18 * rt.height) / 850
      uniforms.gain.value = film.exposure
      uniforms.time.value = Math.floor(time * 20)
      renderer.setRenderTarget(rt)
      renderer.render(scene, cam)
      const lit =
        setup &&
        atmosphere.render(
          uniforms.cameraRay.value,
          setup.air,
          time,
          film.particles ? film.volume : 0,
          film.quality,
          film.bloom > 0,
        )
      uniforms.shaftStrength.value = lit ? 1 : 0
      renderer.setRenderTarget(null)
      renderer.render(post, lens)
    },
  }
}
