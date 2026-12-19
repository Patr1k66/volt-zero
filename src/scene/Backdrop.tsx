import { useMemo, useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, Vector2, ShaderMaterial } from 'three'
import { inkTexture, lettering, printSurface } from './print'
import { smooth, type Motion } from './motion'

function titleMap() {
  const c = printSurface(3584, 832)
  c.fillStyle = 'white'
  lettering(c,'VOLT',54,49,1434,733,undefined,.141,-7)
  lettering(c,'ZERO',1875,49,1538,733,undefined,.141,-7)
  lettering(c,'®',3491,44,82,82,'bold 128px Arial')
  return inkTexture(c)
}

const backgroundShader = /* glsl */ `
  varying vec2 uv0;
  uniform sampler2D title;
  uniform vec3 hue;
  uniform vec2 size;
  uniform float hero;
  uniform float pour;
  uniform vec2 cursor;
  float random(vec2 p) {
    vec3 n = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    n += dot(n,n.yzx + 33.33);
    return fract((n.x+n.y)*n.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(random(i),random(i+vec2(1,0)),f.x),
               mix(random(i+vec2(0,1)),random(i+vec2(1,1)),f.x),f.y);
  }
  float word(vec2 q){
    return texture2D(title,clamp(q,0.,1.)).a * step(0.,q.x)*step(q.x,1.);
  }
  void main() {
    float aspect = size.x / size.y;
    vec2 pos = (uv0-.5)*vec2(aspect,1.);
    vec2 uv = pos - cursor*.012;
    float n = random(gl_FragCoord.xy);
    vec2 warp = mat2(.84,-.54,.54,.84)*uv;
    float cloud = noise(warp*vec2(6.,3.))*.66 + noise(uv*16.)*.26 + noise(warp*42.)*.08;
    float falloff = exp(-dot(uv,uv)*7.5);
    float haze = exp(-dot(warp*vec2(1.05,1.96),warp*vec2(1.05,1.96))*3.25);
    vec3 bg = vec3(.0392,.0392,.047);
    bg += (.051 + cloud*.144) * falloff + hue * haze * (.028 + cloud*.055 + pour*.045);
    bg += (n-.5) * (.023+.064*falloff);
    float mask = 0.;
    if (hero>0.) {
      vec2 p = (uv0-.5-cursor*.004) / (1. + (1.-hero)*.15);
      if (aspect <= .91) {
        float h = min(.53*aspect,.305);
        vec2 u = p/vec2(1.95, h);
        mask = word(u+vec2(.232,.02)) * step(u.x,.234);
        mask += word(u+vec2(.763,.94)) * step(-.24,u.x);
      } else {
        vec2 u = p / vec2(.953,min(.258*aspect,.418)) + vec2(.5,.509);
        mask = word(u);
      }
    }
    float grain = noise(gl_FragCoord.xy*.33);
    float fleck = smoothstep(.897,.98,grain*.47+n*.58);
    vec3 white = vec3(.939,.94,.916) - (.027*n+.024*grain+fleck*.55);
    gl_FragColor = vec4(mix(bg, white, clamp(mask,0.,1.)*hero),1.);
  }
`

export function Backdrop({motion,color}: {motion: Motion; color: string}) {
  const shader = useRef<ShaderMaterial>(null!)
  const uniforms = useMemo(() => ({
    title: {value: titleMap()}, hue: {value: new Color()}, size: {value: new Vector2()},
    cursor: {value: new Vector2()}, hero: {value: 1}, pour: {value: 0},
  }),[])
  useEffect(() => () => uniforms.title.value.dispose(),[uniforms])
  useLayoutEffect(() => {
    shader.current.uniforms.hue.value.set(color)
  }, [color])
  useFrame(({size}) => {
    const { uniforms } = shader.current
    uniforms.size.value.set(size.width,size.height)
    uniforms.cursor.value.set(motion.pointerX, motion.pointerY)
    uniforms.hero.value = 1 - smooth(0, .107, motion.progress)
    uniforms.pour.value = motion.glass
  })
  return (
    <mesh frustumCulled={false} renderOrder={-100}>
      <planeGeometry args={[2,2]} />
      <shaderMaterial ref={shader} depthTest={false} depthWrite={false} toneMapped={false}
        uniforms={uniforms} fragmentShader={backgroundShader} vertexShader={`
          varying vec2 uv0;
          void main(){ uv0=uv; gl_Position = vec4(position.xy,.99999,1.); }
        `} />
    </mesh>
  )
}
