import * as T from 'three'

// Screen-space passes between the scene and the lens: single scattering in
// the air, horizon-based ambient occlusion and a multi-scale bloom.
export const LAMPS = 9
export type Air = {
  sun: T.DirectionalLight
  /** Position and reach in metres. */
  lamps: T.Vector4[]
  /** Radiant intensity in RGB. W is 0 for a bare bulb, 1 for a shade open at both ends, 2 for a spot. */
  power: T.Vector4[]
}

const vertexShader = 'varying vec2 uv0; void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}'
const common = `
  varying vec2 uv0;
  uniform vec2 planes;
  float linearDepth(float z){return planes.x*planes.y/(planes.y-z*(planes.y-planes.x));}
  // Explicit LOD keeps Direct3D from unrolling every loop for derivatives.
  // Ordered 4x4 pattern. The blur covers exactly one cell, so the sixteen
  // offsets average out and no temporal noise reaches a recording.
  float bayer(vec2 p){
    vec2 a=mod(floor(p),2.),b=mod(floor(p*.5),2.);
    return (4.*mod(2.*a.x+3.*a.y,4.)+mod(2.*b.x+3.*b.y,4.)+.5)/16.;
  }`

export function createAtmosphere(renderer: T.WebGLRenderer, photo: T.WebGLRenderTarget, cam: T.PerspectiveCamera) {
  const type = photo.texture.type
  const target = (filter: T.MagnificationTextureFilter) =>
    new T.WebGLRenderTarget(2, 2, { type, depthBuffer: false, minFilter: filter, magFilter: filter })
  const air = [target(T.NearestFilter), target(T.NearestFilter)]
  const shade = [target(T.NearestFilter), target(T.NearestFilter)]
  const LEVELS = 6
  const down = Array.from({ length: LEVELS }, () => target(T.LinearFilter))
  const up = Array.from({ length: LEVELS - 1 }, () => target(T.LinearFilter))
  const planes = { value: new T.Vector2(cam.near, cam.far) },
    cameraRay = { value: new T.Matrix4() },
    depth = { value: photo.depthTexture }
  const stage = new T.Scene(),
    lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    quad = new T.Mesh<T.PlaneGeometry, T.ShaderMaterial>(new T.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  stage.add(quad)

  function pass(uniforms: Record<string, T.IUniform>, fragmentShader: string, defines = {}) {
    return new T.ShaderMaterial({
      uniforms: { planes, ...uniforms },
      defines,
      vertexShader,
      fragmentShader: common + fragmentShader,
      depthTest: false,
      depthWrite: false,
    })
  }
  function draw(material: T.ShaderMaterial, to: T.WebGLRenderTarget) {
    quad.material = material
    renderer.setRenderTarget(to)
    renderer.render(stage, lens)
  }

  const scatter = pass(
    {
      depth,
      cameraRay,
      eye: { value: cam.position },
      shadow: { value: null },
      shadowMatrix: { value: new T.Matrix4() },
      sunPath: { value: new T.Vector3() },
      sunlight: { value: new T.Color() },
      lamps: { value: Array.from({ length: LAMPS }, () => new T.Vector4()) },
      power: { value: Array.from({ length: LAMPS }, () => new T.Vector4()) },
      density: { value: 0.03 },
      steps: { value: 20 },
      time: { value: 0 },
    },
    `
    #include <packing>
    uniform sampler2D depth,shadow;
    uniform mat4 cameraRay,shadowMatrix;
    uniform vec3 eye,sunPath,sunlight;
    uniform vec4 lamps[LAMPS],power[LAMPS];
    uniform float density,time;
    uniform int steps;

    // Henyey-Greenstein. Dust scatters mostly forward, toward the camera
    // that faces the window.
    float phase(float mu,float g){
      float k=1.+g*g-2.*g*mu;
      return .0795775*(1.-g*g)/(k*sqrt(k));
    }
    // Slow swirls of dust from three crossed waves, without a noise lookup.
    float cloud(vec3 p){
      p+=.8*sin(p.yzx*1.7+1.3);
      return .5+.5*sin(p.x*1.9)*sin(p.y*2.3+.7)*sin(p.z*2.1+2.);
    }
    float lit(vec3 p){
      vec4 q=shadowMatrix*vec4(p,1.);
      vec3 s=q.xyz/q.w;
      if(any(lessThan(s,vec3(0.)))||any(greaterThan(s,vec3(1.)))) return 0.;
      return step(s.z-.0015,unpackRGBAToDepth(textureLod(shadow,s.xy,0.)));
    }
    void main(){
      float z=linearDepth(textureLod(depth,uv0,0.).r);
      vec3 ray=(cameraRay*vec4(2.*uv0-1.,1.,1.)).xyz;
      float stretch=length(ray);
      vec3 dir=ray/stretch;
      float end=min(z*stretch,13.);
      // The air belongs to the room. Stop the march at the glass.
      if(dir.x<-.0001) end=min(end,max(0.,(-4.98-eye.x)/dir.x));
      float jitter=bayer(gl_FragCoord.xy);
      vec3 light=vec3(0.);
      if(sunlight.r+sunlight.b>.001){
        float dt=end/float(steps),sum=0.;
        for(int i=0;i<steps;i++){
          float t=(float(i)+jitter)*dt;
          vec3 p=eye+dir*t;
          float beam=lit(p);
          if(beam>0.){
            float dust=.55+.9*cloud(p*2.3+vec3(time*.05,-time*.03,time*.04));
            sum+=dust*exp(-density*t);
          }
        }
        light+=sunlight*sum*dt*phase(dot(dir,sunPath),.58);
      }
      // Sampling by angle around each lamp concentrates steps near the bulb.
      for(int k=0;k<LAMPS;k++){
        vec3 to=lamps[k].xyz-eye;
        float reach=lamps[k].w,mid=dot(to,dir);
        float gap=sqrt(max(1e-4,dot(to,to)-mid*mid));
        if(gap>=reach||power[k].r<=0.) continue;
        float half_=sqrt(reach*reach-gap*gap);
        float a=max(0.,mid-half_),b=min(end,mid+half_);
        if(b<=a) continue;
        float ta=atan((a-mid)/gap),tb=atan((b-mid)/gap),glow=0.;
        for(int i=0;i<5;i++){
          float t=gap*tan(mix(ta,tb,(float(i)+jitter)/5.));
          vec3 v=eye+dir*(mid+t)-lamps[k].xyz;
          float d=length(v),fade=1.-d*d/(reach*reach);
          float down=-v.y/d,cone=1.;
          if(power[k].w>1.5) cone=smoothstep(.77,.95,down);
          else if(power[k].w>.5) cone=.06+smoothstep(.62,.86,abs(down));
          // Near the filament, the bulb itself has a finite radius.
          glow+=cone*fade*fade*phase(dot(dir,-v/d),.25)*(d*d/(d*d+.012));
        }
        light+=power[k].rgb*glow*(tb-ta)/(5.*gap);
      }
      gl_FragColor=vec4(light*density,z);
    }`,
    { LAMPS },
  )

  // GTAO: search the highest horizon on both sides of each slice and integrate
  // the visible arc against the cosine around the normal.
  const occlusion = pass(
    { depth, view: { value: new T.Vector4() }, px: { value: new T.Vector2() } },
    `
    uniform sampler2D depth;
    uniform vec4 view;
    uniform vec2 px;
    vec3 at(vec2 uv){
      float z=linearDepth(textureLod(depth,uv,0.).r);
      return vec3((uv*2.-1.)*view.xy*z+view.zw*z,-z);
    }
    float arc(float h,float n){return .25*(-cos(2.*h-n)+cos(n)+2.*h*sin(n));}
    void main(){
      vec3 p=at(uv0);
      if(-p.z>12.){gl_FragColor=vec4(1.,0.,0.,-p.z);return;}
      // The closer neighbour lies on the same surface at a silhouette.
      vec3 r=at(uv0+vec2(px.x,0.))-p,l=p-at(uv0-vec2(px.x,0.));
      vec3 t=at(uv0+vec2(0.,px.y))-p,b=p-at(uv0-vec2(0.,px.y));
      vec3 normal=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
      vec3 v=normalize(-p);
      const float radius=.42;
      vec2 extent=min(vec2(.22),radius/(-p.z*2.*view.xy));
      float jitter=bayer(gl_FragCoord.xy),other=fract(jitter*7.+.31),sum=0.;
      for(int s=0;s<2;s++){
        float phi=(float(s)+jitter)*1.5707963;
        vec3 omega=vec3(cos(phi),sin(phi),0.);
        vec3 plane=omega-v*dot(omega,v);
        vec3 axis=normalize(cross(plane,v));
        vec3 flat_=normal-axis*dot(normal,axis);
        float len=max(1e-4,length(flat_));
        float n=sign(dot(plane,flat_))*acos(clamp(dot(flat_,v)/len,-1.,1.));
        vec2 horizon=vec2(cos(n+1.5707963),cos(n-1.5707963));
        vec2 low=horizon;
        for(int j=0;j<4;j++){
          float q=(float(j)+.25+.75*other)/4.;
          vec2 offset=omega.xy*extent*q*q+omega.xy*px*1.2;
          vec3 a=at(uv0+offset)-p,c=at(uv0-offset)-p;
          float da=length(a),dc=length(c);
          horizon.x=max(horizon.x,mix(dot(a,v)/da,low.x,smoothstep(radius*.35,radius,da)));
          horizon.y=max(horizon.y,mix(dot(c,v)/dc,low.y,smoothstep(radius*.35,radius,dc)));
        }
        float ha=acos(clamp(horizon.x,-1.,1.)),hc=-acos(clamp(horizon.y,-1.,1.));
        ha=n+min(ha-n,1.5707963);
        hc=n+max(hc-n,-1.5707963);
        sum+=len*(arc(ha,n)+arc(hc,n));
      }
      gl_FragColor=vec4(clamp(sum/2.,0.,1.),0.,0.,-p.z);
    }`,
  )

  const soften = pass(
    { source: { value: null }, px: { value: new T.Vector2() } },
    `
    uniform sampler2D source;
    uniform vec2 px;
    void main(){
      vec4 mid=textureLod(source,uv0,0.);
      vec3 total=vec3(0.);float weight=0.;
      for(int y=0;y<4;y++) for(int x=0;x<4;x++){
        vec4 s=texture2D(source,uv0+px*(vec2(x,y)-1.));
        float w=exp(-abs(s.a-mid.a)*22./mid.a)+1e-4;
        total+=s.rgb*w;weight+=w;
      }
      gl_FragColor=vec4(total/weight,mid.a);
    }`,
  )

  const shrink = pass(
    { source: { value: null }, haze: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } },
    `
    uniform sampler2D source,haze;
    uniform vec2 px;
    uniform float first;
    vec3 tap(float x,float y){
      vec2 uv=uv0+px*vec2(x,y);
      vec3 c=textureLod(source,uv,0.).rgb;
      if(first>.5){
        // Weight by inverse brightness so subpixel glints do not flicker.
        c=any(isnan(c))||any(isinf(c))?vec3(0.):clamp(c+textureLod(haze,uv,0.).rgb,0.,24.);
        c/=1.+max(c.r,max(c.g,c.b))*.35;
      }
      return c;
    }
    void main(){
      vec3 c=tap(0.,0.)*.125;
      c+=(tap(-1.,-1.)+tap(1.,-1.)+tap(-1.,1.)+tap(1.,1.))*.125;
      c+=(tap(-2.,0.)+tap(2.,0.)+tap(0.,-2.)+tap(0.,2.))*.0625;
      c+=(tap(-2.,-2.)+tap(2.,-2.)+tap(-2.,2.)+tap(2.,2.))*.03125;
      if(first>.5) c/=max(.2,1.-.35*max(c.r,max(c.g,c.b)));
      gl_FragColor=vec4(c,1.);
    }`,
  )
  const widen = pass(
    {
      source: { value: null },
      sharp: { value: null },
      px: { value: new T.Vector2() },
      spread: { value: 0.6 },
    },
    `
    uniform sampler2D source,sharp;
    uniform vec2 px;
    uniform float spread;
    vec3 tap(float x,float y){return textureLod(source,uv0+px*vec2(x,y),0.).rgb;}
    void main(){
      vec3 c=tap(0.,0.)*4.+2.*(tap(-1.,0.)+tap(1.,0.)+tap(0.,-1.)+tap(0.,1.));
      c+=tap(-1.,-1.)+tap(1.,-1.)+tap(-1.,1.)+tap(1.,1.);
      gl_FragColor=vec4(mix(textureLod(sharp,uv0,0.).rgb,c/16.,spread),1.);
    }`,
  )

  return {
    air: air[1].texture,
    shade: shade[1].texture,
    bloom: up[0].texture,
    resize(w: number, h: number) {
      const hw = Math.ceil(w / 2),
        hh = Math.ceil(h / 2)
      for (const t of [...air, ...shade]) t.setSize(hw, hh)
      down.forEach((t, i) => {
        const a = Math.max(2, Math.round(w / 2 ** (i + 1))),
          b = Math.max(2, Math.round(h / 2 ** (i + 1)))
        t.setSize(a, b)
        up[i]?.setSize(a, b)
      })
    },
    render(ray: T.Matrix4, setup: Air, time: number, volume: number, quality: number, bloom: boolean) {
      cameraRay.value.copy(ray)
      const u = scatter.uniforms
      const map = setup.sun.shadow.map
      const active = volume > 0 && !!map
      if (active) {
        u.shadow.value = map!.texture
        u.shadowMatrix.value.copy(setup.sun.shadow.matrix)
        u.sunPath.value.copy(setup.sun.position).sub(setup.sun.target.position).normalize()
        u.sunlight.value.copy(setup.sun.color).multiplyScalar(setup.sun.intensity * 0.3)
        setup.lamps.forEach((lamp, i) => u.lamps.value[i].copy(lamp))
        setup.power.forEach((power, i) => u.power.value[i].copy(power))
        u.density.value = 0.03 * volume
        u.steps.value = quality < 1 ? 12 : quality > 1 ? 32 : 20
        u.time.value = time
        draw(scatter, air[0])
        soften.uniforms.source.value = air[0].texture
        soften.uniforms.px.value.set(1 / air[0].width, 1 / air[0].height)
        draw(soften, air[1])
      }
      if (quality >= 1) {
        const m = cam.projectionMatrix.elements
        occlusion.uniforms.view.value.set(1 / m[0], 1 / m[5], m[8] / m[0], m[9] / m[5])
        occlusion.uniforms.px.value.set(1 / photo.width, 1 / photo.height)
        draw(occlusion, shade[0])
        soften.uniforms.source.value = shade[0].texture
        soften.uniforms.px.value.set(1 / shade[0].width, 1 / shade[0].height)
        draw(soften, shade[1])
      }
      if (bloom) {
        let from: T.WebGLRenderTarget = photo
        shrink.uniforms.haze.value = active ? air[1].texture : BLACK
        down.forEach((to, i) => {
          shrink.uniforms.source.value = from.texture
          shrink.uniforms.px.value.set(1 / from.width, 1 / from.height)
          shrink.uniforms.first.value = i ? 0 : 1
          draw(shrink, to)
          from = to
        })
        for (let i = LEVELS - 2; i >= 0; i--) {
          widen.uniforms.source.value = from.texture
          widen.uniforms.sharp.value = down[i].texture
          widen.uniforms.px.value.set(1 / from.width, 1 / from.height)
          draw(widen, up[i])
          from = up[i]
        }
      }
      return active
    },
  }
}
const BLACK = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
BLACK.needsUpdate = true
