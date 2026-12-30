// Builds the office: floors, walls, windows, furniture and all small things.

import {
  BoxGeometry, CapsuleGeometry, CircleGeometry, Color, DirectionalLight, DoubleSide, Euler, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry,
  Vector2, Vector3,
} from "../vendor/three.js";
import { Builder } from "./builder.js";
import { Keys, Lift, THINGS, bossScreen, build as buildThings } from "./things.js";
import { glowing, lampColor, plain, shine } from "./light.js";
import { FURNITURE, HEIGHT, NOTES, SEATS, WIDTH, WINDOWS, floorAt, windowAt } from "./map.js";
import { SUN } from "./outside.js";
import { rings, smooth } from "./shapes.js";
import { CASES, DOORS, STAFF } from "./staff.js";
import { board, surface as paintedSurface } from "./textures.js";
import { NOBLE, arch, chandelier, curtain, pendant, persian } from "./noble.js";
import { ceilings, cornice, doorway, inlay, wallsOf } from "./walls.js";
import { SMALL, VINTAGE, rod, shape, soft, turned } from "./vintage.js";

export const ROOM_HEIGHT = 3.1;
const DOOR_HEIGHT = 2.35;
const SILL = 0.5, LINTEL = 2.75; // bottom and top of the windows

// The lamps in the ceiling. A big one is a chandelier.
const LAMPS = [
  ["mail", 7.5, 7.1, 1], ["mail", 3, 6.4], ["mail", 12, 6.4], ["server", 21.5, 7.1, 1], ["server", 17, 6.4], ["server", 26, 6.4], ["studio", 35.5, 7.1, 1], ["studio", 31, 6.4], ["studio", 40, 6.4],
  ["meeting", 63.5, 6, 1], ["meeting", 59, 7.8], ["meeting", 68.2, 7.8],
  ["counting", 49.5, 6.2, 1], ["counting", 45, 7.4], ["counting", 54, 7.4], ["drawing", 49.5, 22.4, 1], ["drawing", 45, 24.6], ["drawing", 54, 24.6],
  ["library", 7.5, 24, 1], ["library", 3.6, 21.4], ["library", 11.6, 21.4], ["archive", 35.5, 24, 1], ["archive", 31, 21.4], ["archive", 40, 21.4],
  ["boss", 62, 23.5, 1], ["boss", 59, 21.6], ["boss", 67.4, 25.4],
  ["hall", 21.5, 14.5, 1], ["hall", 21.5, 23.6, 1], ["hall", 4, 14.5], ["hall", 11, 14.5], ["hall", 32, 14.5], ["hall", 39, 14.5], ["hall", 46, 14.5], ["hall", 53, 14.5], ["hall", 60, 14.5], ["hall", 66.5, 14.5], ["hall", 16.8, 19.4], ["hall", 26.2, 19.4],
];
const DUSK = 0.55; // how strong the last light from outside is
const WARM = lampColor(2600), BRIGHT = 150, SOFT = 240; // the light of the chandeliers and of the silk lamps, for the baker: low, like in a club at night
// The paint of every room
// Forest green, burgundy, walnut and old gold
const PAINT = { hall: "#264a3d", mail: "#5e2428", server: "#2b4046", studio: "#434e34", library: "#224a3b", archive: "#542833", counting: "#614829", drawing: "#2d4c43", meeting: "#294a39", boss: "#4e2028", lift: "#4f3423" };

const noise = (x, y = 0) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

// --- Drops on the windows ---

const weather = { time: { value: 0 } };
const WET_VERTEX = "varying vec2 vPane; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vPane = vec2(p.x + p.z, p.y); gl_Position = projectionMatrix * viewMatrix * p; }";
/** Every drop is a small lens: it shows the outside upside down, so the lights of the street are at its top and the sky is at its bottom. */
const WET = /* glsl */ `
varying vec2 vPane; uniform float time;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
/** Adds the drops of one size. xy: which way the lens bends, z: how much drop there is. */
vec3 still(vec2 at, float size, float many) {
  vec2 cell = floor(at / size), f = fract(at / size) - 0.5; float one = hash(cell), born = fract(time * 0.02 * (0.5 + one) + hash(cell + 7.0));
  vec2 d = f - (vec2(hash(cell + 1.7), hash(cell + 4.1)) - 0.5) * 0.55; d.y *= 0.86;
  float r = (0.12 + 0.24 * hash(cell + 9.3)) * step(one, many) * smoothstep(0.0, 0.05, born) * smoothstep(1.0, 0.94, born), far = length(d);
  return vec3(d / max(r, 0.01), smoothstep(r, r * 0.72, far) * step(0.02, r));
}
/** Drops that got too heavy, and the streak of water behind them. size: 1 for the big ones. They stop, wait and shoot on. */
vec3 running(vec2 at, float size, float many) {
  float wide = 0.12 * size, lane = floor(at.x / wide), one = hash(vec2(lane, 3.0 + size)), t = time * (0.07 + one * 0.09) + one * 20.0, high = 2.1;
  float fall = t + 0.075 * sin(t * 7.0 + one * 30.0), y = mod(at.y + fall, high), id = floor((at.y + fall) / high);
  float bend = 0.010 * sin(at.y * 11.0 + one * 40.0) + 0.005 * sin(at.y * 37.0 + one * 9.0), x = (fract(at.x / wide) - 0.5) * wide - (hash(vec2(lane, id)) - 0.5) * wide * 0.5 - bend * size;
  float on = step(1.0 - many, hash(vec2(lane, id + 5.0)));
  vec2 d = vec2(x, (y - 0.4) * (y > 0.4 ? 0.62 : 1.0)) / (vec2(0.0112, 0.0145) * size); float drop = smoothstep(1.0, 0.72, length(d)) * on;
  float long_ = smoothstep(0.4, 0.42, y) * smoothstep(1.55, 0.5, y), thin = 0.0078 * size * (0.45 + 0.55 * long_);
  float trail = smoothstep(thin, thin * 0.45, abs(x)) * long_ * on;
  // The streak breaks up into beads after a while
  trail *= mix(1.0, smoothstep(0.35, 0.6, hash(vec2(lane, floor(at.y * 75.0)))), smoothstep(0.6, 1.1, y));
  return vec3(drop > trail ? d : vec2(x / thin, -0.5), max(drop, trail * 0.8));
}
void main() {
  float near = 1.0 - smoothstep(0.004, 0.017, fwidth(vPane.y)); // from far away you only see that the glass is wet
  vec3 a = still(vPane, 0.034, 0.2), b = still(vPane + 0.37, 0.015, 0.24), c = running(vPane, 1.0, 0.6), e = running(vPane + 3.3, 0.55, 0.5), drop = c.z > 0.05 ? c : e.z > 0.05 ? e : a.z > 0.05 ? a : b;
  float far = length(drop.xy), edge = 1.0 - smoothstep(0.35, 1.0, far), up = drop.y * 0.5 + 0.5;
  // The evening upside down: the blue of the sky below, the lamps of the city above
  float lamp = hash(floor(vPane * 14.0)), big = drop.z == b.z ? 0.25 : 1.0;
  vec3 color = mix(vec3(0.06, 0.078, 0.108), vec3(0.012, 0.013, 0.017), smoothstep(0.1, 0.7, up)) * (0.35 + 0.65 * edge);
  color += mix(vec3(1.25, 0.62, 0.2), vec3(0.9, 0.7, 0.45), lamp) * smoothstep(0.34, 0.1, length(drop.xy - vec2(lamp - 0.5, 0.42))) * step(0.5, lamp) * 0.6 * big;
  color += vec3(0.42, 0.3, 0.17) * big * smoothstep(0.24, 0.0, length(drop.xy - vec2(-0.36, 0.5))); // our own lamps
  if (drop.y == -0.5) color = mix(vec3(0.045, 0.055, 0.075), vec3(0.24, 0.26, 0.29), smoothstep(0.15, -0.75, drop.x)); // a streak has one bright side
  // Water runs down as a thin moving film, and the glass is a little misty at the bottom
  float film = hash(floor(vec2(vPane.x * 60.0, 1.0))) * (0.5 + 0.5 * sin(vPane.y * 6.0 + time * 1.6 + hash(floor(vec2(vPane.x * 60.0, 2.0))) * 40.0));
  float veil = 0.05 + 0.05 * film + 0.1 * smoothstep(1.3, 0.7, vPane.y);
  gl_FragColor = vec4(mix(vec3(0.05, 0.058, 0.074), color, drop.z * near), mix(veil, 0.82, drop.z * near));
}`;

// --- Materials ---------------------------------------------------------------

/** How to make a painted material. mirror: the graphics card traces its reflections. */
const surface = (name, { mirror = false, ...options }) => (defines) => paintedSurface(name, { ...options, defines, mirror: mirror && Boolean(defines.OFFICE_LIGHTMAP) });

function materials(b) {
  b.material("floor-hall", surface("checker", { relief: 0.2, mirror: true }), { size: 1.4, cast: false });
  b.material("floor-door", surface("walnut", { color: "#7c7268", relief: 0.5, mirror: true }), { size: 1.2, cast: false });
  for (const [room, color] of Object.entries({ mail: "#706a5a", server: "#5e584e", studio: "#7c735e", library: "#726a58", archive: "#6a6354", counting: "#6e6250", drawing: "#665f55", meeting: "#6c6150", boss: "#5e4c40", lift: "#5a4030" })) b.material(`floor-${room}`, surface("parquet", { color, relief: 0.55, mirror: true }), { size: 1.9, cast: false });
  for (const [room, color] of Object.entries(PAINT)) {
    b.material(`wall-${room}`, surface(room === "hall" ? "plaster" : "damask", { color, relief: room === "hall" ? 0.35 : 0.5, ...(room === "hall" ? {} : { velvet: 0.25 }) }), { size: room === "hall" ? 1.6 : 0.72 });
    b.material(`panel-${room}`, surface("plaster", { color: new Color(color).multiplyScalar(0.9).getStyle(), relief: 0.2, varnish: 0.2 }), { size: 1.6 });
    b.material(`case-${room}`, surface("plastic", { color, relief: 0.2, varnish: 0.25 }), { size: 0.5 });
    b.material(`dark-${room}`, surface("plastic", { color: new Color(color).multiplyScalar(0.4).getStyle(), relief: 0.2 }), { size: 0.5 });
  }
  const RUGS = { hall: ["#6c2220", "#18281f", "#c6b28a", "#a27a40", "#476a52"], mail: ["#1c3a3c", "#5e1a1c", "#c6b28a", "#a27a40", "#8a4a34"], server: ["#1a3026", "#6a1f22", "#c6b28a", "#a27a40", "#5a7a62"], studio: ["#6a2a1c", "#26361e", "#d8c6a0", "#c08a3c", "#6f7f4a"], library: ["#722421", "#1a2c24", "#c8b48c", "#a67e44", "#476a52"], archive: ["#4c1c28", "#1e2a24", "#c6b28a", "#a27a40", "#8a5a6a"], counting: ["#5a1f1a", "#2a2018", "#d0b888", "#b0863e", "#6a5a38"], drawing: ["#17342a", "#5a2a20", "#cdb88e", "#a97f40", "#7a4a3a"], meeting: ["#6e1f1c", "#16302a", "#d2bc90", "#b0863e", "#3f6a56"], boss: ["#17332a", "#4e161c", "#cdb88e", "#b0863e", "#7a3a34"] };
  for (const [room, colors] of Object.entries(RUGS)) {
    const map = board(1408, 1006, (p, w, h) => persian(p, w, h, colors)).texture;
    b.material(`persian-${room}`, (defines) => plain({ map, color: "#cfc4b8", roughness: 0.96, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new Color("#e8d0b0") }, defines), { cast: false, color: colors[0] });
  }
  b.material("ebony", surface("plastic", { color: "#120e0c", relief: 0.04, varnish: 1 }), { size: 0.6 });
  b.material("silver", surface("metal", { color: "#d4d2cc", metal: 0.7, relief: 0.15 }), { size: 0.4 });
  b.material("china", surface("marble", { color: "#6f93b8", relief: 0.02, varnish: 1 }), { size: 0.12 });
  b.material("velvet", surface("velvet", { color: "#5c1a22", relief: 0.7, velvet: 0.7 }), { size: 0.6 });
  b.material("rose", surface("plastic", { color: "#a8242c", relief: 0.1 }), { size: 0.3 });
  b.material("plaster-rose", surface("plaster", { color: "#c8b898", relief: 0.2 }), { size: 0.8 });
  b.material("mirror", (defines) => shine(new MeshStandardMaterial({ color: "#e8e6e0", metalness: 1, roughness: 0.02 }), defines, true), { cast: false, trace: false, color: "#8a8a88" });
  b.material("marble", surface("marble", { color: "#e6dac4", relief: 0.15, varnish: 0.9 }), { size: 0.7 });
  b.material("marble-dark", surface("marble", { color: "#33544a", relief: 0.15, varnish: 1 }), { size: 0.7 });
  b.material("marble-top", surface("marble", { color: "#3c5a50", relief: 0.1, mirror: true }), { size: 0.9 });
  b.material("inlay", surface("leather", { color: "#234a3a", relief: 0.25 }), { size: 0.4 });
  b.material("curtain", surface("velvet", { color: "#7a2028", relief: 0.7, velvet: 0.75, side: DoubleSide }), { size: 0.7 });
  b.material("gold-cloth", surface("fabric", { color: "#d8a850", relief: 0.6, velvet: 0.4 }), { size: 0.2 });
  b.material("gilt", surface("brass", { color: "#cf9c48", metal: 0.75, relief: 0.6 }), { size: 0.3 });
  b.material("bronze", surface("brass", { color: "#94683a", metal: 0.8, relief: 0.7 }), { size: 0.35 });
  b.material("bakelite", surface("plastic", { color: "#3a2a20", relief: 0.06, varnish: 0.6 }), { size: 0.5 });
  b.material("ivory", surface("plastic", { color: "#efe2c2", relief: 0.08 }), { size: 0.5 });
  b.material("globe-old", surface("cork", { color: "#e8cf98", relief: 0.1, varnish: 0.5 }), { size: 0.5 });
  b.material("bronze-frame", surface("metal", { color: "#2c2a26", metal: 0.5, relief: 0.2 }), { size: 0.7 });
  b.material("crystal", (defines) => plain({ color: "#fff3e0", metalness: 0.9, roughness: 0.04, emissive: "#ffc98a", emissiveIntensity: 0.22 }, { ...defines, OFFICE_LAMP: 1 }), { cast: false, trace: false, color: "#fff3e0" });
  b.material("silk", (defines) => plain({ color: "#e8b878", emissive: "#ff9e4a", emissiveIntensity: 0.85, roughness: 0.9, side: DoubleSide }, { ...defines, OFFICE_LAMP: 1 }), { cast: false, glow: 0.9, color: "#ffb068" });
  b.material("pane", (defines) => plain({ color: "#0c0a08", transparent: true, opacity: 0.06, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false }, defines), { cast: false, trace: false, color: "#ffffff" });
  b.material("cut-glass", (defines) => plain({ color: "#fff6e8", transparent: true, opacity: 0.13, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false }, defines), { cast: false, trace: false, color: "#ffffff" });
  for (const [name, color] of [["whisky", "#8a3c08"], ["port", "#6a1420"]]) b.material(name, (defines) => plain({ color, emissive: color, emissiveIntensity: 0.12, roughness: 0.08, clearcoat: 1 }, defines), { cast: false, color });
  b.material("ceiling", surface("plaster", { color: "#5c5044", relief: 0.35 }), { size: 2 });
  b.material("oak", surface("walnut", { color: "#a88e7e", relief: 0.4, varnish: 0.9 }), { size: 1 });
  b.material("walnut", surface("walnut", { color: "#8a7468", relief: 0.4, varnish: 0.9 }), { size: 1 });
  b.material("walnut-line", surface("walnut", { color: "#3c342c", relief: 0.3 }), { size: 1 });
  b.material("oak-top", surface("walnut", { color: "#a88e7e", relief: 0.18, mirror: true }), { size: 1 });
  b.material("walnut-top", surface("walnut", { color: "#8a7468", relief: 0.18, mirror: true }), { size: 1 });
  b.material("white", surface("plastic", { color: "#c8b890", relief: 0.15 }), { size: 0.5 });
  b.material("paint", surface("plastic", { color: "#a89878", relief: 0.15 }), { size: 0.5 });
  b.material("black", surface("plastic", { color: "#2a2d35", relief: 0.05 }), { size: 0.5 });
  b.material("steel", surface("metal", { color: "#b08a54", metal: 0.85, relief: 0.4 }), { size: 0.7 });
  b.material("dark-steel", surface("metal", { color: "#4a3a2c", metal: 0.7, relief: 0.4 }), { size: 0.7 });
  b.material("brass", surface("brass", { color: "#e2ac58", metal: 0.85, relief: 0.5 }), { size: 0.35 });
  b.material("cardboard", surface("cardboard", { color: "#a88468", relief: 0.5 }), { size: 0.7 });
  b.material("tape", surface("plastic", { color: "#d9b878", relief: 0.1 }), { size: 0.5 });
  b.material("paper", surface("plastic", { color: "#fffdf4", relief: 0.1 }), { size: 0.5 });
  for (const [name, color] of Object.entries({ cream: "#d8c6a0", mint: "#3a5c4c", aqua: "#1c4a4a", mustard: "#b0843a", sky: "#8a9aa0", cookie: "#c98a4a", coffee: "#4a2a18" })) b.material(name, surface("plastic", { color, relief: 0.06, varnish: 0.35 }), { size: 0.5 });
  for (const [name, color] of Object.entries({ "mustard-cloth": "#b88a3c", "aqua-cloth": "#24504e", "orange-cloth": "#7a2c22", "rug-blue": "#22355c", "rug-green": "#4a3a24" })) b.material(name, surface("fabric", { color, relief: 1, velvet: 0.6 }), { size: 0.35 });
  b.material("green-leather", surface("leather", { color: "#23493a", relief: 0.7, varnish: 0.35 }), { size: 0.36 });
  b.material("chrome", (defines) => plain({ color: "#d8b880", metalness: 1, roughness: 0.12 }, defines), { color: "#8a7450" });
  b.material("ink", surface("plastic", { color: "#14161c", relief: 0.03 }), { size: 0.5 });
  b.material("yellow", surface("plastic", { color: "#d8b45a", relief: 0.1 }), { size: 0.5 });
  b.material("pink", surface("plastic", { color: "#b88074", relief: 0.1 }), { size: 0.5 });
  b.material("green", surface("plastic", { color: "#4a6a42", relief: 0.1 }), { size: 0.5 });
  b.material("orange", surface("plastic", { color: "#7a2e20", relief: 0.06, varnish: 0.35 }), { size: 0.5 });
  b.material("sack", surface("fabric", { color: "#d8c39a", relief: 1.2, velvet: 0.3 }), { size: 0.3 });
  b.material("coat", surface("fabric", { color: "#39507a", relief: 1, velvet: 0.4 }), { size: 0.3 });
  b.material("coat-red", surface("fabric", { color: "#9a3b3b", relief: 1, velvet: 0.4 }), { size: 0.3 });
  b.material("red", surface("plastic", { color: "#8e2222", relief: 0.06, varnish: 0.4 }), { size: 0.5 });
  b.material("blue", surface("plastic", { color: "#27457a", relief: 0.1 }), { size: 0.5 });
  b.material("soil", surface("carpet", { color: "#5a4030", relief: 1.5 }), { size: 0.4 });
  b.material("leaf", surface("leaf", { relief: 0.6, side: DoubleSide }), { size: 0 });
  b.material("leather", surface("leather", { color: "#6e3b28", relief: 0.75, varnish: 0.35 }), { size: 0.36 });
  b.material("rug", surface("fabric", { color: "#6e2420", relief: 1.2, velvet: 0.6 }), { size: 0.45, cast: false });
  b.material("rug-light", surface("fabric", { color: "#c8b48a", relief: 1.2, velvet: 0.6 }), { size: 0.45, cast: false });
  b.material("mat", surface("fabric", { color: "#5e2420", relief: 1.2, velvet: 0.6 }), { size: 0.45, cast: false });
  b.material("cork", surface("cork", { relief: 1 }), { size: 0.6 });
  for (const [index, color] of BOOKS.entries()) b.material(`book-${index}`, surface("leather", { color, relief: 0.35 }), { size: 0.09 });
  // Lamps go dark with the switch of their room, a fire or a small light on a machine does not
  const lamp = (name, color, strength, seen = strength) => b.material(name, (defines) => plain({ color: "#000000", emissive: new Color(color), emissiveIntensity: strength, roughness: 1 }, { ...defines, OFFICE_LAMP: 1 }), { cast: false, receive: false, glow: seen, color });
  const glow = (name, color, strength, seen = strength) => b.material(name, (defines) => glowing(new Color(color).multiplyScalar(strength), defines), { cast: false, receive: false, glow: seen, color });
  lamp("lamp-warm", lampColor(2500), 6);
  lamp("flame", lampColor(2200), 8, 3);
  glow("ember", "#ff6a1c", 4);
  glow("radio-glow", "#ffd27a", 1.7);
  glow("led-green", "#3dff94", 3);
  glow("led-amber", "#ffb52e", 3);
  glow("led-blue", "#4aa8ff", 3);
  glow("led-red", "#ff4a3a", 2.5);
  glow("exit", "#27c46a", 1.6);
  b.material("wet-glass", () => new ShaderMaterial({ uniforms: weather, transparent: true, depthWrite: false, vertexShader: WET_VERTEX, fragmentShader: WET }), { cast: false, receive: false, trace: false, color: "#ffffff" });
  b.material("glass", (defines) => plain({ color: "#05080a", transparent: true, opacity: 0.27, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false }, defines), { cast: false, receive: false, trace: false });
  for (const [name, color, light] of [["shade-green", "#1f9a5c", 0.5], ["shade-amber", "#f0962c", 0.75]]) b.material(name, (defines) => plain({ color, emissive: color, emissiveIntensity: light, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }, { ...defines, OFFICE_LAMP: 1 }), { color });
}

const BOOKS = ["#7a2a20", "#8a5430", "#5e2218", "#2c4a38", "#94683e", "#6e3a22", "#26365a", "#a07848"];

// --- Floors, walls and ceilings ----------------------------------------------

const onWall = { // turn, and where the wall is
  north: 0, south: Math.PI, west: Math.PI / 2, east: -Math.PI / 2,
};

const SIDES = { north: [0, -1, 0], south: [0, 1, Math.PI], west: [-1, 0, Math.PI / 2], east: [1, 0, -Math.PI / 2] };

function shell(b) {
  const east = new Vector3(1, 0, 0);
  const ground = b.region(new Vector3(0, 0, HEIGHT), east, new Vector3(0, 0, -1), WIDTH, HEIGHT, 0.05);
  const above = b.region(new Vector3(0, ROOM_HEIGHT, 0), east, new Vector3(0, 0, 1), WIDTH, HEIGHT, 0.1);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const room = floorAt(x, y);
      if (!room) continue;
      b.at(0, 0, 0);
      b.room = room === "door" ? "hall" : room;
      b.face(`floor-${room}`, 1, 1, x + 0.5, 0, y + 0.5, -Math.PI / 2, 0, { region: ground });
      const top = room === "door" ? DOOR_HEIGHT : ROOM_HEIGHT, inner = b.room, paint = `case-${inner}`;
      b.face(room === "door" ? "wall-hall" : "ceiling", 1, 1, x + 0.5, top, y + 0.5, Math.PI / 2, 0, room === "door" ? { dot: 0.09 } : { region: above });
      for (const [side, [dx, dy, turn]] of Object.entries(SIDES)) {
        const other = floorAt(x + dx, y + dy);
        const px = x + 0.5 + dx * 0.5, pz = y + 0.5 + dy * 0.5;
        const wall = (name, low, high) => b.face(name, 1, high - low, px, (low + high) / 2, pz, 0, turn);
        // Trims, set a little into the room
        const trim = (name, h, d, low, round = 0) => b.box(name, dx ? d : 1, h, dy ? d : 1, px - dx * (d / 2), low, pz - dy * (d / 2), round);
        const edge = () => cornice(b, trim, paint, px, pz, turn, inner);
        if (other) {
          if (other === "door" && room !== "door") { wall(`wall-${room}`, DOOR_HEIGHT, ROOM_HEIGHT); edge(); }
          continue;
        }
        const hole = windowAt(x, y, side);
        if (hole) {
          if (!hole.door) wall(`panel-${inner}`, 0, SILL);
          wall(`wall-${inner}`, LINTEL, ROOM_HEIGHT);
        } else {
          wall(`panel-${inner}`, 0, 1);
          wall(`wall-${inner}`, 1, top);
          trim(paint, 0.045, 0.034, 0.96, 0.012);
          trim(paint, 0.03, 0.058, 1.005, 0.01);
          trim(paint, 0.02, 0.042, 1.035);
          trim("gilt", 0.005, 0.03, 1.056);
        }
        if (!hole?.door) { trim(paint, 0.19, 0.024, 0); trim(paint, 0.03, 0.04, 0.0); trim(paint, 0.03, 0.036, 0.185, 0.01); trim("gilt", 0.005, 0.028, 0.215); }
        if (room !== "door") edge();
      }
    }
  }
  const ROOMS = [["library", 1, 14, 19, 27], ["archive", 29, 42, 19, 27], ["studio", 29, 42, 2, 10], ["mail", 1, 14, 2, 10], ["server", 15, 28, 2, 10], ["hall", 15, 28, 17, 27], ["hall", 1, 70, 12, 17], ["meeting", 57, 70, 2, 10], ["counting", 43, 56, 2, 10], ["drawing", 43, 56, 19, 27], ["boss", 57, 70, 19, 27]];
  ceilings(b, ROOMS, LAMPS);
  for (const [room, ...size] of ROOMS) if (room !== "hall") inlay(b, room, ...size);
  wallsOf(b, WARM);
  // Door frames, and doors with a window that stand open
  for (const [x, from, to, into] of [[6, 10, 12, -1], [20, 10, 12, -1], [34, 10, 12, -1], [48, 10, 12, -1], [62, 10, 12, -1], [48, 17, 19, 1], [6, 17, 19, 1], [34, 17, 19, 1], [62, 17, 19, 1]]) {
    for (const [z, out] of [[from, -1], [to, 1]]) {
      b.at(x + 1, 0, z);
      b.at(x + 1, 0, z, out > 0 ? 0 : Math.PI);
      b.room = floorAt(x, out > 0 ? z : z - 1);
      doorway(b);
      b.box("brass", 2, 0.008, 0.05, 0, 0, 0, 0);
    }
    for (const side of [-1, 1]) {
      b.at(x + 1 + side * 1.005, 0, (into < 0 ? from : to) + into * 0.53);
      const leaf = "walnut", w = 0.94;
      for (const z of [-1, 1]) b.box(leaf, 0.045, 2.24, 0.13, 0, 0.015, z * (w / 2 - 0.065));
      b.box(leaf, 0.045, 0.75, w - 0.24, 0, 0.015, 0);
      b.box(leaf, 0.06, 0.45, w - 0.4, 0, 0.16, 0, 0.008);
      b.box(leaf, 0.045, 0.14, w - 0.24, 0, 2.115, 0);
      b.box(leaf, 0.04, 0.03, w - 0.24, 0, 1.45, 0);
      b.box("glass", 0.012, 1.36, w - 0.25, 0, 0.76, 0, 0);
      b.box("steel", 0.052, 0.18, w - 0.05, 0, 0.02, 0, 0.004);
      for (const out of [-1, 1]) {
        b.tube("chrome", 0.012, 0.012, 0.13, out * 0.07, 0.985, into * 0.41 - 0.035, 12, Math.PI / 2);
        b.tube("chrome", 0.025, 0.025, 0.012, out * 0.03, 1.044, into * 0.42, 16, 0, Math.PI / 2);
      }
    }
  }
  // Windows with an arch and curtains, and the glass entrance. In here +z is the room, -z is the city.
  for (const { x, y, w, side, door } of WINDOWS) {
    const flat = side === "north" || side === "south", middle = [x + (flat ? w / 2 : side === "east" ? 1 : 0), y + (flat ? (side === "south" ? 1 : 0) : w / 2)];
    b.at(middle[0], 0, middle[1], onWall[side]);
    b.room = floorAt(x, y);
    const low = door ? 0 : SILL, high = LINTEL, tall = high - low, half = (low + high) / 2, frame = "bronze-frame", paint = `case-${b.room}`, wall = `wall-${b.room}`;
    b.face(wall, 0.4, tall, -w / 2, half, -0.2, 0, Math.PI / 2);
    b.face(wall, 0.4, tall, w / 2, half, -0.2, 0, -Math.PI / 2);
    b.face(wall, w, 0.4, 0, high, -0.2, Math.PI / 2);
    if (!door) b.box("walnut", w + 0.16, 0.05, 0.62, 0, low - 0.03, -0.12);
    else b.box("floor-door", w, 0.02, 0.4, 0, -0.01, -0.2, 0);
    const parts = door ? 2 : Math.max(2, Math.round(w / 1.7)), wide = w / parts, r = wide / 2 - 0.05, rise = Math.min(0.62, r), spring = high - 0.05 - rise;
    for (let i = 0; i <= parts; i++) {
      const at = Math.max(-w / 2 + 0.05, Math.min(w / 2 - 0.05, -w / 2 + i * wide));
      b.box(paint, 0.1, tall, 0.12, at, low, -0.3, 0.008).box(paint, 0.13, 0.05, 0.15, at, spring - 0.05, -0.3, 0.008);
    }
    for (let i = 0; i < parts; i++) {
      const at = -w / 2 + (i + 0.5) * wide;
      arch(b, paint, at, spring, -0.27, r, rise, high - spring - rise, 0.09);
      b.add(frame, rod(Array.from({ length: 15 }, (_, k) => { const a = Math.PI * (1 - k / 14); return [Math.cos(a) * (r - 0.02), Math.sin(a) * (rise - 0.02), 0]; }), 0.022, 0.022, [0, 0, 1], 1), at, spring, -0.34);
      for (const dx of [-r + 0.02, r - 0.02]) b.box(frame, 0.045, spring - low, 0.05, at + dx, low, -0.34, 0.006);
      for (const dx of door ? [0] : [-r / 3, r / 3]) b.box(frame, 0.02, spring - low + rise * Math.sqrt(1 - (dx / r) ** 2) - 0.02, 0.03, at + dx, low, -0.34, 0.004);
      const levels = Math.round((spring - low) / 0.42);
      for (let k = 0; k <= levels; k++) b.box(frame, r * 2, k ? 0.02 : 0.06, 0.03, at, low + (k / levels) * (spring - low) - (k ? 0.01 : 0), -0.34, 0.004);
    }
    // What is left of the day, and the glow of the city. Turned a quarter, so it shines into the room
    b.light(0, half, -0.375, w, tall, "#7f9cc4", 0.55, false, -Math.PI / 2);
    b.add("glass", new PlaneGeometry(w, tall), 0, half, -0.345).add("wet-glass", new PlaneGeometry(w, tall), 0, half, -0.347);
    if (door) for (const at of [-0.12, 0.12]) b.tube("brass", 0.016, 0.016, 0.7, at, 0.75, -0.27, 12);
    const rail = high + 0.13;
    b.tube("brass", 0.016, 0.016, w + 0.5, 0, rail - w / 2 - 0.25, 0.1, 14, 0, Math.PI / 2);
    for (const end of [-1, 1]) {
      b.add("brass", new SphereGeometry(0.032, 18, 12), end * (w / 2 + 0.27), rail, 0.1).box("brass", 0.02, 0.05, 0.1, end * (w / 2 + 0.12), rail - 0.025, 0.05, 0.004);
      curtain(b, end * (w / 2 - 0.12), 0.1, end, rail - 0.02);
    }
  }
  for (const [room, x, z, big] of LAMPS) {
    b.at(0, 0, 0);
    b.room = room;
    if (big) chandelier(b, x, z, ROOM_HEIGHT, WARM, BRIGHT);
    else pendant(b, x, z, ROOM_HEIGHT, WARM, SOFT);
  }
}

// --- Furniture. Every object stands with its middle at 0, 0 and its front to the south. ---

const leaves = {};
/** One of seven leaves. Plants share them. */
function leaf(kind, lean) {
  if (leaves[kind]) return leaves[kind];
  const long = 0.55 + noise(kind, 2) * 0.4, shape = new PlaneGeometry(0.17, long, 6, 12), p = shape.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const t = p.getY(k) / long + 0.5, x = p.getX(k) * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)) * 1.35, bend = t * t * 0.5 * lean;
    p.setXYZ(k, x, t * long * Math.cos(lean) - bend * 0.35, t * long * Math.sin(lean) + bend * 0.5 - Math.abs(x) * 0.35 + Math.sin(t * 14) * Math.abs(x) * 0.06);
  }
  shape.computeVertexNormals();
  shape.userData.key = `leaf${kind}`;
  leaves[kind] = shape;
  return shape;
}

const MAKE = {
  ...VINTAGE,
  ...NOBLE,
  ...THINGS,
  pigeonholes(b, w) {
    const cells = Math.round(w / 0.4);
    b.box("oak", w - 0.04, 2, 0.02, 0, 0, -0.33, 0);
    for (let i = 0; i <= cells; i++) b.box("oak", 0.03, 2, 0.36, -w / 2 + 0.02 + (i * (w - 0.04)) / cells, 0, -0.16, 0.004);
    for (let row = 0; row <= 5; row++) b.box("oak", w - 0.04, 0.03, 0.36, 0, row * 0.394, -0.16, 0.004);
    for (let i = 0; i < cells; i++) {
      for (let row = 0; row < 5; row++) {
        const n = noise(i + w * 7 + this.seed, row), x = -w / 2 + 0.02 + ((i + 0.5) * (w - 0.04)) / cells;
        b.box("brass", 0.07, 0.018, 0.004, x, 0.006 + row * 0.394, 0.021, 0).box("paper", 0.058, 0.011, 0.005, x, 0.0095 + row * 0.394, 0.0215, 0);
        for (let k = 0; k < Math.floor(n * 9); k++) b.box(n > 0.8 && k === 2 ? "red" : k % 3 === 1 ? "tape" : "paper", 0.26, 0.014, 0.22, x + (noise(k, i + row) - 0.5) * 0.05, 0.035 + row * 0.394 + k * 0.016, -0.12, 0, 0, (noise(i, k) - 0.5) * 0.2);
        if (n < 0.16) b.box("cardboard", 0.24, 0.18, 0.24, x, 0.035 + row * 0.394, -0.14);
      }
    }
  },
  parcels(b) {
    for (const [w, h, d, x, y, z, turn] of [[0.85, 0.55, 0.7, -0.45, 0, 0, 0.06], [0.7, 0.45, 0.6, 0.45, 0, 0.05, -0.15], [0.5, 0.36, 0.45, -0.4, 0.55, 0.02, 0.3], [0.42, 0.3, 0.36, 0.42, 0.45, 0, 0.1]]) {
      b.box("cardboard", w, h, d, x, y, z, 0.01, 0, turn);
      b.box("tape", 0.07, h + 0.004, d + 0.004, x, y, z, 0, 0, turn);
      b.box("paper", 0.17, 0.003, 0.12, x + 0.17 * Math.cos(turn), y + h, z + 0.12, 0, 0, turn);
    }
  },
  trolley(b) {
    for (const level of [0.2, 0.75]) b.box("steel", 0.7, 0.03, 0.5, 0, level, 0);
    for (const x of [-0.32, 0.32]) for (const z of [-0.22, 0.22]) {
      b.tube("steel", 0.013, 0.013, 0.95, x, 0.1, z, 10);
      b.add("black", new TorusGeometry(0.035, 0.018, 8, 16), x, 0.05, z);
    }
    b.tube("steel", 0.013, 0.013, 0.46, 0.32, 0.8, 0, 10, Math.PI / 2);
    for (let i = 0; i < 5; i++) b.box(i % 2 ? "tape" : "paper", 0.34, 0.025, 0.25, -0.1, 0.78 + i * 0.026, 0, 0.003, 0, (noise(i) - 0.5) * 0.3);
    b.box("cardboard", 0.45, 0.25, 0.35, 0, 0.23, 0);
  },
  globe(b) {
    b.tube("walnut", 0.2, 0.24, 0.05, 0, 0, 0);
    b.tube("walnut", 0.035, 0.05, 0.6, 0, 0.05, 0, 14);
    b.add("brass", new TorusGeometry(0.33, 0.014, 10, 48), 0, 0.98, 0, 0, 0.3, 0.4);
  },
};

const bead = turned("bead", [[0, -0.009], [0.008, -0.009], [0.014, 0], [0.008, 0.009], [0, 0.009]], 14);
const rosette = turned("small-rosette", [[0, 0.01], [0.01, 0.009], [0.014, 0.003], [0.021, 0.004], [0.022, 0], [0, 0]], 20);

function desks(b) {
  const style = { phishing: ["shade-green", "ink"], logs: ["shade-amber", "ink"], code: ["shade-green", "ink"], study: ["shade-amber", "ivory"], research: ["shade-green", "red"], data: ["shade-amber", "ink"], contract: ["shade-green", "ink"], setup: ["shade-green", "ivory"], jobs: ["shade-amber", "red"] };
  const post = turned("desk-leg", [[0, 0.04], [0.014, 0.04], [0.02, 0.055], [0.016, 0.07], [0.021, 0.09], [0.034, 0.44], [0.036, 0.47], [0.026, 0.485], [0.038, 0.505], [0.03, 0.525], [0, 0.525]], 24);
  for (const [slug, seat] of Object.entries(SEATS)) {
    const [shade, phone] = style[slug], name = "walnut", computer = "bakelite";
    b.at(seat.x + 0.5, 0, seat.y + 1.5);
    // A top with leather in it, drawers on both sides, and turned legs on brass wheels
    b.box(name, 2.98, 0.028, 0.98, 0, 0.7175, 0, 0.012).box(name, 2.92, 0.02, 0.92, 0, 0.698, 0, 0.008);
    b.top(`${name}-top`, 2.95, 0.95, 0, 0.7462, 0).face("gilt", 1.96, 0.72, 0, 0.7464, 0, -Math.PI / 2, 0, { traced: false }).face("inlay", 1.93, 0.69, 0, 0.7466, 0, -Math.PI / 2, 0, { traced: false, dot: 0.03 });
    b.box(name, 2.76, 0.125, 0.76, 0, 0.575, 0, 0.004).box("brass", 2.765, 0.004, 0.765, 0, 0.578, 0, 0);
    for (const side of [-1, 1]) for (const z of [-0.38, 0.38]) {
      const x = side * 1.375;
      b.add(name, post, x, 0, z).box(name, 0.088, 0.18, 0.088, x, 0.522, z, 0.005);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.tube(name, 0.0062, 0.004, 0.33, x + Math.sin(a) * 0.0285, 0.1, z + Math.cos(a) * 0.0285, 6, Math.cos(a) * 0.036, -Math.sin(a) * 0.036); }
      b.add("brass", new TorusGeometry(0.014, 0.008, 8, 18), x, 0.022, z).tube("brass", 0.017, 0.015, 0.025, x, 0.035, z, 16);
      b.add("brass", rosette, x, 0.63, z + Math.sign(z) * 0.044, Math.sign(z) * (Math.PI / 2));
    }
    for (const face of [-1, 1]) for (const [x, wide] of [[-0.88, 0.8], [0, 0.88], [0.88, 0.8]]) {
      b.box(name, wide, 0.104, 0.014, x, 0.586, face * 0.383, 0.006).box("walnut-line", wide - 0.05, 0.066, 0.003, x, 0.605, face * 0.391, 0);
      b.box(name, wide - 0.056, 0.06, 0.005, x, 0.608, face * 0.392, 0.002);
      for (const dx of wide > 0.85 ? [0] : [0]) b.add("brass", rosette, x + dx, 0.645, face * 0.394, face * (Math.PI / 2)).add("brass", new TorusGeometry(0.021, 0.0036, 8, 24), x + dx, 0.63, face * 0.404, face * 0.2);
    }
    // Carved edges below the drawers, gilded leaves on the corners
    for (const face of [-1, 1]) {
      for (const s of [-1, 1]) b.add(name, rod([[s * 1.3, 0.03, 0], [s * 1.12, 0.012, 0], [s * 0.9, 0.022, 0], [s * 0.62, 0.004, 0], [s * 0.3, 0.02, 0], [0, 0.028, 0]], 0.02, 0.012, [0, 0, 1], 1), 0, 0.555, face * 0.376);
      for (let i = -2; i <= 2; i++) b.add("gilt", shape("desk-leaf", () => rings([[0, 0.012, 0.004], [0.022, 0.018, 0.006], [0.046, 0.004, 0.003]], 8), 1), 0, 0.565, face * 0.392, 0, 0, Math.PI + i * 0.5);
      for (let i = 0; i < 46; i++) b.box(name, 0.03, 0.012, 0.012, -1.33 + i * (2.66 / 45), 0.686, face * 0.386, 0.002);
      for (const s of [-1, 1]) b.add("gilt", shape("desk-mount", () => rings([[0, 0.022, 0.006], [0.05, 0.03, 0.01, 0, 0.004], [0.1, 0.018, 0.008], [0.13, 0.006, 0.004]], 8), 1), s * 1.375, 0.525, face * 0.425, 0, 0, 0);
    }
    SMALL.inkwell(b, slug === "code" || slug === "logs" ? 0.42 : -0.95, 0.7465, slug === "code" || slug === "logs" ? 0.36 : -0.3, 0.2);
    // Keyboard, mouse and everything else that lies around
    b.add("walnut", soft(0.5, 0.034, 0.19), 0.02, 0.76, -0.24);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 13; i++) b.box((row === 3 && i > 10) || (row === 0 && i === 0) ? "red" : i === 0 || i === 12 ? "brass" : "ivory", 0.027, 0.013, 0.027, -0.17 + i * 0.032, 0.774, -0.29 + row * 0.032, 0.004);
    b.add("walnut", soft(0.066, 0.034, 0.1, 0.5), 0.4, 0.762, -0.23).box("mat", 0.24, 0.004, 0.22, 0.42, 0.7465, -0.23, 0);
    SMALL.computer(b, 0, 0.17, 0, computer); // right in front of them. It is low enough to see their face over it
    if (slug === "code" || slug === "logs") SMALL.computer(b, -0.95, 0.08, 0.5, computer);
    SMALL.mug(b, { phishing: "red", logs: "blue", code: "green", study: "ivory", research: "ink", data: "ivory", contract: "ink", setup: "blue", jobs: "red" }[slug], -0.42, 0.7465, -0.1, 2.4);
    SMALL.papers(b, slug === "code" || slug === "logs" ? -0.4 : -0.72, 0.7465, slug === "logs" ? 0.02 : 0.12, 5);
    SMALL.pens(b, 0.5, 0.7465, 0.02, "leather");
    SMALL.notes(b, 0.62, 0.7465, 0.24);
    SMALL.photo(b, 1.3, 0.7465, -0.2, -0.9);
    SMALL.bin(b, 1.0, -0.72);
    SMALL.phone(b, 0.88, 0.7465, 0.06, Math.PI - 0.35, phone);
    SMALL.banker(b, slug === "logs" ? -0.47 : -1.12, 0.7465, slug === "logs" ? 0.33 : 0.26, slug === "logs" ? 0.15 : 0.35, shade);
    if (slug === "study") for (let i = 0; i < 5; i++) b.box(`book-${i}`, 0.24, 0.04, 0.17, -0.42, 0.7465 + i * 0.041, 0.25, 0.004, 0, i * 0.23);
    if (slug === "contract") for (let i = 0; i < 7; i++) b.box("paper", 0.21, 0.006, 0.3, -0.42, 0.7465 + i * 0.006, 0.22, 0, 0, noise(i, 6) * 0.16 - 0.08);
    if (slug === "jobs") for (let i = 0; i < 4; i++) b.box(["mustard", "blue", "red", "green"][i], 0.23, 0.014, 0.31, -0.42, 0.7465 + i * 0.014, 0.22, 0.003, 0, noise(i, 6) * 0.3 - 0.15);
    if (slug === "data") {
      // An abacus
      b.box("walnut", 0.34, 0.02, 0.05, -0.42, 0.7465, 0.24, 0.004).box("walnut", 0.34, 0.018, 0.02, -0.42, 0.95, 0.24, 0.004);
      for (const s of [-1, 1]) b.box("walnut", 0.018, 0.2, 0.02, -0.42 + s * 0.161, 0.76, 0.24, 0.004);
      for (let i = 0; i < 5; i++) { b.tube("brass", 0.002, 0.002, 0.31, -0.42, 0.64 + i * 0.036, 0.24, 6, 0, Math.PI / 2); for (let k = 0; k < 9; k++) b.add(["red", "ivory", "green"][i % 3], bead, -0.555 + k * 0.0205 + (k > (i * 3) % 8 ? 0.09 : 0), 0.795 + i * 0.036, 0.24, 0, 0, Math.PI / 2); }
    }
    if (slug === "phishing") for (let i = 0; i < 12; i++) b.box(i % 4 === 1 ? "tape" : "paper", 0.23, 0.008, 0.12, -1.15 + noise(i) * 0.03, 0.7465 + i * 0.008, -0.12, 0, 0, noise(i, 2) * 0.3);
  }
}

// --- Things with a picture ---------------------------------------------------

export const ICONS = {
  phishing(p) { p.strokeRect(-34, -22, 68, 46); p.beginPath(); p.moveTo(-34, -20); p.lineTo(0, 6); p.lineTo(34, -20); p.stroke(); },
  logs(p) { for (const y of [-26, -4, 18]) { p.strokeRect(-34, y, 68, 16); p.fillRect(18, y + 5, 7, 7); } },
  code(p) { p.beginPath(); p.moveTo(-16, -22); p.lineTo(-38, 2); p.lineTo(-16, 26); p.moveTo(16, -22); p.lineTo(38, 2); p.lineTo(16, 26); p.moveTo(6, -28); p.lineTo(-6, 32); p.stroke(); },
  study(p) { p.beginPath(); p.moveTo(0, -16); p.quadraticCurveTo(-20, -30, -38, -20); p.lineTo(-38, 24); p.quadraticCurveTo(-20, 14, 0, 28); p.quadraticCurveTo(20, 14, 38, 24); p.lineTo(38, -20); p.quadraticCurveTo(20, -30, 0, -16); p.lineTo(0, 28); p.stroke(); },
  data(p) { for (const [x, h] of [[-30, 22], [-10, 40], [10, 30], [30, 54]]) p.strokeRect(x - 7, 28 - h, 14, h); },
  contract(p) { p.strokeRect(-26, -34, 46, 62); p.beginPath(); for (const y of [-20, -8, 4]) { p.moveTo(-15, y); p.lineTo(9, y); } p.moveTo(2, 24); p.lineTo(34, -6); p.stroke(); },
  setup(p) { p.strokeRect(-26, -4, 52, 34); p.beginPath(); p.moveTo(-16, -4); p.lineTo(-16, -16); p.arc(0, -16, 16, Math.PI, 0); p.lineTo(16, -4); p.moveTo(0, 8); p.lineTo(0, 18); p.stroke(); },
  jobs(p) { p.strokeRect(-36, -14, 72, 42); p.beginPath(); p.moveTo(-13, -14); p.lineTo(-13, -26); p.lineTo(13, -26); p.lineTo(13, -14); p.moveTo(-36, 4); p.lineTo(36, 4); p.stroke(); },
  meeting(p) { p.beginPath(); p.ellipse(0, 10, 36, 13, 0, 0, 7); for (const [x, y] of [[-24, -16], [0, -22], [24, -16]]) { p.moveTo(x + 7, y); p.arc(x, y, 7, 0, 7); } p.stroke(); },
  boss(p) { p.beginPath(); p.moveTo(-34, 22); p.lineTo(-38, -18); p.lineTo(-17, 0); p.lineTo(0, -28); p.lineTo(17, 0); p.lineTo(38, -18); p.lineTo(34, 22); p.closePath(); p.stroke(); },
  research(p) { p.beginPath(); p.arc(-6, -6, 24, 0, 7); p.moveTo(12, 12); p.lineTo(34, 34); p.stroke(); },
};

function sign(slug, vertical) {
  const { room, person, color } = STAFF[slug] || { meeting: { room: "Meeting room", person: "Bring an idea", color: "#1f4a38" }, boss: { room: "Your office", person: "The boss", color: "#5a1c24" } }[slug];
  return board(vertical ? 256 : 640, 256, (p, w, h) => {
    p.fillStyle = color;
    p.fillRect(0, 0, w, h);
    p.fillStyle = "rgba(0,0,0,.28)";
    p.fillRect(0, 0, w, h);
    p.strokeStyle = "#d8a850";
    p.lineWidth = 5;
    p.strokeRect(12, 12, w - 24, h - 24);
    p.lineWidth = 2;
    p.strokeRect(22, 22, w - 44, h - 44);
    p.strokeStyle = p.fillStyle = "#f0cd84";
    p.lineWidth = 9;
    p.lineJoin = p.lineCap = "round";
    p.save();
    p.translate(vertical ? w / 2 : 110, h / 2);
    p.scale(vertical ? 1.7 : 1.35, vertical ? 1.7 : 1.35);
    ICONS[slug](p);
    p.restore();
    if (vertical) return;
    p.font = "700 58px Georgia, serif";
    p.textBaseline = "middle";
    p.fillText(room, 205, 105);
    p.font = "italic 44px Georgia, serif";
    p.fillText(Object.values(STAFF).filter((other) => other.room === room).map((other) => other.person).join(" & ") || person, 205, 172);
  }).texture;
}

/** The note next to a door, on old paper. */
function note(slug) {
  const { person, color } = STAFF[slug], [does, ask] = DOORS[slug];
  return board(560, 840, (p, w, h) => {
    p.fillStyle = "#efe3c6";
    p.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { p.fillStyle = `rgba(120,80,30,${0.012 + noise(i, 4) * 0.03})`; p.beginPath(); p.ellipse(noise(i, 1) * w, noise(i, 2) * h, 20 + noise(i, 3) * 110, 12 + noise(i, 5) * 50, noise(i) * 3, 0, 7); p.fill(); }
    p.fillStyle = color;
    p.fillRect(0, 0, w, 150);
    p.strokeStyle = "#e0b45e"; p.lineWidth = 4; p.strokeRect(14, 14, w - 28, 122);
    p.strokeStyle = p.fillStyle = "#f3d694";
    p.lineWidth = 6; p.lineJoin = p.lineCap = "round";
    p.save(); p.translate(86, 76); p.scale(1.05, 1.05); ICONS[slug](p); p.restore();
    p.textBaseline = "alphabetic";
    p.font = "700 68px Georgia, serif";
    p.fillText(person, 160, 99);
    const write = (text, y, font, color_, step) => {
      p.font = font; p.fillStyle = color_;
      let line = "";
      for (const word of text.split(" ")) {
        if (p.measureText(`${line} ${word}`).width > w - 80) { p.fillText(line, 40, y); y += step; line = word; } else line = line ? `${line} ${word}` : word;
      }
      p.fillText(line, 40, y);
      return y + step;
    };
    const y = write(does, 232, "400 51px Atkinson", "#231a12", 62) + 20;
    p.strokeStyle = "#a9803e"; p.lineWidth = 3; p.beginPath(); p.moveTo(40, y - 32); p.lineTo(w - 40, y - 32); p.stroke();
    write("Ask me, for example:", y + 28, "700 40px Atkinson", "#6b4a22", 0);
    write(`\u201c${ask}\u201d`, y + 92, "italic 700 52px Georgia, serif", "#231a12", 62);
  }).texture;
}

function plate(scene, map, w, h, x, y, z, turn, light = 1) {
  const mesh = new Mesh(new PlaneGeometry(w, h), plain({ map, roughness: 0.45, color: new Color(light, light, light) }));
  mesh.position.set(x, y, z);
  mesh.rotation.y = turn;
  scene.add(mesh);
  return mesh;
}

const clockFace = () => board(256, 256, (p) => {
  p.fillStyle = "#e6d6ae";
  p.fillRect(0, 0, 256, 256);
  p.fillStyle = "#5a2f1c";
  for (let i = 0; i < 12; i++) { p.save(); p.translate(128, 128); p.rotate((i * Math.PI) / 6); p.fillRect(-4, -114, 8, i % 3 ? 12 : 26); p.restore(); }
}).texture;

function signs(scene, b) {
  for (const [slug, x, z, turn] of [["phishing", 4.6, 12, 0], ["logs", 18.6, 12, 0], ["code", 32.6, 12, 0], ["data", 46.6, 12, 0], ["setup", 51.4, 17, Math.PI], ["study", 9.4, 17, Math.PI], ["research", 37.4, 17, Math.PI], ["boss", 65.4, 17, Math.PI]]) {
    const out = turn ? -1 : 1;
    b.at(x, 0, z, turn).box("brass", 1.36, 0.6, 0.03, 0, 1.42, 0.015, 0.006);
    plate(scene, sign(slug, false), 1.3, 0.52, x, 1.72, z + out * 0.034, turn, 1.15);
    // A small flag above the door that you see from far away
    const door = turn ? x - 2.4 : x + 2.4;
    b.at(door, 0, z + out * 0.32);
    b.box("brass", 0.03, 0.03, 0.66, 0, 2.93, 0).box("brass", 0.035, 0.52, 0.52, 0, 2.4, 0.02, 0.006);
    for (const side of [-1, 1]) plate(scene, sign(slug, true), 0.46, 0.46, door + side * 0.02, 2.66, z + out * 0.32 + 0.02, (side * Math.PI) / 2, 1.15);
  }
  // The meeting room has a sign as well
  b.at(60.6, 0, 12).box("brass", 1.36, 0.6, 0.03, 0, 1.42, 0.015, 0.006);
  plate(scene, sign("meeting", false), 1.3, 0.52, 60.6, 1.72, 12.034, 0, 1.15);
  b.at(63, 0, 12.32).box("brass", 0.03, 0.03, 0.66, 0, 2.93, 0).box("brass", 0.035, 0.52, 0.52, 0, 2.4, 0.02, 0.006);
  for (const side of [-1, 1]) plate(scene, sign("meeting", true), 0.46, 0.46, 63 + side * 0.02, 2.66, 12.34, (side * Math.PI) / 2, 1.15);
  // A note at every door: who sits there, what they do, and what you could ask
  for (const [slug, { x, z }] of Object.entries(NOTES)) {
    const turn = z === 12 ? 0 : Math.PI, out = turn ? -1 : 1;
    b.at(x, 0, z, turn).box("walnut", 0.62, 0.9, 0.02, 0, 1.27, 0.01, 0.006);
    for (const s of [-1, 1]) b.box("gilt", 0.6, 0.012, 0.03, 0, 1.72 + s * 0.434 - 0.006, 0.015, 0.003).box("gilt", 0.012, 0.88, 0.03, s * 0.299, 1.28, 0.015, 0.003);
    b.tube("brass", 0.006, 0.006, 0.12, 0, 2.15, 0.07, 8, 0.9).add("brass", new CapsuleGeometry(0.016, 0.22, 4, 12), 0, 2.25, 0.14, 0, 0, Math.PI / 2).box("lamp-warm", 0.21, 0.006, 0.012, 0, 2.228, 0.136, 0);
    b.light(0, 2.22, 0.12, 0.22, 0.03, lampColor(2700), 380, false, 0.5);
    plate(scene, note(slug), 0.56, 0.84, x, 1.72, z + out * 0.026, turn, 1.1);
  }
  const clock = { texture: clockFace() };
  b.at(27.5, 0, 12).add("brass", new TorusGeometry(0.3, 0.03, 12, 44), 0, 2.45, 0.03);
  const face = new Mesh(new CircleGeometry(0.29, 40), plain({ map: clock.texture, roughness: 0.4 }));
  face.position.set(27.5, 2.45, 12.03);
  scene.add(face);
  const hands = [[0.15, 0.022], [0.23, 0.014]].map(([long, wide]) => {
    const hand = new Mesh(new BoxGeometry(wide, long, 0.006).translate(0, long / 2 - 0.02, 0), new MeshBasicMaterial({ color: "#23283a" }));
    hand.position.set(27.5, 2.45, 12.045);
    scene.add(hand);
    return hand;
  });
  return hands;
}

/** Posters and paintings, all made up here. */
function pictures(scene, b) {
  const frame = (map, w, h, x, y, z, turn, wide = 0.09) => {
    // A gilded frame in three steps, and a small lamp above it
    b.at(x, 0, z, turn);
    for (const [name, size, deep] of [["gilt", wide, 0.03], ["walnut", wide * 0.72, 0.036], ["gilt", wide * 0.42, 0.046]]) for (const side of [-1, 1]) {
      b.box(name, w + size * 2, size, deep, 0, y + side * (h / 2 + size / 2) - size / 2, deep / 2, 0.008).box(name, size, h, deep, side * (w / 2 + size / 2), y - h / 2, deep / 2, 0.008);
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.add("gilt", rosette, sx * (w / 2 + wide / 2), y + sy * (h / 2 + wide / 2), 0.04, Math.PI / 2);
    b.tube("brass", 0.006, 0.006, 0.12, 0, y + h / 2 + wide - 0.02, 0.08, 8, 0.9).add("brass", new CapsuleGeometry(0.018, w * 0.35, 4, 12), 0, y + h / 2 + wide + 0.08, 0.15, 0, 0, Math.PI / 2).box("lamp-warm", w * 0.33, 0.006, 0.012, 0, y + h / 2 + wide + 0.058, 0.146, 0);
    b.light(0, y + h / 2 + wide + 0.05, 0.13, w * 0.35, 0.03, lampColor(2700), 340, false, 0.5);
    const out = new Vector3(0, 0, 0.02).applyEuler(new Euler(0, turn, 0));
    if (map) plate(scene, map, w, h, x + out.x, y, z + out.z, turn, 1);
  };
  // Old varnish and strokes of a brush
  const age = (p, w, h) => {
    for (let i = 0; i < 2600; i++) { p.strokeStyle = i % 2 ? `rgba(255,220,150,${0.02 + noise(i, 7) * 0.05})` : `rgba(20,8,0,${0.03 + noise(i, 8) * 0.07})`; p.lineWidth = 1 + noise(i, 3) * 3; const x = noise(i) * w, y = noise(i, 1) * h, a = noise(Math.floor(x / 60), Math.floor(y / 60)) * 3; p.beginPath(); p.moveTo(x, y); p.lineTo(x + Math.cos(a) * 16, y + Math.sin(a) * 8); p.stroke(); }
    const dark = p.createRadialGradient(w / 2, h * 0.45, h * 0.2, w / 2, h / 2, w * 0.68);
    dark.addColorStop(0, "rgba(60,30,0,.08)"); dark.addColorStop(1, "rgba(18,8,0,.72)");
    p.fillStyle = dark; p.fillRect(0, 0, w, h);
  };
  const hills = (sky, layers, extra) => board(640, 480, (p, w, h) => {
    const fade = p.createLinearGradient(0, 0, 0, h * 0.7);
    sky.forEach((color, i) => fade.addColorStop(i / (sky.length - 1), color));
    p.fillStyle = fade;
    p.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { p.fillStyle = i % 3 ? "rgba(255,226,170,.05)" : "rgba(40,30,30,.07)"; p.beginPath(); p.ellipse(noise(i, 11) * w, noise(i, 12) * h * 0.45, 50 + noise(i, 13) * 120, 9 + noise(i, 14) * 24, -0.15, 0, 7); p.fill(); }
    layers.forEach((color, i) => {
      p.fillStyle = color;
      p.beginPath();
      p.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) p.lineTo(x, h * (0.46 + i * 0.12) + Math.sin(x * 0.009 * (i + 1) + i * 2) * 34 + Math.sin(x * 0.05 + i) * 6 + noise(x, i) * (4 + i * 3));
      p.lineTo(w, h);
      p.fill();
    });
    extra?.(p, w, h);
    age(p, w, h);
  }).texture;
  const tree = (x, y, s) => (p) => { p.fillStyle = "#1c1710"; p.fillRect(x - s * 0.04, y - s * 0.6, s * 0.08, s * 0.6); for (let i = 0; i < 46; i++) { p.fillStyle = ["#1e2416", "#2c3018", "#4a4420", "#161a10"][i % 4]; p.beginPath(); p.arc(x + (noise(i, 21) - 0.5) * s * 0.8, y - s * (0.55 + noise(i, 22) * 0.55), s * (0.06 + noise(i, 23) * 0.08), 0, 7); p.fill(); } };
  const ship = (x, y, s) => (p) => { p.fillStyle = "#1a120c"; p.beginPath(); p.moveTo(x - s, y - s * 0.24); p.quadraticCurveTo(x, y + s * 0.18, x + s, y - s * 0.32); p.lineTo(x + s * 0.8, y + s * 0.1); p.lineTo(x - s * 0.8, y + s * 0.1); p.fill(); for (const [dx, tall] of [[-0.5, 1], [0, 1.3], [0.5, 1]]) { p.fillStyle = "#1a120c"; p.fillRect(x + dx * s - 2, y - s * tall, 4, s * tall); p.fillStyle = "#cdb284"; for (let k = 0; k < 3; k++) { p.beginPath(); p.moveTo(x + (dx - 0.2) * s, y - s * tall * (0.32 + k * 0.22)); p.quadraticCurveTo(x + (dx + 0.12) * s, y - s * tall * (0.42 + k * 0.22), x + (dx + 0.2) * s, y - s * tall * (0.32 + k * 0.22)); p.lineTo(x + (dx + 0.17) * s, y - s * tall * (0.5 + k * 0.2)); p.lineTo(x + (dx - 0.17) * s, y - s * tall * (0.5 + k * 0.2)); p.fill(); } } };
  const dusk = ["#2c3040", "#7a5a48", "#d89a54", "#f0cc8a"], grey = ["#3a4448", "#7c8274", "#c8b88a"];
  // The rules of the office, as brass plates
  const rule = (back, icon, words) => board(384, 512, (p, w, h) => {
    p.fillStyle = back; p.fillRect(0, 0, w, h);
    p.strokeStyle = "#d8a850"; p.lineWidth = 4; p.strokeRect(20, 20, w - 40, h - 40); p.lineWidth = 1.5; p.strokeRect(30, 30, w - 60, h - 60);
    p.fillStyle = p.strokeStyle = "#ecc87c"; p.lineCap = p.lineJoin = "round";
    p.save(); p.translate(w / 2, 175); p.scale(2.3, 2.3); p.lineWidth = 4; icon(p); p.restore();
    p.textAlign = "center"; p.font = "italic 700 46px Georgia, serif"; words.forEach((line, i) => p.fillText(line, w / 2, 368 + i * 56));
  }).texture;
  /** A real mirror: the graphics card follows the rays. */
  const mirror = (w, h, x, y, z, turn, wide) => {
    frame(null, w, h, x, y, z, turn, wide);
    b.at(x, 0, z, turn).face("mirror", w, h, 0, y, 0.021, 0, 0, { traced: false, dot: 0.1 });
    // A crest of leaves on top
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.33; b.add("gilt", shape("crest", () => rings([[0, 0.014, 0.008], [0.05, 0.026, 0.01], [0.12, 0.02, 0.008], [0.155, 0.004, 0.004]], 8), 1), Math.sin(a) * 0.03, y + h / 2 + wide - 0.01, 0.03, 0, 0, -a); }
    for (const s of [-1, 1]) b.add("gilt", rod([[s * 0.08, 0.03, 0], [s * 0.2, 0.07, 0], [s * 0.3, 0.03, 0], [s * 0.27, 0.005, 0], [s * 0.24, 0.03, 0]], 0.012, 0.012), 0, y + h / 2 + wide, 0.03);
  };
  frame(rule("#3c1214", ICONS.phishing, ["Think before", "you click"]), 0.75, 1, 1.0, 1.95, 5, Math.PI / 2);
  frame(rule("#13233f", ICONS.logs, ["Keep", "your logs"]), 0.75, 1, 28.0, 2.0, 7.9, -Math.PI / 2, 0.07);
  frame(rule("#26301a", ICONS.code, ["Never trust", "the input"]), 0.75, 1, 42.0, 1.95, 4.4, -Math.PI / 2);
  mirror(1.05, 0.95, 1.0, 2.06, 23, Math.PI / 2, 0.085);
  mirror(0.85, 1.0, 42.0, 1.86, 6.5, -Math.PI / 2, 0.08);
  frame(hills(grey, ["#5e6a5c", "#48543c", "#30381f", "#1c200f"], tree(520, 420, 240)), 1.7, 1.15, 42.0, 1.92, 22.5, -Math.PI / 2, 0.12);
  frame(hills(grey, ["#3a5054", "#2a4044", "#1c2e32", "#122024"], ship(330, 290, 100)), 1.15, 0.86, 11.5, 1.95, 12, 0);
  frame(hills(dusk, ["#4a4448", "#343438", "#24262a", "#14161a"], ship(230, 300, 90)), 1.15, 0.86, 29.8, 1.95, 12, 0);
  frame(hills(dusk, ["#7a5a3c", "#54402a", "#3a3018", "#201c0e"], tree(500, 410, 230)), 1.15, 0.86, 4.05, 1.95, 17, Math.PI);
  frame(hills(grey, ["#6a7058", "#4c5438", "#343a20", "#1c1e10"], tree(160, 420, 230)), 1.15, 0.86, 40.6, 1.95, 17, Math.PI);
  frame(rule("#33240e", ICONS.data, ["Count twice,", "spend once"]), 0.62, 0.9, 43.0, 1.95, 3.6, Math.PI / 2, 0.07);
  frame(hills(dusk, ["#54504a", "#3c3a34", "#28261f", "#171510"], ship(420, 285, 110)), 1.7, 1.15, 43.0, 1.92, 22.2, Math.PI / 2, 0.12);
  frame(hills(grey, ["#4e5c58", "#38463e", "#262f26", "#151a12"], tree(470, 420, 230)), 1.15, 0.86, 54.0, 1.95, 17, Math.PI);
  frame(hills(dusk, ["#5a4648", "#40343a", "#2a2428", "#161214"], ship(300, 290, 105)), 1.15, 0.86, 57.0, 1.95, 25.1, Math.PI / 2);
  frame(hills(dusk, ["#4a5a4c", "#364438", "#243026", "#141c14"], tree(150, 420, 240)), 1.7, 1.15, 57.0, 1.92, 4.6, Math.PI / 2, 0.12);
  const wall = board(1024, 512, (p, w, h) => {
    // A blackboard, with chalk that was wiped out before
    p.fillStyle = "#1c3a2e";
    p.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { p.fillStyle = `rgba(255,255,255,${0.015 + noise(i) * 0.03})`; p.beginPath(); p.ellipse(noise(i, 1) * w, noise(i, 2) * h, 60 + noise(i, 3) * 190, 14 + noise(i, 4) * 40, noise(i, 5) - 0.5, 0, 7); p.fill(); }
    p.lineWidth = 6;
    p.lineCap = "round";
    const colors = ["#ffe9a8", "#ffb0a0", "#b8f0dc"];
    [["login", 90, 90], ["check", 400, 90], ["save", 710, 90], ["log", 400, 320]].forEach(([word, x, y], i) => {
      p.strokeStyle = p.fillStyle = colors[i % 3];
      p.strokeRect(x, y, 210, 110);
      p.font = "400 52px Atkinson";
      p.fillText(word, x + 40, y + 72);
    });
    p.strokeStyle = "#fffdf0";
    for (const [x1, y1, x2, y2] of [[305, 145, 390, 145], [615, 145, 700, 145], [505, 205, 505, 310]]) { p.beginPath(); p.moveTo(x1, y1); p.lineTo(x2, y2); p.stroke(); }
  });
  frame(wall.texture, 1.9, 0.95, 29.0, 1.95, 6, Math.PI / 2, 0.08);
  // The board in the meeting room, with your idea on it
  const idea = board(1536, 640, () => {});
  frame(idea.texture, 3.3, 1.375, 70.0, 1.9, 6, -Math.PI / 2, 0.1);
  const show = (text) => {
    const p = idea.pen, w = 1536, h = 640;
    p.fillStyle = "#16302a"; p.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { p.fillStyle = `rgba(255,255,255,${0.012 + noise(i) * 0.022})`; p.beginPath(); p.ellipse(noise(i, 1) * w, noise(i, 2) * h, 80 + noise(i, 3) * 260, 14 + noise(i, 4) * 50, noise(i, 5) - 0.5, 0, 7); p.fill(); }
    p.textAlign = "center"; p.textBaseline = "middle";
    p.fillStyle = "#e6c987"; p.font = "italic 54px Georgia, serif"; p.fillText(text ? "The idea" : "Meeting room", w / 2, 84);
    p.strokeStyle = "rgba(230,201,135,.6)"; p.lineWidth = 3; p.beginPath(); p.moveTo(w / 2 - 170, 126); p.lineTo(w / 2 + 170, 126); p.stroke();
    // As big as possible, so everybody can read it
    let size = 88, lines = [];
    for (; size > 34; size -= 6) {
      p.font = `400 ${size}px Atkinson`;
      lines = [""];
      for (const word of (text || "What are we going to make?").split(/\s+/)) { const next = `${lines.at(-1)} ${word}`.trim(); if (p.measureText(next).width > w - 150) lines.push(word); else lines[lines.length - 1] = next; }
      if (lines.length * size * 1.22 < h - 190) break;
    }
    const fit = Math.floor((h - 190) / (size * 1.22));
    if (lines.length > fit) { lines = lines.slice(0, fit); lines[fit - 1] += "\u2026"; }
    p.fillStyle = "#f6f0dc";
    lines.forEach((line, i) => p.fillText(line, w / 2, 150 + (h - 190) / 2 + (i - (lines.length - 1) / 2) * size * 1.22));
    p.textAlign = "left"; p.textBaseline = "alphabetic";
    idea.texture.needsUpdate = true;
  };
  show("");
  return show;
}

/** What agents see on their screens. Shows their real steps. */
function screens(scene) {
  const all = {}, glass = new PlaneGeometry(0.47, 0.355, 14, 10), { position } = glass.attributes;
  for (let i = 0; i < position.count; i++) position.setZ(i, 0.016 * (1 - (position.getX(i) / 0.235) ** 2) * (1 - (position.getY(i) / 0.178) ** 2));
  const phosphor = { phishing: "#ffc45a", logs: "#7dffb0", code: "#7dffb0", study: "#ffd68a", research: "#8fe8ff", data: "#ffc45a", contract: "#ffd68a", setup: "#7dffb0", jobs: "#8fe8ff" };
  for (const [slug, seat] of Object.entries(SEATS)) {
    const view = board(512, 386, () => {}), color = phosphor[slug];
    const screen = new Mesh(glass, new MeshBasicMaterial({ map: view.texture, color: new Color(1.35, 1.35, 1.35) }));
    const place = (mesh, x, z, turn) => {
      mesh.position.set(seat.x + 0.5 + x - Math.sin(turn) * 0.179, 1.0275, seat.y + 1.5 + z - Math.cos(turn) * 0.179);
      mesh.rotation.y = turn + Math.PI;
      scene.add(mesh);
    };
    place(screen, 0, 0.17, 0);
    if (slug === "code" || slug === "logs") place(new Mesh(screen.geometry, screen.material), -0.95, 0.08, 0.5);
    all[slug] = {
      last: "",
      show(title, lines, busy, blink) {
        const key = JSON.stringify([title, lines, busy, blink]);
        if (key === this.last) return;
        this.last = key;
        const p = view.pen, back = p.createRadialGradient(256, 190, 40, 256, 190, 330);
        back.addColorStop(0, "#1c3a30");
        back.addColorStop(1, "#081410");
        p.shadowBlur = 0;
        p.fillStyle = back;
        p.fillRect(0, 0, 512, 386);
        p.fillStyle = p.shadowColor = color;
        p.shadowBlur = 9;
        p.fillRect(26, 28, 460, 40);
        p.font = "31px Pixelify";
        p.textBaseline = "middle";
        lines.slice(-7).forEach((line, i, shown) => p.fillText((busy ? "> " : "  ") + line.slice(0, 30) + (busy && blink && i === shown.length - 1 ? "_" : ""), 28, 100 + i * 38));
        p.shadowBlur = 0;
        p.fillStyle = "#081410";
        p.fillText(title, 38, 49);
        // The lines of an old picture tube
        p.fillStyle = "rgba(0,0,0,.2)";
        for (let y = 0; y < 386; y += 4) p.fillRect(0, y, 512, 1.6);
        view.texture.needsUpdate = true;
      },
    };
  }
  return all;
}

/** Things that move by themselves: tape reels, a pendulum and the fire. */
function moving(scene) {
  const reel = board(256, 256, (p) => {
    p.fillStyle = "#3a2418"; p.fillRect(0, 0, 256, 256);
    p.fillStyle = "#5a3826"; p.beginPath(); p.arc(128, 128, 96, 0, 7); p.fill();
    p.strokeStyle = "rgba(255,230,200,.12)"; for (let r = 44; r < 96; r += 4) { p.beginPath(); p.arc(128, 128, r, 0, 7); p.stroke(); }
    p.globalAlpha = 0.9; p.fillStyle = "#fff0d4";
    for (let i = 0; i < 3; i++) { p.save(); p.translate(128, 128); p.rotate((i * Math.PI * 2) / 3); p.beginPath(); p.moveTo(-15, 0); p.lineTo(-26, -124); p.lineTo(26, -124); p.lineTo(15, 0); p.fill(); p.restore(); }
    p.globalAlpha = 1; p.lineWidth = 9; p.strokeStyle = "#fff0d4"; p.beginPath(); p.arc(128, 128, 122, 0, 7); p.stroke();
    p.beginPath(); p.arc(128, 128, 36, 0, 7); p.fill(); p.fillStyle = "#ff8238"; p.beginPath(); p.arc(128, 128, 22, 0, 7); p.fill();
  }).texture;
  const paint = plain({ map: reel, roughness: 0.35, clearcoat: 0.6 }), disc = new CircleGeometry(0.182, 44), reels = [];
  for (const { kind, x, y } of FURNITURE) if (kind === "rack") for (const side of [-1, 1]) {
    const mesh = new Mesh(disc, paint);
    mesh.position.set(x + 0.5 + side * 0.19, 1.75, y + 0.5 + 0.4);
    scene.add(mesh);
    reels.push(mesh);
  }
  const clock = FURNITURE.find((f) => f.kind === "clock"), brass = plain({ color: "#e8b450", metalness: 1, roughness: 0.2 }), pendulum = new Group();
  pendulum.position.set(clock.x + 0.62, 1.38, clock.y + 0.5);
  const stick = new Mesh(new BoxGeometry(0.006, 0.55, 0.012).translate(0, -0.27, 0), brass), weight = new Mesh(new SphereGeometry(0.055, 24, 16).scale(0.25, 1, 1).translate(0, -0.56, 0), brass);
  pendulum.add(stick, weight);
  scene.add(pendulum);
  const dial = new Mesh(new CircleGeometry(0.2, 44), plain({ map: clockFace(), roughness: 0.4 }));
  dial.position.set(clock.x + 0.594, 1.76, clock.y + 0.5);
  dial.rotation.y = -Math.PI / 2;
  scene.add(dial);
  const fire = FURNITURE.find((f) => f.kind === "fireplace"), flames = [];
  for (let i = 0; i < 9; i++) {
    const big = 1 - Math.abs(i - 4) / 6, inner = i % 2, shape = smooth(rings([[0, 0.02, 0.02], [0.05, 0.05, 0.04], [0.14, 0.045, 0.035, 0.008], [0.26, 0.022, 0.02, -0.008], [0.36, 0.004, 0.004, 0.006]], 7), 2);
    const mesh = new Mesh(shape, new MeshBasicMaterial({ color: inner ? new Color(6, 3.6, 0.9) : new Color(5, 1.35, 0.18), transparent: true, opacity: 0.86, depthWrite: false }));
    mesh.position.set(fire.x + 0.5 + (inner ? 0.06 : 0.0) + noise(i) * 0.04, 0.12, fire.y + 1 + (i - 4) * 0.072);
    mesh.userData = { big: big * (inner ? 0.75 : 1.15), seed: i * 1.7 };
    scene.add(mesh);
    flames.push(mesh);
  }
  return (time, seconds) => {
    weather.time.value = time;
    reels.forEach((mesh, i) => { mesh.rotation.z -= seconds * (0.7 + (i % 3) * 0.5) * (Math.sin(time * 0.35 + i * 1.3) > -0.4 ? 1 : 0); });
    pendulum.rotation.x = Math.sin(time * Math.PI) * 0.13;
    for (const mesh of flames) {
      const { big, seed } = mesh.userData, wild = Math.sin(time * 9 + seed * 5) * 0.12 + Math.sin(time * 15.7 + seed * 9) * 0.1;
      mesh.scale.set(big * (1 + wild * 0.4), big * (1 + wild + Math.sin(time * 4 + seed) * 0.15), big);
      mesh.rotation.set(Math.sin(time * 6 + seed) * 0.12, time * 0.6 + seed, Math.sin(time * 5 + seed * 2) * 0.1);
    }
  };
}

/** The notes on the case board. */
function caseNotes(scene) {
  const item = FURNITURE.find((f) => f.kind === "board");
  const notes = CASES.map((one, index) => {
    const draw = (done) => board(256, 256, (p) => {
      p.fillStyle = done ? "#ffffff" : "#e8d9b4";
      p.fillRect(0, 0, 256, 256);
      p.fillStyle = done ? STAFF[one.agent].color : "#a08c62";
      p.fillRect(0, 0, 256, 34);
      p.fillStyle = "#2b3040";
      p.font = "700 32px Atkinson";
      let line = "", y = 80;
      for (const word of (done ? one.title : "Open case").split(" ")) {
        if (p.measureText(`${line} ${word}`).width > 220) { p.fillText(line, 18, y); y += 38; line = word; } else line = line ? `${line} ${word}` : word;
      }
      p.fillText(line, 18, y);
      if (done) { p.strokeStyle = "#2f8a4c"; p.lineWidth = 16; p.lineCap = "round"; p.beginPath(); p.moveTo(160, 205); p.lineTo(184, 228); p.lineTo(230, 180); p.stroke(); }
    }).texture;
    const mesh = new Mesh(new PlaneGeometry(0.29, 0.29), plain({ map: draw(false), roughness: 0.8 }));
    mesh.position.set(item.x + 0.42 + (index % 4) * 0.39, 1.69 - Math.floor(index / 4) * 0.33, item.y + 0.5 + 0.242);
    mesh.rotation.z = (noise(index, 5) - 0.5) * 0.12;
    scene.add(mesh);
    return { id: one.id, mesh, draw, done: false };
  });
  return (solved) => {
    for (const note of notes) {
      if (note.done || !solved.has(note.id)) continue;
      note.done = true;
      note.mesh.material.map = note.draw(true);
      note.mesh.material.needsUpdate = true;
    }
  };
}

function globe(scene) {
  const item = FURNITURE.find((f) => f.kind === "globe");
  const map = board(512, 256, (p) => {
    p.fillStyle = "#3f86a8";
    p.fillRect(0, 0, 512, 256);
    p.fillStyle = "#c9b072";
    for (let i = 0; i < 46; i++) { p.beginPath(); p.ellipse(noise(Math.floor(i / 6), 2) * 512 + noise(i) * 70, 50 + noise(Math.floor(i / 6), 5) * 150 + noise(i, 3) * 40, 14 + noise(i, 1) * 28, 10 + noise(i, 9) * 18, noise(i) * 3, 0, 7); p.fill(); }
    p.strokeStyle = "rgba(255,255,255,.25)";
    for (let i = 0; i < 12; i++) p.strokeRect(i * 43, -5, 43, 270);
  });
  const mesh = new Mesh(new SphereGeometry(0.29, 40, 28), plain({ map: map.texture, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.1 }));
  mesh.position.set(item.x + 0.5, 0.98, item.y + 0.5);
  mesh.rotation.z = 0.4;
  mesh.castShadow = true;
  scene.add(mesh);
  return mesh;
}

/** The files on the reception desk. */
function caseFiles(scene) {
  const group = new Group();
  for (let i = 0; i < 4; i++) {
    const file = new Mesh(new BoxGeometry(0.31, 0.014, 0.23), plain({ color: ["#e8c468", "#d99f5a", "#e8c468", "#c9d4e8"][i], roughness: 0.8 }));
    file.position.set(21.35 + noise(i) * 0.02, 1.155 + i * 0.016, 20.7);
    file.rotation.y = (noise(i, 3) - 0.5) * 0.25;
    group.add(file);
  }
  scene.add(group);
  return group;
}

// --- Small things that make a room look used ---------------------------------

function details(b) {
  // Sockets, smoke detectors, sprinklers and air vents
  const wall = (x, y, z, side, make) => { b.at(x, 0, z, onWall[side]); make(y); };
  const socket = (y) => { b.box("white", 0.16, 0.085, 0.01, 0, y, 0.005, 0.004); for (const x of [-0.038, 0.038]) { b.tube("paint", 0.026, 0.026, 0.004, x, y + 0.041, 0.011, 18, Math.PI / 2); for (const k of [-0.009, 0.009]) b.tube("ink", 0.003, 0.003, 0.002, x + k, y + 0.042, 0.014, 6, Math.PI / 2); } };
  for (const [x, z, side] of [[1, 7, "west"], [14, 7, "east"], [28, 4, "east"], [29, 4, "west"], [42, 6.5, "east"], [2.4, 27, "south"], [12, 27, "south"], [31, 27, "south"], [41, 27, "south"], [9, 12, "north"], [32, 12, "north"], [3, 17, "south"], [12, 17, "south"], [40, 17, "south"], [55.3, 12, "north"], [57, 7, "west"], [70, 3, "east"], [59.8, 17, "south"], [70, 20.6, "east"], [43, 8, "west"], [43, 23.2, "west"], [44.4, 17, "south"], [18, 27, "south"]]) wall(x, 0.3, z, side, socket);
  for (const [x, z] of [[7.5, 3.6], [21.5, 6], [35.5, 3.4], [5.6, 21], [33.6, 21], [7, 14.5], [14, 14.5], [29.5, 14.5], [36, 14.5], [21.5, 20], [49.5, 3.6], [47.6, 21], [47, 14.5], [63.5, 8.6], [62, 14.5], [60.2, 23.5]]) {
    b.at(x, 0, z).tube("white", 0.055, 0.065, 0.035, 0, ROOM_HEIGHT - 0.035, 0, 24).box("led-red", 0.008, 0.004, 0.008, 0.035, ROOM_HEIGHT - 0.037, 0, 0);
    b.at(x + 1.3, 0, z + 0.3).tube("chrome", 0.012, 0.012, 0.05, 0, ROOM_HEIGHT - 0.05, 0, 10).tube("chrome", 0.028, 0.028, 0.004, 0, ROOM_HEIGHT - 0.055, 0, 14);
  }
  // Exit signs, fire extinguishers and a coat rack in the hall
  for (const x of [13, 29, 43, 57]) {
    b.at(x, 0, 14.5).box("exit", 0.02, 0.17, 0.36, 0, 2.66, 0, 0).box("white", 0.03, 0.02, 0.4, 0, 2.83, 0);
    for (const z of [-0.12, 0.12]) b.tube("chrome", 0.005, 0.005, 0.27, 0, 2.84, z, 6);
  }
  for (const [x, z, side] of [[13.4, 12, "north"], [30.5, 17, "south"], [15, 20.6, "west"]]) {
    b.at(x, 0, z, onWall[side]);
    b.tube("red", 0.075, 0.075, 0.44, 0, 0.42, 0.1, 24);
    b.add("red", new SphereGeometry(0.075, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.86, 0.1);
    b.tube("ink", 0.022, 0.022, 0.06, 0, 0.92, 0.1, 12).box("ink", 0.03, 0.02, 0.13, 0, 0.98, 0.12);
    b.tube("ink", 0.009, 0.009, 0.34, 0.085, 0.55, 0.1, 8);
    b.box("paper", 0.09, 0.13, 0.004, 0, 0.58, 0.175, 0).box("red", 0.2, 0.2, 0.008, 0, 1.38, 0.006, 0.003).box("paper", 0.035, 0.1, 0.004, 0, 1.42, 0.011, 0);
  }
  b.at(28, 0, 19.6, onWall.east);
  b.box("oak", 1.6, 0.12, 0.03, 0, 1.68, 0.015);
  for (let i = 0; i < 6; i++) {
    const x = -0.65 + i * 0.26;
    b.tube("brass", 0.008, 0.008, 0.09, x, 1.7, 0.07, 8, Math.PI / 2 - 0.3).add("brass", new SphereGeometry(0.016, 12, 8), x, 1.76, 0.115);
    if (i === 1 || i === 2 || i === 4) {
      const name = i === 2 ? "coat-red" : i === 4 ? "sack" : "coat";
      b.add(name, new CapsuleGeometry(0.13, 0.62, 6, 16), x, 1.24, 0.12, 0, 0, 0);
      for (const side of [-1, 1]) b.add(name, new CapsuleGeometry(0.045, 0.5, 5, 12), x + side * 0.13, 1.3, 0.12, 0, 0, side * 0.12);
    }
  }
  b.at(27.6, 0, 20.9).tube("brass", 0.12, 0.1, 0.5, 0, 0, 0, 24, 0, 0, true);
  for (const [i, name] of ["red", "ink"].entries()) b.tube(name, 0.03, 0.008, 0.75, i * 0.06 - 0.03, 0.06, 0, 12, 0.08, i * 0.12 - 0.06).add("walnut", new TorusGeometry(0.035, 0.008, 8, 14, Math.PI), i * 0.06 - 0.03 - (i - 0.5) * 0.05, 0.86, 0.03);
  b.at(0, 0, 0);
  for (const [x, z] of [[13.4, 12.35], [31.5, 12.4], [19.4, 20.7]]) { b.at(x, 0, z); SMALL.bin(b, 0, 0); }
  // A magazine and a cup that somebody left on a bench
  b.at(11.2, 0.465, 12.5, 0.3);
  for (const [i, name] of ["blue", "orange", "green"].entries()) b.box(name, 0.21, 0.004, 0.28, i * 0.02, i * 0.004, 0, 0, 0, i * 0.2);
  b.at(29.8, 0, 12.5); SMALL.mug(b, "white", 0, 0.465, 0, 1);

  // Mail room: sacks, scales, stamps
  for (const [x, z, s] of [[13.45, 7.5, 1], [1.4, 6.8, 0.85], [1.5, 7.45, 0.95]]) {
    b.at(x, 0, z, x).add("sack", new LatheGeometry([[0, 0], [0.24, 0.02], [0.3, 0.16], [0.28, 0.4], [0.17, 0.58], [0.09, 0.62], [0.13, 0.72], [0.11, 0.73]].map(([r, h]) => new Vector2(r * s, h * s)), 24));
    b.add("walnut", new TorusGeometry(0.09 * s, 0.012, 8, 20), 0, 0.62 * s, 0, Math.PI / 2);
    b.box("blue", 0.2, 0.12, 0.004, 0, 0.24 * s, 0.293 * s, 0, -0.05);
  }
  b.at(14, 0, 4, onWall.east).box("cork", 1.5, 0.9, 0.02, 0, 1.25, 0.012, 0);
  for (const side of [-1, 1]) b.box("oak", 0.05, 1, 0.035, side * 0.77, 1.2, 0.018).box("oak", 1.6, 0.05, 0.035, 0, 1.675 + side * 0.475, 0.018);
  for (let i = 0; i < 14; i++) b.box(["paper", "yellow", "paper", "pink", "green"][i % 5], 0.11 + noise(i) * 0.08, 0.13 + noise(i, 2) * 0.06, 0.003, -0.6 + (i % 7) * 0.2, 1.33 + Math.floor(i / 7) * 0.4 + noise(i, 5) * 0.05, 0.025, 0, 0, 0, noise(i, 3) * 0.2 - 0.1).add("red", new SphereGeometry(0.009, 8, 6), -0.6 + (i % 7) * 0.2, 1.46 + Math.floor(i / 7) * 0.4 + noise(i, 5) * 0.05, 0.03);

  // Computer room: a table with tapes, and tapes on the wall
  b.at(27.6, 0, 5.4, onWall.east);
  b.add("oak", soft(1.7, 0.05, 0.5), 0, 0.72, 0);
  for (const x of [-0.75, 0.75]) for (const z of [-0.18, 0.18]) b.tube("oak", 0.032, 0.018, 0.71, x, 0, z, 16);
  for (let i = 0; i < 9; i++) b.tube(["orange", "cream", "aqua", "mustard"][i % 4], 0.14, 0.14, 0.024, -0.5, 0.747 + i * 0.025, 0, 34).tube("chrome", 0.05, 0.05, 0.0245, -0.5, 0.747 + i * 0.025, 0, 22);
  for (let i = 0; i < 6; i++) b.box(["mint", "paper"][i % 2], 0.36, 0.022, 0.26, 0.1, 0.747 + i * 0.022, 0.02, 0.003, 0, noise(i) * 0.2);
  SMALL.phone(b, 0.58, 0.747, 0.02, 0.3, "cream");
  for (let row = 0; row < 2; row++) { b.box("oak", 1.7, 0.03, 0.2, 0, 1.25 + row * 0.36, -0.28, 0.008); for (let i = 0; i < 19; i++) b.tube(["orange", "cream", "aqua", "mustard", "red"][Math.floor(noise(i, row) * 5)], 0.13, 0.13, 0.03, -0.72 + i * 0.08, 1.395 + row * 0.36, -0.27, 30, 0, Math.PI / 2); }

  // Library: a ladder at the books, piles on the floor, small pictures
  b.at(9.9, 0, 20.25);
  for (const side of [-1, 1]) b.box("oak", 0.035, 2.3, 0.06, side * 0.2, 0, 0, 0.01, -0.2);
  for (let i = 0; i < 7; i++) b.box("oak", 0.4, 0.025, 0.07, 0, 0.25 + i * 0.3, 0.18 - i * 0.06, 0.006);
  for (const [x, z, n] of [[1.4, 20.6, 7], [13.4, 20.6, 5], [13.5, 21.1, 9]]) { b.at(x, 0, z); for (let i = 0; i < n; i++) b.box(`book-${(i * 3 + n) % 8}`, 0.24 - noise(i, n) * 0.05, 0.035 + noise(i) * 0.02, 0.17, noise(i, 2) * 0.03, i * 0.046, noise(i, 3) * 0.03, 0.004, 0, noise(i, n) * 0.8); }

  // Archive: boxes with labels, a magnifying glass
  for (const [x, z, n] of [[41.4, 21.4, 3], [41.5, 22.2, 2], [29.5, 23.6, 3]]) {
    b.at(x, 0, z, noise(x) * 0.2 - 0.1);
    for (let i = 0; i < n; i++) b.box("cardboard", 0.42, 0.28, 0.55, 0, i * 0.3, noise(i, x) * 0.05, 0.006).box("cardboard", 0.45, 0.07, 0.58, 0, i * 0.3 + 0.225, noise(i, x) * 0.05, 0.006).box("paper", 0.17, 0.09, 0.004, 0, i * 0.3 + 0.08, 0.278 + noise(i, x) * 0.05, 0);
  }
  b.at(35.05, 0.7485, 23.62).add("brass", new TorusGeometry(0.05, 0.006, 8, 28), 0, 0.008, 0, Math.PI / 2).tube("walnut", 0.009, 0.009, 0.11, 0.1, -0.047, 0, 10, 0, Math.PI / 2);
}

/** Simple people for the ray tracer, so you see them in the floor. */
function shadowsOfPeople(b) {
  for (const [slug, seat] of Object.entries(SEATS)) {
    const { look } = STAFF[slug], x = seat.x + 0.5, z = seat.y + 0.7, color = (hex) => new Color(hex).multiplyScalar(0.85), leather = new Color(look.seat);
    b.at(x, 0, z);
    b.ghost(new CapsuleGeometry(0.15, 0.28, 3, 8), color(look.top), 0, 0.88, -0.05);
    b.ghost(new SphereGeometry(0.1, 10, 8), color(look.skin), 0, 1.27, 0.03);
    b.ghost(new SphereGeometry(0.108, 10, 6, 0, Math.PI * 2, 0, 1.5), color(look.hair), 0, 1.3, 0.0, -0.4);
    b.ghost(new CapsuleGeometry(0.2, 0.42, 3, 8), leather, 0, 0.85, -0.36);
    b.ghost(new CapsuleGeometry(0.21, 0.05, 3, 8), leather, 0, 0.42, 0);
    for (const side of [-1, 1]) {
      b.ghost(new CapsuleGeometry(0.075, 0.3, 3, 6), color(look.legs), side * 0.12, 0.56, 0.16, Math.PI / 2);
      b.ghost(new CapsuleGeometry(0.055, 0.4, 3, 6), color(look.legs), side * 0.13, 0.3, 0.42);
      b.ghost(new CapsuleGeometry(0.045, 0.32, 3, 6), color(look.top), side * 0.2, 0.92, 0.18, 1.0);
    }
  }
}

/** Builds everything and returns the parts that change while you play. */
export async function buildWorld(scene, progress) {
  const b = new Builder();
  materials(b);
  b.material("leaf-green", surface("plastic", { color: "#3fa86a", relief: 0.1, varnish: 0.6 }), { size: 0.5 });
  await progress(0.1);
  shell(b);
  FURNITURE.forEach(({ kind, x, y, w, h, turn }, index) => {
    b.at(x + w / 2, 0, y + h / 2, (turn * Math.PI) / 2);
    MAKE[kind].call({ seed: index * 3 + 1 }, b, turn % 2 ? h : w, kind === "plant" ? leaf : turn % 2 ? w : h);
  });
  desks(b);
  details(b);
  buildThings(b);
  shadowsOfPeople(b);
  const groups = {}, later = [];
  // Signs and pictures go in the group of their room as well
  const put = { add: (...meshes) => later.push(...meshes) };
  const hands = signs(put, b);
  const showIdea = pictures(put, b);
  await progress(0.35);
  const { groups: rooms, atlas } = b.build();
  Object.assign(groups, rooms);
  const parts = { hands, screens: screens(put), move: moving(put), showSolved: caseNotes(put), globe: globe(put), files: caseFiles(put), lift: new Lift(put), keys: new Keys(put), bossScreen: bossScreen(put) };
  for (const mesh of later) (groups[mesh.userData.room || b.roomOf(mesh)] || groups.hall).add(mesh);
  for (const group of Object.values(groups)) scene.add(group);
  const panes = [];
  const uppers = [];
  for (const group of Object.values(groups)) group.traverse((mesh) => { if (mesh.name.startsWith("wet-glass")) panes.push(mesh); if (mesh.name === "upper") uppers.push(mesh); });
  await progress(0.6);
  const triangles = b.traced.build();
  await progress(0.9);

  const sun = new DirectionalLight("#86a6d8", DUSK);
  sun.target.position.set(35.5, 0, 14);
  sun.position.copy(SUN).multiplyScalar(48).add(sun.target.position);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -41, right: 41, top: 25, bottom: -25, near: 1, far: 110 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  return { ...parts, showIdea, sun, groups, panes, uppers, numbers: { ...b.count, triangles }, bake: { traced: b.traced, regions: b.regions, atlas, lights: b.lights } };
}
