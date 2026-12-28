import { createGait } from './gait'
import * as T from 'three'
const V = T.Vector3
export const chairs = [
  { position: new V(3.55, 0, -0.25), angle: -1.25 },
  { position: new V(3.55, 0, 2.15), angle: -1.89 },
]
const obstacles = [
  [-3.81, -2.19, -0.76, 2.06],
  [-4.1, -3, -2.55, -1.45],
  [2.68, 4.55, -1.04, 2.94],
  [4, 4.7, -1.8, -1.1],
  [4, 4.7, 3.1, 3.75],
]
const wall = [-4.51, 4.5, -3, 3.43]
const valid = ({ x, z }: T.Vector3) =>
  x >= wall[0] &&
  x <= wall[1] &&
  z >= wall[2] &&
  z <= wall[3] &&
  !obstacles.some(([l, r, t, b]) => x > l && x < r && z > t && z < b)
function clear(a: T.Vector3, b: T.Vector3) {
  const count = Math.ceil(a.distanceTo(b) * 28),
    pos = new V()
  for (let i = 0; i <= count; i++)
    if (!valid(pos.lerpVectors(a, b, i / Math.max(count, 1)))) return false
  return true
}
function getPath(start: T.Vector3, end: T.Vector3) {
  if (clear(start, end)) return [end]
  const corners = obstacles
    .flatMap(([x0, x1, z0, z1]) =>
      [x0 - 0.05, x1 + 0.05].flatMap((x) => [z0 - 0.05, z1 + 0.05].map((z) => new V(x, 0, z))),
    )
    .filter(valid)
  const points = [start, end, ...corners]
  const dist = points.map((_, i) => (i === 0 ? 0 : Infinity)),
    prev = points.map(() => -1),
    done = new Set<number>()
  while (done.size < points.length) {
    let k = -1,
      d = Infinity
    for (let i = 0; i < points.length; i++)
      if (!done.has(i) && dist[i] < d) {
        k = i
        d = dist[i]
      }
    if (k === -1) break
    if (k === 1) {
      const path: T.Vector3[] = []
      for (let i = k; i > 0; i = prev[i]) path.unshift(points[i])
      return path
    }
    done.add(k)
    points.forEach((p, j) => {
      const len = dist[k] + p.distanceTo(points[k])
      if (!done.has(j) && len < dist[j] && clear(p, points[k])) {
        dist[j] = len
        prev[j] = k
      }
    })
  }
  return []
}
function front(i: number) {
  const { position, angle } = chairs[i]
  return position.clone().add(new V(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(1.04))
}
export const ease = (t: number) => t * t * (3 - 2 * t)
export const deltaAngle = (x: number, y: number) => Math.atan2(Math.sin(y - x), Math.cos(y - x))

export function movement(
  root: T.Group,
  change: (event: 'seating' | 'up' | 'cancel') => void,
  step: () => void,
) {
  let path: T.Vector3[] = [],
    seat = -1,
    progress = 0,
    getUp = false
  const pos = root.position
  const gait = createGait(root, step)
  const pose = { walk: 0, sit: 0, phase: 0, gait: gait.state }
  const heading = new V()
  let speed = 0
  const face = (angle: number, dt: number) => {
    const delta = deltaAngle(root.rotation.y, angle)
    const limit = dt * 4.92
    root.rotation.y += T.MathUtils.clamp(delta * (1 - Math.exp(-12 * dt)), -limit, limit)
    return deltaAngle(root.rotation.y, angle)
  }
  let afterWalk: (() => void) | undefined
  function stand() {
    if (seat < 0) return
    if (progress <= 0) {
      seat = -1
      path = []
      change('cancel')
      return
    }
    if (!getUp) {
      getUp = true
      change('up')
    }
  }
  function walk(target: T.Vector3, after?: () => void) {
    target.y = 0
    if (seat !== -1 || !valid(target)) return false
    path = getPath(pos, target)
    afterWalk = after
    return path.length > 0
  }
  function sit(i: number) {
    if (seat !== -1) {
      stand()
      return
    }
    if (walk(front(i))) seat = i
  }
  function update(dt: number, dir: T.Vector3, turn?: number) {
    if (dt <= 0) return
    const start = pos.clone()
    if (dir.lengthSq() > 0) {
      if (seat >= 0) stand()
      path = []
      afterWalk = undefined
    }
    if (seat >= 0 && !path.length) {
      const chair = chairs[seat]
      progress = T.MathUtils.clamp(progress + dt * (getUp ? -0.57 : 0.56), 0, 1)
      const slide = ease(T.MathUtils.clamp((progress - 0.12) / 0.72, 0, 1))
      pose.sit = ease(T.MathUtils.clamp((progress - 0.43) / 0.54, 0, 1))
      pos.lerpVectors(front(seat), chair.position, slide)
      speed = 0
      face(chair.angle, dt)
      pose.walk = gait.update(dt, Infinity, pose.sit) * (1 - pose.sit)
      pose.phase += (getUp ? 1 : -1) * dt * 6.7
      if (progress === 0 && getUp) {
        seat = -1
        getUp = false
      }
      return
    }
    const destination = path[0]
    const input = destination ? destination.clone().sub(pos) : dir.clone()
    const length = input.length()
    const goal = destination ? length : Infinity
    let request = 0
    if (length > 0.00001) {
      const delta = face(Math.atan2(input.x, input.z), dt)
      const alignment = 1 - T.MathUtils.smoothstep(Math.abs(delta), 0.18, 1.67)
      const pace = destination ? 1.345 : length
      request = Math.min(pace, Math.sqrt(2 * 4.92 * goal)) * alignment
      // Approach marks exactly on the collision-tested polyline.
      // For manual steering the shoulders lead a curved change of course.
      if (destination) heading.copy(input).normalize()
      else
        heading.set(
          Math.sin(root.rotation.y + delta * 0.24),
          0,
          Math.cos(root.rotation.y + delta * 0.24),
        )
    } else if (turn !== undefined) face(turn, dt)
    const rate = request > speed ? 4.95 : 6.85
    speed += T.MathUtils.clamp(request - speed, -dt * rate, dt * rate)
    const v = heading.clone().multiplyScalar(Math.min(goal, dt * speed))
    if (destination) pos.add(v)
    else {
      if (valid(pos.clone().setX(pos.x + v.x))) pos.x += v.x
      if (valid(pos.clone().setZ(pos.z + v.z))) pos.z += v.z
    }
    if (destination && pos.distanceTo(destination) < 0.003) {
      pos.copy(destination)
      path.shift()
      if (!path.length) {
        speed = 0
        if (seat >= 0) change('seating')
        const cb = afterWalk
        afterWalk = undefined
        cb?.()
      }
    }
    const dist = pos.distanceTo(start)
    if (dist < 0.000001) speed = 0
    const remaining = destination
      ? pos.distanceTo(destination)
      : length > 0
        ? Infinity
        : speed ** 2 / 13.7
    pose.walk = gait.update(dt, remaining, 0, request)
    pose.phase += dist * 5.12
  }
  function nearest() {
    return pos.distanceTo(front(0)) < pos.distanceTo(front(1)) ? 0 : 1
  }
  function reset() {
    path = []
    afterWalk = undefined
    getUp = false
    seat = -1
    progress = 0
    pose.sit = 0
    pose.walk = 0
    speed = 0
    gait.reset()
  }
  function cancel() {
    if (seat < 0 || !progress) {
      path = []
      afterWalk = undefined
      seat = -1
    }
  }
  return {
    pose,
    walk,
    sit,
    reset,
    update,
    stand,
    nearest,
    cancel,
    get seat() {
      return seat
    },
    get moving() {
      return path.length > 0
    },
    get sitting() {
      return progress > 0.99 && !getUp
    },
    get rising() {
      return getUp
    },
  }
}
