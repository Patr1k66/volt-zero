import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { waterOptics } from './Condensation'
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
    const grain = 201 + 42 * hash(y)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      pixels[4 * i + 1] = grain + 12 * hash(i)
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

// The pressed plate receives a narrow shadow near the rolled lip. The pull
// tab occludes progressively less of the softboxes as it leaves the plate.
function pressedAlloy() {
  const lift = { value: 0 }
  const compile: THREE.MeshStandardMaterial['onBeforeCompile'] = shader => {
    shader.uniforms.leverLift = lift
    shader.vertexShader = 'varying vec2 vPlate;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vPlate = position.xz;')
    shader.fragmentShader = 'varying vec2 vPlate; uniform float leverLift;\n' + shader.fragmentShader
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec2 p = vPlate - vec2(.012, .008);
        float edge = smoothstep(.50, .612, length(vPlate));
        float nearPin = 1. - smoothstep(.045, .18, length(p));
        float underTab = length(p - vec2(0., clamp(p.y, -.28, .065)));
        float spread = .047 + .125 * leverLift;
        float width = mix(.152, .20, smoothstep(-.1, .32, -p.y));
        float occlusion = 1. - smoothstep(width - .02, width + spread, underTab);
        float contact = max(nearPin, occlusion * (1. - leverLift));
        float brightness = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
        float highlights = 1. / (1. + .72 * brightness);
        outgoingLight *= highlights * (1. - .43 * contact) * (1. - .38 * edge);
        #include <opaque_fragment>
      `)
  }
  return { lift, compile }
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
      <meshPhysicalMaterial transmission={.9} ior={1.33} thickness={.016} roughness={.05}
        onBeforeCompile={waterOptics} />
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
  const plate = useMemo(pressedAlloy, [])
  const lever = useRef<THREE.Group>(null!)
  const panel = useRef<THREE.Group>(null!)
  useEffect(() => () => grain.dispose(), [grain])
  useFrame((_, dt) => {
    const target = THREE.MathUtils.degToRad(65) * motion.tab
    const angle = motion.reduced ? target : THREE.MathUtils.damp(lever.current.rotation.x, target, 40, dt)
    lever.current.rotation.x = angle
    plate.lift.value = Math.sin(angle)

    // The panel tracks the tab's bottom front edge until the score tears.
    // Then the panel swings farther in and stays there when the lever returns.
    const reach = 0.243 - tabPivot
    const depth = reach * Math.sin(angle) + 0.01 * Math.cos(angle) - 0.029
    const run = tabPivot - valvePivot + reach * Math.cos(angle) - 0.01 * Math.sin(angle)
    const contact = Math.atan2(depth, run)
    const pressed = THREE.MathUtils.degToRad(103) * motion.valve
    const hinge = motion.reduced ? pressed : THREE.MathUtils.damp(panel.current.rotation.x, pressed, 44, dt)
    panel.current.rotation.x = Math.max(contact, hinge)
  })
  const aluminum = { metalness: 0.95, roughness: 0.12 }
  const anodized = { ...aluminum, color, envMapIntensity: .82 }
  return (
    <group>
      <mesh position={[0, -0.36, 0]}>
        <cylinderGeometry args={[0.702, 0.72, 0.686, 48]} />
        <meshStandardMaterial color="#0b0c0d" side={THREE.BackSide} roughness={0.9} />
      </mesh>
      <mesh geometry={body.plate}>
        <meshStandardMaterial color="#c5cbd1" {...aluminum}
          envMapIntensity={0.87} roughnessMap={grain} onBeforeCompile={plate.compile} />
      </mesh>
      <mesh geometry={body.machined}>
        <meshStandardMaterial color="#d6dbe0" {...aluminum} envMapIntensity={.85} />
      </mesh>
      <mesh geometry={body.details}>
        <meshStandardMaterial color="#879098" {...aluminum} />
      </mesh>
      <mesh geometry={body.score}>
        <meshStandardMaterial color="#393e43" metalness={0.65} roughness={0.46} />
      </mesh>
      <group ref={panel} position={[0, 0, valvePivot]}>
        <mesh geometry={body.panel} position={[0, 0, -valvePivot]}>
          <meshStandardMaterial color="#a4adb5" {...aluminum}
            envMapIntensity={0.66} roughnessMap={grain} onBeforeCompile={plate.compile} />
        </mesh>
      </group>
      <mesh geometry={body.anchor}>
        <meshStandardMaterial {...anodized} />
      </mesh>
      <group ref={lever} position={[0, 0.033, tabPivot]}>
        <mesh geometry={body.tab} position={[0, -0.033, -tabPivot]}>
          <meshStandardMaterial {...anodized} />
        </mesh>
      </group>
      <LidCondensation />
      <PressureRelease motion={motion} color={color} />
    </group>
  )
}
