import { FLOOR, INNER } from './glassGeometry'

// This displacement is shared by the liquid, foam and surface bubbles. All
// positions are glass-local, including the point where the jet hits the drink.
export const waves = /* glsl */ `
  uniform vec3 impact;
  uniform float seconds, pressure;
  const float floorY = ${FLOOR};
  const float innerR = ${INNER};

  float waterY(vec2 xz) {
    float edge = min(1., dot(xz, xz) / (innerR * innerR));
    float d = length(xz - impact.xz);
    float r = d * 26. - seconds * 12.;
    float wave = (.058 * sin(r) + .014 * sin(1.47 * r + xz.y * 7.)) / (1. + 2.4 * d);
    float crater = .091 * exp(-73. * d * d);
    float drift = .009 * sin(8. * xz.x + seconds * 2.7) * cos(xz.y * 12. - 1.8 * seconds);
    float load = smoothstep(0., .14, impact.y - floorY);
    float slosh = load * (drift + pressure * (wave - crater));
    return impact.y + (1. - edge) * slosh + .022 * pow(edge, 12.);
  }

  float foamY(vec2 p) {
    float swell = smoothstep(.44, .73, length(p)) + pressure;
    float jitter = sin(29. * p.y - seconds * 1.6) * cos(24. * p.x + seconds * 1.3);
    return waterY(p) + .003 + swell * (.012 + .008 * jitter);
  }
`

export const slope = /* glsl */ `
  float height = waterY(position.xz);
  vec2 stepX = vec2(.003, 0.);
  vec3 objectNormal = normalize(vec3(
    height - waterY(position.xz + stepX), stepX.x, height - waterY(position.xz + stepX.yx)
  ));
`

export const foamVertex = /* glsl */ `
  ${waves}
  varying vec2 xz;
  void main() {
    xz = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(xz.x, foamY(xz), xz.y, 1.);
  }
`

export const foamFragment = /* glsl */ `
  uniform float seconds, pressure;
  uniform vec3 impact, tint;
  varying vec2 xz;

  float hash(vec2 p) {
    vec3 n = fract(p.xyx * vec3(.1031, .1030, .0973));
    n += dot(n, n.yzx + 33.33);
    return fract((n.x + n.y) * n.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
               mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
  }

  void main() {
    float radius = length(xz);
    float d = length(xz - impact.xz);
    vec2 swirl = vec2(xz.y, -xz.x) * (.04 * sin(seconds * .43 + radius * 2.));
    vec2 p = xz + swirl;
    float clouds = noise(p * 7. + seconds * .24);
    float grain = noise(p * 33. - seconds * .41);
    // Fizz gathers against the glass, in islands, and around the small
    // crater. The central jet clears a patch of open liquid.
    float rim = smoothstep(.48, .726, radius);
    float crown = pressure * (1. - smoothstep(.09, .43, d));
    float film = rim * .77 + crown + pressure * .28 + clouds * .62 + grain * .23;
    float cover = smoothstep(.59, .99, film) * smoothstep(.04, .13, d);
    float bubble = noise(p * 92. + clouds);
    vec3 light = mix(tint, vec3(1., .995, .95), .52 + .4 * bubble);
    light *= .82 + .61 * grain + .56 * smoothstep(.60, .98, bubble);
    gl_FragColor = vec4(light, cover * (.28 + .58 * bubble));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

// A single instanced draw for dissolved gas, foam beads and airborne spray.
// The instance seed and direction do not change between frames or flavours.
export const fizzVertex = /* glsl */ `
  ${waves}
  attribute vec4 seed;
  varying vec3 vNormalView;
  varying float vAlpha;
  varying float vFroth;

  void main() {
    vec2 dir = vec2(cos(seed.x), sin(seed.x));
    float depth = impact.y - floorY;
    float phase = fract(seed.y + seconds * (.17 + .31 * seed.z));
    float size = .0055 + .014 * seed.w * seed.w * seed.w;
    vec3 center;
    vec3 vertex = position;
    vec3 n = normal;
    vFroth = 0.;

    if (gl_InstanceID < GAS) {
      // Dissolved gas trails curve gently as bubbles rise and expand.
      float r = .69 * sqrt(seed.z);
      vec2 p = dir * r + dir.yx * .021 * sin(phase * 9. + seed.x * 17.);
      center = vec3(p.x, floorY + depth * phase, p.y);
      size *= (.54 + .77 * phase) * smoothstep(0., .18, depth);
      vAlpha = smoothstep(.0, .13, phase) * (1. - smoothstep(.94, 1., phase)) * .92;
    } else if (gl_InstanceID < GAS + FROTH) {
      // Lap the edge and crowd toward the jet, expanding then popping.
      float r = .706 - .19 * seed.z * seed.z;
      vec2 p = dir * (r + .011 * sin(phase * 6.283));
      if (seed.y < .33) {
        p = impact.xz + dir * (.12 + .25 * seed.z);
        size *= pressure;
      }
      center = vec3(p.x, foamY(p), p.y);
      size *= (1.04 + .71 * phase) * (1. - smoothstep(.91, 1., phase));
      vAlpha = .92 * smoothstep(.0, .14, phase);
      vFroth = 1.;
    } else {
      // Launch, apex, and re-entry are one ballistic trajectory, with
      // constant gravity in the slow-motion clock of the pour shot.
      const float gravity = 15.8;
      float vy = 2.35 + 2.54 * seed.w;
      float lifetime = 2. * vy / gravity;
      float age = fract(seed.y + seconds / lifetime);
      float t = age * lifetime;
      float y = (vy - .5 * gravity * t) * t;
      float span = .11 + .395 * seed.z;
      vec2 xz = impact.xz + dir * (.055 + span * age);
      center = vec3(xz.x, impact.y + y * pressure, xz.y);
      float speed = vy - gravity * t;
      vec3 axis = normalize(vec3(dir.x * span, speed * lifetime, dir.y * span));
      float stretch = abs(speed) * .28;
      vertex += axis * dot(vertex, axis) * stretch;
      n -= axis * dot(n, axis) * stretch / (1. + stretch);
      size = (.011 + .016 * seed.z * seed.y) * pressure;
      vFroth = .43;
      vAlpha = smoothstep(.0, .08, age) * (1. - smoothstep(.89, 1., age));
    }

    vNormalView = normalMatrix * n;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(center + vertex * size, 1.);
  }
`

export const fizzFragment = /* glsl */ `
  uniform vec3 tint;
  varying vec3 vNormalView;
  varying float vAlpha;
  varying float vFroth;
  void main() {
    vec3 n = normalize(vNormalView);
    float edge = pow(1. - max(0., n.z), 1.7);
    float key = pow(max(0., dot(n, vec3(-.498, .688, .526))), 13.);
    float back = pow(max(0., dot(n, vec3(.33, -.75, .572))), 5.);
    vec3 glint = mix(tint, vec3(1.), .24 + vFroth * .6);
    vec3 light = glint * (.42 + 1.18 * edge + .81 * back) + vec3(2.85 * key + .29 * back);
    gl_FragColor = vec4(light, vAlpha * min(1., .37 + edge + key + back + .25 * vFroth));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
