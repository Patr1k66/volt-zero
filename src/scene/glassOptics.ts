import type { MeshPhysicalMaterial } from 'three'

type Compile = MeshPhysicalMaterial['onBeforeCompile']

// Keep Three's transmission and studio reflections. The profile of the foot
// and the rolled lip concentrate a little more light than a flat sheet.
export const edgeLight: Compile = shader => {
  shader.vertexShader = 'varying vec3 vLocal;\n' + shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n vLocal = position;')
  shader.fragmentShader = 'varying vec3 vLocal;\n' + shader.fragmentShader
    .replace('#include <opaque_fragment>', /* glsl */ `
      float rim = smoothstep(2.676, 2.699, vLocal.y);
      float foot = 1.0 - smoothstep(.055, .185, vLocal.y);
      float fresnel = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0);
      float glint = pow(abs(normal.x), 5.0) + .25 * abs(normal.y);
      float flare = fresnel * .58 + (rim * .75 + foot * .35) * (.2 + glint);
      outgoingLight += vec3(.73, .88, 1.0) * flare;
      #include <opaque_fragment>
    `)
}

// The far boundary of the drink is sampled by both the ice and the shell's
// transmission pass. Estimate optical path length from the cylinder chord.
export const sodaLight: Compile = shader => {
  shader.vertexShader = 'varying vec3 vLiquid;\n' + shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n vLiquid = position;')
  shader.fragmentShader = 'varying vec3 vLiquid;\n' + shader.fragmentShader
    .replace('#include <opaque_fragment>', /* glsl */ `
      float cap = 1.0 - smoothstep(.001, .007, abs(vLiquid.y + .5));
      float radius = length(vLiquid.xz) / .741;
      float x = mix(normal.x, vLiquid.x, cap);
      float y = saturate(vLiquid.y + .5);
      float path = saturate(dot(normal, geometryViewDir));
      float beam = exp(-7.0 * pow(abs(x - .32 + .55 * y), 2.0));
      float base = exp(-19.0 * y) * mix(1.0, .04 + .96 * pow(radius, 5.0), cap);
      float surface = exp(-34.0 * (1.0 - y));
      float focus = .1 + .6 * beam + .86 * base + .64 * surface;
      float edge = .35 + .65 * pow(1.0 - path, 1.3);
      vec3 attenuation = exp(-1.6 * (1.0 - diffuse) * path);
      vec3 scattering = diffuse * attenuation * focus * (edge + y * .44);
      scattering += diffuse * cap * .18 * pow(abs(sin(29.0 * radius)), 26.0) * radius;
      outgoingLight = .16 * totalSpecular + .055 * totalDiffuse + scattering;
      #include <opaque_fragment>
    `)
}
