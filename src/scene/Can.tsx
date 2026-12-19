import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { makeLabel, seedRandom } from './print'
import { Lid } from './Lid'
import { smooth, type Motion } from './motion'
import type { Flavor } from '../flavors'

export const lidY = 1.77
const bodyProfile = [
  [.69,-1.77], [.712,-1.747], [.74,-1.71], [.813,-1.651], [.85,-1.615],
  [.861,-1.583], [.865,-1.539], [.865,1.437], [.862,1.489], [.851,1.533],
  [.826,1.571], [.789,1.616], [.766,1.656], [.747,1.704], [.744,1.739],
]
const footProfile = [
  [0,-1.622],[.19,-1.628],[.38,-1.653],[.534,-1.692],[.602,-1.734],
  [.617,-1.772],[.621,-1.807],[.63,-1.826],[.641,-1.835],[.673,-1.837],
  [.685,-1.83],[.692,-1.817],[.696,-1.782],[.699,-1.76],[.712,-1.744],
]

function lathe(profile: number[][], printed = false) {
  const shape = profile.map(([r,y]) => new T.Vector2(r,y))
  const geo = new T.LatheGeometry(shape, 160, -Math.PI)
  if (printed) {
    const { uv, position } = geo.attributes
    for (let i=0; i<uv.count; i++) uv.setY(i, (position.getY(i) + 1.77)/3.509)
  }
  return geo
}

function Condensation() {
  const ref = useRef<T.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current!
    const rng = seedRandom(8115)
    const drop = new T.Object3D()
    for (let i=0; i<mesh.count; i++) {
      const a = rng()*Math.PI*2
      const r = .003 + Math.pow(rng(), 5)*.021 + (i % 39 === 0 ? .022 : 0)
      const y = rng()*3.03-1.566
      const radius = .864 + r*.21
      drop.position.set(Math.sin(a)*radius,y,Math.cos(a)*radius)
      drop.rotation.set(0,a,(rng()-.5)*.26)
      drop.scale.set(r, r*(1+rng()*.52), r*.75)
      drop.updateMatrix()
      mesh.setMatrixAt(i,drop.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  },[])
  return (
    <instancedMesh ref={ref} args={[undefined,undefined,1250]} frustumCulled={false}>
      <sphereGeometry args={[1,9,7]} />
      <meshPhysicalMaterial color="#dbe5e8" roughness={.105} metalness={.63}
        transparent opacity={.64} clearcoat={1} clearcoatRoughness={0} envMapIntensity={1.4} />
    </instancedMesh>
  )
}

export function AirDrops({ motion, color }: {motion: Motion; color: string}) {
  const ref = useRef<T.InstancedMesh>(null)
  const { drops, dummy } = useMemo(() => {
    const rng = seedRandom(8913)
    const drops = Array.from({length: 205}, (_,i) => {
      const angle = rng()*Math.PI*2
      const dist = 1.3+rng()**1.5*2.35
      const x = Math.cos(angle)*dist*1.35
      const y = Math.sin(angle)*dist*.8 + x*.32
      return { x, y, z: (rng()-.42)*3, size: .006+rng()**4*.045 + (i%21===0 ? .053 : 0), phase: rng()*7 }
    })
    return {drops, dummy: new T.Object3D()}
  }, [])
  useFrame(({ size: viewport }) => {
    const mesh = ref.current!
    const f = 1-smooth(0,.122,motion.progress)
    mesh.visible = f>0
    if (!mesh.visible) return
    const t = motion.time*.44
    drops.forEach(({x,y,z,size,phase},i) => {
      // Keep the interactive header and footer clear of highlights.
      const phone = viewport.width/viewport.height <= .91
      const top = phone ? 2.25 : 1.9
      const bottom = phone ? -2.28 : -1.72
      const projectedY = y / (1 - z / 11.4)
      const fade = smooth(bottom-.22,bottom,projectedY)*(1-smooth(top,top+.18,projectedY))
      const k = size*f*fade
      dummy.scale.set(k, k*(1+.18*Math.cos(phase+t)), k)
      dummy.rotation.z = phase + t*.14
      dummy.position.set(x*(2-f)+.068*Math.cos(phase+t),y+.104*Math.sin(phase+t),z)
      dummy.updateMatrix()
      mesh.setMatrixAt(i,dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined,undefined,drops.length]} frustumCulled={false}>
      <sphereGeometry args={[1,16,12]}/>
      <meshPhysicalMaterial color="#b4b6b0" roughness={.057} metalness={.78} clearcoat={1} envMapIntensity={1.9}
        emissive={color} emissiveIntensity={.017} />
    </instancedMesh>
  )
}

export function Can({ motion, flavor }: { motion: Motion; flavor: Flavor }) {
  const label = useMemo(() => makeLabel(flavor), [flavor])
  useLayoutEffect(() => () => label.dispose(), [label])
  const body = useMemo(() => lathe(bodyProfile,true),[])
  const foot = useMemo(() => lathe(footProfile),[])
  return (
    <>
      <mesh geometry={body}>
        <meshStandardMaterial map={label} roughness={.32} metalness={.43} envMapIntensity={.76} />
      </mesh>
      <mesh geometry={foot}>
        <meshStandardMaterial color="#c0c2c3" roughness={.22} metalness={.94} envMapIntensity={1.26} />
      </mesh>
      <group position-y={lidY}>
        <Lid motion={motion} color={flavor.color} />
      </group>
      <Condensation />
    </>
  )
}
