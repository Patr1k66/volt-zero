import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { NeutralToneMapping, type Group } from 'three'
import { flavors } from '../flavors'
import { Can } from './Can'
import { createMotion } from './motion'
import { Lights, useDprLimit } from './Studio'

type Props = { index: number; select: (i: number) => void }
const turn = 2 * Math.PI / 3

function Carousel({index, select}: Props) {
  const cans = useRef<Group[]>([])
  const angle = useRef(index * turn)
  const [still] = useState(() => ({ ...createMotion(), reduced:true }))
  const invalidate = useThree(state=>state.invalidate)
  const move = useRef({ from:angle.current, distance:0, elapsed:1 })
  useEffect(()=>{
    const delta = index*turn - angle.current
    move.current = { from:angle.current, distance:Math.atan2(Math.sin(delta), Math.cos(delta)), elapsed:0 }
    invalidate()
  },[index,invalidate])
  useFrame(({size}, dt) => {
    const path = move.current
    path.elapsed = Math.min(1, path.elapsed + Math.min(dt,.04)/.86)
    const t = path.elapsed
    angle.current = path.from + path.distance*t*t*(3-2*t)
    if (t < 1 && path.distance) invalidate()
    const scale = Math.min(1, size.width / size.height * .91)
    cans.current.forEach((can,i) => {
      const a = i*turn - angle.current
      const side = Math.sin(a)
      const front = Math.cos(a)
      can.position.set(2.05*side*scale, (.22*front-.06 + .28*Math.sin(Math.PI*t)*front*Math.min(1,Math.abs(path.distance)))*scale, (1.36*front-.48)*scale)
      can.rotation.set(-.14, -.2*side, -.33*side-.095, 'ZXY')
      can.scale.setScalar(scale)
    })
  }, -1)
  return flavors.map((flavor,i) => (
    <group key={flavor.code} ref={el => { if (el) cans.current[i] = el }}
      onClick={event => { event.stopPropagation(); select(i) }}>
      <Can flavor={flavor} motion={still} compact />
    </group>
  ))
}

export function Lineup(props: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [loaded, load] = useState(false)
  const limit = useDprLimit()
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        load(true)
        observer.disconnect()
      }
    }, { rootMargin:'100px' })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className="lineup" aria-hidden>
      {loaded && <Canvas dpr={[1, limit]} frameloop="demand" camera={{fov:30,position:[0,0,10.8]}}
        gl={{alpha:true,antialias:true,toneMapping:NeutralToneMapping}}
        onCreated={({gl})=>{ gl.transmissionResolutionScale = .45 }}>
        <Lights color={flavors[props.index].color} />
        <Carousel {...props} />
      </Canvas>}
    </div>
  )
}
