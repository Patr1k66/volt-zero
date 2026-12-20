import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { MathUtils, NeutralToneMapping, Mesh, WebGLRenderTarget, type Group } from 'three'
import { Backdrop } from './Backdrop'
import { Can, AirDrops, lidY } from './Can'
import { Highball } from './Highball'
import { Stream } from './Stream'
import { marks, sampleMotion, smooth, type Motion } from './motion'
import type { Flavor } from '../flavors'
import type { SodaAudio } from '../audio'

type Props = { motion: Motion; flavor: Flavor; audio: SodaAudio }
const { lerp: mix, damp } = MathUtils
const pi = Math.PI
const framing = .5 / Math.tan(pi / 12)

// A fixed HDR studio. All panels face the product. Only the practical lights
// outside the cube change hue, so switching flavour never repaints the probe.
const Softboxes = memo(function Softboxes() {
  return (
    <Environment resolution={256} frames={1}>
      <color attach="background" args={['#303139']} />
      <Lightformer intensity={1.04} scale={[7.6, 9]} position={[0, 0, 6]} />
      <Lightformer intensity={4.6} scale={[1.45, 10]} position={[-4.8, .8, 3.2]} />
      <Lightformer intensity={1.7} scale={[.29, 10]} position={[-5.2, .8, 1.65]} />
      <Lightformer intensity={2.9} color="#e2ecff" scale={[.86, 11]} position={[5, 0, 2.45]} />
      <Lightformer intensity={1.05} scale={[1.9, 9]} position={[5, -.8, -.3]} />
      <Lightformer intensity={5.8} scale={[2.75, 9]} position={[4.2, 1.8, -4.4]} />
      <Lightformer intensity={4.4} scale={[2.6, 7]} position={[-3.4, .45, -5]} />
      <Lightformer intensity={6.8} scale={[8.5, 1.2]} position={[0, 5.2, -2]} />
      <Lightformer intensity={1.4} scale={[6, 4]} position={[-1, 6, 1.7]} />
      <Lightformer intensity={2.7} scale={[7, 1]} position={[0, -4, 2]} />
    </Environment>
  )
})

export function Lights({color}: {color: string}) {
  return (
    <>
      <Softboxes />
      <ambientLight intensity={.24} />
      <directionalLight position={[2,4,5]} intensity={1.1} />
      <spotLight position={[-3,5,4]} angle={.75} penumbra={.87} intensity={44} />
      <pointLight position={[-2.8,.5,-1.62]} intensity={16} color={color} />
      <pointLight position={[2,-1.7,-1.5]} intensity={13} color={color} />
    </>
  )
}

function Objects({motion,flavor,audio,active}: Props & {active:boolean}) {
  const can = useRef<Group>(null!)
  const glass = useRef<Group>(null!)
  const rig = useMemo(() => ({
    initialized: false, last: 0, released: -1,
    focusX: 0, focusY: 0, distance: 0, yaw: 0, elevation: 0,
  }), [])
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    // The refraction pass uses linear output without display tone mapping.
    // Compile its opaque variants too, including the hidden fruit and soda.
    const previous = gl.getRenderTarget()
    const linear = new WebGLRenderTarget(1, 1)
    try {
      gl.setRenderTarget(linear)
      scene.traverse(object => {
        if (!(object instanceof Mesh)) return
        const { material } = object
        if (!material.transparent && !material.transmission) {
          void gl.compileAsync(object, camera, scene)
        }
      })
    } finally {
      gl.setRenderTarget(previous)
      linear.dispose()
    }
    void gl.compileAsync(scene, camera)
  }, [gl, scene, camera])

  useFrame(({size}, elapsed) => {
    const p = motion.progress
    const dt = Math.min(elapsed, .08)
    const t = motion.time += motion.reduced ? 0 : dt
    const instant = !rig.initialized || motion.reduced
    const follow = (value: number, target: number, speed = 16) =>
      instant ? target : damp(value, target, speed, dt)
    motion.pointerX = follow(motion.pointerX, motion.aimX, 9)
    motion.pointerY = follow(motion.pointerY, motion.aimY, 9)
    sampleMotion(motion)

    if (active && rig.last < marks.pop && p >= marks.pop) {
      rig.released = t
      audio.open()
    }
    audio.pour(active ? motion.flow : 0)
    rig.last = p

    const aspect = size.width/size.height
    const mobile = aspect <= .91
    const info = smooth(.013,.146,p)
    const close = smooth(.254,marks.lid,p)
    const out = smooth(marks.open,.612,p)
    const tip = smooth(.57,marks.pour,p)
    const lift = smooth(.533,.614,p)
    const done = smooth(marks.drained,.907,p)
    const orbit = smooth(.844,1,p)
    const hover = (1-close)*(motion.reduced ? 0 : 1)
    // A pressure impulse decays in wall time, even if the scroll stops there.
    const age = t - rig.released
    const jolt = motion.reduced || age > .31 ? 0 : .034 * Math.sin(age*61) * Math.exp(-13*age)
    const { pointerX: mx, pointerY: my } = motion
    const product = can.current

    const turn = pi * (smooth(.004,.142,p) + smooth(.19,.317,p))
    if (p > .08 && motion.userSpin !== 0) {
      // Remove only complete turns. Never lerp back through all manual spins.
      product.rotation.y -= Math.round((product.rotation.y - turn)/(2*pi)) * 2*pi
      motion.userSpin = 0
    }

    const roll = mix(-.285,-.04,info) + close*.04
    const tilt = mix(-.12,.025,info) + (.043*my+.022*Math.sin(t*.8))*hover
    product.rotation.set(
      follow(product.rotation.x, tilt*(1-out)+.13*out*(1-done)+jolt, 23),
      follow(product.rotation.y, turn + motion.userSpin + (.115*mx + .032*Math.sin(t*.65))*hover
        + tip*.46 - done*.88, motion.dragging ? 34 : 19),
      follow(product.rotation.z, roll + (.016*Math.cos(t*.96)-mx*.03)*hover + jolt
        - tip*MathUtils.degToRad(115) + done*2.27, 21),
      'ZXY',
    )
    product.position.set(
      follow(product.position.x, -out*1.66 + jolt - smooth(.838,.93,p)*6.8, 21),
      follow(product.position.y, hover*(.082+.052*Math.sin(t*1.35)) + jolt
        + lift*(1.28+.60*tip) - done*2.2, 21),
      follow(product.position.z, -.09*out, 21),
    )
    product.visible = product.position.x > -8.38

    const vessel = glass.current
    vessel.position.set(.56, follow(vessel.position.y, -3.08-(1-motion.glass)*4.3, 21), 0)
    vessel.visible = motion.glass>0 || vessel.position.y > -7.33
    // Bind both endpoints to the actual damped transforms in this frame.
    motion.spout.set(0,lidY+.018,.35).applyQuaternion(product.quaternion).add(product.position)
    motion.target.copy(motion.impact).add(vessel.position)

    const heroView = mobile ? Math.max(7.85,3.55/aspect) : size.height < 500 ? 7.24 : size.height < 630 ? 6.6 : 6.08
    const specView = mobile ? Math.max(8.65, 6300/size.height) : Math.max(5.76, 5.84/aspect)
    const macroView = Math.max(2.78, 2.26/aspect)
    const actionView = Math.max(mobile ? 10.6 : size.height < 500 ? 10.6 : size.height < 800 ? 9.3 : 8.94,5.6/aspect)
    const finalView = Math.max(mobile || size.height<500 ? 5.35 : 4.65,2.52/aspect)
    let view = mix(heroView,specView,info)
    view = mix(view,macroView,close)
    view = mix(view,actionView,out)
    view = mix(view,finalView,done)
    const pan = smooth(.365,.449,p) - smooth(.45,.538,p)
    const y = mix(mobile ? -.52-.52*info : 0,mobile ? 1.19 : 1.595,close)

    // Damp the five degrees of freedom in orbit space. With a single filter
    // shared by eye and lens there is no drift from the optical target.
    rig.focusX = follow(rig.focusX, out*mix(mobile ? -1.12 : -.78,.56,done))
    rig.focusY = follow(rig.focusY, mix(y,mix(mobile ? -.46 : .108,mobile ? -2.02 : -1.73,done),out))
    rig.distance = follow(rig.distance, view*framing)
    rig.elevation = follow(rig.elevation, mix(close*.942,.129,out) + orbit*.242)
    rig.yaw = follow(rig.yaw, close*(-.31-.38*pan)*(1-out) + orbit*2.18)
    const radius = Math.cos(rig.elevation)*rig.distance
    camera.position.set(
      rig.focusX + Math.sin(rig.yaw)*radius,
      rig.focusY + Math.sin(rig.elevation)*rig.distance,
      Math.cos(rig.yaw)*radius,
    )
    camera.rotation.set(-rig.elevation,rig.yaw,0,'YXZ')
    rig.initialized = true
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

export function useDprLimit() {
  const [wide] = useState(() => matchMedia('(width > 1024px)'))
  const [limit, setLimit] = useState(wide.matches ? 1.5 : 2)
  useEffect(() => {
    const resize = () => setLimit(wide.matches ? 1.5 : 2)
    wide.addEventListener('change', resize)
    return () => wide.removeEventListener('change', resize)
  }, [wide])
  return limit
}

// Keep a 4K screen from multiplying the cost of the transmission and MSAA passes.
function DesktopBudget() {
  const sample = useRef({ frames:0, seconds:0, wait:1 })
  const [mouse] = useState(() => matchMedia('(hover:hover) and (pointer:fine)'))
  useFrame(({ gl, viewport, size, setDpr }, dt) => {
    if (size.width <= 1024 || !mouse.matches || document.hidden || dt > .25) return
    const meter = sample.current
    const dpr = viewport.dpr
    const cap = Math.sqrt(2350000 / (size.width * size.height))
    if (dpr > cap + .01) {
      setDpr(cap)
      meter.wait = 1
      return
    }
    if ((meter.wait -= dt) > 0) return
    meter.seconds += dt
    meter.frames++
    if (meter.seconds < 1) return
    if (meter.frames / meter.seconds < 47) {
      const floor = Math.min(.7, cap * .62)
      if (dpr > floor + .01) {
        gl.transmissionResolutionScale = .42
        setDpr(Math.max(floor, dpr * .8))
        meter.wait = 1
      }
    }
    meter.frames = meter.seconds = 0
  })
  return null
}

function Studio(props: Props & { active: boolean }) {
  const limit = useDprLimit()
  return (
    <Canvas dpr={[1, limit]} frameloop={props.active ? 'always' : 'demand'}
      camera={{ fov: 30, near: .08, far: 68, position: [0,0,11] }}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
      onCreated={({gl}) => {
        gl.transmissionResolutionScale = .62
        gl.toneMapping = NeutralToneMapping
        gl.toneMappingExposure = 1.02
      }}
      fallback={<p className="webgl-error">Чтобы рассмотреть банку, включи WebGL 2 в браузере.</p>}>
      <DesktopBudget />
      <Objects {...props} />
    </Canvas>
  )
}

export default memo(Studio)
