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
      float bevel = exp(-800. * abs(vLocal.y - 2.698)) + exp(-230. * abs(vLocal.y - .062));
      float flare = fresnel * .82 + (rim * .51 + foot * .26) * (.22 + glint);
      outgoingLight += vec3(.73, .88, 1.0) * (flare + bevel * .52);
      outgoingLight += totalSpecular * (1.3 + rim + foot) * (.37 + .63 * abs(normal.x));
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
      float focus = .07 + .66 * beam + .92 * base + .47 * surface;
      float edge = .35 + .65 * pow(1.0 - path, 1.3);
      vec3 attenuation = exp(-1.6 * (1.0 - diffuse) * path);
      vec3 scattering = diffuse * attenuation * focus * (edge + y * .44);
      vec2 p = vLiquid.xz;
      float lens = 13. * radius + sin(9. * p.y + p.x) + .43 * cos(13. * p.x - p.y);
      float caustic = pow(abs(cos(lens)), 8.);
      scattering += diffuse * cap * (.028 + .22 * caustic) * radius * radius;
      outgoingLight = .16 * totalSpecular + .055 * totalDiffuse + scattering;
      #include <opaque_fragment>
    `)
}


// Fine fracture planes catch light just under the clear, melted outer faces.
export const iceLight: Compile = shader => {
  shader.vertexShader = 'varying vec3 vIce;\n' + shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n vIce = position;')
  shader.fragmentShader = 'varying vec3 vIce;\n' + shader.fragmentShader
    .replace('#include <opaque_fragment>', /* glsl */ `
      float edge = 1. - saturate(dot(normal, geometryViewDir));
      float seam = abs(dot(vIce, vec3(.66, -.36, .22)) + .07 + .018 * sin(27. * vIce.z));
      float glint = exp(-seam * 130.) * (1. - smoothstep(.15, .49, length(vIce.xy)));
      vec3 cold = vec3(.76, .93, 1.);
      outgoingLight += cold * (.078 * glint + .18 * edge * edge);
      outgoingLight += totalSpecular * .72;
      #include <opaque_fragment>
    `)
}
