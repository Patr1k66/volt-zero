import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { makeLid, tabPivot, valvePivot } from './lidGeometry'
import { mistFragment, mistVertex } from './lidMist'
import { smooth, type Motion } from './motion'

type Props = { motion: Motion; color: string }

function hash(n: number) {
  const p = Math.sin(n * 21.7281 + 1.314) * 31798.193
  return p - Math.floor(p)
}

function brushedMetal() {
  const width = 128
  const height = 512
  const pixels = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const grain = 140 + 63 * hash(y)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      pixels[4 * i + 1] = grain + 50 * hash(i)
    }
  }
  // MeshStandardMaterial takes roughness from the green channel.
  const map = new THREE.DataTexture(pixels, width, height)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

function LidCondensation() {
  const mesh = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    const drop = new THREE.Object3D()
    for (let i = 0; i < mesh.current.count; i++) {
      const angle = (i % 2 ? Math.PI : 0) + (hash(i + 11) - 0.5) * 1.94
      const distance = 0.43 + 0.145 * hash(i + 83)
      const r = 0.003 + 0.019 * hash(i + 95) ** 4
      drop.position.set(Math.cos(angle) * distance, r * 0.15, Math.sin(angle) * distance)
      drop.scale.set(r, r * 0.75, r)
      drop.updateMatrix()
      mesh.current.setMatrixAt(i, drop.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  }, [])
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, 55]}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshPhysicalMaterial color="#c6d1d6" roughness={0.075} metalness={0.76}
        transparent opacity={0.74} clearcoat={1} />
    </instancedMesh>
  )
}

const droplets = 110
const bubbles = 32
const clouds = 11
const jets = Array.from({ length: droplets + bubbles }, (_, i) => {
  const angle = 2 * Math.PI * hash(i)
  const spread = 0.13 + 1.4 * hash(i + 200)
  const vy = 0.9 + hash(i + 400) * 2.45
  return {
    delay: hash(i + 600) * 0.27,
    radius: (i < droplets ? 0.004 : 0.011) * (1 + hash(i + 800) ** 3 * 2.2),
    vx: Math.cos(angle) * spread,
    vz: Math.sin(angle) * spread + 0.38,
    vy,
  }
})

function PressureRelease({ motion, color }: Props) {
  const root = useRef<THREE.Group>(null!)
  const drops = useRef<THREE.InstancedMesh>(null!)
  const gas = useRef<THREE.InstancedMesh>(null!)
  const vapour = useRef<THREE.InstancedMesh>(null!)
  const mist = useRef<THREE.ShaderMaterial>(null!)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const initialUniforms = useMemo(() => ({
    seconds: { value: 0 }, density: { value: 0 }, tint: { value: new THREE.Color() },
  }), [])

  useFrame(() => {
    const p = motion.burst
    root.current.visible = p > 0 && p < 1 && !motion.reduced
    if (!root.current.visible) return

    // Sample trajectories by scroll position instead of integrating frame deltas.
    // Reverse scrolling thus pulls every droplet back through the same opening.
    let dropCount = 0
    let gasCount = 0
    jets.forEach(({ delay, radius, vx, vy, vz }, i) => {
      const t = p - delay
      const height = t * (vy - 2.3 * t)
      if (t <= 0 || height < 0) return
      const r = radius * (1 - smooth(0.58, 1, p)) * smooth(0, 0.05, t)
      const v = vy - 4.6 * t
      dummy.position.set(vx * (0.075 + t), height, vz * (0.06 + t))
      dummy.scale.set(r, i < droplets ? r * (1.1 + Math.abs(v) * 0.55) : r, r)
      dummy.rotation.set(Math.atan2(vz, Math.hypot(vx, v)), 0, -Math.atan2(vx, v), 'ZXY')
      dummy.updateMatrix()
      if (i < droplets) drops.current.setMatrixAt(dropCount++, dummy.matrix)
      else gas.current.setMatrixAt(gasCount++, dummy.matrix)
    })
    drops.current.count = dropCount
    gas.current.count = gasCount
    drops.current.instanceMatrix.needsUpdate = gas.current.instanceMatrix.needsUpdate = true

    const uniforms = mist.current.uniforms
    uniforms.seconds.value = motion.time
    uniforms.density.value = 0.57 * smooth(0, 0.12, p) * (1 - smooth(0.19, 1, p))
    uniforms.tint.value.set(color)
    dummy.rotation.set(0, 0, 0)
    for (let i = 0; i < clouds; i++) {
      const age = Math.max(0, p - i * 0.018)
      const angle = 2.4 * i
      const spread = age * (0.4 + hash(i) * 0.7)
      dummy.position.set(
        Math.sin(angle) * spread,
        age * (0.43 + 1.27 * hash(i + 12)),
        spread * Math.cos(angle) + age * 0.39,
      )
      dummy.scale.setScalar(Math.sqrt(age) * (0.4 + hash(i + 24) * 0.23))
      dummy.updateMatrix()
      vapour.current.setMatrixAt(i, dummy.matrix)
    }
    vapour.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group ref={root} position={[0, 0.003, 0.35]} visible={false}>
      <instancedMesh ref={drops} args={[undefined, undefined, droplets]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshPhysicalMaterial color={color} roughness={0.09} clearcoat={1}
          envMapIntensity={1.6} transparent opacity={0.84} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={gas} args={[undefined, undefined, bubbles]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshPhysicalMaterial color="#dce8ed" roughness={0.08} metalness={0.65} clearcoat={1}
          envMapIntensity={2.2} transparent opacity={0.63} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={vapour} args={[undefined, undefined, clouds]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 2]} />
        <shaderMaterial ref={mist} uniforms={initialUniforms} vertexShader={mistVertex} fragmentShader={mistFragment}
          transparent depthWrite={false} />
      </instancedMesh>
    </group>
  )
}

export function Lid({ motion, color }: Props) {
  const body = useMemo(makeLid, [])
  const grain = useMemo(brushedMetal, [])
  const lever = useRef<THREE.Group>(null!)
  const panel = useRef<THREE.Group>(null!)
  useEffect(() => () => grain.dispose(), [grain])
  useFrame(() => {
    const angle = THREE.MathUtils.degToRad(65) * motion.tab
    lever.current.rotation.x = angle

    // The panel tracks the tab's bottom front edge until the score tears.
    // Then the panel swings farther in and stays there when the lever returns.
    const reach = 0.243 - tabPivot
    const depth = reach * Math.sin(angle) + 0.01 * Math.cos(angle) - 0.029
    const run = tabPivot - valvePivot + reach * Math.cos(angle) - 0.01 * Math.sin(angle)
    const contact = Math.atan2(depth, run)
    panel.current.rotation.x = Math.max(contact, THREE.MathUtils.degToRad(103) * motion.valve)
  })
  const anodized = { color, metalness: 0.68, roughness: 0.3, clearcoat: 0.55 }
  return (
    <group>
      <mesh position={[0, -0.36, 0]}>
        <cylinderGeometry args={[0.702, 0.72, 0.686, 48]} />
        <meshStandardMaterial color="#0b0c0d" side={THREE.BackSide} roughness={0.9} />
      </mesh>
      <mesh geometry={body.plate}>
        <meshStandardMaterial color="#bdc3c6" metalness={0.82} roughness={0.5}
          envMapIntensity={0.76} roughnessMap={grain} />
      </mesh>
      <mesh geometry={body.machined}>
        <meshStandardMaterial color="#eff2f5" metalness={0.93} roughness={0.2} />
      </mesh>
      <mesh geometry={body.details}>
        <meshStandardMaterial color="#7d878e" metalness={0.88} roughness={0.31} />
      </mesh>
      <mesh geometry={body.score}>
        <meshStandardMaterial color="#393e43" metalness={0.65} roughness={0.46} />
      </mesh>
      <group ref={panel} position={[0, 0, valvePivot]}>
        <mesh geometry={body.panel} position={[0, 0, -valvePivot]}>
          <meshStandardMaterial color="#b4bec5" metalness={0.81} roughness={0.51}
            envMapIntensity={0.67} roughnessMap={grain} />
        </mesh>
      </group>
      <mesh geometry={body.anchor}>
        <meshPhysicalMaterial {...anodized} />
      </mesh>
      <group ref={lever} position={[0, 0.033, tabPivot]}>
        <mesh geometry={body.tab} position={[0, -0.033, -tabPivot]}>
          <meshPhysicalMaterial {...anodized} />
        </mesh>
      </group>
      <LidCondensation />
      <PressureRelease motion={motion} color={color} />
    </group>
  )
}
