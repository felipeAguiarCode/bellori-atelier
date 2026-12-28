import { Group, MathUtils, Vector3 } from 'three'

const { abs, sin, cos, PI, min, max, atan2, hypot, sqrt } = Math
const { damp, clamp, lerp, smoothstep } = MathUtils
const angle = (a: number, b: number) => atan2(sin(b - a), cos(b - a))
const sole = () => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, planted: true })
type Sole = ReturnType<typeof sole>

export type Gait = {
  feet: Sole[]
  stride: number
  sway: number
  bob: number
  turn: number
  pace: number
  momentum: number
  active: boolean
}

// Offsets are measured at the flat sole. While rolling through the heel
// or ball of the foot we keep that point, not the ankle, on the floor.
function rock(shoe: Sole, pitch: number, lift: number) {
  const pivot = pitch > 0 ? 0.212 : -0.069
  const roll = pivot * (1 - cos(pitch))
  shoe.x += roll * sin(shoe.yaw)
  shoe.z += roll * cos(shoe.yaw)
  shoe.y = lift + pivot * sin(pitch)
  shoe.pitch = pitch
}

function contact(side: number) {
  return { side, anchor: new Vector3(), heading: 0 }
}

export function createGait(root: Group, sound: () => void) {
  const feet = [contact(-1), contact(1)]
  const state: Gait = {
    feet: [sole(), sole()],
    stride: 0,
    sway: 0,
    bob: 0,
    turn: 0,
    pace: 0,
    momentum: 0,
    active: false,
  }
  const origin = new Vector3(),
    goal = new Vector3(),
    aim = new Vector3()
  const velocity = new Vector3(),
    last = new Vector3()
  let yaw = 0,
    speed = 0,
    initial = true
  let swing = -1,
    elapsed = 0,
    duration = 0,
    heading = 0,
    goalHeading = 0
  let next = 0,
    weight = 0,
    launch = 0,
    height = 0,
    effort = 0
  function target(out: Vector3, index: number, moving: number) {
    const lateral = feet[index].side * lerp(0.118, 0.089, moving)
    const fore = feet[index].side * 0.031 * (1 - moving)
    return out
      .copy(root.position)
      .add(new Vector3(lateral * cos(yaw) + fore * sin(yaw), 0, fore * cos(yaw) - lateral * sin(yaw)))
  }
  function reset() {
    initial = true
    swing = -1
    elapsed = speed = weight = effort = 0
    velocity.setScalar(0)
    state.active = false
    state.stride = state.sway = state.bob = state.turn = state.momentum = state.pace = 0
  }
  function init() {
    yaw = root.rotation.y
    last.copy(root.position)
    feet.forEach((f, i) => {
      target(f.anchor, i, 0)
      f.heading = yaw + f.side * 0.112
    })
    initial = false
  }

  function update(dt: number, stopIn: number, seated: number, targetSpeed = 0) {
    if (initial || last.distanceTo(root.position) > 0.43) init()
    const spin = angle(yaw, root.rotation.y) / Math.max(0.00001, dt)
    yaw = root.rotation.y
    const raw = root.position
      .clone()
      .sub(last)
      .multiplyScalar(1 / max(dt, 0.00001))
    last.copy(root.position)
    const ds = raw.length()
    const driving = ds > 0.048 && seated < 0.8
    const pivoting = abs(spin) > 0.36 && seated < 0.8
    const forward = raw.x * sin(yaw) + raw.z * cos(yaw)
    const backward = forward < -0.04
    state.momentum = damp(state.momentum, clamp(((ds - speed) / max(dt, 1e-4)) * 0.17, -1, 1), 8, dt)
    speed = ds
    velocity.lerp(raw, 1 - Math.exp(-22 * dt))
    state.turn = damp(state.turn, clamp(spin / 4.7, -1, 1), 10, dt)
    state.pace = damp(state.pace, clamp(ds / 1.29, 0, 1.42), 9, dt)
    const pace = clamp(ds / 1.29, 0, 1)
    // Lifting just one foot for small heading corrections eliminates the
    // simultaneous spin of both soles when turning toward a camera mark.
    if (swing === -1 && seated < 0.8) {
      const error = feet.map(
        (f, i) =>
          f.anchor.distanceTo(target(aim, i, 0)) + 0.071 * abs(angle(f.heading, yaw + f.side * 0.112)),
      )
      if (driving || pivoting || max(...error) > 0.021) {
        const fromRest = !state.active || weight < 0.1
        if (!driving && !pivoting) next = error[0] > error[1] ? 0 : 1
        else if (fromRest && pivoting) next = spin > 0 ? 1 : 0
        swing = next
        const f = feet[swing]
        origin.copy(f.anchor)
        heading = f.heading
        elapsed = 0
        const cadence = clamp(0.666 - 0.143 * ds, 0.384, 0.545)
        duration = driving ? (fromRest ? 0.337 : cadence) : 0.287
        if (backward) duration = min(0.35, duration)
        if (Number.isFinite(stopIn) && stopIn < 0.25) duration = min(duration, 0.319)
        effort = driving ? 1 : pivoting ? 0.68 : clamp(error[swing] * 2.25, 0.23, 0.85)
        if (pivoting) duration = min(duration, 0.34 - 0.021 * min(abs(spin), 5))
        launch = max(0, state.feet[swing].pitch)
        height = driving ? 0.028 + 0.018 * pace : 0.031
        if (!pivoting && !driving) height = min(height, 0.014 + error[swing] * 0.068)
      }
    }

    let transfer = 0
    const playing = swing >= 0
    if (playing) {
      const f = feet[swing]
      // Replan the landing while the foot is airborne. The final contact
      // freezes in world coordinates until the opposite leg takes the load.
      const remaining = duration - elapsed
      const facing = yaw + clamp(spin * remaining * 0.68, -0.58, 0.58)
      const lead = backward ? 0.125 : clamp(0.241 - ds * 0.03, 0.174, 0.231)
      const offset = driving ? min(remaining + lead, stopIn / max(0.01, velocity.length())) : 0
      target(aim, swing, pace)
      // Anticipate acceleration before toe-off. The first stride of a
      // brisk walk otherwise lands too close to the pelvis.
      const acceleration = clamp(targetSpeed - ds, 0, remaining * 3.6)
      const prediction = velocity.clone()
      if (driving && !backward && targetSpeed > ds && abs(spin) < 1.75)
        prediction.copy(raw).setLength(ds + acceleration)
      aim.addScaledVector(prediction, offset)
      const aimHeading = facing + f.side * lerp(0.112, 0.065, pace)
      if (elapsed === 0) {
        goal.copy(aim)
        goalHeading = aimHeading
      } else {
        const k = (1 - Math.exp(-dt * 24)) * (1 - smoothstep(elapsed / duration, 0.57, 0.94))
        goal.lerp(aim, k)
        goalHeading += k * angle(goalHeading, aimHeading)
      }
      const support = feet[1 - swing].anchor
      const rear = (root.position.x - support.x) * sin(yaw) + (root.position.z - support.z) * cos(yaw)
      elapsed += dt * (1 + 0.8 * smoothstep(rear, 0.385, 0.476))
      const u = clamp(elapsed / duration, 0, 1)
      const t = smoothstep(u, 0.034, 0.987)
      f.anchor.lerpVectors(origin, goal, t)
      // Steer the moving shoe around the supporting shoe in the plane
      // of the floor. Never move the load-bearing foot to fix a turn.
      const dx = f.anchor.x - support.x,
        dz = f.anchor.z - support.z
      const cx = cos(yaw),
        cz = -sin(yaw)
      const side = f.side * (dx * cx + dz * cz)
      const along = abs(dz * cx - dx * cz)
      const width = 0.166 * (1 - smoothstep(along, 0.136, 0.331))
      const spread = max(0, width - side) * (1 - smoothstep(along, 0.233, 0.364))
      f.anchor.x += f.side * cx * spread
      f.anchor.z += f.side * cz * spread
      f.heading = heading + angle(heading, goalHeading) * t
      transfer = -f.side * sin(PI * u) * effort
      if (u === 1) {
        if (seated < 0.54 && origin.distanceTo(goal) > 0.115) sound()
        next = 1 - swing
      }
    }

    const u = playing ? min(1, elapsed / duration) : 0
    const air = playing ? sin(PI * u) ** 2 : 0
    const active = (driving || pivoting || playing) && seated < 0.8
    weight = damp(weight, active ? 1 : 0, active ? 13 : 14, dt)
    state.active = active || weight > 0.002
    if (!state.active) weight = 0
    let clearance = 0.94
    for (let i = 0; i < 2; i++) {
      const f = feet[i],
        shoe = state.feet[i]
      const dx = f.anchor.x - root.position.x,
        dz = f.anchor.z - root.position.z
      shoe.x = dx * cos(yaw) - dz * sin(yaw)
      shoe.z = dx * sin(yaw) + dz * cos(yaw)
      shoe.yaw = angle(yaw, f.heading)
      shoe.planted = i !== swing || u === 1
      let pitch = 0,
        lift = 0
      if (i === swing) {
        const landing = -0.172 * pace * smoothstep(forward, 0.05, 0.73)
        // The heel rises first. The toe clears the floor, swings under
        // the knee, then tips up just ahead of the next heel strike.
        pitch =
          launch * (1 - smoothstep(u, 0.08, 0.57)) +
          0.403 * pace * smoothstep(u, 0, 0.25) * (1 - smoothstep(u, 0.26, 0.68)) +
          landing * smoothstep(u, 0.57, 0.91)
        lift = air * height
      } else {
        const heel = clamp((shoe.z - 0.11) * 1.27, 0, 0.21)
        const toe = smoothstep(-shoe.z, 0.142, 0.435)
        pitch = toe * 0.45 - heel * smoothstep(forward, 0.12, 0.82)
      }
      rock(shoe, pitch, lift)
      const ankleZ = shoe.z + 0.096 * sin(pitch) * cos(shoe.yaw)
      const ankleY = shoe.y + 0.096 * cos(pitch)
      const span = hypot(shoe.x - f.side * 0.088, ankleZ)
      clearance = min(clearance, ankleY + sqrt(max(0.596, 0.846 ** 2 - span ** 2)))
    }
    if (playing && u === 1) swing = -1
    // The pelvis follows the load leg. A delayed contralateral arm
    // swing is derived from the actual stride, including partial steps.
    const travel = state.feet[1].z - state.feet[0].z - 0.062 * (1 - pace)
    state.stride = damp(state.stride, clamp(travel / 0.57, -1.16, 1.16) * weight, 18, dt)
    state.sway = damp(state.sway, transfer * weight, 23, dt)
    const bob = weight * lerp(-0.012 * effort, -0.039, min(1, state.pace)) * (1 - 0.91 * air)
    state.bob = min(damp(state.bob, bob, 24, dt), clearance - 0.94)
    if (!state.active) state.bob = state.stride = state.sway = 0
    return weight
  }
  return { state, reset, update }
}
