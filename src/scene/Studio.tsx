import { memo, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { MathUtils, Vector3, NeutralToneMapping, type Group } from 'three'
import { Backdrop } from './Backdrop'
import { Can, AirDrops, lidY } from './Can'
import { Highball } from './Highball'
import { Stream } from './Stream'
import { marks, sampleMotion, smooth, type Motion } from './motion'
import type { Flavor } from '../flavors'
import type { SodaAudio } from '../audio'

type Props = { motion: Motion; flavor: Flavor; audio: SodaAudio }
const mix = MathUtils.lerp
const pi = Math.PI
const halfFov = 15 * pi / 180

function Lights({color}: {color: string}) {
  return (
    <>
      <Environment resolution={256} frames={1}>
        <color attach="background" args={['#171819']} />
        <Lightformer intensity={4.6} scale={[2.8,9,1]} position={[-5,1,3]} rotation-y={1.04} />
        <Lightformer intensity={2.2} scale={[1,8,1]} position={[5,0,1]} rotation-y={-1.42} />
        <Lightformer intensity={6.4} scale={[3,9,1]} position={[4,1,-4]} rotation-y={-2.37} />
        <Lightformer intensity={2.2} scale={[6,5,1]} position={[-1,6,0]} rotation-x={pi/2} />
        <Lightformer intensity={2.7} scale={[7,1,1]} position={[0,-4,2]} rotation-x={-1.18} />
        <Lightformer intensity={3.3} scale={[3,7,1]} position={[-3,0,-5]} rotation-y={2.6} />
      </Environment>
      <ambientLight intensity={.32} />
      <directionalLight position={[2,4,5]} intensity={1.25} />
      <spotLight position={[-3,5,4]} angle={.75} penumbra={.87} intensity={59} />
      <pointLight position={[-2.8,.5,-1.62]} intensity={19} color={color} />
      <pointLight position={[2,-1.7,-1.5]} intensity={13} color={color} />
    </>
  )
}

function Objects({motion,flavor,audio}: Props) {
  const can = useRef<Group>(null!)
  const glass = useRef<Group>(null!)
  const focus = useMemo(() => new Vector3(),[])
  const spin = useRef(0)
  const last = useRef(0)

  useFrame(({camera, size}, dt) => {
    const p = motion.progress
    const t = motion.time += motion.reduced ? 0 : Math.min(dt,.065)
    sampleMotion(motion)

    if (last.current < marks.pop && p >= marks.pop) audio.open()
    audio.pour(motion.flow)
    last.current = p

    const aspect = size.width/size.height
    const mobile = aspect <= .91
    const info = smooth(.013,.146,p)
    const close = smooth(.254,marks.lid,p)
    const out = smooth(.51,.612,p)
    const tip = smooth(.57,.646,p)
    const lift = smooth(.533,.614,p)
    const done = smooth(.807,.895,p)
    const orbit = smooth(.825,1,p)
    const hover = (1-close)*(motion.reduced ? 0 : 1)
    const shake = Math.sin(motion.burst*pi)*.024
    const jolt = motion.reduced ? 0 : shake*Math.sin(t*82)
    const { pointerX: mx, pointerY: my } = motion

    // Reset manual rotations via the shortest arc when the story takes over.
    if (p>.08 && motion.userSpin !== 0) {
      spin.current = Math.atan2(Math.sin(spin.current),Math.cos(spin.current))
      motion.userSpin = 0
    }
    spin.current = MathUtils.damp(spin.current,motion.userSpin,motion.dragging ? 31 : 9,dt)
    const turn = pi * (smooth(.004,.142,p) + smooth(.19,.317,p))
    const roll = mix(-.285,-.04,info) + close*.04
    const tilt = mix(-.12,.025,info) + (.043*my+.022*Math.sin(t*.8))*hover
    can.current.rotation.set(
      tilt*(1-out)+.13*out*(1-done)+jolt,
      turn + spin.current + (.115*mx + .032*Math.sin(t*.65))*hover + tip*.46 - done*.88,
      roll + (.016*Math.cos(t*.96)-mx*.03)*hover + jolt - tip*2.00713 + done*2.27,
      'ZXY',
    )
    can.current.position.set(
      -out*1.66 + jolt - smooth(.831,.925,p)*6.8,
      hover*(.082+.052*Math.sin(t*1.35)) + jolt + lift*(1.28+.60*tip) - done*2.2,
      -.09*out,
    )
    can.current.visible = p<.93

    glass.current.position.set(.56, -3.08-(1-motion.glass)*4.3,0)
    glass.current.visible = motion.glass>0
    // Find both liquid endpoints after applying the can's compound rotation.
    motion.spout.set(0,lidY+.018,.35).applyQuaternion(can.current.quaternion).add(can.current.position)
    motion.target.copy(motion.impact).add(glass.current.position)

    // Interpolate the optical target, elevation and distance independently.
    const heroView = mobile ? Math.max(7.85,3.55/aspect) : size.height < 500 ? 7.24 : size.height < 630 ? 6.6 : 6.08
    const specView = mobile ? Math.max(8.65, 6300/size.height) : Math.max(5.76, 5.84/aspect)
    const macroView = Math.max(2.78, 2.26/aspect)
    const actionView = Math.max(mobile ? 10.6 : size.height < 500 ? 10.6 : size.height < 800 ? 9.3 : 8.94,5.6/aspect)
    const finalView = Math.max(mobile || size.height<500 ? 5.35 : 4.65,2.52/aspect)
    let view = mix(heroView,specView,info)
    view = mix(view,macroView,close)
    view = mix(view,actionView,out)
    view = mix(view,finalView,done)
    const zoom = view/(2*Math.tan(halfFov))
    const elev = mix(close*.942,.129,out) + orbit*.242
    const pan = smooth(.365,.449,p) - smooth(.45,.538,p)
    const angle = close*(-.31-.38*pan)*(1-out) + orbit*2.18
    const y = mix(mobile ? -.52-.52*info : 0,mobile ? 1.19 : 1.595,close)
    focus.set(
      out*mix(mobile ? -1.12 : -.78,.56,done),
      mix(y,mix(mobile ? -.46 : .108,mobile ? -2.02 : -1.73,done),out),
      0,
    )
    camera.position.set(
      Math.sin(angle)*Math.cos(elev)*zoom,
      Math.sin(elev)*zoom,
      Math.cos(angle)*Math.cos(elev)*zoom,
    ).add(focus)
    camera.lookAt(focus)
  },-1)

  return (
    <>
      <color attach="background" args={['#0a0a0c']} />
      <Backdrop motion={motion} color={flavor.color} />
      <Lights color={flavor.color} />
      <AirDrops motion={motion} color={flavor.color} />
      <group ref={can}><Can motion={motion} flavor={flavor} /></group>
      <group ref={glass} visible={false}>
        <Highball color={flavor.color} motion={motion} />
      </group>
      <Stream color={flavor.color} motion={motion} />
    </>
  )
}

function Studio(props: Props) {
  return (
    <Canvas dpr={[1,1.65]} camera={{ fov: 30, near: .08, far: 68, position: [0,0,11] }}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
      onCreated={({gl}) => {
        gl.transmissionResolutionScale = .68
        gl.toneMapping = NeutralToneMapping
        gl.toneMappingExposure = 1.02
      }}
      fallback={<p className="webgl-error">Чтобы рассмотреть банку, включи WebGL 2 в браузере.</p>}>
      <Objects {...props} />
    </Canvas>
  )
}
export default memo(Studio)
