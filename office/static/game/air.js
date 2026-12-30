// What happens in the air between you and the wall, after the room is drawn:
//
// - Volumetric light. For every dot the graphics card walks along the line of sight. At every step it asks
//   the baked light how bright the air is there, so lamps get a soft cloud of light that stops at the walls.
//   It also asks if the last light from outside comes there, so pale beams fall through the windows.
// - Contact shadows. Where things meet, less light gets in. The depth of the dots around a dot tells how much,
//   once for the size of furniture and once for the last few centimetres.
// - The colors of the film: warm highlights, green in the shadows, and shadows that are really dark.
// - Motion blur. The depth of every dot tells where it was one picture ago. The color is smeared along
//   that line, like in a camera whose shutter is open for a part of the time.

import { BRIGHTEST, GRID } from "./light.js";
import { HEIGHT, WIDTH } from "./map.js";
import { FullScreenQuad, HalfFloatType, LinearFilter, Matrix4, Pass, ShaderMaterial, Vector3, WebGLRenderTarget } from "../vendor/three.js";

const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const DEPTH = /* glsl */ `
varying vec2 vUv; uniform sampler2D depth; uniform mat4 fromScreen;
vec3 placeOf(vec2 at, float d) { vec4 p = fromScreen * vec4(vec3(at, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
`;

const BEAMS = /* glsl */ `
${DEPTH}
uniform highp sampler2DShadow shadow; uniform mat4 toShadow; uniform vec3 eye; uniform vec3 sun; uniform float time; uniform float beam; uniform float walk;
uniform highp sampler3D air; uniform sampler2D power; uniform vec2 size;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float dust(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
/** The middle of a dot of the picture. This runs at half size, so without it you read exactly between two dots, and rounding makes stripes. */
vec2 middle(vec2 at) { return (floor(clamp(at, vec2(0.0), vec2(0.9999)) * size) + 0.5) / size; }
/** How much of the light reaches a dot: 1 in the open, less in corners and under things. */
float open(vec2 mine, vec3 here, float d, float turn) {
  if (d >= 0.99999) return 1.0;
  vec2 dot_ = 1.0 / size;
  // The side the dot faces, from the neighbours that lie closest to it
  vec2 e = vec2(dot_.x, 0.0), f = vec2(0.0, dot_.y);
  vec3 r = placeOf(mine + e, texture2D(depth, mine + e).r) - here, l = here - placeOf(mine - e, texture2D(depth, mine - e).r);
  vec3 u = placeOf(mine + f, texture2D(depth, mine + f).r) - here, w = here - placeOf(mine - f, texture2D(depth, mine - f).r);
  vec3 n = normalize(cross(dot(r, r) < dot(l, l) ? r : l, dot(u, u) < dot(w, w) ? u : w));
  float away = distance(here, eye), wide = 0.0, close_ = 0.0;
  for (int i = 0; i < 12; i++) {
    bool small = i >= 7; float reach = small ? 0.07 : 0.42, k = small ? (float(i) - 6.5) / 5.0 : (float(i) + 0.5) / 7.0, a = turn + float(i) * 2.4;
    vec2 at = middle(mine + vec2(cos(a) * size.y / size.x, sin(a)) * sqrt(k) * min(0.16, reach * 0.72 / away));
    vec3 to = placeOf(at, texture2D(depth, at).r) - here; float far = length(to);
    float shut = max(0.0, dot(n, to) / max(far, 1e-4) - 0.12) * smoothstep(reach * 2.2, reach * 0.6, far) * step(0.004, far);
    if (small) close_ += shut; else wide += shut;
  }
  return clamp(1.0 - wide / 7.0 * 1.35, 0.25, 1.0) * clamp(1.0 - close_ / 5.0 * 1.1 * smoothstep(9.0, 3.0, away), 0.35, 1.0);
}
void main() {
  vec2 mine = middle(vUv - 0.5 / size); float d_ = texture2D(depth, mine).r; vec3 here = placeOf(mine, d_), way = here - eye; float far = length(way); way /= far;
  // Only inside the office
  float shade = open(mine, here, d_, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.283);
  vec3 a = (vec3(1.0, 0.0, 2.0) - eye) / way, b = (vec3(70.0, 3.1, 27.0) - eye) / way, high = max(a, b), low = min(a, b);
  float start = max(0.0, max(low.x, max(low.y, low.z))), end = min(min(far, 16.0), min(high.x, min(high.y, high.z)));
  vec3 glow = vec3(0.0); float sum = 0.0, step_ = (end - start) / float(STEPS), first = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (step_ > 0.0 && walk > 0.5) for (int i = 0; i < STEPS; i++) {
    vec3 p = eye + way * (start + step_ * (float(i) + first));
    float mist = 0.55 + 0.9 * dust(p * 0.9 + vec3(time * 0.035, -time * 0.02, time * 0.028));
    vec3 lamps = texture(air, ((p - GRID_START) / GRID_STEP + 0.5) / GRID_CELLS).rgb;
    // Close to a lamp the light grows fast. Dim air stays clear, so the shadows stay black
    lamps *= lamps * BRIGHT * texture2D(power, p.xz / PLAN).r; glow += lamps * smoothstep(0.25, 2.2, dot(lamps, vec3(0.33))) * step_ * mist;
    vec4 s = toShadow * vec4(p, 1.0);
    float lit = texture(shadow, vec3(s.xy, s.z - 0.0006));
    if (lit > 0.0) sum += lit * step_ * (0.5 + dust(p * 1.7 + vec3(time * 0.05, -time * 0.03, time * 0.04)) * 0.6 + dust(p * 6.0 - time * 0.06) * 0.4) * exp(-0.03 * (start + step_ * float(i)));
  }
  float cosine = dot(way, sun), g = 0.55; // dust sends most light straight on
  float phase = (1.0 - g * g) / (12.566 * pow(1.0 + g * g - 2.0 * g * cosine, 1.5));
  gl_FragColor = vec4(vec3(0.5, 0.66, 1.0) * sum * (phase + 0.05) * 0.2 * beam + glow * 0.0012, shade);
}`;

const GRID_WORDS = { GRID_START: `vec3(${GRID.x}, ${GRID.y}, ${GRID.z})`, GRID_STEP: GRID.step.toFixed(3), GRID_CELLS: `vec3(${GRID.nx}.0, ${GRID.ny}.0, ${GRID.nz}.0)`, BRIGHT: BRIGHTEST.toFixed(1), PLAN: `vec2(${WIDTH}.0, ${HEIGHT}.0)` };

const TOGETHER = /* glsl */ `
${DEPTH}
uniform sampler2D picture; uniform sampler2D beams; uniform mat4 before; uniform float blur; uniform float beam; uniform float film; uniform float time; uniform vec2 size;
void main() {
  float d = texture2D(depth, vUv).r; vec3 color = texture2D(picture, vUv).rgb;
  if (blur > 0.0) {
    vec3 place = placeOf(vUv, d); vec4 old = before * vec4(place, 1.0);
    vec2 line = (vUv - (old.xy / old.w * 0.5 + 0.5)) * blur; float long_ = length(line * size);
    // Not for things in your hand, and never more than a small smear
    line *= min(1.0, 28.0 / max(long_, 0.001)) * smoothstep(0.93, 0.945, d);
    if (min(long_, 28.0) > 1.0) {
      float first = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5, total = 1.0;
      for (int i = 0; i < 9; i++) {
        vec2 at = vUv + line * ((float(i) + first) / 8.0 - 0.5);
        if (at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0 || texture2D(depth, at).r < 0.93) continue;
        color += texture2D(picture, at).rgb; total += 1.0;
      }
      color /= total;
    }
  }
  if (beam > 0.0) {
    // Both are drawn at half size. Soft samples hide the grain, but do not mix near and far things
    vec2 e = 1.0 / size; float here = length(placeOf(vUv, d) - placeOf(vUv, 0.0)), total = 0.0; vec4 sum = vec4(0.0);
    for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) {
      vec2 at = vUv + (vec2(float(x), float(y)) - 1.0) * e * 2.0; float w = 1.0 / (0.02 + abs(length(placeOf(at, texture2D(depth, at).r) - placeOf(at, 0.0)) - here) / max(here, 0.1) * 6.0);
      sum += texture2D(beams, at) * w; total += w;
    }
    sum /= total;
    // Lamps and flames have no shadow on themselves
    color *= mix(sum.a, 1.0, smoothstep(0.9, 2.2, max(color.r, max(color.g, color.b)))); color += sum.rgb;
  }
  // The film. More contrast around the middle, muted colors, green in the shadows and gold in the lights
  float grey = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = max(vec3(0.0), mix(vec3(grey), color, 0.9));
  color *= pow(max(grey, 1e-4) / 0.16, 0.16) * mix(vec3(0.97, 1.02, 0.97), vec3(1.05, 1.0, 0.9), smoothstep(0.015, 0.3, grey));
  vec2 side = vUv - 0.5; color *= 1.0 - film * 0.6 * smoothstep(0.12, 0.55, dot(side, side)); // the corners of the lens
  // Fine grain. It also hides steps between dark colors
  float grain = fract(sin(dot(gl_FragCoord.xy + fract(time) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  color = max(vec3(0.0), color + grain * (0.0035 + 0.018 * min(color, vec3(0.5))));
  gl_FragColor = vec4(color, 1.0);
}`;

export class AirPass extends Pass {
  constructor(camera) {
    super();
    this.camera = camera;
    this.beams = true;
    this.blur = true;
    this.sun = null;
    this.strength = 1; // of the sun
    this.half = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
    this.before = new Matrix4();
    this.now = new Matrix4();
    this.lastEye = new Vector3(1e6, 0, 0);
    const material = (fragmentShader, uniforms, defines = {}) => new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, defines, depthTest: false, depthWrite: false, uniforms: Object.fromEntries(Object.entries({ depth: null, fromScreen: new Matrix4(), ...uniforms }).map(([name, value]) => [name, { value }])) });
    this.beamQuad = new FullScreenQuad(material(BEAMS, { shadow: null, toShadow: null, eye: camera.position, sun: null, time: 0, beam: 1, walk: 1, air: null, power: null, size: new Vector3() }, { STEPS: 24, ...GRID_WORDS }));
    this.quad = new FullScreenQuad(material(TOGETHER, { picture: null, beams: this.half.texture, before: this.before, blur: 0, beam: 1, film: 1, time: 0, size: new Vector3() }));
  }

  setSize(width, height) {
    this.half.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    for (const quad of [this.beamQuad, this.quad]) quad.material.uniforms.size.value.set(width, height, 0);
  }

  /** seconds: how long the last picture took. The smear must not depend on how fast the computer is. */
  time(now, seconds) {
    this.beamQuad.material.uniforms.time.value = this.quad.material.uniforms.time.value = now;
    this.shutter = Math.min(1, 0.36 * (1 / 60) / Math.max(seconds, 1 / 240)) * 1.1;
  }

  render(renderer, writeBuffer, readBuffer) {
    const { camera, sun } = this, { depthTexture } = readBuffer;
    this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const jumped = this.lastEye.distanceTo(camera.position) > 1.2;
    for (const quad of [this.beamQuad, this.quad]) {
      quad.material.uniforms.depth.value = depthTexture;
      quad.material.uniforms.fromScreen.value.copy(this.now).invert();
    }
    const beams = this.beams && !this.resting && sun?.shadow.map?.depthTexture;
    if (beams) {
      Object.assign(this.beamQuad.material.uniforms.shadow, { value: sun.shadow.map.depthTexture });
      this.beamQuad.material.uniforms.toShadow.value = sun.shadow.matrix;
      this.beamQuad.material.uniforms.sun.value = this.sunWay;
      this.beamQuad.material.uniforms.beam.value = this.strength;
      this.beamQuad.material.uniforms.walk.value = this.still ? 0 : 1; // while the AI model thinks, only the contact shadows stay
      this.beamQuad.material.uniforms.air.value = this.light.officeColor.value;
      this.beamQuad.material.uniforms.power.value = this.light.officePower.value;
      renderer.setRenderTarget(this.half);
      this.beamQuad.render(renderer);
    }
    const { uniforms } = this.quad.material;
    uniforms.picture.value = readBuffer.texture;
    uniforms.beam.value = beams ? 1 : 0;
    uniforms.film.value = this.resting ? 0 : 1;
    uniforms.blur.value = this.blur && !this.resting && !jumped ? this.shutter : 0;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
    this.before.copy(this.now);
    this.lastEye.copy(camera.position);
  }
}
