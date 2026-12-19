// Each instance bounds a small volume of vapour. Integrate along the actual
// view ray through the sphere so the mist keeps its depth as the camera moves.
export const mistVertex = /* glsl */ `
  varying vec3 entry;
  varying vec3 ray;
  varying float seed;
  void main() {
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.);
    entry = position;
    ray = mv.xyz * mat3(modelViewMatrix);
    seed = float(gl_InstanceID) * 7.319;
    gl_Position = projectionMatrix * mv;
  }
`

export const mistFragment = /* glsl */ `
  varying vec3 entry;
  varying vec3 ray;
  varying float seed;
  uniform float seconds;
  uniform float density;
  uniform vec3 tint;

  float hash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3. - 2. * f);
    vec3 d = vec3(1., 0., 1.);
    return mix(
      mix(mix(hash(i), hash(i+d.xyy), f.x), mix(hash(i+d.yxy), hash(i+d.xxy), f.x), f.y),
      mix(mix(hash(i+d.yyx), hash(i+d.xyx), f.x), mix(hash(i+d.yxx), hash(i+d.xxx), f.x), f.y),
      f.z);
  }
  void main() {
    vec3 stepRay = normalize(ray);
    float stepLength = max(0., -2. * dot(stepRay, entry)) / 5.;
    vec3 p = entry + 0.5 * stepRay * stepLength;
    vec3 drift = vec3(seed, -seconds * 0.6, 0.);
    float opticalDepth = 0.;
    for (int i = 0; i < 5; i++) {
      float weight = max(0., 1. - dot(p, p));
      float turbulence = noise(p * 2.7 + drift) + 0.35 * noise(p * 7. + drift * 1.8);
      opticalDepth += weight * smoothstep(0.36, 1.24, turbulence);
      p += stepRay * stepLength;
    }
    float alpha = 1. - exp(-opticalDepth * stepLength * density);
    gl_FragColor = vec4(mix(vec3(0.83, 0.94, 1.), tint, 0.16), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
