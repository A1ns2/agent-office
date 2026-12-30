// All light in the office comes from here.
//
// 1. Baked light. tools/bake.c follows millions of light rays through the office once. The result is
//    light.jpg (light on floors, walls, ceilings and tables) and light.bin (light in the air, for
//    everything else, people included).
// 2. Live ray tracing. On shiny floors and tables the graphics card follows a ray for every dot of the
//    picture, through a tree of boxes (BVH), to find out what is reflected there.

import { BVHShaderGLSL, BufferAttribute, BufferGeometry, Color, Data3DTexture, DataTexture, FloatVertexAttributeTexture, LinearFilter, MeshBVH, MeshBVHUniformStruct, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NoColorSpace, RedFormat, SAH, SRGBColorSpace, TextureLoader, Vector3 } from "../vendor/three.js";

import { HEIGHT, WIDTH, floorAt } from "./map.js";

// The grid of light in the air, in metres. tools/bake.mjs uses the same numbers.
export const GRID = { x: 0.125, y: 0.12, z: 1.125, step: 0.25, nx: 284, ny: 13, nz: 108 };
export const BRIGHTEST = 5; // the most light that fits in the files
const STACK = 32;

export const shared = {
  officeMap: { value: null }, officeColor: { value: null }, officeWay: { value: null },
  officeBvh: { value: new MeshBVHUniformStruct() }, officeThings: { value: new FloatVertexAttributeTexture() }, officeHigh: { value: 0 }, officePower: { value: null },
};

const VERTEX_START = /* glsl */ `
varying vec3 vOffice;
#ifdef OFFICE_LIGHTMAP
attribute vec2 lightUv;
varying vec2 vLightUv;
#endif
#ifdef OFFICE_BOX
attribute vec3 corner;
attribute vec4 boxSize; // width, height, depth, and how round the edges are
#endif
`;
const BOX = /* glsl */ `
#ifdef OFFICE_BOX
vec3 transformed = corner * (boxSize.xyz * 0.5 - boxSize.w) + position * boxSize.w;
#else
#include <begin_vertex>
#endif
`;
const VERTEX_END = /* glsl */ `
vec4 officePlace = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
officePlace = instanceMatrix * officePlace;
#endif
vOffice = (modelMatrix * officePlace).xyz;
#ifdef OFFICE_LIGHTMAP
vLightUv = lightUv;
#endif
#if defined(OFFICE_BOX) && defined(OFFICE_SIZE)
{
  // Lay the picture flat on every side, always at the same scale, with the grain along the longest side
  vec3 side = abs(normal);
  vec2 flatUv, room;
  if (side.y >= side.x && side.y >= side.z) { flatUv = vec2(transformed.x, -transformed.z); room = boxSize.xz; }
  else if (side.x > side.z) { flatUv = transformed.zy; room = boxSize.zy; }
  else { flatUv = transformed.xy; room = boxSize.xy; }
  if (room.y > room.x * 1.2) flatUv = flatUv.yx;
  // Every plank and every book is cut from another place
  flatUv = flatUv / OFFICE_SIZE + fract(sin(vec2(dot(instanceMatrix[3].xyz, vec3(12.98, 78.23, 37.72)), dot(instanceMatrix[3].xyz, vec3(39.35, 11.14, 83.16)))) * 437.58) * OFFICE_SHIFT;
  vMapUv = vNormalMapUv = vRoughnessMapUv = flatUv;
}
#endif
`;

const FRAGMENT_START = /* glsl */ `
varying vec3 vOffice;
uniform highp sampler3D officeColor;
uniform highp sampler3D officeWay;
uniform sampler2D officePower;
#ifdef OFFICE_LIGHTMAP
varying vec2 vLightUv;
uniform sampler2D officeMap;
#endif
const vec3 GRID_START = vec3(${GRID.x.toFixed(3)}, ${GRID.y.toFixed(3)}, ${GRID.z.toFixed(3)});
const vec3 GRID_CELLS = vec3(${GRID.nx}.0, ${GRID.ny}.0, ${GRID.nz}.0);

/** Are the lamps of this room on? 1 is on. In a doorway it is something in between. */
float officeOn(vec3 place) { return texture2D(officePower, place.xz / vec2(${WIDTH}.0, ${HEIGHT}.0)).r; }
/** Without lamps only the evening outside and a little light from next door are left. */
vec3 officeDim(vec3 light, vec3 place) { float on = officeOn(place); return light * mix(0.045, 1.0, on) + vec3(0.013, 0.018, 0.028) * (1.0 - on); }

/** Light that arrives at a place in the air, on a side that faces n. */
vec3 officeLight(vec3 place, vec3 n) {
  vec3 at = ((place + n * 0.1 - GRID_START) / ${GRID.step} + 0.5) / GRID_CELLS;
  vec3 color = texture(officeColor, at).rgb;
  vec3 way = texture(officeWay, at).rgb * 4.0 - 2.0;
  return color * color * ${BRIGHTEST}.0 * max(0.08, 1.0 + dot(way, n));
}
#ifdef OFFICE_TRACE
precision highp usampler2D;
#define BVH_STACK_DEPTH ${STACK}
${BVHShaderGLSL.common_functions}
${BVHShaderGLSL.bvh_struct_definitions}
${BVHShaderGLSL.bvh_ray_functions}
uniform BVH officeBvh;
uniform sampler2D officeThings;
uniform float officeHigh; // 1 when you look from above: then no rays

/** Follows a ray to the first thing it hits. Returns its color, and how far away it is. */
vec4 officeRay(vec3 from, vec3 direction) {
  uvec4 face = uvec4(0u);
  vec3 side = vec3(0.0), inside = vec3(0.0);
  float front = 1.0, far = 0.0;
  if (!bvhIntersectFirstHit(officeBvh, from, direction, face, side, inside, front, far)) return vec4(0.0, 0.0, 0.0, -1.0);
  vec4 thing = textureSampleBarycoord(officeThings, inside, face.xyz);
  vec3 there = from + direction * far; float on = officeOn(there + side * 0.2);
  return vec4(thing.rgb * (thing.a * on + officeDim(officeLight(there, side), there + side * 0.2) * 0.31831), far);
}
#endif
`;
const FRAGMENT_LIGHT = /* glsl */ `
#include <lights_fragment_maps>
#if defined(RE_IndirectDiffuse)
{
  vec3 n = inverseTransformDirection(geometryNormal, viewMatrix);
  vec3 light = officeLight(vOffice, n);
  #ifdef OFFICE_LIGHTMAP
    // The baked picture is exact but does not know about the relief. The light in the air knows from where it comes.
    vec3 flatSide = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
    vec3 exact = texture2D(officeMap, vLightUv).rgb;
    light = exact * exact * ${BRIGHTEST}.0 * clamp(light / max(officeLight(vOffice, flatSide), vec3(0.001)), 0.4, 1.8);
  #endif
  light = officeDim(light, vOffice + n * 0.2);
  #ifdef OFFICE_BODY
  {
    // People need shape: less light on the side that looks away from the lamps. Light goes a little way through skin, and comes out red.
    vec3 comes = texture(officeWay, ((vOffice - GRID_START) / ${GRID.step} + 0.5) / GRID_CELLS).rgb * 4.0 - 2.0;
    float facing = 0.5 + 0.5 * dot(comes / max(length(comes), 0.05), n) * smoothstep(0.02, 0.25, length(comes));
    light *= mix(OFFICE_BODY < 1.5 ? vec3(0.42, 0.42, 0.44) : vec3(0.5, 0.33, 0.28), vec3(1.0), smoothstep(0.12, 0.88, facing)) * (OFFICE_BODY < 1.5 ? 0.92 : 0.78);
    light *= 0.55 + 0.45 * smoothstep(0.35, 0.95, vOffice.y);
    // A film crew holds a weak lamp next to the camera, so you always see who it is. A little light from behind draws the edge
    vec3 look = normalize(cameraPosition - vOffice); float weak = 1.0 - smoothstep(0.1, 0.75, dot(light, vec3(0.33)));
    light += vec3(0.24, 0.185, 0.14) * weak * (0.35 + 0.65 * max(0.0, dot(n, look))) * smoothstep(0.2, 1.0, vOffice.y);
    light += vec3(0.26, 0.19, 0.12) * pow(1.0 - max(0.0, dot(n, look)), 3.0) * (0.4 + 0.6 * max(0.0, n.y));
  }
  #endif
  // Close to a lamp the light grows slower, so it never washes out a face
  float top = max(light.r, max(light.g, light.b));
  if (top > 1.8) light *= (1.8 + (top - 1.8) * 0.28) / top;
  #ifdef OFFICE_GROOVES
    light *= texture2D(roughnessMap, vRoughnessMapUv).r;
  #endif
  irradiance = light; // instead of the light of the photo of the room
  #ifdef USE_ENVMAP
    // Places without light do not shine either
    float shine = clamp(dot(light, vec3(0.6)), 0.08, 1.0);
    #ifdef OFFICE_TRACE
      if (material.roughness < 0.6 && officeHigh < 0.5) {
        vec3 eye = normalize(vOffice - cameraPosition);
        vec3 slope = normalize(mix(flatSide, n, 0.3));
        vec3 way = reflect(eye, slope);
        if (dot(way, flatSide) < 0.02) way = normalize(way + flatSide * 0.05);
        vec4 seen = officeRay(vOffice + flatSide * 0.006, way);
        // Rough places show close things sharp and far things vague
        if (seen.a >= 0.0) radiance = mix(seen.rgb, radiance * shine, smoothstep(0.0, 1.0, material.roughness * seen.a * 0.32));
      } else radiance *= shine;
    #else
      radiance *= shine;
    #endif
    #ifdef USE_CLEARCOAT
      clearcoatRadiance *= shine;
    #endif
  #endif
}
#endif
`;

const LAMP = /* glsl */ `
#include <emissivemap_fragment>
#ifdef OFFICE_LAMP
totalEmissiveRadiance *= officeOn(vOffice);
#endif
`;

const mirrors = new Set();
let tracing = false;

/** Lets a material use the light of the office. mirror: with live reflections, when they are on. */
export function shine(material, defines = {}, mirror = false) {
  material.defines = { ...material.defines, ...defines };
  if (mirror) mirrors.add(material);
  if (mirror && tracing) material.defines.OFFICE_TRACE = 1;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = VERTEX_START + shader.vertexShader.replace("#include <begin_vertex>", BOX).replace("#include <project_vertex>", `#include <project_vertex>${VERTEX_END}`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>${FRAGMENT_START}`).replace("#include <lights_fragment_maps>", FRAGMENT_LIGHT).replace("#include <emissivemap_fragment>", LAMP);
  };
  material.customProgramCacheKey = () => "office";
  return material;
}

/** The same boxes, for the shadow of the sun. */
export function boxShadow(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `#define OFFICE_BOX\n${VERTEX_START}${shader.vertexShader.replace("#include <begin_vertex>", BOX)}`;
  };
  return material;
}

/** The color of a lamp of so many kelvin (a candle is 1900, a dim bulb 2700), seen by a camera that is set to 3600. */
export function lampColor(kelvin, camera = 3600) {
  const glow = (k) => new Color().setRGB(1, Math.min(255, 99.47 * Math.log(k / 100) - 161.12) / 255, Math.max(0, 138.52 * Math.log(k / 100 - 10) - 305.04) / 255, SRGBColorSpace);
  const lamp = glow(kelvin), white = glow(camera);
  return new Color(1, lamp.g / white.g, lamp.b / white.b);
}

/** Something that gives light. */
export function glowing(color, defines) {
  const material = new MeshBasicMaterial({ color });
  return defines.OFFICE_BOX ? boxShadow(material) : material;
}

/** A plain material without a painted surface. */
export function plain(options, defines) {
  const more = "clearcoat" in options || "sheen" in options;
  return shine(new (more ? MeshPhysicalMaterial : MeshStandardMaterial)(options), defines);
}

function box3d(data) {
  const result = new Data3DTexture(data, GRID.nx, GRID.ny, GRID.nz);
  result.minFilter = result.magFilter = LinearFilter;
  result.colorSpace = NoColorSpace;
  result.unpackAlignment = 1;
  result.needsUpdate = true;
  return result;
}

/** Gets the baked light. Without it (while baking) everything is lit the same. */
export async function loadLight() {
  const count = GRID.nx * GRID.ny * GRID.nz * 4;
  const answer = await fetch("/static/light/light.bin");
  const data = answer.ok ? new Uint8Array(await answer.arrayBuffer()) : null;
  if (data?.length === count * 2) {
    shared.officeColor.value = box3d(data.slice(0, count));
    shared.officeWay.value = box3d(data.slice(count));
  } else {
    shared.officeColor.value = box3d(new Uint8Array(count).fill(140));
    shared.officeWay.value = box3d(new Uint8Array(count).fill(128));
  }
  const map = await new TextureLoader().loadAsync("/static/light/light.jpg").catch(() => null);
  if (map) {
    map.colorSpace = NoColorSpace;
    map.flipY = false;
    map.minFilter = map.magFilter = LinearFilter;
    map.generateMipmaps = false;
  }
  shared.officeMap.value = map;
  return { data, map };
}


/** Collects simple shapes with their color, for reflections and for baking. */
export class Traced {
  constructor() {
    this.places = [];
    this.colors = []; // red, green, blue, and how much light it gives itself
    this.lights = [];
    this.spare = new Vector3();
  }

  add(geometry, matrix, color, glow = 0) {
    const { position } = geometry.attributes, { index } = geometry, count = index ? index.count : position.count;
    for (let i = 0; i < count; i++) {
      this.spare.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix);
      this.places.push(this.spare.x, this.spare.y, this.spare.z);
      this.colors.push(color.r, color.g, color.b, glow);
    }
  }

  /** Puts everything in a tree, so a ray only has to look at a few triangles. */
  build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.places), 3));
    geometry.setAttribute("thing", new BufferAttribute(new Float32Array(this.colors), 4));
    const tree = new MeshBVH(geometry, { strategy: SAH, maxLeafSize: 4, maxDepth: STACK - 4 });
    shared.officeBvh.value.updateFrom(tree);
    shared.officeThings.value.updateFrom(geometry.attributes.thing);
    return this.places.length / 9;
  }
}

/** Rests the rays while you look from above. A number, so no material has to be made again. */
export function restTracing(on) {
  shared.officeHigh.value = on ? 1 : 0;
}

/** Turns live ray tracing on or off. */
export function setTracing(on) {
  if (on === tracing) return;
  tracing = on;
  for (const material of mirrors) {
    if (on) material.defines.OFFICE_TRACE = 1;
    else delete material.defines.OFFICE_TRACE;
    material.needsUpdate = true;
  }
}

const FINE = 4; // dots per metre

/** Which lamps are on, per room. The graphics card gets it as a small picture of the floor plan. */
export class Lamps {
  constructor() {
    this.rooms = {}; // 1 on, 0 off, and in between while it changes
    this.wanted = {};
    const wide = WIDTH * FINE, high = HEIGHT * FINE;
    // Every dot belongs to a room. Walls belong to the closest one, and in a doorway one room slowly becomes the other
    this.dots = Array.from({ length: wide * high }, (_, i) => this.owner(((i % wide) + 0.5) / FINE, (Math.floor(i / wide) + 0.5) / FINE));
    this.data = new Uint8Array(wide * high).fill(255);
    this.texture = new DataTexture(this.data, wide, high, RedFormat);
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.texture.unpackAlignment = 1;
    this.texture.needsUpdate = true;
    shared.officePower.value = this.texture;
  }

  owner(x, z) {
    const room = (px, pz) => { const kind = floorAt(Math.floor(px), Math.floor(pz)); return kind === "door" ? null : kind; };
    if (floorAt(Math.floor(x), Math.floor(z)) === "door") {
      let up = 0, down = 0;
      while (!room(x, z - up)) up += 0.25;
      while (!room(x, z + down)) down += 0.25;
      return [room(x, z - up), room(x, z + down), up / (up + down)];
    }
    for (let far = 0; far <= 0.75; far += 0.25) for (const [dx, dz] of [[0, 0], [far, 0], [-far, 0], [0, far], [0, -far], [far, far], [far, -far], [-far, far], [-far, -far]]) if (room(x + dx, z + dz)) return [room(x + dx, z + dz), null, 0];
    return null;
  }

  isOn(room) {
    return (this.wanted[room] ?? 1) > 0;
  }

  toggle(room) {
    this.wanted[room] = this.isOn(room) ? 0 : 1;
  }

  /** Old bulbs need a moment. Call this often. */
  update(seconds) {
    let changed = false;
    for (const [room, wanted] of Object.entries(this.wanted)) {
      const now = this.rooms[room] ?? 1;
      if (now === wanted) continue;
      this.rooms[room] = wanted > now ? Math.min(wanted, now + seconds * 4) : Math.max(wanted, now - seconds * 6);
      changed = true;
    }
    if (!changed) return;
    const value = (room) => (this.rooms[room] ?? 1) ** 2;
    this.dots.forEach((dot, i) => { if (dot) this.data[i] = 255 * (dot[1] ? value(dot[0]) * (1 - dot[2]) + value(dot[1]) * dot[2] : value(dot[0])); });
    this.texture.needsUpdate = true;
  }
}
