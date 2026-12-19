import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

export const TAU = Math.PI * 2
export const FLOOR = 0.18
export const INNER = 0.744

// Keep the scattering identical when changing flavour or rewinding the scene.
export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function tumbler() {
  // A continuous cross section from the recessed foot up over the rolled lip
  // and back down the inside of the glass to its thick base.
  const section = [
    [0, .018], [.62, .018], [.666, .01], [.697, 0], [.728, 0],
    [.751, .006], [.773, .022], [.784, .046], [.79, .085],
    [.79, 2.678], [.788, 2.688], [.78, 2.697], [.767, 2.7],
    [.754, 2.697], [.746, 2.688], [INNER, 2.678], [INNER, .212],
    [.74, .196], [.726, .184], [.707, FLOOR], [0, FLOOR],
  ]
  const shape = section.map(([r, y]) => new THREE.Vector2(r, y))
  const glass = new THREE.LatheGeometry(shape, 128)
  const p = glass.attributes.position
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > .086) continue
    const theta = Math.atan2(p.getX(i), p.getZ(i))
    const facet = 1 - .006 * (1 + Math.cos(32 * theta))
    p.setXYZ(i, p.getX(i) * facet, p.getY(i), p.getZ(i) * facet)
  }
  glass.computeVertexNormals()
  return glass
}

export function iceGeometry() {
  // Subdivide the broad faces as well as the bevels, so tiny melt ridges
  // bend the transmitted image instead of reflecting as a single flat plane.
  const box = new THREE.BoxGeometry(1, 1, 1, 16, 16, 16)
  box.deleteAttribute('uv')
  box.deleteAttribute('normal')
  const ice = mergeVertices(box)
  box.dispose()
  const p = ice.attributes.position
  const vertex = new THREE.Vector3()
  const core = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    vertex.fromBufferAttribute(p, i)
    core.copy(vertex).clampScalar(-.36, .36)
    const { x, y, z } = vertex.sub(core).setLength(.14).add(core)
    const melt = 1 + .027 * Math.sin(12 * x + 7 * y) * Math.cos(13 * z - 11 * y)
      + .024 * Math.cos(16 * y + x + 8 * z) - .08 * (x * y + z * z)
      - .018 * Math.sin(28 * y + 9 * z) * Math.cos(5 + 21 * x + 5 * y)
    p.setXYZ(i, x * melt, y * melt, z * melt)
  }
  ice.computeVertexNormals()
  return ice
}

// Batched half-wheel. Rind, pith, separate lobes and juice vesicles have
// thickness on both cut faces, so the slice also works in the orbit shot.
export function citrusGeometry(color: string) {
  const random = seeded(772)
  const blood = color.toLowerCase() === '#ff3b00'
  const lime = color.toLowerCase() === '#ccff00'
  const rind = blood ? '#ef500b' : lime ? '#719b06' : '#f5bf16'
  const pulp = blood ? '#ff5019' : lime ? '#cce833' : '#ffe453'
  const parts: THREE.BufferGeometry[] = []

  function tint(geometry: THREE.BufferGeometry, hex: string, light = 1) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    const c = new THREE.Color(hex).multiplyScalar(light)
    const count = g.attributes.position.count
    const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
    for (let i = 0; i < count; i++) colors.setXYZ(i, c.r, c.g, c.b)
    g.setAttribute('color', colors)
    parts.push(g)
  }

  function segment(radius: number, depth: number, start: number, end: number, core: number) {
    const path = new THREE.Shape()
    path.absarc(0, 0, radius, start, end, false)
    path.absarc(0, 0, core, end, start, true)
    path.closePath()
    return new THREE.ExtrudeGeometry(path, {
      depth, bevelThickness: .005, bevelSize: .004, bevelSegments: 2,
      curveSegments: end - start > 1 ? 28 : 5,
    }).translate(0, 0, -depth / 2)
  }

  tint(segment(.423, .1, 0, Math.PI, .001), rind)
  tint(segment(.405, .105, 0, Math.PI, .001), '#fff4bf')
  const arc = Math.PI / 6
  for (let i = 0; i < 6; i++) {
    const angle = arc * i
    tint(segment(.372, .109, angle + .026, angle + arc - .026, .035), pulp, .72 + .23 * random())
    for (let j = 0; j < 20; j++) {
      const r = .1 + .222 * Math.sqrt(random())
      const a = angle + .068 + random() * (arc - .136)
      for (const sign of [-1, 1]) {
        const cell = new THREE.IcosahedronGeometry(1, 0)
          .scale(.024 + random() * .025, .009 + random() * .007, .01)
          .rotateZ(a)
          .translate(Math.cos(a) * r, Math.sin(a) * r, sign * .059)
        tint(cell, pulp, .85 + random() * .62)
      }
    }
  }
  const wheel = mergeGeometries(parts)
  parts.forEach(part => part.dispose())
  return wheel
}

export function meniscus() {
  const surface = new THREE.RingGeometry(.0001, INNER, 72, 26)
  surface.rotateX(-Math.PI / 2)
  for (const attr of [surface.attributes.position, surface.attributes.normal]) {
    if (attr instanceof THREE.BufferAttribute) attr.setUsage(THREE.DynamicDrawUsage)
  }
  return surface
}

export function ripple(surface: THREE.RingGeometry, at: THREE.Vector3, flow: number, time: number) {
  const p = surface.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    const r = Math.sqrt((x - at.x) ** 2 + (z - at.z) ** 2)
    const edge = (x * x + z * z) / (INNER * INNER)
    const contact = Math.exp(-r * r * 42)
    const wave = .046 * Math.sin(23 * r - time * 12) / (1 + 2.9 * r)
    const slosh = .009 * Math.sin(9 * x + 2.7 * time) * Math.cos(z * 11 - 1.8 * time)
    const height = slosh + flow * (wave - .092 * contact)
    p.setY(i, height * (1 - edge) + .022 * edge ** 12)
  }
  p.needsUpdate = true
  surface.computeVertexNormals()
}
