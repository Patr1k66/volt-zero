import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const tau = 2 * Math.PI
export const tabPivot = 0.116
export const valvePivot = 0.105

// Draw the die cuts in the XY plane. Once stamped, positive Y points toward the back of the can.
function stamp(shape: THREE.Shape, top: number, gauge: number, bevel: number) {
  const die = new THREE.ExtrudeGeometry(shape, {
    curveSegments: 16,
    depth: gauge - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
  })
  return die.rotateX(-Math.PI / 2).translate(0, top - gauge + bevel, 0)
}

function spin(profile: [number, number][], segments = 128) {
  return new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), segments)
}

function bead(path: THREE.Path, height: number, radius: number, closed = true) {
  const steps = closed ? 72 : 26
  const points = path.getSpacedPoints(steps).map(({ x, y }) => new THREE.Vector3(x, height, -y))
  if (closed) points.pop()
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), steps, radius, 6, closed)
}

function batch(...parts: THREE.BufferGeometry[]) {
  return mergeGeometries(parts.map(part => part.index ? part.toNonIndexed() : part))
}

function opening(scale = 1) {
  const s = new THREE.Shape()
  const y = (v: number) => (v + 0.34) * scale - 0.34
  s.moveTo(0, y(-valvePivot))
  s.bezierCurveTo(0.13 * scale, y(-0.105), 0.164 * scale, y(-0.093), 0.191 * scale, y(-0.187))
  s.bezierCurveTo(0.215 * scale, y(-0.268), 0.246 * scale, y(-0.32), 0.238 * scale, y(-0.399))
  s.bezierCurveTo(0.229 * scale, y(-0.502), 0.122 * scale, y(-0.563), 0, y(-0.563))
  s.bezierCurveTo(-0.122 * scale, y(-0.563), -0.229 * scale, y(-0.502), -0.238 * scale, y(-0.399))
  s.bezierCurveTo(-0.246 * scale, y(-0.32), -0.215 * scale, y(-0.268), -0.191 * scale, y(-0.187))
  s.bezierCurveTo(-0.164 * scale, y(-0.093), -0.13 * scale, y(-0.105), 0, y(-valvePivot))
  return s
}

function pullTab() {
  const tab = new THREE.Shape()
  tab.moveTo(0, -0.232)
  tab.bezierCurveTo(0.107, -0.232, 0.145, -0.186, 0.15, -0.107)
  tab.bezierCurveTo(0.16, 0.04, 0.2, 0.163, 0.2, 0.297)
  tab.bezierCurveTo(0.2, 0.41, 0.132, 0.469, 0, 0.469)
  tab.bezierCurveTo(-0.132, 0.469, -0.2, 0.41, -0.2, 0.297)
  tab.bezierCurveTo(-0.2, 0.163, -0.16, 0.04, -0.15, -0.107)
  tab.bezierCurveTo(-0.145, -0.186, -0.107, -0.232, 0, -0.232)
  const ring = new THREE.Path()
  ring.moveTo(0, 0.149)
  ring.bezierCurveTo(0.097, 0.149, 0.133, 0.2, 0.137, 0.29)
  ring.bezierCurveTo(0.14, 0.374, 0.085, 0.401, 0, 0.401)
  ring.bezierCurveTo(-0.085, 0.401, -0.14, 0.374, -0.137, 0.29)
  ring.bezierCurveTo(-0.133, 0.2, -0.097, 0.149, 0, 0.149)

  const slot = new THREE.Path()
  slot.moveTo(0, -tabPivot)
  slot.bezierCurveTo(0.105, -tabPivot, 0.107, -0.093, 0.107, -0.022)
  slot.bezierCurveTo(0.107, 0.16, -0.107, 0.16, -0.107, -0.022)
  slot.bezierCurveTo(-0.107, -0.093, -0.105, -tabPivot, 0, -tabPivot)
  tab.holes.push(ring, slot)

  // Rolled edges return underneath the finger hole and the outside edge.
  return batch(
    stamp(tab, 0.044, 0.021, 0.007),
    bead(tab, 0.04, 0.011),
    bead(ring, 0.04, 0.011),
    bead(slot, 0.042, 0.006),
  )
}

function anchor() {
  const tongue = new THREE.Shape()
  tongue.moveTo(-0.064, -tabPivot)
  tongue.lineTo(-0.077, 0)
  tongue.bezierCurveTo(-0.077, 0.105, 0.077, 0.105, 0.077, 0)
  tongue.lineTo(0.064, -tabPivot)
  tongue.closePath()
  return stamp(tongue, 0.043, 0.024, 0.005)
}

function stampDetails() {
  const bolt = new THREE.Shape()
  bolt.moveTo(0.37, 0.116)
  bolt.lineTo(0.307, -0.015)
  bolt.lineTo(0.365, -0.008)
  bolt.lineTo(0.339, -0.114)
  bolt.lineTo(0.451, 0.033)
  bolt.lineTo(0.388, 0.024)
  bolt.lineTo(0.452, 0.116)
  bolt.closePath()
  const ribs = [0.428, 0.467].map(r => {
    const arc = new THREE.Path()
    arc.absarc(0, 0, r, 2.45, 3.84, false)
    const caps = [0, 1].map(t => {
      const {x, y} = arc.getPoint(t)
      return new THREE.SphereGeometry(0.012, 8, 6).translate(x, -0.002, -y)
    })
    return batch(bead(arc, -0.002, 0.012, false), ...caps)
  })
  return batch(stamp(bolt, 0.009, 0.013, 0.004), ...ribs)
}

export function makeLid() {
  const panel = new THREE.Shape()
  panel.absarc(0, 0, 0.606, 0, tau, false)
  const well = new THREE.Path()
  well.absarc(0, 0.33, 0.218, 0, tau, true)
  panel.holes.push(opening(), well)

  // Revolve the full cross-section, including the underside of the double seam.
  const seam = spin([
    [0.739, -0.04], [0.746, -0.029], [0.75, -0.012], [0.753, -0.008],
    [0.764, -0.005], [0.77, 0.001], [0.772, 0.009], [0.772, 0.048],
    [0.77, 0.058], [0.765, 0.066], [0.755, 0.073], [0.744, 0.075],
    [0.733, 0.074], [0.724, 0.071], [0.716, 0.064], [0.711, 0.053],
    [0.709, 0.025], [0.705, 0.02], [0.704, 0.013], [0.701, 0.009],
    [0.693, -0.034], [0.686, -0.051], [0.674, -0.058], [0.66, -0.057],
    [0.652, -0.05], [0.645, -0.027], [0.635, -0.007], [0.625, -0.002],
    [0.617, 0], [0.603, 0],
  ], 160)

  const recess = spin([
    [0.22, -0.005], [0.216, 0.001], [0.21, 0], [0.2, -0.005],
    [0.194, -0.017], [0.181, -0.026], [0.15, -0.031], [0, -0.032],
  ], 72).translate(0, 0, -0.33)

  const rivet = spin([
    [0.061, 0], [0.06, 0.013], [0.047, 0.019], [0.046, 0.044],
    [0.054, 0.045], [0.056, 0.049], [0.055, 0.056], [0.049, 0.061],
    [0.043, 0.062], [0.04, 0.059], [0.038, 0.058], [0.034, 0.06], [0, 0.062],
  ], 48)

  const annulus = (r: number, section: number, y: number) =>
    new THREE.TorusGeometry(r, section, 6, 128).rotateX(-Math.PI / 2).translate(0, y, 0)

  return {
    plate: stamp(panel, 0, 0.018, 0.003),
    machined: batch(seam, recess, rivet, bead(opening(1.056), 0, 0.005)),
    details: stampDetails(),
    score: batch(
      annulus(0.668, 0.006, -0.054),
      annulus(0.705, 0.003, 0.019),
      annulus(0.595, 0.002, 0),
      bead(opening(), -0.003, 0.004),
    ),
    panel: batch(
      stamp(opening(0.945), -0.002, 0.016, 0.004),
      bead(opening(0.82), -0.004, 0.009),
      new THREE.BoxGeometry(0.102, 0.011, 0.028).translate(0, -0.009, valvePivot + 0.005),
    ),
    anchor: anchor(),
    tab: pullTab(),
  }
}
