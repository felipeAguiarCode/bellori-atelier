import * as T from 'three'
import { BVHLoader } from 'three/examples/jsm/loaders/BVHLoader.js'

// Motion capture. A BVH performance is reduced to the few targets this figure
// needs: pelvis, ribcage, head, wrists and soles, plus the plane of each elbow
// and knee. Limb proportions therefore never come from the recorded actor.
const { PI, abs, max, min, hypot, atan2, round } = Math
const { smoothstep, clamp } = T.MathUtils
type V3 = T.Vector3
type Q4 = T.Quaternion
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)

const FPS = 30
const SIDE = 20
const HEAD = 15
export const STRIDE = HEAD + 2 * SIDE
const ARM = 0.591,
  LEG = 0.848,
  HIP = 0.94,
  ANKLE = 0.096
const SOCKET = [0.211, 1.431, -0.002]

export type Take = { name: string; frames: number; data: Float32Array }
export type StoredTake = { name: string; frames: number; data: string }
export type LimbPose = {
  hand: V3
  handTurn: Q4
  elbow: V3
  ankle: V3
  foot: Q4
  knee: V3
}
export type MocapPose = {
  weight: number
  hip: V3
  pelvis: Q4
  chest: Q4
  head: Q4
  /** Right side of the figure first, matching the order of its limbs. */
  sides: LimbPose[]
}

const names = {
  hips: ['hips', 'hip', 'pelvis', 'root'],
  chest: ['spine3', 'spine2', 'chest4', 'chest3', 'chest2', 'upperchest', 'spine1', 'chest', 'spine'],
  head: ['head'],
  arm: ['arm', 'upperarm', 'uparm'],
  forearm: ['forearm', 'lowerarm', 'lowarm', 'elbow'],
  hand: ['hand', 'wrist'],
  thigh: ['upleg', 'thigh', 'upperleg'],
  shin: ['leg', 'shin', 'calf', 'lowerleg', 'lowleg', 'knee'],
  foot: ['foot', 'ankle'],
  toe: ['toebase', 'toe', 'ball'],
}
const plain = (name: string) =>
  name
    .replace(/^.*:/, '')
    .toLowerCase()
    .replace(/mixamorig|bip0?1|[^a-z0-9]/g, '')

function findJoints(bones: T.Bone[]) {
  const table = new Map(bones.filter((b) => b.name !== 'ENDSITE').map((b) => [plain(b.name), b]))
  const pick = (options: string[], side = '') => {
    for (const o of options)
      for (const key of side ? [side + o, side[0] + o, o + side, o + side[0]] : [o]) {
        const bone = table.get(key)
        if (bone) return bone
      }
  }
  const need = (part: keyof typeof names, side = '') => {
    const bone = pick(names[part], side)
    if (!bone)
      throw new Error('O arquivo BVH não tem a articulação "' + names[part][0] + (side ? ' ' + side : '') + '".')
    return bone
  }
  const side = (s: string) => ({
    arm: need('arm', s),
    forearm: need('forearm', s),
    hand: need('hand', s),
    thigh: need('thigh', s),
    shin: need('shin', s),
    foot: need('foot', s),
    toe: pick(names.toe, s),
  })
  return { hips: need('hips'), chest: need('chest'), head: need('head'), sides: [side('right'), side('left')] }
}

const at = (bone: T.Object3D) => V().setFromMatrixPosition(bone.matrixWorld)
const turnOf = (bone: T.Object3D) => {
  const q = new T.Quaternion()
  bone.matrixWorld.decompose(V(), q, V())
  return q
}
const yawOf = (q: Q4) => {
  const f = V(0, 0, 1).applyQuaternion(q)
  return atan2(f.x, f.z)
}
const median = (list: number[]) => list.slice().sort((a, b) => a - b)[list.length >> 1]
const headingTurn = (yaw: number) => new T.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw)

// Average of nearby orientations, all in the same hemisphere.
function meanTurn(list: Q4[]) {
  const sum = new T.Vector4()
  for (const q of list) {
    const sign = q.dot(list[0]) < 0 ? -1 : 1
    sum.add(new T.Vector4(q.x, q.y, q.z, q.w).multiplyScalar(sign))
  }
  return new T.Quaternion(sum.x, sum.y, sum.z, sum.w).normalize()
}

/** Weighted moving average. Travel and turns become a walk on the spot. */
function drift(values: number[], radius: number) {
  return values.map((_, i) => {
    let sum = 0,
      total = 0
    for (let j = max(0, i - radius); j <= min(values.length - 1, i + radius); j++) {
      const w = 1 + Math.cos((PI * (j - i)) / (radius + 1))
      sum += values[j] * w
      total += w
    }
    return sum / total
  })
}

export function bake(text: string, name: string, from = 0, to = Infinity): Take {
  const { skeleton, clip } = new BVHLoader().parse(text)
  const joints = findJoints(skeleton.bones),
    root = skeleton.bones[0]
  const times = clip.tracks[0]?.times
  if (!times || times.length < 8) throw new Error('O arquivo BVH não tem movimento suficiente.')
  const tracks = clip.tracks.map((track) => {
    const dot = track.name.lastIndexOf('.')
    const bone = skeleton.bones.find((b) => b.name === track.name.slice(0, dot))
    return { track, bone, turn: track.name.endsWith('.quaternion') }
  })
  // The rest pose establishes proportions and the direction of each hand.
  root.updateMatrixWorld(true)
  const rest = joints.sides.map((j) => {
    const wrist = at(j.hand)
    const along = wrist.clone().sub(at(j.forearm)).normalize()
    const thumb = V(0, 0, 1).addScaledVector(along, -along.z).normalize()
    const up = along.clone().negate()
    return {
      arm: at(j.forearm).distanceTo(at(j.arm)) + wrist.distanceTo(at(j.forearm)),
      leg: at(j.shin).distanceTo(at(j.thigh)) + at(j.foot).distanceTo(at(j.shin)),
      hand: new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().makeBasis(V().crossVectors(up, thumb), up, thumb),
      ),
      toe: j.toe ? at(j.toe).sub(at(j.foot)).normalize() : V(0, 0, 1),
    }
  })
  const legScale = (2 * LEG) / (rest[0].leg + rest[1].leg),
    armScale = (2 * ARM) / (rest[0].arm + rest[1].arm)
  if (!Number.isFinite(legScale) || !Number.isFinite(armScale))
    throw new Error('As proporções do esqueleto BVH são inválidas.')

  // Many files open with a single calibration frame in a T pose.
  let jump = 0
  for (const { track, turn } of tracks)
    if (turn) {
      const [a, b] = [0, 4].map((k) => new T.Quaternion().fromArray(track.values, k).normalize())
      jump = max(jump, a.angleTo(b))
    }
  if (jump > 0.35) from = max(from, 1.5 * (times[1] - times[0]))
  const end = min(to, times[times.length - 1])
  const frames = min(5400, Math.floor((end - from) * FPS))
  if (frames < 8) throw new Error('O arquivo BVH é curto demais.')
  const raw = Array.from({ length: frames }, (_, f) => {
    const time = from + f / FPS
    const i = min(times.length - 1, max(0, round(time / (times[1] - times[0]))))
    for (const { track, bone, turn } of tracks) {
      if (!bone) continue
      if (turn) bone.quaternion.fromArray(track.values, i * 4)
      else if (bone === root) bone.position.fromArray(track.values, i * 3)
    }
    root.updateMatrixWorld(true)
    return {
      pelvis: turnOf(joints.hips),
      chest: turnOf(joints.chest),
      head: turnOf(joints.head),
      hip: at(joints.sides[0].thigh).lerp(at(joints.sides[1].thigh), 0.5),
      sides: joints.sides.map((j) => ({
        shoulder: at(j.arm),
        elbow: at(j.forearm),
        wrist: at(j.hand),
        hand: turnOf(j.hand),
        thigh: at(j.thigh),
        knee: at(j.shin),
        ankle: at(j.foot),
        toe: j.toe ? at(j.toe).sub(at(j.foot)).normalize() : V(0, 0, 1).applyQuaternion(turnOf(j.foot)),
      })),
    }
  })

  // Conversations stay on their mark. A traveling take loses only its path.
  const yaws = raw.map((r) => yawOf(r.pelvis))
  for (let i = 1; i < yaws.length; i++) yaws[i] += 2 * PI * round((yaws[i - 1] - yaws[i]) / (2 * PI))
  const px = raw.map((r) => r.hip.x),
    pz = raw.map((r) => r.hip.z)
  const spread = (list: number[]) => max(...list) - min(...list)
  const travels = hypot(spread(px), spread(pz)) * legScale > 0.75
  const spins = spread(yaws) > 1.5
  const fixed = (list: number[]) => list.map(() => median(list))
  const baseX = travels ? drift(px, 14) : fixed(px),
    baseZ = travels ? drift(pz, 14) : fixed(pz),
    baseYaw = travels || spins ? drift(yaws, 24) : fixed(yaws)
  const floor = min(...raw.flatMap((r) => r.sides.map((s) => s.ankle.y)))
  // Sensor offsets: whatever is constant while the soles rest on the floor.
  const level = [0, 1].map((k) => {
    const low = raw.filter((r) => (r.sides[k].ankle.y - floor) * legScale < 0.035)
    return median((low.length ? low : raw).map((r) => Math.asin(clamp(r.sides[k].toe.y, -1, 1))))
  })
  const base = baseYaw.map((yaw) => headingTurn(-yaw))
  const relative = raw.map((r, f) => {
    const pelvis = base[f].clone().multiply(r.pelvis),
      chest = r.pelvis.clone().invert().multiply(r.chest),
      head = r.chest.clone().invert().multiply(r.head)
    return { pelvis, chest, head }
  })
  const offset = {
    pelvis: meanTurn(relative.map((r) => r.pelvis)).invert(),
    head: meanTurn(relative.map((r) => r.head)).invert(),
  }
  const data = new Float32Array(frames * STRIDE)
  const stand = max(...raw.map((r) => (r.hip.y - floor) * legScale))
  raw.forEach((r, f) => {
    const o = f * STRIDE
    const ground = V(baseX[f], floor, baseZ[f])
    const place = (p: V3) => p.clone().sub(ground).applyQuaternion(base[f]).multiplyScalar(legScale)
    const aim = (p: V3) => p.clone().applyQuaternion(base[f])
    const hip = place(r.hip)
    hip.y = HIP - 0.006 + (hip.y - stand)
    hip.toArray(data, o)
    relative[f].pelvis.multiply(offset.pelvis).normalize().toArray(data, o + 3)
    relative[f].chest.normalize().toArray(data, o + 7)
    relative[f].head.multiply(offset.head).normalize().toArray(data, o + 11)
    const cage = r.chest.clone().invert()
    r.sides.forEach((s, k) => {
      const side = k ? 1 : -1,
        q = o + HEAD + k * SIDE
      const inCage = (p: V3) => p.clone().applyQuaternion(cage)
      const reach = inCage(s.wrist.clone().sub(s.shoulder)).multiplyScalar(armScale)
      reach.add(V(side * SOCKET[0], SOCKET[1], SOCKET[2])).toArray(data, q)
      cage.clone().multiply(s.hand).multiply(rest[k].hand).normalize().toArray(data, q + 3)
      // Behind and below is the natural fallback of a nearly straight arm.
      const bend = inCage(s.elbow.clone().sub(s.shoulder.clone().lerp(s.wrist, 0.5))).multiplyScalar(armScale)
      bend.add(V(side * 0.012, -0.02, -0.028)).normalize().toArray(data, q + 7)
      const ankle = place(s.ankle)
      ankle.y += ANKLE
      ankle.toArray(data, q + 10)
      const toe = aim(s.toe)
      const pitch = level[k] - Math.asin(clamp(toe.y, -1, 1))
      const turn = clamp(atan2(toe.x, toe.z), -1.2, 1.2)
      new T.Quaternion()
        .setFromEuler(new T.Euler(abs(pitch) < 0.05 ? 0 : clamp(pitch, -0.5, 0.9), turn, 0, 'YXZ'))
        .toArray(data, q + 13)
      const knee = aim(s.knee.clone().sub(s.thigh.clone().lerp(s.ankle, 0.5))).multiplyScalar(legScale)
      knee.add(V(side * 0.004, 0, 0.035)).normalize().toArray(data, q + 17)
    })
  })
  if (!data.every(Number.isFinite)) throw new Error('O arquivo BVH contém valores inválidos.')
  smoothTurns(data, frames)
  if (!travels) plantFeet(data, frames)
  return { name, frames, data }
}

const TURNS = [3, 7, 11, HEAD + 3, HEAD + 13, HEAD + SIDE + 3, HEAD + SIDE + 13]
// Equal orientations may be stored with opposite signs. Pick the near one.
function smoothTurns(data: Float32Array, frames: number) {
  for (let f = 1; f < frames; f++)
    for (const k of TURNS) {
      const a = (f - 1) * STRIDE + k,
        b = f * STRIDE + k
      let dot = 0
      for (let i = 0; i < 4; i++) dot += data[a + i] * data[b + i]
      if (dot < 0) for (let i = 0; i < 4; i++) data[b + i] *= -1
    }
}

// Optical markers tremble by a few millimetres. While a sole carries weight,
// hold it at the average of that contact and ease in and out of the steps.
function plantFeet(data: Float32Array, frames: number) {
  for (const k of [HEAD + 10, HEAD + SIDE + 10]) {
    const read = (f: number, i: number) => data[f * STRIDE + k + i]
    const still = Array.from({ length: frames }, (_, f) => {
      const a = max(0, f - 2),
        b = min(frames - 1, f + 2)
      const speed = (hypot(read(b, 0) - read(a, 0), read(b, 2) - read(a, 2)) * FPS) / (b - a)
      return speed < 0.16 && read(f, 1) < ANKLE + 0.045
    })
    for (let f = 0; f < frames; f++) {
      if (!still[f]) continue
      let end = f
      while (end + 1 < frames && still[end + 1]) end++
      const count = end - f + 1
      if (count > 5) {
        const mean = [0, 0, 0]
        for (let j = f; j <= end; j++) for (const i of [0, 1, 2]) mean[i] += read(j, i) / count
        mean[1] = ANKLE
        for (let j = f; j <= end; j++) {
          const w = min(
            f === 0 ? 1 : smoothstep(j, f - 1, f + 4),
            end === frames - 1 ? 1 : 1 - smoothstep(j, end - 4, end + 1),
          )
          for (const i of [0, 1, 2]) data[j * STRIDE + k + i] += w * (mean[i] - read(j, i))
        }
      }
      f = end
    }
  }
}

// Sixteen bits resolve an eighth of a millimetre, well below marker noise.
const UNIT = 8192
export function pack(take: Take): StoredTake {
  const bytes = new Uint8Array(take.data.length * 2),
    view = new DataView(bytes.buffer)
  take.data.forEach((v, i) => view.setInt16(2 * i, clamp(round(v * UNIT), -32768, 32767), true))
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  return { name: take.name, frames: take.frames, data: btoa(text) }
}
export function unpack(take: StoredTake): Take {
  const text = atob(take.data),
    bytes = Uint8Array.from(text, (c) => c.charCodeAt(0)),
    view = new DataView(bytes.buffer)
  const data = Float32Array.from({ length: bytes.length / 2 }, (_, i) => view.getInt16(2 * i, true) / UNIT)
  return { name: take.name, frames: take.frames, data }
}

export function createPerformer(stored: StoredTake[]) {
  const takes = stored.map(unpack)
  const row = new Float32Array(STRIDE),
    other = new Float32Array(STRIDE)
  const limb = (): LimbPose => ({
    hand: V(),
    handTurn: new T.Quaternion(),
    elbow: V(),
    ankle: V(),
    foot: new T.Quaternion(),
    knee: V(),
  })
  const pose: MocapPose = {
    weight: 0,
    hip: V(),
    pelvis: new T.Quaternion(),
    chest: new T.Quaternion(),
    head: new T.Quaternion(),
    sides: [limb(), limb()],
  }
  const SEAM = 0.8
  let active = -1,
    current = -1,
    time = 0,
    fade = 0
  function blend(out: Float32Array, next: ArrayLike<number>, start: number, w: number) {
    for (const k of TURNS) {
      let dot = 0
      for (let i = 0; i < 4; i++) dot += out[k + i] * next[start + k + i]
      if (dot < 0) for (let i = 0; i < 4; i++) out[k + i] *= -1
    }
    for (let i = 0; i < STRIDE; i++) out[i] += w * (next[start + i] - out[i])
  }
  function sample(take: Take, seconds: number, out: Float32Array) {
    const f = clamp(seconds * FPS, 0, take.frames - 1.001),
      i = Math.floor(f)
    out.set(take.data.subarray(i * STRIDE, (i + 1) * STRIDE))
    blend(out, take.data, (i + 1) * STRIDE, f - i)
  }
  function read(take: Take) {
    const length = (take.frames - 1) / FPS,
      seam = min(SEAM, length / 3),
      loop = length - seam
    time %= loop
    sample(take, time + seam, row)
    // The last moments of a take dissolve into its opening.
    if (time > loop - seam) {
      sample(take, time - (loop - seam), other)
      const w = (time - (loop - seam)) / seam
      blend(row, other, 0, w * w * (3 - 2 * w))
    }
    pose.hip.fromArray(row, 0)
    pose.pelvis.fromArray(row, 3).normalize()
    pose.chest.fromArray(row, 7).normalize()
    pose.head.fromArray(row, 11).normalize()
    pose.sides.forEach((s, k) => {
      const q = HEAD + k * SIDE
      s.hand.fromArray(row, q)
      s.handTurn.fromArray(row, q + 3).normalize()
      s.elbow.fromArray(row, q + 7)
      s.ankle.fromArray(row, q + 10)
      s.foot.fromArray(row, q + 13).normalize()
      s.knee.fromArray(row, q + 17)
    })
  }
  return {
    takes,
    get active() {
      return active
    },
    play(i: number) {
      if (!takes[i]) return
      // Leave the present take first. Two performances never overlap.
      active = i
      if (fade < 0.01) {
        current = i
        time = 0
      }
    },
    stop() {
      active = -1
    },
    add(text: string, name: string) {
      takes.push(bake(text, name))
      return takes.length - 1
    },
    /** `free` is false while walking, seated, or handling the tie. */
    update(dt: number, free: boolean, speed = 1) {
      const wanted = active >= 0 && active === current && free
      fade = clamp(fade + (wanted ? dt / 0.75 : -dt / 0.45), 0, 1)
      if (fade === 0 && active >= 0 && active !== current) {
        current = active
        time = 0
      }
      if (fade > 0 && takes[current]) {
        time += dt * speed
        read(takes[current])
      }
      pose.weight = fade * fade * (3 - 2 * fade)
      return pose.weight > 0 ? pose : undefined
    },
  }
}
export type Performer = ReturnType<typeof createPerformer>
