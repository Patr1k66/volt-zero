import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Motion } from './motion'
import { edgeLight, sodaLight } from './glassOptics'
import {
  citrusGeometry, FLOOR, iceGeometry, INNER, meniscus, ripple, seeded, TAU, tumbler,
} from './glassGeometry'

type Props = { motion: Motion; color: string }

const DEW = 430
const CO2 = 320
const SPRAY = 68
const CUBES = [
  { pitch: -.18, roll: .08, spin: .44, size: .509 },
  { pitch: .46, roll: -.21, spin: -.09, size: .505 },
  { pitch: .22, roll: -.19, spin: -.12, size: .46 },
  { pitch: -.35, roll: .23, spin: .13, size: .454 },
]
const WATER_RADIUS = INNER - .003
const WATER_BASE = FLOOR + .003

function Condensation() {
  const ref = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    const rand = seeded(0x71a1)
    const bead = new THREE.Object3D()
    for (let i = 0; i < DEW; i++) {
      const a = rand() * TAU
      const r = .003 + .024 * rand() ** 3
      bead.position.set(.791 * Math.sin(a), .135 + rand() * 2.45, .791 * Math.cos(a))
      bead.rotation.set(0, a, .24 * (rand() - .5))
      bead.scale.set(r, r * (1 + 18 * r), r * .65)
      bead.updateMatrix()
      ref.current.setMatrixAt(i, bead.matrix)
    }
    ref.current.instanceMatrix.needsUpdate = true
  }, [])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, DEW]} renderOrder={5}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshPhysicalMaterial color="#e2f9ff" roughness={.056} ior={1.333} transmission={.79}
        thickness={.036} transparent opacity={.75} depthWrite={false} envMapIntensity={1.65} />
    </instancedMesh>
  )
}

function Garnish({ motion, color }: Props) {
  const ice = useMemo(iceGeometry, [])
  const citrus = useMemo(() => citrusGeometry(color), [color])
  const cubes = useRef<THREE.InstancedMesh>(null!)
  const slices = useRef<THREE.InstancedMesh>(null!)
  const obj = useMemo(() => new THREE.Object3D(), [])
  const columns = useMemo(() => [
    { height: 1.18, base: FLOOR, velocity: 0 },
    { height: 1.06, base: FLOOR, velocity: 0 },
  ], [])
  useEffect(() => () => ice.dispose(), [ice])
  useEffect(() => () => citrus.dispose(), [citrus])

  useFrame((_, delta) => {
    if (!motion.glass) return
    const t = motion.reduced ? 0 : motion.time
    const level = motion.impact.y
    // Two pairs of cubes in contact. Net upward force is the displaced
    // fraction of water minus relative ice density. Clamp lag on scroll seeks.
    const dt = Math.min(delta, .033)
    for (const [i, pile] of columns.entries()) {
      const rho = .917
      const wave = motion.reduced ? 0 : (.019 + motion.flow * .025) * Math.sin(t * 3.2 + i * 2)
      const waterline = level + wave
      const target = Math.max(FLOOR, waterline - pile.height * rho)
      if (motion.reduced || Math.abs(target - pile.base) > .27) {
        pile.velocity = 0
        pile.base = target
      }
      const immersed = THREE.MathUtils.clamp((waterline - pile.base) / pile.height, 0, 1)
      pile.velocity += (immersed / rho - 1) * 92 * dt
      pile.velocity *= Math.exp(-7 * dt)
      pile.base = Math.max(FLOOR, pile.base + pile.velocity * dt)
      if (pile.base === FLOOR) pile.velocity = Math.max(0, pile.velocity)
      const drift = THREE.MathUtils.smoothstep(pile.base - FLOOR, 0, .35)
      for (let j = 0; j < 2; j++) {
        const k = i * 2 + j
        const cube = CUBES[k]
        const phase = k * 2.2 + t * 1.9
        const roll = drift * Math.sin(phase) * (.088 + motion.flow * .055)
        obj.position.set(
          (i ? .292 : -.286) + .012 * Math.cos(phase) * drift,
          pile.base + (j + .5) * pile.height * .5,
          .047 * Math.sin(k * 4.1 + .5) + .018 * Math.sin(phase) * drift,
        )
        obj.rotation.set(cube.pitch + roll, .4 * Math.sin(k + .45) - roll,
          cube.roll + roll + drift * cube.spin, 'XYZ')
        obj.scale.setScalar(cube.size)
        obj.updateMatrix()
        cubes.current.setMatrixAt(k, obj.matrix)
      }
    }
    cubes.current.instanceMatrix.needsUpdate = true

    for (let i = 0; i < 2; i++) {
      const moving = THREE.MathUtils.smoothstep(level, .58, 1.25)
      const y = Math.max(i ? .78 : .49, level - (i ? .19 : 1.36))
      const angle = i ? Math.PI - .07 : 1.55 * THREE.MathUtils.smoothstep(level, 1.7, 2.44)
      obj.position.set(.49 * Math.sin(angle), y + .021 * Math.sin(t * 2.4 + i) * moving,
        .49 * Math.cos(angle))
      obj.rotation.set(i ? .08 : .05, angle,
        (i ? .78 : -.66) + .12 * Math.sin(t * 1.6 + i) * moving, 'YXZ')
      obj.scale.setScalar(i ? .93 : 1)
      obj.updateMatrix()
      slices.current.setMatrixAt(i, obj.matrix)
    }
    slices.current.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={cubes} args={[ice, undefined, CUBES.length]} frustumCulled={false} renderOrder={1}>
        <meshPhysicalMaterial color="#d9efff" ior={1.31} transmission={.78} thickness={.48}
          roughness={.071} transparent opacity={.92} clearcoat={.7} clearcoatRoughness={.056}
          attenuationDistance={1.1} attenuationColor="#b0deff" envMapIntensity={1.68} />
      </instancedMesh>
      <instancedMesh ref={slices} args={[citrus, undefined, 2]} frustumCulled={false}>
        <meshPhysicalMaterial vertexColors roughness={.43} clearcoat={.22} clearcoatRoughness={.18}
          color="#c2c2bf" />
      </instancedMesh>
    </>
  )
}

function Carbonation({ motion, color }: Props) {
  const gas = useRef<THREE.InstancedMesh>(null!)
  const spray = useRef<THREE.InstancedMesh>(null!)
  const obj = useMemo(() => new THREE.Object3D(), [])
  const particles = useMemo(() => {
    const rand = seeded(893)
    return Array.from({ length: CO2 + SPRAY }, () => ({
      azimuth: rand() * TAU, distance: Math.sqrt(rand()), offset: rand(),
      size: .004 + .014 * rand() ** 3, speed: .15 + .35 * rand(),
    }))
  }, [])
  useFrame(() => {
    if (!motion.glass) return
    const t = motion.reduced ? 0 : motion.time
    const h = motion.impact.y - FLOOR
    gas.current.count = Math.round(CO2 * motion.fill ** .74)
    spray.current.visible = motion.flow > .01 && motion.head > .99
    for (let i = 0; i < gas.current.count; i++) {
      const p = particles[i]
      const rise = (p.offset + t * p.speed) % 1
      const radius = p.distance * .685 + .019 * Math.sin(13 * rise + p.azimuth)
      obj.position.set(radius * Math.cos(p.azimuth), FLOOR + h * rise, radius * Math.sin(p.azimuth))
      obj.scale.setScalar(p.size * (.64 + .63 * rise) * Math.min(1, h * 9))
      obj.updateMatrix()
      gas.current.setMatrixAt(i, obj.matrix)
    }
    gas.current.instanceMatrix.needsUpdate = true
    if (!spray.current.visible) return
    for (let i = 0; i < SPRAY; i++) {
      const p = particles[CO2 + i]
      const phase = (p.offset + t * (1.25 + 3 * p.speed)) % 1
      const radius = .061 + p.distance * phase * .51
      const y = phase * (1 - phase) * (.16 + 3.52 * p.speed) * motion.flow
      obj.position.set(motion.impact.x + radius * Math.cos(p.azimuth),
        motion.impact.y + y, motion.impact.z + radius * Math.sin(p.azimuth))
      const size = (.008 + p.size) * (1 - phase * .55) * motion.flow
      obj.scale.set(size, size * (1 + 1.4 * Math.abs(phase - .5)), size)
      obj.updateMatrix()
      spray.current.setMatrixAt(i, obj.matrix)
    }
    spray.current.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={gas} args={[undefined, undefined, CO2]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 5]} />
        <meshStandardMaterial color="#f4ffff" emissive={color} emissiveIntensity={1.65}
          roughness={.09} metalness={.24} />
      </instancedMesh>
      <instancedMesh ref={spray} args={[undefined, undefined, SPRAY]} frustumCulled={false}>
        <sphereGeometry args={[1, 9, 6]} />
        <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={.47}
          roughness={.06} clearcoat={1} transparent opacity={.88} />
      </instancedMesh>
    </>
  )
}

function Drink({ motion, color }: Props) {
  const surface = useMemo(meniscus, [])
  const volume = useRef<THREE.Group>(null!)
  const walls = useRef<THREE.Group>(null!)
  const top = useRef<THREE.Mesh>(null!)
  useEffect(() => () => surface.dispose(), [surface])
  useFrame(() => {
    if (!motion.glass) return
    volume.current.visible = motion.fill > .0001
    if (!volume.current.visible) return
    const h = Math.max(.001, motion.impact.y - WATER_BASE)
    walls.current.position.y = WATER_BASE + h / 2
    walls.current.scale.y = h
    top.current.position.y = motion.impact.y
    ripple(surface, motion.impact, motion.flow * Math.min(1, 7 * h), motion.reduced ? 0 : motion.time)
  })

  return (
    <group ref={volume}>
      <group ref={walls}>
        {/* The far side supplies the transmitted colour to the ice and glass.
            The nearer side tints the bubbles and fruit without hiding them. */}
        <mesh>
          <cylinderGeometry args={[WATER_RADIUS, WATER_RADIUS, 1, 96]} />
          <meshStandardMaterial color={color} onBeforeCompile={sodaLight}
            side={THREE.BackSide} roughness={.26} metalness={.21} />
        </mesh>
        <mesh renderOrder={2}>
          <cylinderGeometry args={[WATER_RADIUS, WATER_RADIUS, 1, 96, 1, true]} />
          <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={.14}
            transparent opacity={.24} transmission={.35} thickness={.36} ior={1.335}
            roughness={.11} depthWrite={false} />
        </mesh>
      </group>
      <mesh ref={top} geometry={surface} renderOrder={2}>
        <meshPhysicalMaterial color={color} roughness={.07} ior={1.335} transmission={.36}
          thickness={.16} transparent opacity={.87} emissive={color} emissiveIntensity={.18}
          clearcoat={.66} clearcoatRoughness={.04} />
      </mesh>
    </group>
  )
}

export function Highball({ motion, color }: Props) {
  const glass = useMemo(tumbler, [])
  useEffect(() => () => glass.dispose(), [glass])
  return (
    <>
      <mesh geometry={glass} renderOrder={4}>
        <meshPhysicalMaterial color="#eefaff" ior={1.51} transmission={.985} thickness={.075}
          onBeforeCompile={edgeLight} roughness={.036} transparent opacity={.43} depthWrite={false}
          envMapIntensity={1.32} attenuationColor="#d2fff9" attenuationDistance={1.28} />
      </mesh>
      <Condensation />
      <Drink motion={motion} color={color} />
      <Garnish motion={motion} color={color} />
      <Carbonation motion={motion} color={color} />
    </>
  )
}
