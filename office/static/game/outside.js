// Everything outside: the sky, and a city with streets, traffic and lit windows.
//
// It is a rainy evening. One closed roof of clouds, with a little blue from the end of the day and a warm glow
// from the city below. The same colors hang as mist between you and far buildings.
//
// The buildings are simple shapes with a clever surface. For every dot of a wall the shader looks into the
// window: past the frame, into the depth of the wall, and into a room with walls, a ceiling and a lamp.

import { BackSide, BoxGeometry, Color, CylinderGeometry, Group, HalfFloatType, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, LinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderTarget } from "../vendor/three.js";

export const SUN = new Vector3(9.5, 24, -36).normalize(); // the thin place in the clouds, where the last light comes from
export const STREET = -34; // the office is on the tenth floor
const BLOCK = 62, ROAD = 15; // metres
const REACH = 330; // how far from the office buildings throw real shadows

const noise = (x, y = 0) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

const SKY = /* glsl */ `
varying vec2 vPlace;
uniform vec3 sun;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloudNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float layers(vec2 p) { float v = 0.0, s = 0.5; for (int i = 0; i < 6; i++) { v += s * cloudNoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; s *= 0.5; } return v; }
void main() {
  float turn = (vPlace.x - 0.5) * 6.2831853, up = (vPlace.y - 0.5) * 3.1415927;
  vec3 way = normalize(vec3(cos(up) * sin(turn), max(0.004, sin(up)), cos(up) * cos(turn)));
  // Rain clouds, one closed roof of them. The last light of the day comes through where they are thin
  vec2 at = way.xz / (way.y + 0.12) * 1.15 + 7.0;
  float thick = layers(at), more = layers(at * 2.3 + 31.0), near = max(0.0, dot(way, sun));
  float lit = clamp((thick - layers(at + sun.xz * 0.14)) * 2.6 + 0.5, 0.0, 1.0), thin = 1.0 - smoothstep(0.3, 0.62, thick * 0.75 + more * 0.25);
  vec3 color = mix(vec3(0.016, 0.021, 0.031), vec3(0.052, 0.066, 0.09), lit * 0.65 + thin * 0.35);
  color += vec3(0.075, 0.1, 0.14) * pow(near, 5.0) * (0.25 + 0.75 * thin);
  // The city shines on the clouds from below, warm and low over the roofs
  float low = exp(-way.y * 5.5);
  color = mix(color, vec3(0.085, 0.066, 0.056), low * 0.72) + vec3(0.05, 0.026, 0.01) * low * (0.4 + 0.6 * layers(at * 0.7 + 3.0));
  gl_FragColor = vec4(color, 1.0);
}`;

const COMMON = /* glsl */ `
uniform vec3 sun; uniform sampler2D sky; uniform float time; uniform sampler2D shade; uniform mat4 shadeView;
varying vec3 vWorld; varying vec3 vSide;
const vec3 DUSK = vec3(0.034, 0.046, 0.07);
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float soften(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 skyColor(vec3 way) { return texture2D(sky, vec2(atan(way.x, way.z) / 6.2831853 + 0.5, asin(clamp(way.y, -1.0, 1.0)) / 3.1415927 + 0.5)).rgb; }
/** Air between the eye and a place: takes light away, blue first, and adds light of the sky. */
vec3 haze(vec3 color, vec3 place) {
  vec3 way = place - cameraPosition; float far = length(way); way /= far;
  vec3 left = exp(-vec3(7.0, 12.0, 24.0) * 1.6e-5 * far - far * 0.00105);
  return color * left + skyColor(normalize(vec3(way.x, max(way.y, 0.03), way.z))) * (1.0 - left);
}
/** 1 where the sun shines, 0 behind another building. */
float sunAt(vec3 place, vec3 n) {
  vec4 p = shadeView * vec4(place + n * 0.35, 1.0); vec3 at = p.xyz * 0.5 + 0.5;
  if (any(lessThan(at.xy, vec2(0.002))) || any(greaterThan(at.xy, vec2(0.998)))) return 0.5;
  // Clouds pull over: the sun shines on some streets and not on others
  float cloud = soften(place.xz * 0.0085 + vec2(time * 0.012, 7.3 + time * 0.005)); cloud = 0.12 + 0.88 * smoothstep(0.36, 0.62, cloud);
  float open = 0.0, turn = hash(gl_FragCoord.xy) * 6.283;
  for (int i = 0; i < 8; i++) {
    float a = turn + float(i) * 2.4, r = sqrt((float(i) + 0.5) / 8.0) * 2.2;
    vec4 d = texture2D(shade, at.xy + vec2(cos(a), sin(a)) * r / 4096.0);
    open += step(at.z - 0.0007, dot(d.xyz, vec3(1.0, 1.0 / 255.0, 1.0 / 65025.0)));
  }
  return open / 8.0 * cloud;
}
vec3 ambient(vec3 n, vec3 place) {
  // Low in the street there is less sky to see
  float open = 0.42 + 0.58 * smoothstep(-4.0, 34.0, place.y - (${STREET.toFixed(1)}));
  vec3 dark = mix(vec3(0.022, 0.021, 0.024), vec3(0.036, 0.046, 0.064), n.y * 0.5 + 0.5) * mix(open, 1.0, max(0.0, n.y) * 0.5);
  // The lamps in the streets shine up the walls, and our own windows light what is right in front of them
  vec3 street = vec3(0.30, 0.155, 0.058) * exp(-max(0.0, place.y - (${STREET.toFixed(1)})) * 0.13) * (0.45 + 0.55 * soften(place.xz * 0.055)) * (0.65 - 0.35 * n.y);
  vec2 off = max(vec2(0.0), abs(place.xz - vec2(35.5, 14.0)) - vec2(35.5, 14.0));
  return dark + street + vec3(0.2, 0.115, 0.05) * exp(-length(off) * 0.55 - abs(place.y - 1.5) * 0.35);
}
vec3 lightOn(vec3 n) { return DUSK * max(0.0, dot(n, sun)) * sunAt(vWorld, n) + ambient(n, vWorld); }
`;

const HOUSE_VERTEX = /* glsl */ `
attribute vec3 tint; attribute float seed;
varying vec3 vWorld; varying vec3 vSide; varying vec3 vTint; varying float vSeed; varying vec3 vSize; varying vec3 vLocal;
void main() {
  vec4 p = instanceMatrix * vec4(position, 1.0);
  vWorld = p.xyz; vSide = normal; vTint = tint; vSeed = seed; vLocal = position + 0.5;
  vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

// Styles: 0 brick, 1 limestone, 2 art deco, 3 concrete, 4 glass. The style is the whole part of the seed.
const HOUSE = /* glsl */ `
varying vec3 vTint; varying float vSeed; varying vec3 vSize; varying vec3 vLocal;
/** What a window mirrors: the sky, and dark shapes of the city below it. */
vec3 mirrored(vec3 way) {
  float a = atan(way.x, way.z) * 9.0, line = 0.1 + 0.34 * hash(vec2(floor(a), 3.0)) * hash(vec2(floor(a * 2.7), 5.0));
  vec3 city = mix(vec3(0.014, 0.014, 0.018), vec3(0.03, 0.029, 0.032), hash(vec2(floor(a), 9.0))) + vec3(0.5, 0.27, 0.1) * step(0.72, hash(floor(vec2(a * 6.0, way.y * 40.0)))) * step(0.3, fract(way.y * 40.0)) * step(0.35, fract(a * 6.0));
  return mix(city, skyColor(normalize(vec3(way.x, max(way.y, 0.02), way.z))), smoothstep(line - 0.012, line + 0.012, way.y));
}
float edge(float at, float width, float soft) { return 1.0 - smoothstep(width - soft, width + soft, abs(at)); }
void main() {
  vec3 n = normalize(vSide), color = vTint, glow = vec3(0.0), eye = normalize(vWorld - cameraPosition);
  float style = floor(vSeed), own = fract(vSeed);
  if (n.y < 0.5) {
    #ifdef ROUND
      float wide = 6.2831853 * vSize.x * 0.5, along = (atan(n.x, n.z) / 6.2831853 + 0.5) * wide;
      vec3 t = vec3(n.z, 0.0, -n.x);
    #else
      bool ew = abs(n.x) > 0.5;
      float wide = ew ? vSize.z : vSize.x, along = (ew ? vLocal.z : vLocal.x) * wide;
      vec3 t = ew ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    #endif
    float up = vLocal.y * vSize.y, street = vWorld.y - (${STREET.toFixed(1)});
    // The eye and the sun, seen from the wall: x along it, y up, z into it
    vec3 look = vec3(dot(eye, t), eye.y, max(0.02, -dot(eye, n))), light = vec3(dot(sun, t), sun.y, dot(sun, n));
    float storey = style > 3.5 ? 3.7 : style > 2.5 ? 3.3 : style > 1.5 ? 3.6 : style > 0.5 ? 3.9 : 3.3;
    float across = style > 3.5 ? 1.7 + own * 0.8 : style > 2.5 ? 3.6 + own * 1.6 : style > 1.5 ? 1.9 + own * 0.5 : style > 0.5 ? 2.5 + own * 0.5 : 2.4 + own * 0.8;
    float columns = max(1.0, floor((wide - 1.2) / across)), rim = (wide - columns * across) * 0.5;
    float levels = max(1.0, floor((vSize.y - 0.9) / storey));
    bool shop = street < 4.6 && vSize.y > 6.0;
    if (shop) { across = 4.4; columns = max(1.0, floor(wide / across)); across = wide / columns; rim = 0.0; storey = 4.6; }
    vec2 metre = vec2(along - rim, up), grid = vec2(across, storey), cell = floor(metre / grid), at = metre - cell * grid;
    float inside_ = shop ? 1.0 : step(0.0, metre.x) * step(metre.x, columns * across) * step(cell.y, levels - 0.5);
    // The opening in the wall, in metres: left, bottom, right, top; and how deep it is
    vec4 hole = style > 3.5 ? vec4(0.05, 0.95, across - 0.05, storey - 0.12) : style > 2.5 ? vec4(0.32, 0.85, across - 0.32, storey - 0.45) : style > 1.5 ? vec4(0.42, 0.7, across - 0.42, storey - 0.25) : style > 0.5 ? vec4(0.62, 0.65, across - 0.62, storey - 0.55) : vec4(0.6, 0.85, across - 0.6, storey - 0.6);
    float deep = style > 3.5 ? 0.08 : style > 2.5 ? 0.55 : 0.3;
    if (shop) { hole = vec4(0.35, 0.45, across - 0.35, 3.35); deep = 0.4; }
    float soft = max(fwidth(along), fwidth(up)), blur = smoothstep(0.35, 1.5, soft); // metres per dot of the picture
    float half_ = max(0.012, soft * 0.6);
    // Arches above the windows of the limestone houses on one floor
    float bow = style > 0.5 && style < 1.5 && (cell.y < 1.5 || cell.y > levels - 1.5) ? 0.45 : 0.0;
    float top = hole.w - bow * pow(abs(at.x - across * 0.5) / (across * 0.5 - hole.x), 2.0);
    float open = smoothstep(hole.x - half_, hole.x + half_, at.x) * (1.0 - smoothstep(hole.z - half_, hole.z + half_, at.x)) * smoothstep(hole.y - half_, hole.y + half_, at.y) * (1.0 - smoothstep(top - half_, top + half_, at.y)) * inside_;
    float share = (hole.z - hole.x) * (hole.w - hole.y) / (across * storey) * inside_;

    // --- The wall ---
    float dirt = soften(vec2(along * 0.35 + own * 90.0, up * 0.12)), rain = soften(vec2(along * 2.6 + own * 40.0, up * 0.16));
    float bump = 0.0;
    if (style < 0.5) {
      vec2 brick = vec2(along / 0.24, up / 0.078); brick.x += 0.5 * mod(floor(brick.y), 2.0);
      float seen = 1.0 - smoothstep(0.02, 0.06, soft), one = hash(floor(brick));
      vec2 f = fract(brick); float joint = max(step(0.93, f.x), step(0.86, f.y));
      color *= mix(1.0, mix(0.78 + one * 0.42, 1.25, joint), seen);
      color *= 0.9 + 0.2 * hash(floor(vec2(along, up) / vec2(1.1, 0.55)));
    } else if (style < 1.5) {
      vec2 block = vec2(along / 1.15, up / 0.52); block.x += 0.5 * mod(floor(block.y), 2.0); vec2 f = fract(block);
      float seen = 1.0 - smoothstep(0.05, 0.2, soft), joint = max(step(0.985, f.x), step(0.955, f.y));
      color *= mix(1.0, (0.93 + 0.12 * hash(floor(block))) * (1.0 - joint * 0.45), seen);
    } else if (style < 3.5 && style > 2.5) {
      vec2 f = fract(vec2(along / 1.8, up / 1.65)); color *= mix(1.0, 1.0 - 0.3 * max(step(0.988, f.x), step(0.985, f.y)), 1.0 - smoothstep(0.03, 0.12, soft));
      color *= 0.92 + 0.12 * soften(vec2(along, up) * 1.7);
    }
    color *= (0.8 + 0.3 * dirt) * (0.86 + 0.18 * rain) * (0.82 + 0.18 * smoothstep(0.0, 9.0, street));
    // Stone around the windows, ledges, and dark streaks under the sills
    float sill = edge(at.y - hole.y + 0.07, 0.07, half_) * step(hole.x - 0.16, at.x) * step(at.x, hole.z + 0.16) * inside_;
    float head = style < 1.5 ? edge(at.y - hole.w - 0.13, 0.13, half_) * step(hole.x - 0.16, at.x) * step(at.x, hole.z + 0.16) * inside_ : 0.0;
    vec3 stone = mix(vTint, vec3(0.62, 0.57, 0.49), style < 0.5 ? 0.85 : 0.35);
    if (style < 2.5) color = mix(color, stone * (0.9 + 0.15 * rain), max(sill, head) * (1.0 - blur));
    color *= 1.0 - 0.28 * smoothstep(hole.y - 1.0, hole.y - 0.15, at.y) * step(at.y, hole.y - 0.14) * step(hole.x, at.x) * step(at.x, hole.z) * rain * (1.0 - blur) * step(style, 3.5);
    vec3 side = n;
    if (style > 1.5 && style < 2.5) { // pillars that go all the way up, and dark metal between the floors
      float pillar = edge(abs(at.x - across * 0.5) - across * 0.5, 0.26, half_), dark = (1.0 - pillar) * inside_;
      color = mix(color, vTint * vec3(0.4, 0.37, 0.34) * (0.7 + 0.5 * step(0.5, fract(at.x / 0.22))), dark * 0.85 * (1.0 - blur * 0.5));
      side = normalize(n + t * (at.x > across * 0.5 ? -1.0 : 1.0) * smoothstep(0.17, 0.26, abs(abs(at.x - across * 0.5) - across * 0.5)) * pillar * 0.7 * (1.0 - blur));
    }
    if (style > 3.5) { color = mix(vec3(0.06, 0.075, 0.085), vTint * 0.35, 0.5); color = mix(color, vec3(0.42, 0.43, 0.44), edge(min(at.x, across - at.x), 0.05, half_) * (1.0 - blur)); }
    float every = style < 1.5 ? 5.0 : 99.0, belt = edge(up - storey * every * floor(up / (storey * every) + 0.5), 0.17, half_) * step(1.0, up) * (1.0 - blur);
    color = mix(color, stone, belt); side = normalize(side + vec3(0.0, belt * 0.5 * sign(fract(up / 0.34) - 0.5), 0.0));
    vec3 sunny = DUSK, around = ambient(n, vWorld);
    float direct = light.z > 0.0 ? sunAt(vWorld, n) : 0.0;
    vec3 wall = color * (sunny * max(0.0, dot(side, sun)) * direct * step(0.0, light.z) + around);
    // The sill throws a small shadow on the wall
    wall *= 1.0 - 0.35 * smoothstep(0.3, 0.0, (hole.y - 0.14) - at.y) * step(at.y, hole.y - 0.14) * step(hole.x - 0.16, at.x) * step(at.x, hole.z + 0.16) * inside_ * step(style, 2.5) * (1.0 - blur);

    // --- Into the window ---
    vec2 pane = at.xy + look.xy / look.z * deep; // where the eye meets the glass
    bool hitGlass = pane.x > hole.x && pane.x < hole.z && pane.y > hole.y && pane.y < top;
    float one = hash(cell + own * 91.0 + (n.x + n.z * 2.0) * 7.0), two = hash(cell * 1.7 + own * 37.0 + n.x * 5.0);
    vec3 seenThere;
    // How much sun falls through the opening onto a place at this depth
    vec2 towards = pane + light.xy / max(0.05, light.z) * deep;
    float sunPane = light.z > 0.0 && towards.x > hole.x && towards.x < hole.z && towards.y < top ? direct : 0.0;
    vec3 mirror = reflect(eye, normalize(n + vec3(one - 0.5, two - 0.5, one - two) * (style > 3.5 ? 0.025 : 0.05)));
    float fresnel = 0.09 + 0.91 * pow(1.0 - clamp(look.z, 0.0, 1.0), 4.0);
    vec3 image = mirrored(mirror) * (style > 3.5 ? 0.35 + 0.65 * fresnel : fresnel) * (style > 3.5 ? mix(vec3(0.7, 0.85, 0.95), vec3(0.95, 0.85, 0.7), own) : vec3(1.0));
    if (hitGlass || blur > 0.0) {
      // A room behind the glass: find the wall, floor or ceiling the eye meets first
      vec3 room = vec3(shop ? across : across * 1.0, storey, shop ? 7.0 : 4.5), from = vec3(pane, 0.0), way = look;
      vec3 until = (step(0.0, way) * room - from) / way; until.z = room.z / way.z;
      float far = min(until.x, min(until.y, until.z)); vec3 hit = from + way * far;
      vec3 paint = mix(vec3(0.55, 0.47, 0.37), vec3(0.42, 0.46, 0.5), two) * (0.7 + 0.5 * hash(vec2(one, 4.0)));
      vec3 inner = far == until.y ? (way.y > 0.0 ? vec3(0.72) : vec3(0.26, 0.17, 0.11)) : paint;
      if (far == until.z) { // the back wall: a door, a picture or shelves
        vec2 b = hit.xy / room.xy; inner = mix(inner, vec3(0.2, 0.13, 0.09), step(0.62, b.x) * step(b.x, 0.85) * step(b.y, 0.7) * step(two, 0.6));
        inner = mix(inner, vec3(0.32, 0.18, 0.12) * (0.6 + 0.8 * hash(floor(hit.xy * vec2(9.0, 3.0)))), step(0.12, b.x) * step(b.x, 0.5) * step(0.25, b.y) * step(b.y, 0.75) * step(0.45, two));
      }
      float lamp = shop ? step(0.12, one) : step(0.56, one), dim = exp(-hit.z * 0.32);
      vec3 warm = mix(vec3(1.2, 0.6, 0.21), vec3(0.62, 0.78, 0.9), step(0.95, one)) * (shop ? 1.25 : 0.3 + 0.75 * two * two);
      seenThere = inner * (around * 0.55 * dim + lamp * warm * (0.45 + 0.55 * smoothstep(0.0, 1.0, hit.y / room.y)));
      if (far == until.y && way.y > 0.0) seenThere += lamp * warm * 4.0 * step(length((hit.xz - room.xz * vec2(0.5, 0.45)) * vec2(1.0, 0.8)), 0.42);
      // Somebody stands in a few rooms
      vec2 body = (from + way * ((1.6 + two) / way.z)).xy - vec2(across * (0.3 + 0.4 * two), 0.0);
      if (one > 0.8 && !shop) seenThere *= 1.0 - 0.8 * (1.0 - smoothstep(0.2, 0.24, abs(body.x))) * (1.0 - smoothstep(1.5, 1.55, body.y)) - 0.8 * (1.0 - smoothstep(0.1, 0.13, length(body - vec2(0.0, 1.66))));
      // Curtains and blinds
      vec2 w = (pane - hole.xy) / (vec2(hole.z, hole.w) - hole.xy); float cloth = 0.0; vec3 fabric = mix(vec3(0.72, 0.68, 0.6), vec3(0.5, 0.42, 0.36), hash(vec2(two, 8.0)));
      if (!shop && style < 2.5) cloth = step(abs(w.x - 0.5), 0.5) * step(0.5 - (0.08 + 0.2 * hash(vec2(one, 2.0))) * step(0.3, two), abs(w.x - 0.5)) * (0.75 + 0.25 * sin(pane.x * 70.0));
      if (!shop && style > 1.5 && two > 0.45) cloth = max(cloth, step(1.0 - hash(vec2(two, 3.0)) * 0.75, w.y) * (0.7 + 0.3 * step(0.3, fract(pane.y / 0.09))));
      seenThere = mix(seenThere, fabric * (sunny * 0.4 * sunPane + around * 0.8 + lamp * warm * 0.25), min(1.0, cloth));
      if (shop) { float board_ = step(2.75, pane.y); seenThere = mix(seenThere, mix(vec3(0.05, 0.12, 0.1), vec3(0.22, 0.05, 0.05), step(0.5, hash(vec2(cell.x, own * 50.0)))) * (around + sunny * 0.5 * sunPane) + vec3(1.5, 0.8, 0.28) * step(0.72, soften(vec2(pane.x * 6.0, cell.x * 9.0))) * step(2.9, pane.y) * step(pane.y, 3.2) * step(0.7, pane.x) * step(pane.x, across - 0.7), board_); }
      seenThere = seenThere * (1.0 - fresnel) * (style > 3.5 ? 0.6 : 0.85) + image;
      // The thin place in the clouds in a window
      seenThere += vec3(0.1, 0.13, 0.18) * pow(max(0.0, dot(mirror, sun)), 40.0) * direct;
      // Frames
      vec3 bars = style < 0.5 ? mix(vec3(0.6, 0.57, 0.5), vec3(0.08, 0.09, 0.09), step(0.5, own)) : style < 1.5 ? vec3(0.14, 0.13, 0.12) : vec3(0.1, 0.085, 0.07);
      float bar = max(max(edge(pane.x - hole.x, 0.055, half_), edge(pane.x - hole.z, 0.055, half_)), max(edge(pane.y - hole.y, 0.06, half_), edge(pane.y - top, 0.06, half_)));
      if (style < 2.5 && !shop) bar = max(bar, max(edge(pane.x - across * 0.5, 0.035, half_), edge(pane.y - mix(hole.y, hole.w, style < 0.5 ? 0.5 : 0.72), 0.03, half_)));
      if (style > 2.5 && style < 3.5) bar = max(bar, max(edge(pane.x - mix(hole.x, hole.z, 0.33), 0.03, half_), edge(pane.x - mix(hole.x, hole.z, 0.67), 0.03, half_)));
      seenThere = mix(seenThere, bars * (sunny * max(0.0, light.z) * sunPane + around), bar * (1.0 - blur) * step(style, 3.5));
      seenThere *= mix(1.0, 0.72 + 0.28 * smoothstep(0.0, 0.5, top - pane.y), 1.0 - blur); // shade below the lintel
    }
    if (!hitGlass) { // the side of the opening
      vec3 face = pane.y >= top ? vec3(0.0, -1.0, 0.0) : pane.y <= hole.y ? vec3(0.0, 1.0, 0.0) : pane.x <= hole.x ? t : -t;
      vec3 cheek = (style < 0.5 ? stone * 0.75 : color) * (sunny * max(0.0, dot(face, sun)) * direct * step(0.0, light.z) + around * (0.55 + 0.25 * face.y));
      seenThere = mix(cheek, seenThere, blur);
    }
    // Far away you only see the average of wall and window
    // (but a window with a lamp stays a small light)
    float awake = mix(step(0.56, one) * (0.3 + 0.75 * two * two), 0.26, smoothstep(2.0, 5.0, soft));
    vec3 flat_ = mix(wall, vec3(0.008, 0.009, 0.012) + image * 0.9 + vec3(0.62, 0.3, 0.1) * awake, share);
    color = mix(mix(wall, seenThere, open), flat_, blur * step(0.6, float(!shop)));
    if (shop && street > 3.5 && street < 3.9) color = stone * (sunny * max(0.0, dot(n, sun)) * direct + around);
  } else {
    vec2 rim2 = min(vLocal.xz, 1.0 - vLocal.xz) * vSize.xz; float near = min(rim2.x, rim2.y);
    vec3 felt = mix(vec3(0.2, 0.195, 0.19), vec3(0.36, 0.33, 0.3), own) * (0.72 + 0.5 * soften(vWorld.xz * 0.7)) * (0.9 + 0.2 * soften(vWorld.xz * 5.0));
    felt *= 1.0 - 0.25 * step(0.965, fract(vWorld.x / 1.2)) * (1.0 - smoothstep(0.03, 0.2, fwidth(vWorld.x)));
    float pool = smoothstep(0.5, 0.7, soften(vWorld.xz * 0.33));
    vec3 back = reflect(eye, vec3(0.0, 1.0, 0.0));
    color = mix(felt * 0.75 * lightOn(n) * (0.6 + 0.4 * smoothstep(0.0, 2.0, near)), skyColor(normalize(vec3(back.x, max(back.y, 0.03), back.z))) * 0.8, (0.06 + 0.94 * pow(1.0 - max(0.0, -eye.y), 4.0)) * (0.25 + 0.75 * pool));
  }
  gl_FragColor = vec4(haze(color + glow, vWorld), 1.0);
}`;

const SLATE = /* glsl */ `
varying vec3 vTint; varying float vSeed; varying vec3 vSize; varying vec3 vLocal;
void main() {
  vec3 n = normalize(vSide); bool ew = abs(n.x) > abs(n.z); float along = (ew ? vLocal.z : vLocal.x) * (ew ? vSize.z : vSize.x), up = vLocal.y * vSize.y;
  vec2 tile = vec2(along / 0.3, up / 0.19); tile.x += 0.5 * mod(floor(tile.y), 2.0); float seen = 1.0 - smoothstep(0.03, 0.12, fwidth(up));
  vec3 color = vTint * mix(1.0, (0.7 + 0.6 * hash(floor(tile))) * (1.0 - 0.4 * step(0.86, fract(tile.y))), seen) * (0.85 + 0.3 * soften(vec2(along * 0.6, up * 0.3)));
  gl_FragColor = vec4(haze(color * lightOn(n), vWorld), 1.0);
}`;

const GROUND = /* glsl */ `
void main() {
  vec2 cell = mod(vWorld.xz + ${(ROAD / 2).toFixed(1)}, ${BLOCK.toFixed(1)}), block = floor((vWorld.xz + ${(ROAD / 2).toFixed(1)}) / ${BLOCK.toFixed(1)});
  const float R = ${ROAD.toFixed(1)};
  vec2 on = step(cell, vec2(R));
  float road = max(on.x, on.y), crossing = on.x * on.y;
  vec3 color = mix(vec3(0.5, 0.48, 0.45), vec3(0.105, 0.11, 0.12), road) * (0.88 + 0.24 * hash(floor(vWorld.xz * 2.0)));
  vec2 middle = abs(cell - R * 0.5), soft = fwidth(vWorld.xz);
  // Lines on the road, pavements and zebra crossings
  float lineX = (1.0 - smoothstep(0.12, 0.12 + soft.x, middle.x)) * on.x * step(0.5, fract(vWorld.z / 5.0)), lineZ = (1.0 - smoothstep(0.12, 0.12 + soft.y, middle.y)) * on.y * step(0.5, fract(vWorld.x / 5.0));
  float zebra = on.x * step(R + 0.5, cell.y) * step(cell.y, R + 3.5) * step(0.5, fract(cell.x / 1.3)) + on.y * step(R + 0.5, cell.x) * step(cell.x, R + 3.5) * step(0.5, fract(cell.y / 1.3));
  color = mix(color, vec3(0.75), max(max(lineX, lineZ) * (1.0 - crossing), zebra * (1.0 - crossing)) * 0.85);
  float walk = max(on.x * step(R * 0.5 - 2.2, middle.x), on.y * step(R * 0.5 - 2.2, middle.y)) * (1.0 - crossing) ;
  color = mix(color, vec3(0.42, 0.41, 0.39), walk);
  if (hash(block + 3.7) > 0.87) color = mix(color, vec3(0.12, 0.25, 0.07) * (0.8 + 0.4 * hash(floor(vWorld.xz * 0.8))), 1.0 - road);
color *= 0.8 + 0.3 * soften(vWorld.xz * 0.35) + 0.12 * soften(vWorld.xz * 2.3);
  // Wet: darker, with puddles that mirror the sky. Drops make small rings
  vec3 eye = normalize(vWorld - cameraPosition); float puddle = smoothstep(0.42, 0.66, soften(vWorld.xz * 0.23) * 0.65 + soften(vWorld.xz * 1.1) * 0.35) * (1.0 - 0.55 * walk);
  vec2 drop = vWorld.xz * 1.6, spot = floor(drop); float when = fract(time * 1.3 + hash(spot) * 9.0), ring = length(fract(drop) - 0.5 - (vec2(hash(spot + 3.0), hash(spot + 5.0)) - 0.5) * 0.4);
  float wave = sin((ring - when * 0.5) * 60.0) * exp(-abs(ring - when * 0.5) * 26.0) * (1.0 - when) * (1.0 - smoothstep(0.05, 0.3, fwidth(drop.x)));
  vec3 up = normalize(vec3(wave * 0.12, 1.0, wave * 0.08)), back = reflect(eye, up); float shine_ = 0.05 + 0.95 * pow(1.0 - max(0.0, -eye.y), 4.0);
  vec3 seen = skyColor(normalize(vec3(back.x, max(back.y, 0.03), back.z))) * 0.8;
  // Lamps along the pavements: a warm circle on the ground, and a long shine in the wet street towards you
  vec2 row = cell - R * 0.5, post = vec2(R * 0.5 - 1.6, 15.5); vec3 lamps = vec3(0.0), shines = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    float across_ = i == 0 ? row.x : row.y, along_ = i == 0 ? vWorld.z : vWorld.x, to = (fract(along_ / post.y) - 0.5) * post.y, aside = abs(across_) - post.x;
    lamps += vec3(1.5, 0.74, 0.25) / (1.0 + (aside * aside + to * to) * 0.16) * step(abs(across_), 30.0) * smoothstep(30.0, 8.0, abs(across_));
    vec2 flat2 = normalize(eye.xz + 1e-4), d = i == 0 ? vec2(aside * sign(across_), to) : vec2(to, aside * sign(across_)); float side_ = dot(d, vec2(-flat2.y, flat2.x)), deep_ = dot(d, flat2);
    shines += vec3(1.7, 0.86, 0.3) * exp(-side_ * side_ * 3.5 - abs(deep_) * 0.24) * step(abs(across_), 14.0);
  }
  seen += shines * (0.6 + 0.8 * soften(vWorld.xz * 2.1));
  vec3 dry = color * (lightOn(vec3(0.0, 1.0, 0.0)) * 0.6 + lamps * 0.5);
  gl_FragColor = vec4(haze(mix(dry * (0.55 + 0.15 * (1.0 - puddle)), seen, min(0.62, shine_ * (0.3 + 0.7 * puddle) + 0.08 * puddle)), vWorld), 1.0);
}`;

/** One big quad, to work out the sky once and keep the picture. */
function paintSky(renderer) {
  const target = new WebGLRenderTarget(2048, 1024, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  target.texture.wrapS = RepeatWrapping;
  const scene = new Scene(), quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { sun: { value: SUN } }, depthTest: false, vertexShader: "varying vec2 vPlace; void main() { vPlace = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: SKY }));
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, new OrthographicCamera(-1, 1, 1, -1, 0, 1));
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  quad.material.dispose();
  return target.texture;
}

/** Looks at the city from the sun, once. What the sun cannot see is in the shade. */
function paintShade(renderer, group, uniforms) {
  const target = new WebGLRenderTarget(4096, 4096, { minFilter: NearestFilter, magFilter: NearestFilter });
  const camera = new OrthographicCamera(-REACH, REACH, REACH, -REACH, 1, 1300);
  camera.position.set(21, STREET, 14).addScaledVector(SUN, 650);
  camera.lookAt(21, STREET, 14);
  camera.updateMatrixWorld();
  const scene = new Scene(), pack = new ShaderMaterial({
    vertexShader: "varying float vDeep; void main() { vec4 p = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); vDeep = p.z * 0.5 + 0.5; gl_Position = p; }",
    fragmentShader: "varying float vDeep; void main() { vec3 p = fract(vec3(1.0, 255.0, 65025.0) * vDeep); p -= vec3(p.yz / 255.0, 0.0); gl_FragColor = vec4(p, 1.0); }",
  });
  scene.background = new Color("#ffffff");
  for (const mesh of group.children) if (mesh.userData.shades) { const copy = mesh.clone(); copy.material = pack; copy.frustumCulled = false; scene.add(copy); }
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  pack.dispose();
  uniforms.shade.value = target.texture;
  uniforms.shadeView.value = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
}

/** A box that gets narrower to the top. */
function slope(top) {
  const shape = new BoxGeometry(1, 1, 1), { position } = shape.attributes;
  for (let i = 0; i < position.count; i++) if (position.getY(i) > 0) position.setXYZ(i, position.getX(i) * top, 0.5, position.getZ(i) * top);
  shape.computeVertexNormals();
  return shape;
}

export class Outside {
  constructor(renderer) {
    this.uniforms = { sun: { value: SUN }, sky: { value: paintSky(renderer) }, time: { value: 0 }, shade: { value: null }, shadeView: { value: new Matrix4() } };
    this.group = new Group();
    this.parts();
    paintShade(renderer, this.group, this.uniforms);
    this.group.traverse((mesh) => {
      mesh.frustumCulled = false;
      mesh.renderOrder = mesh.userData.rain ? -1 : 5; // after the walls, so only what is in a window costs time
      mesh.updateMatrixWorld();
    });
  }

  material(vertexShader, fragmentShader, more = {}) {
    return new ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader: COMMON + fragmentShader, ...more });
  }

  list(shape, material, items, shades = false) {
    const mesh = new InstancedMesh(shape, material, items.length), tint = new Float32Array(items.length * 3), seed = new Float32Array(items.length);
    items.forEach(({ x, y, z, w, h, d, color, s }, i) => {
      mesh.setMatrixAt(i, new Matrix4().makeScale(w, h, d).setPosition(x, y + h / 2, z));
      color.toArray(tint, i * 3);
      seed[i] = s;
    });
    shape.setAttribute("tint", new InstancedBufferAttribute(tint, 3));
    shape.setAttribute("seed", new InstancedBufferAttribute(seed, 1));
    mesh.userData.shades = shades;
    this.group.add(mesh);
    return mesh;
  }

  parts() {
    const PLAIN = "varying vec3 vWorld; varying vec3 vSide; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vWorld = p.xyz; vSide = normal; gl_Position = projectionMatrix * viewMatrix * p; }";
    const dome = new Mesh(new SphereGeometry(1400, 48, 24), this.material(PLAIN, "void main() { gl_FragColor = vec4(skyColor(normalize(vWorld - cameraPosition)), 1.0); }", { side: BackSide, depthWrite: false }));
    this.group.add(dome);
    const ground = new Mesh(new PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), this.material(PLAIN, GROUND));
    ground.position.y = STREET;
    this.group.add(ground);

    const houses = [], round = [], trims = [], slates = [], roofs = [], trees = [], beacons = [];
    const PAINTS = [["#8a4a38", "#7a4436", "#96604a", "#6e3c30", "#a07058", "#84584a"], ["#cbbda2", "#bfb19a", "#d6c8ac", "#b4a68e"], ["#b8a88c", "#a89880", "#8c7c68", "#c4b498"], ["#9c968c", "#aaa69e", "#8a867e", "#b2a898"], ["#5a7484", "#6a7a80", "#4c6470", "#80786a"]].map((list) => list.map((c) => new Color(c)));
    const stone = new Color("#c2b59c"), grey = new Color("#8f8a80"), metal = new Color("#6e6a64"), rust = new Color("#7a4a34"), slate = new Color("#3c4148"), copper = new Color("#5a8474"), dark = new Color("#2a2c2e");
    const box = (list, x, y, z, w, h, d, color, s = 0) => list.push({ x, y, z, w, h, d, color, s });
    /** A ledge around a building, and the low wall on its roof. */
    const crown = (x, y, z, w, d, color, big) => {
      box(trims, x, y - 0.75 * big, z, w + 0.9 * big, 0.4 * big, d + 0.9 * big, color);
      box(trims, x, y - 0.4 * big, z, w + 1.5 * big, 0.45 * big, d + 1.5 * big, color);
      box(trims, x, y - 1.35 * big, z, w + 0.4 * big, 0.22 * big, d + 0.4 * big, color);
    };
    const wallAround = (x, y, z, w, d, color, h = 0.95) => { for (const e of [-1, 1]) { box(trims, x + e * (w / 2 - 0.16), y, z, 0.32, h, d, color); box(trims, x, y, z + e * (d / 2 - 0.16), w, h, 0.32, color); } };
    const things = (x, y, z, w, d, k) => {
      // Stairs to the roof, boxes for air, pipes, and now and then a water tank on legs
      const n = (i) => noise(k, i + 60), px = (i) => x + (n(i) - 0.5) * w * 0.62, pz = (i) => z + (n(i + 20) - 0.5) * d * 0.62;
      box(roofs, px(1), y, pz(1), 3.4, 2.7, 4.2, grey);
      for (let i = 2; i < 6; i++) { const ax = px(i), az = pz(i); box(roofs, ax, y + 0.3, az, 1.9 + n(i + 9), 1.3, 1.5, metal); box(roofs, ax, y + 1.6, az, 1.2, 0.18, 1.2, dark); }
      for (let i = 6; i < 9; i++) box(roofs, px(i), y, pz(i), 0.34, 1.4 + n(i) * 1.4, 0.34, metal);
      box(roofs, px(9), y + 0.2, z, 0.42, 0.42, d * 0.5, metal);
      if (n(10) > 0.62) { const ax = px(11), az = pz(11); for (const ex of [-1.1, 1.1]) for (const ez of [-1.1, 1.1]) box(roofs, ax + ex, y, az + ez, 0.2, 2.8, 0.2, dark); round.push({ x: ax, y: y + 2.8, z: az, w: 3.4, h: 3.2, d: 3.4, color: rust, s: 9 }); }
    };
    for (let bx = -14; bx <= 14; bx++) {
      for (let bz = -14; bz <= 14; bz++) {
        const left = bx * BLOCK + ROAD / 2, top = bz * BLOCK + ROAD / 2, size = BLOCK - ROAD, k = bx * 31 + bz * 17;
        const far = Math.hypot(left + size / 2 - 21, top + size / 2 - 14);
        if (far > 800) continue;
        if (left - 6 < 71 && left + size + 6 > 0 && top - 6 < 28 && top + size + 6 > 0) continue; // this is where we are
        for (let i = 0; i < 4; i++) trees.push({ x: left + 3 + ((i + noise(k, i) * 0.4) / 4) * (size - 4), z: top - 1.5 });
        for (let i = 0; i < 4; i++) trees.push({ x: left - 1.5, z: top + 3 + ((i + noise(k, i + 9) * 0.4) / 4) * (size - 4) });
        const parts = noise(k, 1) > 0.5 ? [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] : noise(k, 2) > 0.5 ? [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.45], [0.5, 0.45, 0.5, 0.55]] : [[0, 0, 1, 0.55], [0, 0.55, 0.45, 0.45], [0.45, 0.55, 0.55, 0.45]];
        parts.forEach(([px, pz, pw, pd], i) => {
          const n = noise(k + i * 5, 3), w = pw * size - 0.6, d = pd * size - 0.6, x = left + (px + pw / 2) * size, z = top + (pz + pd / 2) * size, close = far < 300, id = k + i * 7;
          const high = far > 95 && noise(k + i, 7) > (far < 130 ? 0.93 : 0.72), pick = noise(id, 13);
          let h = 15 + n * 23 + (high ? 34 + noise(k, i + 4) * 80 : 0);
          if (far < 95) h = Math.min(h, 27 + noise(k, i) * 12); // leave room to look over the closest ones
          const style = high ? (pick > 0.62 ? 4 : pick > 0.3 ? 2 : pick > 0.14 ? 3 : 1) : pick > 0.6 ? 0 : pick > 0.28 ? 1 : pick > 0.16 ? 3 : 2;
          if (far < 95 && style === 1) h = Math.min(h, 25);
          const list = PAINTS[style], color = list[Math.floor(noise(k * 3 + i, 5) * list.length)].clone().multiplyScalar(0.86 + noise(id, 6) * 0.26), s = style + 0.05 + noise(k + i, 11) * 0.9, y = STREET;
          if (style === 4 && high && noise(id, 31) > 0.6) { // a round tower of glass on a low base
            const r = Math.min(w, d) * 0.82;
            box(houses, x, y, z, w, 12, d, color, 3.4);
            round.push({ x, y: y + 12, z, w: r, h, d: r, color, s });
            box(trims, x, y + 11.6, z, w + 0.6, 0.7, d + 0.6, grey);
            round.push({ x, y: y + 12 + h, z, w: r * 0.72, h: 4, d: r * 0.72, color: metal, s: 9 });
            h += 12;
          } else if (style === 2 || (high && style === 1)) { // steps to the top, and a needle
            let [cw, cd, cy, left_] = [w, d, y, h];
            const steps = high ? 4 : 2;
            for (let q = 0; q < steps; q++) {
              const part = q === steps - 1 ? left_ : left_ * (q ? 0.42 : 0.52);
              box(houses, x, cy, z, cw, part, cd, color, s);
              cy += part; left_ -= part;
              if (close) { crown(x, cy + 0.4, z, cw, cd, stone, 0.55); if (q < steps - 1) for (const ex of [-1, 1]) for (const ez of [-1, 1]) box(trims, x + ex * (cw / 2 - 0.7), cy, z + ez * (cd / 2 - 0.7), 1.1, 2.4, 1.1, stone); }
              cw *= 0.76; cd *= 0.76;
            }
            if (high) { box(trims, x, cy, z, cw * 0.62, 5, cd * 0.62, stone); slates.push({ x, y: cy + 5, z, w: cw * 0.6, h: 9, d: cd * 0.6, color: copper, s: 0 }); beacons.push({ x, y: cy + 13, z, w: 0.4, h: 12, d: 0.4, color: metal, s: noise(k, i) }); }
          } else {
            box(houses, x, y, z, w, h, d, color, s);
            const roofY = y + h;
            if (style === 1 && !high) { // a steep slate roof with small windows
              crown(x, roofY, z, w, d, stone, 1);
              const tall = 4.6;
              slates.push({ x, y: roofY, z, w: w - 0.5, h: tall, d: d - 0.5, color: noise(id, 8) > 0.8 ? copper : slate, s: 0 });
              if (close) {
                const nx = Math.floor(w / 3.6), nz = Math.floor(d / 3.6);
                for (let q = 0; q < nx; q++) for (const e of [-1, 1]) { const ax = x + ((q + 0.5) / nx - 0.5) * (w - 3), az = z + e * (d / 2 - 1.15); box(trims, ax, roofY + 0.5, az, 1.5, 2.3, 1.9, stone); box(trims, ax, roofY + 0.85, az + e * 0.96, 0.95, 1.5, 0.04, dark); box(trims, ax, roofY + 2.8, az, 1.8, 0.22, 2.2, slate); }
                for (let q = 0; q < nz; q++) for (const e of [-1, 1]) { const az = z + ((q + 0.5) / nz - 0.5) * (d - 3), ax = x + e * (w / 2 - 1.15); box(trims, ax, roofY + 0.5, az, 1.9, 2.3, 1.5, stone); box(trims, ax + e * 0.96, roofY + 0.85, az, 0.04, 1.5, 0.95, dark); box(trims, ax, roofY + 2.8, az, 2.2, 0.22, 1.8, slate); }
                for (let q = 0; q < 4; q++) { const ax = x + (q % 2 ? 1 : -1) * w * 0.28, az = z + (q > 1 ? 1 : -1) * d * 0.2; box(trims, ax, roofY + 2.5, az, 1.1, 4.6, 2.4, PAINTS[0][2]); for (let c = 0; c < 4; c++) box(trims, ax, roofY + 7.1, az - 0.9 + c * 0.6, 0.3, 0.6, 0.3, rust); }
              }
            } else if (close) {
              if (style === 0) crown(x, roofY + 0.3, z, w, d, stone, 0.9);
              wallAround(x, roofY, z, w, d, style === 4 ? metal : color);
              things(x, roofY, z, w, d, id);
              if (style === 0 && noise(id, 41) > 0.45) { // fire stairs of iron on the front
                for (const e of [-1, 1]) for (let f = 1; f < Math.floor(h / 3.3) - 1; f++) { const fy = y + 4.6 + f * 3.3, fz = z + e * (d / 2 + 0.55), fx = x + w * 0.18; if (fy > roofY - 2) break; box(trims, fx, fy, fz, 4.4, 0.07, 1.05, dark); box(trims, fx, fy + 0.95, fz + e * 0.5, 4.4, 0.05, 0.05, dark); for (let b = 0; b < 9; b++) box(trims, fx - 2.15 + b * 0.54, fy, fz + e * 0.5, 0.035, 0.95, 0.035, dark); }
              }
              if (style === 3 && far < 260) for (let f = 1; f < Math.floor(h / 3.3); f++) for (const e of [-1, 1]) box(trims, x, y + 4.4 + f * 3.3, z + e * (d / 2 + 0.3), w - 1, 0.16, 0.7, color);
            }
            if (h > 80) beacons.push({ x, y: roofY, z, w: 0.5, h: 14, d: 0.5, color: metal, s: noise(k, i) });
          }
          // Awnings over the shops
          if (far < 260) for (let q = 0; q < Math.floor(w / 4.6); q++) if (noise(id, q + 50) > 0.5) for (const e of [-1, 1]) slates.push({ x: x + ((q + 0.5) / Math.floor(w / 4.6) - 0.5) * w, y: STREET + 3.1, z: z + e * (d / 2 + 0.55), w: 3.6, h: 0.75, d: 1.5, color: [rust, copper, dark, stone][Math.floor(noise(id, q + 70) * 4)], s: 0 });
        });
      }
    }
    const house = this.material(HOUSE_VERTEX, HOUSE), tube = this.material(HOUSE_VERTEX, HOUSE);
    tube.defines = { ROUND: 1 };
    this.list(new BoxGeometry(1, 1, 1), house, houses, true);
    this.list(new CylinderGeometry(0.5, 0.5, 1, 48), tube, round.filter((one) => one.s < 9), true);
    const SIMPLE = "varying vec3 vTint; void main() { gl_FragColor = vec4(haze(vTint * (0.85 + 0.25 * soften(vWorld.xz * 3.0 + vWorld.y * 2.0)) * lightOn(normalize(vSide)), vWorld), 1.0); }";
    const simple = this.material(HOUSE_VERTEX, SIMPLE);
    this.list(new BoxGeometry(1, 1, 1), simple, roofs, true);
    this.list(new BoxGeometry(1, 1, 1), simple, trims, true);
    this.list(new CylinderGeometry(0.5, 0.5, 1, 24), simple, round.filter((one) => one.s === 9), true);
    this.list(slope(0.72), this.material(HOUSE_VERTEX, SLATE), slates, true);
    this.list(new BoxGeometry(1, 1, 1), this.material(HOUSE_VERTEX, "varying vec3 vTint; varying vec3 vLocal; varying float vSeed; void main() { float on = step(0.94, vLocal.y) * smoothstep(0.55, 0.8, sin(time * 2.2 + vSeed * 40.0)); gl_FragColor = vec4(haze(vTint * 0.3 * lightOn(normalize(vSide)), vWorld) + vec3(9.0, 0.6, 0.3) * on, 1.0); }"), beacons);
    // Trees: a trunk with a few clouds of leaves
    const crowns = [], trunks = [], near = trees.filter(({ x, z }) => Math.hypot(x - 21, z - 14) < 520);
    near.forEach(({ x, z }, i) => {
      const tall = 6 + noise(i, 2) * 3.5, color = new Color().setHSL(0.2 + noise(i, 3) * 0.07, 0.36, 0.13 + noise(i, 4) * 0.06);
      box(trunks, x, STREET, z, 0.32, tall * 0.55, 0.32, new Color("#4a3c30"));
      for (let q = 0; q < 6; q++) { const a = q * 2.4 + i, far_ = q ? 1.0 + noise(i, q) * 0.7 : 0, big = 2.3 + noise(i, q + 9) * 1.3; crowns.push({ x: x + Math.cos(a) * far_, y: STREET + tall * 0.42 + noise(i, q + 5) * tall * 0.3, z: z + Math.sin(a) * far_, w: big, h: big * 0.92, d: big, color, s: noise(i, q) }); }
    });
    this.list(new BoxGeometry(1, 1, 1), simple, trunks);
    this.list(new IcosahedronGeometry(0.5, 1), this.material(HOUSE_VERTEX, `varying vec3 vTint; varying vec3 vLocal; varying float vSeed;
      void main() {
        vec3 n = normalize(vSide), at = floor(vWorld * 6.5); float one = hash(at.xy + at.z * 7.1), two = hash(at.zy * 1.3 + at.x);
        vec3 eye = normalize(vWorld - cameraPosition);
        if (abs(dot(n, eye)) < 0.42 * one) discard; // loose leaves at the edge
        n = normalize(n + (vec3(one, two, fract(one * 7.0)) - 0.5) * 1.1);
        vec3 color = vTint * (0.6 + 0.8 * two) * (0.45 + 0.55 * smoothstep(0.1, 0.9, vLocal.y));
        color = color * lightOn(n);
        gl_FragColor = vec4(haze(color, vWorld), 1.0);
      }`), crowns, true);
    this.traffic();
    this.rain();
    this.balcony(SIMPLE);
  }

  /** Cars drive in the vertex shader, so they cost the processor nothing. */
  traffic() {
    const count = 420, shape = new BoxGeometry(1, 1, 1), lane = new Float32Array(count * 4), tint = new Float32Array(count * 3);
    const paints = ["#e9e9ea", "#1f2227", "#9aa0a8", "#a3262a", "#2a4d8f", "#e0b13a", "#33614a"].map((c) => new Color(c));
    for (let i = 0; i < count; i++) {
      const forward = noise(i, 1) > 0.5 ? 1 : -1;
      lane.set([Math.round((noise(i, 2) - 0.5) * 12) * BLOCK + forward * 2.4, noise(i, 3) * 1000, forward * (7 + noise(i, 4) * 6), noise(i, 5) > 0.5 ? 1 : 0], i * 4);
      paints[Math.floor(noise(i, 6) * paints.length)].toArray(tint, i * 3);
    }
    const mesh = new InstancedMesh(shape, this.material(/* glsl */ `
      attribute vec4 lane; attribute vec3 tint; uniform float time;
      varying vec3 vWorld; varying vec3 vSide; varying vec3 vTint; varying vec3 vLocal;
      void main() {
        vec3 p = position; vLocal = p;
        if (p.y > 0.0) p.z *= 0.62; // the roof is shorter
        p = vec3(p.x * 1.85, (p.y + 0.5) * 1.45 + 0.25, p.z * 4.3) * vec3(1.0, 1.0, sign(lane.z));
        p.z += mod(lane.y + time * lane.z, 1000.0) - 500.0; p.x += lane.x; vSide = normal;
        if (lane.w > 0.5) { p = p.zyx; vSide = vSide.zyx; }
        p.y += ${STREET.toFixed(1)}; vWorld = p; vTint = tint;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`, /* glsl */ `
      varying vec3 vTint; varying vec3 vLocal;
      void main() {
        vec3 color = vLocal.y > 0.05 && vLocal.y < 0.46 ? vec3(0.03, 0.04, 0.05) : vTint;
        vec3 glow = vec3(0.0); float lamp = step(0.28, abs(vLocal.x)) * step(vLocal.y, -0.05) * step(-0.3, vLocal.y);
        if (vLocal.z > 0.49) glow = vec3(7.0, 5.9, 4.2) * lamp; else if (vLocal.z < -0.49) glow = vec3(3.5, 0.15, 0.08) * lamp;
        gl_FragColor = vec4(haze(color * lightOn(normalize(vSide)) + glow, vWorld), 1.0);
      }`, { side: 2 }), count);
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new Matrix4());
    shape.setAttribute("lane", new InstancedBufferAttribute(lane, 4));
    shape.setAttribute("tint", new InstancedBufferAttribute(tint, 3));
    this.group.add(mesh);
  }

  /** Rain falls in the vertex shader, around the office and never in it. */
  rain() {
    const count = 6000, shape = new PlaneGeometry(1, 1), start = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      // Most of it close by, where you see single drops
      const far = 1.2 + noise(i, 3) ** 2.2 * 42, side = i % 4, along = noise(i, 1);
      const [x, z] = side === 0 ? [-far * 0.5 + along * (71 + far), 1 - far] : side === 1 ? [-far * 0.5 + along * (71 + far), 28 + far] : side === 2 ? [-far, -far * 0.5 + along * (28 + far)] : [71 + far, -far * 0.5 + along * (28 + far)];
      start.set([x, noise(i, 5) * 40, z, 8.5 + noise(i, 7) * 3], i * 4);
    }
    const mesh = new InstancedMesh(shape, this.material(/* glsl */ `
      attribute vec4 start; uniform float time; varying vec3 vWorld; varying vec3 vSide; varying float vAt; varying float vSee;
      void main() {
        vec3 p = vec3(start.x, mod(start.y - time * start.w, 40.0) - 18.0, start.z), fall = normalize(vec3(0.07, -1.0, 0.03));
        p.xz -= fall.xz * p.y; // the wind blows a little
        vec3 to = normalize(cameraPosition - p), side = normalize(cross(fall, to)); float far = distance(cameraPosition, p);
        vAt = position.y + 0.5; vSee = smoothstep(46.0, 6.0, far) * 0.42 + 0.07; vSide = vec3(0.0, 1.0, 0.0);
        vWorld = p + side * position.x * max(0.0065, far * 0.0014) - fall * position.y * 0.5;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`, /* glsl */ `
      varying float vAt; varying float vSee;
      void main() { gl_FragColor = vec4(vec3(0.2, 0.24, 0.3), vSee * sin(vAt * 3.1416)); }`, { transparent: true, depthWrite: false, side: 2 }), count);
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new Matrix4());
    shape.setAttribute("start", new InstancedBufferAttribute(start, 4));
    mesh.userData.rain = true;
    this.group.add(mesh);
  }

  /** A terrace behind the glass door, and a ledge under the windows. */
  balcony(shader) {
    const items = [], stone = new Color("#a9a49a"), steel = new Color("#3a404c"), wood = new Color("#8a5f3c"), green = new Color("#3f6b2c");
    const box = (x, y, z, w, h, d, color) => items.push({ x, y, z, w, h, d, color, s: 0 });
    box(21.5, -0.35, 29.1, 15, 0.33, 3.3, stone);
    for (let i = 0; i < 24; i++) box(21.5, -0.02, 27.62 + i * 0.13, 14.8, 0.015, 0.115, wood);
    for (let i = 0; i <= 60; i++) box(14.2 + i * 0.243, 0, 30.6, 0.02, 1.02, 0.02, steel);
    for (const x of [14.15, 28.85]) for (let i = 0; i < 12; i++) box(x, 0, 27.6 + i * 0.26, 0.02, 1.02, 0.02, steel);
    box(21.5, 1.02, 30.6, 14.8, 0.05, 0.08, wood);
    for (const x of [14.15, 28.85]) box(x, 1.02, 29.1, 0.08, 0.05, 3.1, wood);
    for (const x of [16.2, 26.8]) { box(x, 0, 30.1, 2, 0.45, 0.5, wood); for (let i = 0; i < 26; i++) box(x - 0.9 + noise(i, x) * 1.8, 0.4, 30.1 + noise(i, 2) * 0.36 - 0.18, 0.05 + noise(i, 3) * 0.08, 0.2 + noise(i, 4) * 0.45, 0.05 + noise(i, 5) * 0.08, green); }
    this.list(new BoxGeometry(1, 1, 1), this.material(HOUSE_VERTEX, shader), items);
  }

  update(time) {
    this.uniforms.time.value = time;
  }
}
