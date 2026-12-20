import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { createLabel, printLabel, seedRandom } from './print'
import { Condensation, waterOptics } from './Condensation'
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
    // Keep the interactive header and footer clear of highlights.
    const phone = viewport.width/viewport.height <= .91
    const top = phone ? 2.25 : 1.9
    const bottom = phone ? -2.28 : -1.72
    let visible = 0
    for (const {x,y,z,size,phase} of drops) {
      const projectedY = y / (1 - z / 11.4)
      const fade = smooth(bottom-.22,bottom,projectedY)*(1-smooth(top,top+.18,projectedY))
      if (fade === 0) continue
      const k = size*f*fade
      dummy.scale.set(k, k*(1+.18*Math.cos(phase+t)), k)
      dummy.rotation.z = phase + t*.14
      dummy.position.set(x*(2-f)+.068*Math.cos(phase+t),y+.104*Math.sin(phase+t),z)
      dummy.updateMatrix()
      mesh.setMatrixAt(visible++,dummy.matrix)
    }
    mesh.count = visible
    mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined,undefined,drops.length]} frustumCulled={false}>
      <sphereGeometry args={[1,12,9]}/>
      <meshPhysicalMaterial color="#f0fcff" transmission={.94} roughness={.048} ior={1.33}
        thickness={.105} envMapIntensity={1.85} emissive={color} emissiveIntensity={.006}
        onBeforeCompile={waterOptics} />
    </instancedMesh>
  )
}

export function Can({ motion, flavor, compact = false }: { motion: Motion; flavor: Flavor; compact?: boolean }) {
  const [{ surface, texture }] = useState(() => createLabel(compact ? .5 : 1))
  useLayoutEffect(() => {
    printLabel(surface, flavor)
    texture.needsUpdate = true
  }, [surface, texture, flavor])
  useLayoutEffect(() => () => texture.dispose(), [texture])
  const body = useMemo(() => lathe(bodyProfile,true),[])
  const foot = useMemo(() => lathe(footProfile),[])
  return (
    <>
      <mesh geometry={body}>
        <meshPhysicalMaterial map={texture} metalness={0.88} roughness={0.22}
          clearcoat={0.4} clearcoatRoughness={0.16} envMapIntensity={.95} />
      </mesh>
      <mesh geometry={foot}>
        <meshStandardMaterial color="#c8ced3" metalness={0.95} roughness={0.12} />
      </mesh>
      <group position-y={lidY}>
        <Lid motion={motion} color={flavor.color} />
      </group>
      <Condensation motion={motion} />
    </>
  )
}
