import { Vector3, MathUtils } from 'three'

export const smooth = (start: number, end: number, p: number) => MathUtils.smoothstep(p, start, end)
export const marks = {
  home: 0, info: 0.165, lid: 0.39, pop: 0.432, open: 0.51,
  pour: 0.646, impact: 0.668, detach: 0.796, filled: 0.809, drained: 0.827, serve: 0.94, end: 1,
}

export function createMotion() {
  return {
    progress: 0, time: 0, reduced: false,
    userSpin: 0, dragging: false, pointerX: 0, pointerY: 0, aimX: 0, aimY: 0,
    tab: 0, valve: 0, burst: 0, glass: 0, fill: 0,
    flow: 0, head: 0, tail: 0,
    impact: new Vector3(), spout: new Vector3(), target: new Vector3(),
  }
}

export type Motion = ReturnType<typeof createMotion>

const fraction = (start: number, end: number, p: number) => MathUtils.clamp((p-start)/(end-start), 0, 1)
export const fillAt = (p: number) => fraction(marks.impact, marks.filled, p)

export function sampleMotion(motion: Motion) {
  const p = motion.progress
  motion.tab = smooth(0.393, 0.445, p) * (1 - smooth(0.45, 0.492, p))
  motion.valve = 0.25 * smooth(0.409, 0.427, p) + 0.75 * smooth(0.427, 0.444, p)
  motion.burst = MathUtils.clamp((p - 0.428) / 0.072, 0, 1)
  motion.glass = smooth(0.514, 0.62, p)
  // Both ends progress in flight time. Gravity is applied by the spline.
  motion.head = fraction(marks.pour, marks.impact, p)
  motion.tail = fraction(marks.detach, marks.drained, p)
  motion.flow = smooth(marks.pour, 0.657, p) * (1 - smooth(0.784, marks.drained, p))
  motion.fill = fillAt(p)
  motion.impact.set(-0.09 + Math.sin(motion.time * 2.3) * 0.025, 0.18 + 2.26 * motion.fill, 0.02)
}
