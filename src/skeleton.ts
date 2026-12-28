import * as T from 'three'

const { smoothstep } = T.MathUtils
type Influence = [bone: number, weight: number]

/**
 * Binds finished garments to joints. The meshes keep their geometry, so the
 * hem and lapel animation continues to work in the rest pose underneath.
 * Call it before any joint has moved.
 */
export function bindGarment(
  meshes: T.Mesh[],
  bones: T.Object3D[],
  weigh: (x: number, y: number, z: number) => Influence[],
) {
  const skeleton = new T.Skeleton(bones as T.Bone[])
  return meshes.map((mesh) => {
    const geometry = mesh.geometry,
      position = geometry.getAttribute('position')
    const index = new Uint8Array(position.count * 4),
      weight = new Float32Array(position.count * 4)
    for (let i = 0; i < position.count; i++) {
      const parts = weigh(position.getX(i), position.getY(i), position.getZ(i))
      const total = parts.reduce((sum, [, w]) => sum + w, 0)
      parts.forEach(([bone, w], k) => {
        index[4 * i + k] = bone
        weight[4 * i + k] = w / total
      })
    }
    geometry.setAttribute('skinIndex', new T.BufferAttribute(index, 4))
    geometry.setAttribute('skinWeight', new T.BufferAttribute(weight, 4))
    const skinned = new T.SkinnedMesh(geometry, mesh.material)
    skinned.castShadow = mesh.castShadow
    skinned.receiveShadow = mesh.receiveShadow
    skinned.renderOrder = mesh.renderOrder
    skinned.position.copy(mesh.position)
    skinned.quaternion.copy(mesh.quaternion)
    skinned.scale.copy(mesh.scale)
    // Bounds would have to follow the joints. The figure is always in shot.
    skinned.frustumCulled = false
    mesh.parent!.add(skinned)
    mesh.removeFromParent()
    skinned.updateWorldMatrix(true, false)
    skinned.bind(skeleton)
    return skinned
  })
}

/** Rotates a joint around a point given in its parent's rest coordinates. */
export function pivot(joint: T.Object3D, x: number, y: number, z: number) {
  const point = new T.Vector3(x, y, z)
  return () => {
    joint.position.copy(point).negate().multiply(joint.scale).applyQuaternion(joint.quaternion).add(point)
  }
}

export const JOINTS = {
  /** Between the lowest ribs. Above it the chest moves as one cage. */
  thorax: 1.19,
  neck: 1.515,
  /** Hinge of the toes, measured from the ankle axis along the sole. */
  ball: 0.15,
  /** Comfortable flexion of the wrist, in radians. */
  wrist: 1.13,
}

// Spine, ribcage and collarbones share the cloth of the torso.
export function torsoWeights(x: number, y: number): Influence[] {
  const waist = 1 - smoothstep(y, 0.99, 1.26)
  const collar = smoothstep(Math.abs(x), 0.075, 0.19) * smoothstep(y, 1.27, 1.42)
  return [
    [0, Math.max(0, 1 - waist - collar)],
    [1, waist],
    [x < 0 ? 2 : 3, collar],
  ]
}

export function shoeWeights(_x: number, _y: number, z: number): Influence[] {
  const toe = smoothstep(z, JOINTS.ball - 0.028, JOINTS.ball + 0.022)
  return [
    [0, 1 - toe],
    [1, toe],
  ]
}

/** Lift and protraction of the shoulder girdle for a hand in chest space. */
export function girdle(target: T.Vector3, side: number) {
  const height = smoothstep(target.y, 1.16, 1.68),
    forward = smoothstep(target.z, 0.16, 0.56),
    across = 1 - smoothstep(side * target.x, -0.12, 0.17),
    back = 1 - smoothstep(target.z, -0.15, 0.02)
  return {
    lift: 0.13 * height + 0.02 * forward,
    swing: 0.1 * forward + 0.09 * across - 0.07 * back,
  }
}

const bent = new T.Vector3(),
  axis = new T.Vector3(),
  turn = new T.Quaternion()
/** Keeps the hand within the cone the wrist can reach from the forearm. */
export function limitWrist(hand: T.Quaternion, pointing: T.Vector3, forearm: T.Vector3) {
  const angle = pointing.angleTo(forearm)
  // The last degrees stiffen gradually rather than hitting a stop.
  const soft = JOINTS.wrist * 0.72
  if (angle <= soft) return 0
  const room = JOINTS.wrist - soft
  const allowed = soft + room * (1 - Math.exp(-(angle - soft) / room))
  axis.crossVectors(pointing, forearm)
  if (axis.lengthSq() < 1e-8) return 0
  turn.setFromAxisAngle(axis.normalize(), angle - allowed)
  hand.premultiply(turn)
  bent.copy(pointing).applyQuaternion(turn)
  pointing.copy(bent)
  return angle - allowed
}
