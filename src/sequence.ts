import type { createRig } from './camera'
import type { Memories } from './memories'
import { gestures, poses, type StageCue } from './performance'

export const MAX_STEPS = 48
export const HOLD = { min: 0.5, max: 600 }
export const MOVE = { min: 0.2, max: 8 }
export type SequenceMode = 'once' | 'loop' | 'voice'
type State = 'idle' | 'waiting' | 'running' | 'paused' | 'ended'
type Acting = Pick<StageCue, 'pose' | 'gesture' | 'trigger'>
export type Step = Acting & { camera: number; hold: number; smooth: boolean; duration: number }
const baseActing: Acting = { pose: -1, gesture: -1, trigger: 'voice' }
function readActing(raw: Acting): Acting {
  return {
    pose: Number.isInteger(raw.pose) && poses[raw.pose] ? raw.pose : -1,
    gesture:
      Number.isInteger(raw.gesture) && (gestures[raw.gesture] || raw.gesture === -2) ? raw.gesture : -1,
    trigger: raw.trigger === 'repeat' || raw.trigger === 'once' ? raw.trigger : 'voice',
  }
}
export type Plan = { mode: SequenceMode; steps: Step[] }

function seconds(value: number, range: typeof HOLD, fallback: number) {
  return Number.isFinite(value)
    ? Math.max(range.min, Math.min(range.max, Math.round(value * 10) / 10))
    : fallback
}
export function readPlan(input: Partial<Plan> | undefined, slots: unknown[]): Plan {
  const steps: Step[] = []
  if (Array.isArray(input?.steps)) {
    for (const raw of input.steps.slice(0, MAX_STEPS)) {
      if (!Number.isInteger(raw?.camera) || !slots[raw.camera]) continue
      steps.push({
        ...readActing(raw),
        camera: raw.camera,
        hold: seconds(raw.hold, HOLD, 5),
        smooth: raw.smooth === true,
        duration: seconds(raw.duration, MOVE, 1.2),
      })
    }
  }
  return { mode: input?.mode === 'loop' || input?.mode === 'voice' ? input.mode : 'once', steps }
}

// Durations on the timeline belong to the outgoing shot. The initial cut
// is instantaneous. Only a loop uses the final transition back to shot one.
export function getTravel(plan: Plan, index: number) {
  const step = plan.steps[index]
  if (!step?.smooth || (index === plan.steps.length - 1 && plan.mode === 'once')) return 0
  return step.duration
}
export function getTotal(plan: Plan) {
  return plan.steps.reduce((sum, step, i) => sum + step.hold + getTravel(plan, i), 0)
}

export function createSequence(book: Memories, rig: ReturnType<typeof createRig>) {
  const plan = book.data.sequence
  const { steps } = plan
  let state: State = 'idle',
    index = -1,
    phase: 'hold' | 'move' = 'hold'
  let remaining = 0,
    expected = -1,
    grace = 0,
    cycle = 0
  let stageId = 0
  const active = () => state !== 'idle' && state !== 'ended'
  function stop() {
    if (active() && rig.memory === expected && rig.switching) rig.releaseMemory()
    state = 'idle'
    index = expected = -1
    phase = 'hold'
    cycle = remaining = grace = 0
  }
  function recall(i: number, duration: number) {
    const camera = steps[i]?.camera
    const slot = book.data.slots[camera]
    if (!slot) {
      stop()
      return
    }
    expected = camera
    rig.recall(slot.frame, duration, camera, true)
  }
  function hold(i: number) {
    stageId++
    if (i === 0) cycle++
    index = i
    phase = 'hold'
    remaining = steps[index].hold
  }
  function toggle() {
    if (!steps.length) return
    if (active() && state !== 'paused') {
      state = 'paused'
      grace = 0
      return
    }
    if (state !== 'paused') {
      cycle = 0
      hold(0)
      recall(0, 0)
    }
    state = plan.mode === 'voice' ? 'waiting' : 'running'
  }
  function next() {
    const destination = (index + 1) % steps.length
    if (phase === 'move') return hold(destination)
    if (destination === 0 && plan.mode === 'once') {
      state = 'ended'
      return
    }
    const duration = getTravel(plan, index)
    if (duration) {
      phase = 'move'
      remaining = duration
    } else hold(destination)
    recall(destination, duration)
  }

  // Reuse the mouth's noise-compensated meter. A breath should not stop a
  // dolly, but releasing push-to-talk must freeze it on the very next frame.
  function voiceTime(dt: number, listening: boolean, level: number) {
    if (!listening) grace = 0
    else if (level >= 0.12) {
      grace = 0.85
      return dt
    }
    const time = Math.min(dt, grace)
    grace = Math.max(0, grace - dt)
    return time
  }
  function tick(dt: number, listening: boolean, level: number) {
    if (!active()) {
      if (state === 'ended' && rig.memory !== expected) stop()
      return
    }
    if (rig.memory !== expected) return stop()
    if (state === 'paused' || !(dt > 0) || !Number.isFinite(dt)) return
    // The gesture can follow the microphone even when the cameras run by time.
    const voiceBudget = voiceTime(dt, listening, level)
    if (plan.mode === 'voice') state = grace > 0 ? 'running' : 'waiting'
    let budget = plan.mode === 'voice' ? voiceBudget : dt
    // Carry any fractional frame across phase boundaries, even at the loop
    // seam. Long recordings should not gain a frame on each cut.
    while (budget > 1e-9 && active()) {
      const portion = Math.min(budget, remaining)
      if (phase === 'move') rig.advanceRecall(portion)
      budget -= portion
      remaining = Math.max(0, remaining - portion)
      if (remaining < 1e-9) {
        remaining = 0
        next()
      }
    }
  }
  function assignActing(i: number, field: keyof Acting, value: string) {
    const step = steps[i]
    if (!step) return
    const next = readActing({ ...step, [field]: field === 'trigger' ? value : Number(value) })
    if (step[field] === next[field]) return
    stop()
    Object.assign(step, next)
    return book.persist()
  }
  function edit(action: string, i: number, value = 0) {
    const step = steps[i]
    if (action === 'seqAdd') {
      if (!book.data.slots[i] || steps.length >= MAX_STEPS) return
      stop()
      steps.push({ ...baseActing, camera: i, hold: 5, smooth: false, duration: book.data.seconds })
    } else if (action === 'seqOnce' || action === 'seqLoop' || action === 'seqVoice') {
      const mode = action === 'seqOnce' ? 'once' : action === 'seqLoop' ? 'loop' : 'voice'
      if (plan.mode === mode) return
      stop()
      plan.mode = mode
    } else {
      if (!step) return
      if (action === 'seqUp' || action === 'seqDown') {
        const to = i + (action === 'seqUp' ? -1 : 1)
        if (!steps[to]) return
        stop()
        steps.splice(to, 0, ...steps.splice(i, 1))
      } else if (action === 'seqRemove') {
        stop()
        steps.splice(i, 1)
      } else if (action === 'seqSmooth' || action === 'seqCut') {
        const smooth = action === 'seqSmooth'
        if (step.smooth === smooth) return
        stop()
        step.smooth = smooth
      } else if (action === 'seqHold' || action === 'seqDuration') {
        const key = action === 'seqHold' ? 'hold' : 'duration'
        const nextValue = seconds(value, key === 'hold' ? HOLD : MOVE, step[key])
        if (step[key] === nextValue) return
        stop()
        step[key] = nextValue
      } else return
    }
    return book.persist()
  }
  return {
    tick,
    toggle,
    stop,
    edit,
    assignActing,
    plan,
    get cue(): StageCue | null {
      const step = steps[index]
      if (!active() || !step) return null
      return {
        token: String(stageId),
        pose: step.pose,
        gesture: step.gesture,
        trigger: step.trigger,
        playing: state === 'running',
        speaking: grace > 0,
      }
    },
    get active() {
      return active()
    },
    get index() {
      return index
    },
    get phase() {
      return phase
    },
    get state() {
      return state
    },
    get cycle() {
      return cycle
    },
    get remaining() {
      return remaining
    },
    get elapsed() {
      if (index < 0) return 0
      let elapsed = 0
      for (let i = 0; i < index; i++) elapsed += steps[i].hold + getTravel(plan, i)
      return elapsed + steps[index].hold + (phase === 'move' ? steps[index].duration : 0) - remaining
    },
  }
}
export type Sequence = ReturnType<typeof createSequence>
