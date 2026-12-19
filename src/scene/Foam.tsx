import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { waves, slope, foamVertex, foamFragment, fizzVertex, fizzFragment } from './glassFizz'
import { meniscus, seeded, TAU } from './glassGeometry'
import type { Motion } from './motion'

const GAS = 360
const FROTH = 224
const SPRAY = 91
const PARTICLES = GAS + FROTH + SPRAY

function makeFizz(motion: Motion) {
  const uniforms = {
    impact: { value: motion.impact },
    seconds: { value: 0 },
    pressure: { value: 0 },
    tint: { value: new THREE.Color() },
  }
  const disc = meniscus()
  const bead = new THREE.SphereGeometry(1, 8, 6)
  const seeds = new THREE.InstancedBufferAttribute(new Float32Array(PARTICLES * 4), 4)
  const rand = seeded(0x8912)
  for (let i = 0; i < PARTICLES; i++) seeds.setXYZW(i, rand() * TAU, rand(), rand(), rand())
  bead.setAttribute('seed', seeds)

  const foam = new THREE.ShaderMaterial({
    uniforms, vertexShader: foamVertex, fragmentShader: foamFragment,
    transparent: true, depthWrite: false,
  })
  const bubbles = new THREE.ShaderMaterial({
    defines: { GAS, FROTH }, uniforms, vertexShader: fizzVertex, fragmentShader: fizzFragment,
    transparent: true, depthWrite: false,
  })
  const refract: THREE.MeshPhysicalMaterial['onBeforeCompile'] = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = waves + shader.vertexShader
      .replace('#include <beginnormal_vertex>', slope)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, height, position.z);')
  }

  return { uniforms, foam, bubbles, disc, bead, refract }
}

export function Foam({ motion, color }: { motion: Motion; color: string }) {
  const fizz = useMemo(() => makeFizz(motion), [motion])
  const particles = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    fizz.uniforms.tint.value.set(color)
  }, [fizz, color])
  useEffect(() => () => {
    fizz.foam.dispose()
    fizz.bubbles.dispose()
    fizz.disc.dispose()
    fizz.bead.dispose()
  }, [fizz])

  useFrame(() => {
    if (!motion.glass || !motion.fill) return
    const pressure = motion.head < 1 ? 0 : motion.flow * THREE.MathUtils.smoothstep(motion.fill, 0, .04)
    fizz.uniforms.seconds.value = motion.reduced ? 0 : motion.time
    fizz.uniforms.pressure.value = pressure
    particles.current.count = pressure > .001 ? PARTICLES : GAS + FROTH
  })

  return (
    <>
      <mesh geometry={fizz.disc} frustumCulled={false} renderOrder={2}>
        <meshPhysicalMaterial color={color} roughness={.056} ior={1.335} transmission={.45}
          thickness={.16} transparent opacity={.88} emissive={color} emissiveIntensity={.13}
          onBeforeCompile={fizz.refract} clearcoat={.25} clearcoatRoughness={.043} />
      </mesh>
      <mesh geometry={fizz.disc} material={fizz.foam} frustumCulled={false} renderOrder={3} />
      <instancedMesh ref={particles} args={[fizz.bead, fizz.bubbles, PARTICLES]}
        frustumCulled={false} renderOrder={4} />
    </>
  )
}
