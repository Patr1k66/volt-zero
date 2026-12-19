import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { smooth, type Motion } from './motion'
import { seedRandom } from './print'

const R = .865
const count = 192
const rows = 16
const sides = 6
const water = { transmission: .9, ior: 1.33, roughness: .05, envMapIntensity: 3.2 }

function place(mesh: T.InstancedMesh, temp: T.Object3D, i: number, angle: number,
  y: number, radius: number, stretch: number, lean: number) {
  temp.position.set(R * Math.sin(angle), y, R * Math.cos(angle))
  temp.rotation.set(0, angle, lean, 'YXZ')
  temp.scale.set(radius, radius * stretch, radius * .81)
  temp.updateMatrix()
  mesh.setMatrixAt(i, temp.matrix)
}

// Suppress the opaque diffuse lobe of a tiny volume of clear water. The
// highlights at its rim come from the studio reflection and internal focus.
export const waterOptics: T.MeshPhysicalMaterial['onBeforeCompile'] = shader => {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <transmission_fragment>', 'totalDiffuse *= .1;\n#include <transmission_fragment>')
    .replace('#include <opaque_fragment>', /* glsl */ `
      float rim = 1. - saturate(dot(normal, geometryViewDir));
      float lens = max(0., dot(normal, vec3(.38, -.70, .60)));
      outgoingLight *= 1. - .7 * smoothstep(.07, .56, rim);
      outgoingLight += 1.5 * totalSpecular + vec3(.95, 1., .89) * pow(lens, 14.);
      #include <opaque_fragment>
    `)
}

// The built-in transmission shader only accounts for model scale. Include each
// cap's own height so a pinprick of dew refracts less than a sliding drop.
const waterDepth: T.MeshPhysicalMaterial['onBeforeCompile'] = shader => {
  const varying = 'varying float vDewDepth;\n'
  shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n vDewDepth = max(position.z, 0.) * length(instanceMatrix[2].xyz);')
  // Limit diffuse scatter on black ink. The lower part of a convex bead
  // concentrates the softbox light, while its perimeter shades the label.
  const refraction = T.ShaderChunk.transmission_fragment
    .replace('material.thickness = thickness;', 'material.thickness = vDewDepth;')
  shader.fragmentShader = varying + shader.fragmentShader
    .replace('#include <transmission_fragment>', 'totalDiffuse *= .19;\n' + refraction)
    .replace('#include <opaque_fragment>', /* glsl */ `
      float rim = 1. - saturate(dot(normal, geometryViewDir));
      float caustic = max(0., dot(normal, vec3(.38, -.70, .60)));
      outgoingLight *= 1. - .68 * smoothstep(.02, .71, rim);
      outgoingLight += vec3(.91, .98, 1.) * 1.1 * pow(caustic, 16.);
      #include <opaque_fragment>
    `)
}

function createRunners() {
  // Stagger the start of each run on both faces of the can.
  return [-.84, -.22, .53, 1.98, 2.89, 3.73].map((start, i) => ({
    start, angle: start, phase: (.20 + i * .32) % .89, speed: .031 + .0035 * i,
    radius: [.043, .035, .05, .036, .044, .04][i],
    angles: new Float32Array(rows).fill(start), heights: new Float32Array(rows),
  }))
}

// One continuous, tapered half-round strip per trail. Its vertex alpha fades
// towards the dry end. Only the position and normal buffers change in flight.
function createTrails(n: number) {
  const geo = new T.BufferGeometry()
  const points = n * rows * sides
  for (const key of ['position', 'normal']) {
    geo.setAttribute(key, new T.BufferAttribute(new Float32Array(points * 3), 3).setUsage(T.DynamicDrawUsage))
  }
  const colors = new T.BufferAttribute(new Float32Array(points * 4), 4)
  const indices = []
  for (let k = 0; k < points; k++) {
    const row = Math.floor(k / sides) % rows
    colors.setXYZW(k, 1, 1, 1, (1 - row / (rows - 1)) ** 1.3)
    if (row < rows - 1 && k % sides < sides - 1) {
      indices.push(k, k + 1, k + sides, k + 1, k + sides + 1, k + sides)
    }
  }
  geo.setAttribute('color', colors)
  geo.setIndex(indices)
  return geo
}

const arc = Array.from({ length: sides }, (_, i) => {
  const a = (i / (sides - 1) - .5) * Math.PI
  return { side: Math.sin(a), up: Math.cos(a) }
})

export function Condensation({ motion }: { motion: Motion }) {
  const mesh = useRef<T.InstancedMesh>(null!)
  const state = useMemo(() => {
    const runners = createRunners()
    const cap = new T.SphereGeometry(1, 14, 7, 0, 2 * Math.PI, 0, Math.PI / 2 + .1)
    cap.rotateX(Math.PI / 2)
    return { runners, cap, trails: createTrails(runners.length), temp: new T.Object3D(),
      gravity: new T.Vector3(), inverse: new T.Quaternion() }
  }, [])
  const { runners, cap, trails, temp, gravity, inverse } = state

  useLayoutEffect(() => {
    const rng = seedRandom(8115)
    const beads = mesh.current
    beads.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const occupied = runners.map(d => ({ angle: d.angle, y: 1.32 - d.phase * 2.75, radius: d.radius }))
    for (let i = runners.length; i < count; i++) {
      const radius = .005 + .029 * rng() ** 2.8
      let angle: number, y: number
      do {
        angle = rng() * Math.PI * 2
        y = rng() * 2.82 - 1.467
      } while (occupied.some(d => Math.abs(d.y - y) < 1.5 * (d.radius + radius)
        && Math.abs(2 * R * Math.sin((d.angle - angle) / 2)) < d.radius + radius))
      occupied.push({ angle, y, radius })
      place(beads, temp, i, angle, y, radius, .88 + rng() * .47, (rng() - .5) * .51)
    }
    beads.instanceMatrix.needsUpdate = true
    return () => { cap.dispose(); trails.dispose() }
  }, [runners, cap, trails, temp])

  const initialized = useRef(false)
  useFrame((_, delta) => {
    const beads = mesh.current
    const can = beads.parent!
    if (!can.visible || (motion.reduced && initialized.current)) return
    const dt = motion.reduced ? 0 : Math.min(delta, .065)
    gravity.set(0, -1, 0).applyQuaternion(inverse.copy(can.quaternion).invert())
    const follow = 1 - Math.exp(-5.6 * dt)
    const { position, normal } = trails.attributes
    for (let i = 0; i < runners.length; i++) {
      const drop = runners[i]
      const { angles, heights, speed, radius } = drop
      const advance = speed * dt * (1 + .42 * Math.sin(drop.phase * 35 + i))
      drop.phase += advance * Math.max(0, -gravity.y)
      const restart = drop.phase >= 1
      if (restart) {
        drop.phase -= 1
        drop.angle = drop.start
      }
      const p = drop.phase
      const tangent = gravity.x * Math.cos(drop.angle) - gravity.z * Math.sin(drop.angle)
      drop.angle += advance * (1.4 * tangent + .23 * Math.sin(47 * p + i))
      const y = 1.32 - p * 2.75
      const r = Math.max(.0001, radius * smooth(0, .08, p) * (1 - smooth(.92, 1, p)))
      place(beads, temp, i, drop.angle, y, r, 1.36 + .14 * Math.sin(p * 26), tangent * .48)
      if (!initialized.current || restart) {
        angles.fill(drop.angle)
        heights.fill(y)
      }
      angles[0] = drop.angle
      heights[0] = y
      for (let j = 0; j < rows; j++) {
        if (j) {
          angles[j] += (angles[j - 1] - angles[j]) * follow
          heights[j] += (heights[j - 1] - heights[j]) * follow
        }
        const s = Math.sin(angles[j]), c = Math.cos(angles[j])
        const width = r * .275 * (1 - .8 * j / rows)
        for (let k = 0; k < sides; k++) {
          const { side, up } = arc[k]
          const index = (i * rows + j) * sides + k
          const height = R + width * up * .41
          position.setXYZ(index, s * height + c * side * width, heights[j], c * height - s * side * width)
          normal.setXYZ(index, c * side * .41 + s * up, 0, -s * side * .41 + c * up)
        }
      }
    }
    if (initialized.current) beads.instanceMatrix.addUpdateRange(0, 16 * runners.length)
    beads.instanceMatrix.needsUpdate = position.needsUpdate = normal.needsUpdate = true
    initialized.current = true
  })

  return (
    <>
      <instancedMesh ref={mesh} args={[cap, undefined, count]} frustumCulled={false}>
        <meshPhysicalMaterial {...water} thickness={.025} onBeforeCompile={waterDepth} />
      </instancedMesh>
      <mesh geometry={trails} frustumCulled={false}>
        <meshPhysicalMaterial {...water} thickness={.002} transmission={.7} transparent
          vertexColors opacity={.75} depthWrite={false} />
      </mesh>
    </>
  )
}
