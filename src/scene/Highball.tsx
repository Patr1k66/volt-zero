import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Motion } from './motion'
import { edgeLight, iceLight, sodaLight } from './glassOptics'
import { Foam } from './Foam'
import {
  citrusGeometry, FLOOR, iceGeometry, INNER, seeded, TAU, tumbler,
} from './glassGeometry'

type Props = { motion: Motion; color: string }

const DEW = 257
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
  const primed = useRef(false)
  const columns = useMemo(() => [
    { height: 1.18, base: FLOOR, velocity: 0 },
    { height: 1.06, base: FLOOR, velocity: 0 },
  ], [])
  useEffect(() => () => ice.dispose(), [ice])
  useEffect(() => () => citrus.dispose(), [citrus])

  useFrame((_, delta) => {
    if (!motion.glass) {
      primed.current = false
      return
    }
    const t = motion.reduced ? 0 : motion.time
    const level = motion.impact.y
    const dt = Math.min(delta, .1)
    for (let i = 0; i < columns.length; i++) {
      const pile = columns[i]
      const rho = .917
      const wave = motion.reduced ? 0 : (.019 + motion.flow * .025) * Math.sin(t * 3.2 + i * 2)
      // Equilibrium displaces a water column equal to the weight of the ice.
      // Analytic critically damped buoyancy keeps the response continuous
      // when the user changes scroll direction or the frame rate varies.
      const draft = pile.height * rho
      const target = Math.max(FLOOR, level + wave - draft)
      if (motion.reduced || !primed.current) {
        pile.velocity = 0
        pile.base = target
      } else {
        const omega = 18 / Math.sqrt(draft)
        const offset = pile.base - target
        const impulse = pile.velocity + offset * omega
        const decay = Math.exp(-omega * dt)
        pile.base = Math.max(FLOOR, target + (offset + impulse * dt) * decay)
        pile.velocity = (pile.velocity - omega * impulse * dt) * decay
      }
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
    primed.current = true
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
        <meshPhysicalMaterial color="#d9efff" ior={1.31} transmission={.72} onBeforeCompile={iceLight} thickness={.48}
          roughness={.049} transparent opacity={.94} clearcoat={.16} clearcoatRoughness={.025}
          attenuationDistance={1.05} attenuationColor="#b0deff" envMapIntensity={1.44} />
      </instancedMesh>
      <instancedMesh ref={slices} args={[citrus, undefined, 2]} frustumCulled={false}>
        <meshPhysicalMaterial vertexColors roughness={.43} clearcoat={.22} clearcoatRoughness={.18}
          color="#c2c2bf" />
      </instancedMesh>
    </>
  )
}

function Drink({ motion, color }: Props) {
  const volume = useRef<THREE.Group>(null!)
  const walls = useRef<THREE.Group>(null!)
  useFrame(() => {
    if (!motion.glass) return
    volume.current.visible = motion.fill > .0001
    if (!volume.current.visible) return
    const h = Math.max(.001, motion.impact.y - WATER_BASE)
    walls.current.position.y = WATER_BASE + h / 2
    walls.current.scale.y = h
  })

  return (
    <group ref={volume}>
      <group ref={walls}>
        {/* The far side supplies the transmitted colour to the ice and glass.
            The nearer side tints the bubbles and fruit without hiding them. */}
        <mesh>
          <cylinderGeometry args={[WATER_RADIUS, WATER_RADIUS, 1, 96]} />
          <meshStandardMaterial color={color} onBeforeCompile={sodaLight}
            side={THREE.BackSide} roughness={.18} metalness={0} />
        </mesh>
        <mesh renderOrder={2}>
          <cylinderGeometry args={[WATER_RADIUS, WATER_RADIUS, 1, 96, 1, true]} />
          <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={.14}
            transparent opacity={.19} transmission={.47} thickness={.36} ior={1.335}
            roughness={.11} depthWrite={false} />
        </mesh>
      </group>
      <Foam motion={motion} color={color} />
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
          onBeforeCompile={edgeLight} roughness={.024} transparent opacity={.46} depthWrite={false}
          envMapIntensity={1.56} attenuationColor="#d2fff9" attenuationDistance={1.28} />
      </mesh>
      <Condensation />
      <Drink motion={motion} color={color} />
      <Garnish motion={motion} color={color} />
    </>
  )
}
