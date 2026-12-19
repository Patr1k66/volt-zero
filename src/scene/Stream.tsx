import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils, Object3D, Vector3, Vector4 } from 'three'
import type { Group, InstancedMesh, MeshPhysicalMaterial } from 'three'
import type { Motion } from './motion'

// Each ring represents a time of flight, so both the ripples and the spray
// accelerate towards the glass. The mesh remains anchored to the moving lid.
const jetShader = /* glsl */ `
  uniform vec3 jetSource, jetTarget;
  uniform float jetTime, jetBend, jetLength;
  uniform vec4 jetRange; // tail, head, width, travel time
  varying vec2 vJet;

  vec3 jetPoint(float t, float theta) {
    vec3 center = mix(jetSource, jetTarget, t);
    center.y += jetBend * t * (1.0 - t);
    vec3 axis = jetTarget - jetSource;
    axis.y += jetBend * (1.0 - 2.0 * t);
    vec3 side = normalize(vec3(-axis.y, axis.x, 0.0));
    vec3 front = normalize(cross(axis, side));

    float time = t * jetRange.w - jetTime;
    float twist = theta + t * 1.8 + 0.42 * sin(time * 17.0);
    float wobble = smoothstep(0.0, 0.7, t) * jetRange.z;
    center += wobble * (side * (0.014 * sin(31.0 * time) + 0.008 * cos(63.0 * time))
                      + front * 0.012 * cos(47.0 * time));
    float radius = 0.116 * jetRange.z * inversesqrt(1.0 + 1.45 * max(0.0, t));
    radius *= 1.0 + (0.05 + 0.08 * t) * sin(49.0 * time)
                  + 0.12 * sin(2.0 * twist + 24.0 * time)
                  + 0.075 * cos(3.0 * twist - 38.0 * time)
                  + 0.045 * sin(5.0 * twist + 97.0 * time);

    // Round the detached ends into beads during the first and last drops.
    float fromTail = (t - jetRange.x) * jetLength + 0.15 * (1.0 - smoothstep(0.0, 0.05, jetRange.x));
    float toHead = (jetRange.y - t) * jetLength + 0.15 * smoothstep(0.95, 1.0, jetRange.y);
    float cap = clamp(min(fromTail, toHead) / max(radius, 0.001), 0.0, 1.0);
    radius *= sqrt(max(0.0001, cap * (2.0 - cap)));
    return center + radius * (sin(theta) * side + cos(theta) * front);
  }
`

function createJetShader() {
  const uniforms = {
    jetSource: { value: new Vector3() },
    jetTarget: { value: new Vector3() },
    jetRange: { value: new Vector4() },
    jetTime: { value: 0 },
    jetBend: { value: 0 },
    jetLength: { value: 0 },
  }
  // Deform the actual cylinder and its normals, retaining Three's environment
  // reflections, physical light response and screen-space refraction.
  const compile: MeshPhysicalMaterial['onBeforeCompile'] = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = jetShader + shader.vertexShader
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        float travel = mix(jetRange.x, jetRange.y, 1.0 - uv.y);
        float angle = uv.x * 6.28318530718;
        vJet = vec2(angle, travel * jetRange.w - jetTime);
        vec3 jetPosition = jetPoint(travel, angle);
        vec3 along = jetPoint(travel + 0.001, angle) - jetPoint(travel - 0.001, angle);
        vec3 around = jetPoint(travel, angle + 0.015) - jetPosition;
        vec3 objectNormal = normalize(cross(along, around));
      `)
      .replace('#include <begin_vertex>', 'vec3 transformed = jetPosition;')
    shader.fragmentShader = 'varying vec2 vJet;\n' + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        #include <emissivemap_fragment>
        float fold = sin(6.0 * vJet.x + 38.0 * vJet.y + 1.8 * cos(43.0 * vJet.y));
        float shimmer = smoothstep(0.65, 1.0, fold) * (0.5 + 0.5 * sin(85.0 * vJet.y));
        totalEmissiveRadiance *= 0.78 + 0.25 * fold + 0.45 * shimmer;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.21 * shimmer);
      `)
  }
  return { uniforms, compile }
}

const up = new Vector3(0, 1, 0)
const spray = Array.from({ length: 48 }, (_, i) => {
  const angle = i * 2.39996
  const spread = 0.025 + ((i * 0.5367) % 1) ** 2 * 0.22
  return {
    dx: spread * Math.cos(angle),
    dz: spread * Math.sin(angle),
    phase: (i * 0.781) % 1,
    radius: 0.005 + 0.015 * ((i * 0.419) % 1) ** 2,
    speed: 0.91 + 0.18 * ((i * 0.131) % 1),
  }
})

export function Stream({ motion, color }: { motion: Motion; color: string }) {
  const group = useRef<Group>(null!)
  const droplets = useRef<InstancedMesh>(null!)
  const { uniforms, compile } = useMemo(createJetShader, [])
  const drop = useMemo(() => new Object3D(), [])
  const tangent = useMemo(() => new Vector3(), [])
  const fallPhase = useRef(0)

  useFrame((_, dt) => {
    const { spout, target, head, tail, flow } = motion
    const height = spout.y - target.y
    group.current.visible = flow > 0.001 && head > tail && height > 0.02
    if (!group.current.visible) return

    const time = motion.reduced ? 0 : motion.time
    const bend = height * 0.81
    const length = spout.distanceTo(target)
    const duration = Math.max(0.24, Math.sqrt(height) * 0.36)
    const width = Math.sqrt(flow)
    // Let the first ring sit just inside the open valve.
    tangent.subVectors(target, spout)
    tangent.y += bend
    const inset = 0.045 * (1 - MathUtils.smoothstep(tail, 0, 0.05))
    uniforms.jetSource.value.copy(spout).addScaledVector(tangent.normalize(), -inset)
    uniforms.jetTarget.value.copy(target)
    // Overlap the moving liquid surface slightly, even at the trough of a ripple.
    uniforms.jetTarget.value.y -= MathUtils.smoothstep(head, 0.96, 1) * 0.085
    uniforms.jetRange.value.set(tail, head, width, duration)
    uniforms.jetBend.value = bend
    uniforms.jetLength.value = length
    uniforms.jetTime.value = time

    // Integrate the speed. Dividing absolute time by the changing fall time
    // would make droplets jump whenever the water level changes.
    if (!motion.reduced) fallPhase.current += Math.min(dt, 0.08) / duration
    let count = 0
    for (const particle of spray) {
      const t = (fallPhase.current * particle.speed + particle.phase) % 1
      if (t <= tail || t >= head) continue
      const separation = 0.3 + 0.7 * t
      drop.position.lerpVectors(spout, target, t)
      drop.position.x += particle.dx * separation
      drop.position.z += particle.dz * separation
      drop.position.y += bend * t * (1 - t)
      tangent.subVectors(target, spout)
      tangent.y += bend * (1 - 2 * t)
      drop.quaternion.setFromUnitVectors(up, tangent.normalize())
      const size = particle.radius * width * MathUtils.smoothstep(t - tail, 0, 0.17)
        * MathUtils.smoothstep(head - t, 0, 0.06)
      drop.scale.set(size, size * (1.25 + 1.7 * t), size)
      drop.updateMatrix()
      droplets.current.setMatrixAt(count++, drop.matrix)
    }
    droplets.current.count = count
    droplets.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group ref={group} visible={false}>
      <mesh frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 32, 112, true]} />
        <meshPhysicalMaterial
          color={color} emissive={color} emissiveIntensity={0.38}
          transmission={0.58} thickness={0.17} ior={1.335}
          roughness={0.075} envMapIntensity={1.3} clearcoat={0.66} clearcoatRoughness={0.04}
          onBeforeCompile={compile}
        />
      </mesh>
      <instancedMesh ref={droplets} args={[undefined, undefined, spray.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 9, 7]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.38}
          roughness={0.09} metalness={0.14} envMapIntensity={1.8} />
      </instancedMesh>
    </group>
  )
}
