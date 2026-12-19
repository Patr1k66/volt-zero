import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Object3D, Vector3, Vector4 } from 'three'
import type { Group, InstancedMesh, Mesh, MeshPhysicalMaterial } from 'three'
import { createJet } from './jetGeometry'
import { smooth, type Motion } from './motion'

function createOptics() {
  const phase = { value: new Vector4() }
  // Retain Three's screen-space transmission and reflected light. Advect
  // fine surface corrugations and internal caustics along the larger waves.
  const compile: MeshPhysicalMaterial['onBeforeCompile'] = shader => {
    shader.uniforms.jetPhase = phase
    shader.vertexShader = 'uniform vec4 jetPhase; varying vec2 vJet;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        float travel = mix(jetPhase.x, jetPhase.y, uv.x);
        vJet = vec2(6.2831853 * uv.y, travel * jetPhase.z - jetPhase.w);
        transformed += normal * .0018 * sin(4.0 * vJet.x + 68.0 * vJet.y)
                     * smoothstep(.0, .1, uv.x) * (1.0 - smoothstep(.9, 1., uv.x));
      `)
    shader.fragmentShader = 'varying vec2 vJet;\n' + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        #include <emissivemap_fragment>
        float fold = cos(4. * vJet.x + 44. * vJet.y + 1.2 * sin(29. * vJet.y));
        float vein = smoothstep(.69, .99, fold) * (.5 + .5 * sin(61. * vJet.y));
        float facing = saturate(dot(normal, normalize(vViewPosition)));
        float fresnel = pow(1.0 - facing, 3.);
        totalEmissiveRadiance *= .49 + .19 * fold + 1.58 * fresnel + .67 * vein;
        totalEmissiveRadiance += vec3(.73, .90, 1.) * (fresnel * .26 + vein * .15);
      `)
  }
  return { phase, compile }
}

const up = new Vector3(0, 1, 0)
const spray = Array.from({ length: 42 }, (_, i) => {
  const angle = i * 2.39996
  const spread = .055 + ((i * .5367) % 1) ** 2 * .18
  return {
    dx: spread * Math.cos(angle), dz: spread * Math.sin(angle),
    phase: (i * .781) % 1,
    radius: .006 + .016 * ((i * .419) % 1) ** 2,
    speed: .91 + .18 * ((i * .131) % 1),
  }
})

export function Stream({ motion, color }: { motion: Motion; color: string }) {
  const group = useRef<Group>(null!)
  const core = useRef<Mesh>(null!)
  const droplets = useRef<InstancedMesh>(null!)
  const jet = useMemo(createJet, [])
  const { phase, compile } = useMemo(createOptics, [])
  const drop = useMemo(() => new Object3D(), [])
  const tangent = useMemo(() => new Vector3(), [])
  const fallPhase = useRef(0)
  useEffect(() => () => jet.tube.dispose(), [jet])

  function bead(index: number, t: number, radius: number, stretch: number, dx = 0, dz = 0) {
    jet.path.getPoint(t, drop.position)
    jet.path.getPoint(Math.min(1, t + .002), tangent).sub(drop.position).normalize()
    drop.position.x += dx
    drop.position.z += dz
    drop.quaternion.setFromUnitVectors(up, tangent)
    drop.scale.set(radius, radius * stretch, radius)
    drop.updateMatrix()
    droplets.current.setMatrixAt(index, drop.matrix)
  }

  useFrame((_, dt) => {
    const { spout, target, head, tail, flow } = motion
    const height = spout.y - target.y
    group.current.visible = flow > 0 && head > tail && height > .02
    if (!group.current.visible) return

    const duration = Math.max(.24, Math.sqrt(height) * .36)
    const start = Math.min(1, tail * 1.32)
    jet.bend(motion, duration)
    core.current.visible = head - start > .0005
    if (core.current.visible) {
      jet.sweep(motion, start, duration)
      phase.value.set(start, head, duration, motion.time)
    }

    // Integrate speed so rising liquid doesn't cause sudden changes in phase.
    if (!motion.reduced) fallPhase.current += Math.min(dt, .065) / duration
    let count = 0
    for (const particle of spray) {
      const t = (fallPhase.current * particle.speed + particle.phase) % 1
      if (t <= start || t >= head) continue
      const separation = .31 + .69 * t
      const size = particle.radius * Math.sqrt(flow) * smooth(0, .17, t - start)
        * smooth(0, .06, head - t)
      bead(count++, t, size, 1.25 + 1.7 * t, particle.dx * separation, particle.dz * separation)
    }

    // After necking, the final beads follow the same accelerating trajectory
    // and hit the surface one by one after the main column has landed.
    if (tail > 0) {
      for (let i = 0; i < 3; i++) {
        const t = tail * (1.22 - i * .11)
        if (t >= 1) continue
        const size = (.053 - .012 * i) * smooth(0, .14, tail) * (1 - smooth(.94, 1, t))
        bead(count++, t, size, 1.77 - .55 * t, .017 * Math.sin(4 * i + t))
      }
    }
    droplets.current.count = count
    droplets.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group ref={group} visible={false}>
      <mesh ref={core} geometry={jet.tube} frustumCulled={false}>
        <meshPhysicalMaterial
          color={color} emissive={color} emissiveIntensity={.42}
          transmission={.68} thickness={.18} ior={1.333}
          roughness={.056} envMapIntensity={1.23} clearcoat={.36} clearcoatRoughness={.045}
          onBeforeCompile={compile}
        />
      </mesh>
      <instancedMesh ref={droplets} args={[undefined, undefined, spray.length + 3]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 7]} />
        <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={.28}
          transmission={.59} thickness={.038} ior={1.333} roughness={.05} envMapIntensity={1.6} />
      </instancedMesh>
    </group>
  )
}
