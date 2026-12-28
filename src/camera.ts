import * as T from 'three'
import { ease, deltaAngle } from './movement'
const V = T.Vector3,
  clamp = T.MathUtils.clamp
export const shots = [
  'Salão principal',
  'Terceira pessoa',
  'Retrato',
  'Gravata',
  'Entrevista',
  'Câmera livre',
  'Tripé',
]
type Frame = { pos: T.Vector3; q: T.Quaternion; mm: number; focus: number }
export type CameraFrame = {
  position: number[]
  rotation: number[]
  mm: number
  focus: number
  blur: number
  auto: boolean
}
type View = Frame & Pick<CameraFrame, 'blur' | 'auto'>
const UP = new V(0, 1, 0)
const { lerp } = T.MathUtils

// For opposing angles a straight dolly can pass through the actor. Plan the
// arc once so that walking during a take never drags the camera off its path.
function getArc(from: View, to: View, actor: T.Vector3) {
  const start = from.pos.clone().sub(actor).setY(0)
  const end = to.pos.clone().sub(actor).setY(0)
  const path = end.clone().sub(start)
  if (path.lengthSq() < 1e-8 || Math.min(from.pos.y, to.pos.y) > 2.12) return
  const t = -start.dot(path) / path.lengthSq()
  if (t <= 0 || t >= 1 || path.multiplyScalar(t).add(start).lengthSq() > 0.72 ** 2) return
  const r0 = start.length(),
    r1 = end.length()
  if (Math.min(r0, r1) < 0.34) return
  const angle = Math.atan2(start.x, start.z)
  let sweep = deltaAngle(angle, Math.atan2(end.x, end.z))
  // Match the movement around the subject to the shortest camera rotation.
  const back = new V(0, 0, 1).applyQuaternion(from.q.clone().slerp(to.q, 0.5))
  if (
    Math.abs(sweep) > 2.65 &&
    back.x * Math.sin(angle + sweep / 2) + back.z * Math.cos(angle + sweep / 2) < 0
  )
    sweep -= Math.sign(sweep) * 2 * Math.PI
  return { center: actor.clone(), angle, sweep, r0, r1 }
}
type Switch = {
  from: View
  to: View
  seconds: number
  elapsed: number
  controlled: boolean
  arc: ReturnType<typeof getArc>
}

export function createRig(cam: T.PerspectiveCamera, actor: T.Group, optics = { focus: 0, blur: 20 }) {
  let mode = 0,
    offset = 0,
    dy = 0,
    pitch = 0,
    h = 1,
    side = 0,
    r = 3
  let lens = 28,
    dist = 3.16,
    focus = 3.16,
    first = true,
    idleOrbit = false
  let fixed = new V(),
    aim = new T.Quaternion(),
    boost = false
  let a: Frame | undefined,
    b: Frame | undefined,
    travel = -1,
    duration = 6
  const dummy = new T.Object3D()
  const trackedTarget = new V()
  let movingAround = false
  const settings = { speed: 1.4, duration: 6, orbitSpeed: 6, follow: true }
  const mm = () => 12 / Math.tan(T.MathUtils.degToRad(cam.fov * 0.5))
  function copy(): Frame {
    return { pos: cam.position.clone(), q: cam.quaternion.clone(), mm: mm(), focus }
  }
  let memory = -1
  let transition: Switch | undefined
  let seated = 0
  const focusAnchor = new V()
  let focusLocked = false

  function current(): View {
    return { ...copy(), focus: optics.focus || focus, blur: optics.blur, auto: optics.focus === 0 }
  }
  function snapshot(): CameraFrame {
    const frame = current()
    return {
      position: frame.pos.toArray(),
      rotation: frame.q.toArray(),
      mm: frame.mm,
      focus: frame.focus,
      blur: frame.blur,
      auto: frame.auto,
    }
  }
  function releaseMemory() {
    memory = -1
    transition = undefined
  }
  function updateSwitch(dt: number) {
    const action = transition!
    const { from, to, seconds, arc } = action
    action.elapsed += dt
    const done = action.elapsed + 1e-9 >= seconds
    const p = done ? 1 : ease(action.elapsed / seconds)
    fixed.lerpVectors(from.pos, to.pos, p)
    if (arc && !done) {
      const a = arc.angle + arc.sweep * p
      const radius = lerp(arc.r0, arc.r1, p)
      fixed.x = clamp(arc.center.x + Math.sin(a) * radius, -4.69, 4.74)
      fixed.z = clamp(arc.center.z + Math.cos(a) * radius, -3.19, 3.57)
    }
    aim.slerpQuaternions(from.q, to.q, p)
    lens = lerp(from.mm, to.mm, p)
    focus = lerp(from.focus, to.focus, p)
    optics.focus = to.auto ? 0 : focus
    optics.blur = lerp(from.blur, to.blur, p)
    cam.position.copy(fixed)
    cam.quaternion.copy(aim)
    cam.fov = 2 * T.MathUtils.radToDeg(Math.atan(12 / lens))
    if (done) {
      transition = undefined
      focusLocked = true
      focusAnchor.copy(actor.position).y += 1.39 - seated * 0.43
    }
  }
  function recall(target: CameraFrame, seconds: number, index: number, controlled = false) {
    const from = current()
    const to: View = {
      pos: new V().fromArray(target.position),
      q: new T.Quaternion().fromArray(target.rotation).normalize(),
      mm: target.mm,
      focus: target.focus,
      blur: target.blur,
      auto: target.auto,
    }
    preset(6)
    first = false
    memory = index
    transition = {
      from,
      to,
      seconds,
      elapsed: 0,
      controlled,
      arc: seconds > 0 ? getArc(from, to, actor.position) : undefined,
    }
    // Apply a cut immediately, including the projection, even if a second
    // command arrives before the next animation frame.
    if (seconds <= 0) {
      updateSwitch(0)
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
    }
  }
  function preset(i: number, sit = 0, theta = actor.rotation.y) {
    releaseMemory()
    if (!first && i < 5) {
      movingAround = true
      cam.getWorldDirection(trackedTarget).multiplyScalar(focus).add(cam.position)
      if (trackedTarget.distanceTo(actor.position) > 2.6) trackedTarget.copy(actor.position).setY(1.16)
    }
    travel = -1
    idleOrbit = false
    mode = i
    side = 0
    dy = 0
    if (i === 0) {
      offset = 0.4
      pitch = 0.133
      h = 0.995
      r = 3.2
      side = -0.57
      lens = 26.8
    } else if (i === 1) {
      offset = theta + Math.PI
      pitch = 0.175
      h = 1.2
      r = 2.13
      lens = 26
      side = -0.27
    } else if (i === 2) {
      offset = theta + 0.22
      pitch = 0.06
      h = 1.411
      r = 1.93
      lens = 45
    } else if (i === 3) {
      offset = theta - 0.05
      pitch = 0.076
      h = 1.406
      r = 1.79
      lens = 39
    } else if (i === 4) {
      offset = sit ? theta + (Math.cos(theta) < 0 ? 0.431 : 0.325) : theta + 0.35
      pitch = sit ? 0.064 : 0.106
      h = sit ? 1.33 : 1.318
      r = 2.39
      side = sit ? (Math.cos(theta) < 0 ? -0.343 : 0.343) : -0.2
      lens = sit ? 42 : 35
    } else {
      fixed.copy(cam.position)
      aim.copy(cam.quaternion)
      lens = mm()
    }
  }
  function reset(i = 0) {
    preset(i)
    if (i === 0) first = true
  }
  function drag(x: number, y: number, pan = false) {
    releaseMemory()
    travel = -1
    if (mode >= 5) {
      const e = new T.Euler().setFromQuaternion(aim, 'YXZ')
      if (pan) {
        fixed.add(new V(-x * 0.003, y * 0.003, 0).applyQuaternion(aim))
      } else {
        e.y -= x * 0.004
        e.x = clamp(e.x - y * 0.004, -1.5, 1.5)
        aim.setFromEuler(e)
      }
    } else if (pan) {
      side = clamp(side - x * r * 0.0016, -2.5, 2.5)
      dy = clamp(dy + y * r * 0.0015, -1.55, 1.8)
    } else {
      offset -= x * 0.006
      pitch = clamp(pitch + y * 0.005, -0.88, 1.25)
    }
  }
  function zoom(delta: number) {
    releaseMemory()
    travel = -1
    if (mode >= 5) lens = clamp(lens * Math.exp(-delta * 0.001), 16, 115)
    else r = clamp(r * Math.exp(delta * 0.001), 0.51, 6.75)
  }
  function save(which: 'a' | 'b') {
    if (which === 'a') a = copy()
    else b = copy()
  }
  function play() {
    if (!a || !b) return false
    preset(6)
    duration = settings.duration
    travel = 0
    return true
  }
  function update(dt: number, sit: number, keys: Set<string>, panel: HTMLElement, recording = false) {
    seated = sit
    const portrait = innerWidth <= 650 && innerHeight > 560
    const v = actor.position
    if (memory >= 0) {
      if (transition) {
        if (!transition.controlled) updateSwitch(dt)
      } else if (optics.focus === 0) {
        // Reproduce the saved focal plane, then resume autofocus when the
        // subject moves. The tripod position and lens stay put.
        const subject = new V(v.x, 1.39 - sit * 0.43, v.z)
        if (focusAnchor.distanceToSquared(subject) > 1e-8) focusLocked = false
        if (!focusLocked)
          focus = T.MathUtils.damp(focus, Math.max(0.05, cam.position.distanceTo(subject)), 7.2, dt)
      }
      return project(panel, recording, portrait)
    }
    let snap = first
    if (travel >= 0 && a && b) {
      snap = true
      const p = ease(clamp(travel / duration, 0, 1))
      fixed.lerpVectors(a.pos, b.pos, p)
      aim.slerpQuaternions(a.q, b.q, p)
      lens = T.MathUtils.lerp(a.mm, b.mm, p)
      travel = travel >= duration ? -1 : travel + dt
    } else if (mode === 5) {
      const k = (code: string) => Number(keys.has(code))
      const d = new V(k('KeyD') - k('KeyA'), 0, k('KeyS') - k('KeyW')).applyQuaternion(aim)
      d.y += k('KeyE') - k('KeyQ')
      boost = keys.has('ShiftLeft') || keys.has('ShiftRight')
      fixed.addScaledVector(d.normalize(), settings.speed * dt * (boost ? 2 : 0.8))
    }
    const pos = new V(),
      q = new T.Quaternion(),
      acquire = 1 - Math.exp(-dt * 7.2)
    if (mode <= 4) {
      if (idleOrbit) offset += dt * T.MathUtils.degToRad(settings.orbitSpeed)
      const u = new V(Math.sin(offset), 0, Math.cos(offset))
      const right = new V(Math.cos(offset), 0, -Math.sin(offset))
      const h0 = clamp(h + dy - sit * (mode === 0 ? 0.28 : 0.425), 0.06, 3.4)
      const center = new V(v.x, h0, v.z)
      const target = center.clone().addScaledVector(right, side * (portrait ? 0.32 : 1))
      const direction = u.multiplyScalar(Math.cos(pitch))
      direction.y = Math.sin(pitch)
      pos.copy(center).addScaledVector(direction, r)
      const width = mode === 0 ? 1 : mode === 1 ? 0.99 : mode === 4 ? 0.84 : 0.6
      const bounds = [
        [-4.58, 4.62],
        [0.14, 3.35],
        [-3.12, 3.52],
      ]
      let safe = r
      // Pull the camera towards the subject at walls instead of travelling through a wall.
      for (let k = 0; k < 3; k++) {
        const d = direction.getComponent(k)
        if (Math.abs(d) > 0.0001)
          safe = Math.min(safe, (bounds[k][Number(d > 0)] - center.getComponent(k)) / d)
      }
      safe = clamp(safe, 0.4, r)
      pos.copy(center).addScaledVector(direction, safe)
      const framing = clamp(safe / r, 0.18, 1)
      if (framing < 1) target.lerp(center, 1 - framing)
      if (safe < r * 0.71 && mode !== 3) target.y = Math.max(target.y, 1.31 - 0.42 * sit)
      dummy.position.copy(pos)
      dummy.lookAt(target)
      if (movingAround && !snap) {
        const current = new V().subVectors(cam.position, v)
        const dest = new V().subVectors(pos, v)
        const startAngle = Math.atan2(current.x, current.z),
          angle = deltaAngle(startAngle, Math.atan2(dest.x, dest.z))
        const azimuth = startAngle + angle * acquire
        const radius = T.MathUtils.lerp(
          Math.hypot(current.x, current.z),
          Math.hypot(dest.x, dest.z),
          acquire,
        )
        const orbitPos = new V(
          v.x + Math.sin(azimuth) * radius,
          T.MathUtils.lerp(cam.position.y, pos.y, acquire),
          v.z + Math.cos(azimuth) * radius,
        )
        orbitPos.clamp(new V(-4.58, 0.14, -3.12), new V(4.62, 3.35, 3.52))
        trackedTarget.lerp(target, acquire)
        dummy.position.copy(orbitPos)
        dummy.lookAt(trackedTarget)
        cam.position.copy(orbitPos)
        cam.quaternion.copy(dummy.quaternion).multiply(new T.Quaternion().setFromAxisAngle(UP, Math.PI))
        if (Math.abs(angle) < 0.04 && orbitPos.distanceTo(pos) < 0.07) movingAround = false
        pos.copy(orbitPos)
      } else movingAround = false
      q.copy(dummy.quaternion).multiply(new T.Quaternion().setFromAxisAngle(UP, Math.PI))
      dist = Math.max(0.25, safe - (mode === 3 ? 0.13 : 0.05))
      cam.fov = T.MathUtils.lerp(
        cam.fov,
        2 *
          T.MathUtils.radToDeg(
            Math.atan(12 / (lens * clamp(framing, 0.57, 1) * Math.min(1, cam.aspect / width))),
          ),
        snap ? 1 : acquire,
      )
    } else {
      fixed.clamp(new V(-4.69, 0.1, -3.19), new V(4.74, 3.38, 3.57))
      pos.copy(fixed)
      q.copy(aim)
      dist = pos.distanceTo(new V(v.x, 1.39 - sit * 0.43, v.z))
      cam.fov = T.MathUtils.lerp(
        cam.fov,
        2 * T.MathUtils.radToDeg(Math.atan(12 / lens)),
        snap ? 1 : acquire,
      )
    }
    focus = T.MathUtils.lerp(focus, dist, snap ? 1 : acquire)
    cam.position.lerp(pos, snap ? 1 : acquire)
    cam.quaternion.slerp(q, snap ? 1 : acquire)
    return project(panel, recording, portrait)
  }
  function project(panel: HTMLElement, recording: boolean, portrait: boolean) {
    const open = !recording && !panel.hidden
    const w = innerWidth,
      ht = innerHeight
    const dx = open && !portrait ? panel.offsetWidth * 0.5 : 0,
      dyView = open && portrait ? panel.offsetHeight * 0.48 : 0
    cam.setViewOffset(w, ht, dx, dyView, w, ht)
    cam.updateMatrixWorld()
    first = false
    return focus
  }
  function centerActor() {
    preset(2)
    if (actor.position.z > 2.05 || actor.position.x > 3.75 || actor.position.x < -3.75) {
      offset = Math.atan2(-actor.position.x, -actor.position.z)
    }
    return offset - 0.09
  }
  reset()
  return {
    update,
    snapshot,
    recall,
    advanceRecall(dt: number) {
      if (transition?.controlled) updateSwitch(dt)
    },
    releaseMemory,
    get memory() {
      return memory
    },
    get switching() {
      return !!transition
    },
    get progress() {
      return transition ? transition.elapsed / transition.seconds : 1
    },
    drag,
    zoom,
    save,
    play,
    settings,
    preset,
    reset,
    centerActor,
    get mode() {
      return mode
    },
    get lens() {
      return Math.round(lens)
    },
    set lens(v: number) {
      releaseMemory()
      lens = v
    },
    get angle() {
      return offset
    },
    get orbit() {
      return idleOrbit
    },
    set orbit(v: boolean) {
      releaseMemory()
      idleOrbit = v
    },
    get height() {
      return mode >= 5 ? fixed.y : h + dy
    },
    set height(n: number) {
      releaseMemory()
      if (mode >= 5) fixed.y = n
      else dy = n - h
    },
    get hasA() {
      return !!a
    },
    get hasB() {
      return !!b
    },
    get playing() {
      return travel >= 0
    },
    get focus() {
      return focus
    },
  }
}
