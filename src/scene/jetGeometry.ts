import { BufferAttribute, CatmullRomCurve3, DynamicDrawUsage, TubeGeometry, Vector3 } from 'three'
import { smooth, type Motion } from './motion'

const rings = 80
const facets = 20
const stride = facets + 1
const circle = Array.from({ length: stride }, (_, j) => {
  const phi = 2 * Math.PI * (j % facets) / facets
  return { x: Math.cos(phi), y: -Math.sin(phi), phi }
})

// Gravity gives a quadratic trajectory in flight time. The same spline feeds
// the moving tube, the spray outside it, and the final string of drops.
export function createJet() {
  const knots = Array.from({ length: 7 }, (_, j) => new Vector3(j / 9, -((j / 3) ** 2), 0))
  const path = new CatmullRomCurve3(knots, false, 'catmullrom')
  const tube = new TubeGeometry(path, rings, .12, facets, false)
  const positions = (tube.getAttribute('position') as BufferAttribute).setUsage(DynamicDrawUsage)
  const normals = (tube.getAttribute('normal') as BufferAttribute).setUsage(DynamicDrawUsage)
  const centers = Array.from({ length: rings + 1 }, () => new Vector3())
  const a = new Vector3(), b = new Vector3(), normal = new Vector3()
  const across = new Vector3(), along = new Vector3()

  function bend({ spout, target, time, flow }: Motion, duration: number) {
    const height = spout.y - target.y
    const gravity = height * .78
    a.subVectors(target, spout)
    a.y += gravity
    const source = b.copy(spout).addScaledVector(a.normalize(), -.048)
    for (let j = 0; j < knots.length; j++) {
      const t = j / (knots.length - 1)
      const point = knots[j].lerpVectors(source, target, t)
      const wobble = .019 * flow * Math.sin(t * Math.PI)
      const phase = duration * t - time
      point.x += wobble * Math.sin(17 * phase)
      point.y += gravity * t * (1 - t) - .075 * t
      point.z += wobble * Math.cos(23 * phase)
    }
  }

  function sweep(motion: Motion, start: number, duration: number) {
    const { head, time, flow } = motion
    const dt = (head - start) / rings
    const pressure = Math.sqrt(flow)
    const inset = .13 * (1 - smooth(0, .032, start))
    const contact = .11 * smooth(.965, 1, head)
    const speed0 = knots[1].distanceTo(knots[0]) * (knots.length - 1)
    for (let i = 0; i <= rings; i++) path.getPoint(Math.min(1, start + dt * i), centers[i])

    for (let i = 0; i <= rings; i++) {
      const t = start + i * dt
      const center = centers[i]
      const prev = Math.max(0, i - 1), next = Math.min(rings, i + 1)
      const axis = tube.tangents[i].subVectors(centers[next], centers[prev])
      const speed = axis.length() / (dt * (next - prev))
      axis.normalize()
      const side = tube.normals[i].set(-axis.y, axis.x, 0).normalize()
      const front = tube.binormals[i].crossVectors(axis, side)

      // Incompressible flow: A v is constant. Radius decreases with sqrt(v).
      // The loss of pressure at the lip reaches the bottom of the jet later.
      const flux = pressure + (1 - pressure) * t * smooth(.96, 1, head) * .68
      const radius = .122 * flux * Math.sqrt(speed0 / Math.max(speed, speed0))
      const fromLip = (t - start) * speed + inset
      const toTip = (head - t) * speed + contact
      const u = Math.min(1, Math.min(fromLip, toTip) / Math.max(.001, radius))
      const cap = Math.sqrt(Math.max(.0001, u * (2 - u)))
      const phase = duration * t - time
      const width = radius * cap * (1 + .071 * Math.sin(30 * phase) + .043 * Math.sin(53 * phase))
      const spiral = 22 * phase + 1.4 * t
      for (let j = 0; j <= facets; j++) {
        const { x, y, phi } = circle[j]
        const r = width * (1 + .113 * Math.sin(2 * phi + spiral)
          + .063 * Math.cos(3 * phi - 37 * phase))
        positions.setXYZ(i * stride + j,
          center.x + r * (x * side.x + y * front.x),
          center.y + r * (x * side.y + y * front.y),
          center.z + r * (x * side.z + y * front.z))
      }
    }

    // Central differences across the shared UV seam keep specular glints
    // continuous. Reuse the same vertex and normal buffers through the pour.
    for (let i = 0; i <= rings; i++) {
      const base = i * stride
      const prev = Math.max(0, i - 1) * stride
      const next = Math.min(rings, i + 1) * stride
      for (let j = 0; j < facets; j++) {
        along.subVectors(a.fromBufferAttribute(positions, next + j), b.fromBufferAttribute(positions, prev + j))
        across.subVectors(a.fromBufferAttribute(positions, base + j + 1),
          b.fromBufferAttribute(positions, base + (j ? j - 1 : facets - 1)))
        normal.crossVectors(along, across).normalize()
        normals.setXYZ(base + j, normal.x, normal.y, normal.z)
      }
      normals.copyAt(base + facets, normals, base)
    }
    positions.needsUpdate = normals.needsUpdate = true
  }
  return { path, tube, bend, sweep }
}
