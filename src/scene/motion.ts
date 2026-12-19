import { Vector3, MathUtils } from 'three'

export const smooth = (start: number, end: number, p: number) => MathUtils.smoothstep(p, start, end)
export const marks = {
  home: 0, info: 0.165, lid: 0.39, pop: 0.432, open: 0.51,
  pour: 0.646, filled: 0.809, serve: 0.94, end: 1,
}

export function createMotion() {
  return {
    progress: 0, time: 0, reduced: false,
    userSpin: 0, dragging: false, pointerX: 0, pointerY: 0,
    tab: 0, valve: 0, burst: 0, glass: 0, fill: 0,
    flow: 0, head: 0, tail: 0,
    impact: new Vector3(), spout: new Vector3(), target: new Vector3(),
  }
}

export type Motion = ReturnType<typeof createMotion>

export function sampleMotion(motion: Motion) {
  const p = motion.progress
  motion.tab = smooth(0.393, 0.445, p) * (1 - smooth(0.45, 0.492, p))
  motion.valve = 0.25 * smooth(0.409, 0.427, p) + 0.75 * smooth(0.427, 0.444, p)
  motion.burst = MathUtils.clamp((p - 0.428) / 0.072, 0, 1)
  motion.glass = smooth(0.514, 0.62, p)
  motion.head = smooth(marks.pour, 0.668, p)
  motion.tail = smooth(0.802, 0.819, p)
  motion.flow = smooth(marks.pour, 0.655, p) * (1 - smooth(0.792, 0.819, p))
  motion.fill = MathUtils.clamp((p - 0.668) / (marks.filled - 0.668), 0, 1)
  motion.impact.set(-0.09 + Math.sin(motion.time * 2.3) * 0.025, 0.18 + 2.26 * motion.fill, 0.02)
}
