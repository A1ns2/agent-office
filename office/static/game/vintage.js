// Old-school furniture: what you found in a rich old office. Every object stands with its middle at
// 0, 0 and its front to the south. b is the builder.

import { CapsuleGeometry, CircleGeometry, CylinderGeometry, LatheGeometry, SphereGeometry, TorusGeometry, Vector2 } from "../vendor/three.js";
import { lampColor } from "./light.js";
import { buttons, tufted } from "./noble.js";
import { cushion, smooth, strand } from "./shapes.js";

const noise = (x, y = 0) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

const shaped = new Map();
/** Something round, made smooth with subdivision. The ray tracer gets a simpler one. */
export function shape(key, cage, rounds = 2, scale = 0.35) {
  if (!shaped.has(key)) {
    const full = smooth(cage(), rounds, scale);
    full.userData = { key, simple: smooth(cage(), 0, scale) };
    shaped.set(key, full);
  }
  return shaped.get(key);
}
export const soft = (w, h, d, puff = 0) => shape(`soft${[w, h, d, puff].map((v) => v.toFixed(3))}`, () => cushion(w, h, d, puff));
/** A bent rod or cord. */
export const rod = (line, w, d = w, out = [0, 0, 1], rounds = 2) => shape(`rod${JSON.stringify([line.map((p) => p.map((v) => +v.toFixed(3))), w, d, out])}`, () => strand(line, () => [w, d], () => out), rounds);
const lathes = {};
/** Something round, like from a lathe. */
export const turned = (key, list, sides = 24) => lathes[key] || (lathes[key] = lathe(key, list, sides));
const lathe = (key, list, sides) => { const g = new LatheGeometry(list.map(([r, h]) => new Vector2(r, h)), sides); g.userData.key = `turned${key}`; g.userData.simple = new LatheGeometry(list.map(([r, h]) => new Vector2(r, h)), 8); return g; };
export const VASE = () => turned("vase", [[0, 0], [0.06, 0], [0.1, 0.1], [0.07, 0.2], [0.03, 0.27], [0.045, 0.32], [0.03, 0.31], [0, 0.2]], 28);
/** Tapered leg with a brass tip. */
export function leg(b, name, x, z, h, lean = 0) {
  b.add(name, rod([[0, 0.05, 0], [-lean * 0.5, h * 0.5, 0], [-lean, h, 0]], 0.021), x, 0, z);
  b.tube("brass", 0.0165, 0.013, 0.07, x, 0, z, 14);
}
/** For parts of something that is turned: gives the place in the room. */
const around = (x, z, turn) => { const s = Math.sin(turn), c = Math.cos(turn); return (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c]; };

export const SMALL = {
  mug(b, name, x, y, z, turn = 0) {
    b.add(name, turned("mug", [[0.0, 0.002], [0.034, 0.002], [0.039, 0.012], [0.041, 0.05], [0.042, 0.09], [0.0405, 0.093], [0.038, 0.09], [0.037, 0.05], [0.034, 0.01], [0, 0.008]], 28), x, y, z);
    b.tube("coffee", 0.0375, 0.0375, 0.002, x, y + 0.074, z, 22);
    b.add(name, rod([[0.036, 0.075, 0], [0.062, 0.076, 0], [0.071, 0.052, 0], [0.06, 0.026, 0], [0.036, 0.022, 0]], 0.007, 0.005), x, y, z, 0, turn);
    b.tube("mustard", 0.0424, 0.0422, 0.008, x, y + 0.058, z, 28, 0, 0, true);
  },
  pens(b, x, y, z, name = "aqua") {
    b.tube(name, 0.038, 0.034, 0.095, x, y, z, 22, 0, 0, true).tube(name, 0.034, 0.034, 0.004, x, y, z, 20);
    b.add("brass", new TorusGeometry(0.038, 0.0025, 8, 26), x, y + 0.095, z, Math.PI / 2);
    ["blue", "red", "yellow", "orange", "green"].forEach((pen, i) => b.tube(pen, 0.0042, 0.0042, 0.15, x + Math.sin(i * 1.3) * 0.02, y + 0.01, z + Math.cos(i * 1.3) * 0.02, 8, Math.cos(i * 1.3) * 0.16, -Math.sin(i * 1.3) * 0.16));
  },
  notes(b, x, y, z) {
    for (const [i, name] of ["yellow", "pink", "green"].entries()) b.box(name, 0.075, 0.012, 0.075, x + i * 0.05, y + (i === 1 ? 0.012 : 0), z + i * 0.03, 0, 0, i * 0.4);
  },
  photo(b, x, y, z, turn = 0) {
    b.box("brass", 0.17, 0.13, 0.012, x, y, z, 0.004, -0.2, turn).box("paper", 0.145, 0.105, 0.013, x, y + 0.0125, z, 0, -0.2, turn).box("sky", 0.12, 0.08, 0.0135, x, y + 0.025, z, 0, -0.2, turn).box("green", 0.12, 0.03, 0.014, x, y + 0.025, z, 0, -0.2, turn);
  },
  /** A telephone with a dial. */
  phone(b, x, y, z, turn = 0, name = "red") {
    const at = around(x, z, turn), put = (material, geometry, dx, dy, dz, rx = 0, ry = 0, rz = 0) => { const [px, pz] = at(dx, dz); b.add(material, geometry, px, y + dy, pz, rx, ry + turn, rz); };
    put(name, shape("phone", () => ({ points: [[-0.1, 0, -0.09], [0.1, 0, -0.09], [0.11, 0, 0.1], [-0.11, 0, 0.1], [-0.07, 0.1, -0.06], [0.07, 0.1, -0.06], [0.085, 0.045, 0.07], [-0.085, 0.045, 0.07]], faces: [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [2, 6, 7, 3], [1, 5, 6, 2], [3, 7, 4, 0]] }), 3), 0, 0, 0);
    const dial = new CylinderGeometry(0.046, 0.05, 0.01, 30);
    put("cream", dial, 0, 0.066, 0.027, 0.42);
    put("chrome", new CylinderGeometry(0.017, 0.017, 0.013, 20), 0, 0.068, 0.029, 0.42);
    for (let i = 0; i < 10; i++) { const a = i * 0.56 - 0.6, dx = Math.sin(a) * 0.033, dz = Math.cos(a) * 0.033; put("ink", new CylinderGeometry(0.0062, 0.0062, 0.003, 10), dx, 0.0725 - dz * 0.41, 0.029 + dz * 0.91, 0.42); }
    for (const side of [-1, 1]) put("chrome", new CapsuleGeometry(0.006, 0.02, 4, 8), side * 0.045, 0.1, -0.028);
    put(name, rod([[-0.105, 0.105, 0], [-0.08, 0.128, 0], [0, 0.139, 0], [0.08, 0.128, 0], [0.105, 0.105, 0]], 0.014, 0.012), 0, 0, -0.028);
    for (const side of [-1, 1]) put(name, turned("phone-end", [[0, 0], [0.028, 0], [0.03, 0.01], [0.018, 0.028], [0, 0.03]], 20), side * 0.104, 0.088, -0.028);
    const cord = Array.from({ length: 60 }, (_, i) => { const t = i / 59; return [-0.1 - Math.sin(t * Math.PI) * 0.06 + Math.cos(i * 1.6) * 0.009, 0.1 * (1 - t) ** 2 + 0.01 + Math.sin(i * 1.6) * 0.008, -0.03 - t * 0.06]; });
    put("ink", rod(cord, 0.0028, 0.0028, [0, 1, 0], 1), 0, 0, 0);
  },
  /** A waste basket of woven cane. */
  bin(b, x, z, full = true) {
    b.tube("oak", 0.125, 0.12, 0.02, x, 0, z, 24);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; b.tube("oak", 0.005, 0.005, 0.31, x + Math.sin(a) * 0.138, 0.01, z + Math.cos(a) * 0.138, 6, Math.cos(a) * 0.09, -Math.sin(a) * 0.09); }
    for (let i = 0; i < 9; i++) b.add(i % 4 === 2 ? "orange" : "sack", new TorusGeometry(0.125 + i * 0.0036, 0.008, 6, 30), x, 0.04 + i * 0.031, z, Math.PI / 2);
    b.add("oak", new TorusGeometry(0.155, 0.01, 8, 32), x, 0.32, z, Math.PI / 2);
    if (full) for (let i = 0; i < 7; i++) b.add("paper", new SphereGeometry(0.045, 7, 5), x + Math.sin(i * 2.4) * 0.065, 0.2 + noise(i) * 0.08, z + Math.cos(i * 2.4) * 0.065, i, i * 2, i * 3);
  },
  /** A round chair of bent wood. */
  chair(b, x, z, turn, name = "aqua") {
    const at = around(x, z, turn), put = (material, geometry, dx, dy, dz) => { const [px, pz] = at(dx, dz); b.add(material, geometry, px, dy, pz, 0, turn, 0); };
    put("oak", soft(0.44, 0.04, 0.42), 0, 0.44, 0);
    put(name, soft(0.4, 0.06, 0.38, 0.5), 0, 0.475, 0.005);
    for (const side of [-1, 1]) {
      put("oak", rod([[side * 0.2, 0, 0.2], [side * 0.18, 0.22, 0.185], [side * 0.165, 0.43, 0.165]], 0.017), 0, 0, 0);
      put("oak", rod([[side * 0.2, 0, -0.24], [side * 0.18, 0.4, -0.18], [side * 0.18, 0.62, -0.2], [side * 0.155, 0.87, -0.25]], 0.017), 0, 0, 0);
      put("oak", rod([[side * 0.06, 0.45, -0.18], [side * 0.06, 0.65, -0.2], [side * 0.05, 0.88, -0.255]], 0.009), 0, 0, 0);
    }
    put("oak", rod([[-0.17, 0.85, -0.235], [-0.08, 0.9, -0.262], [0.08, 0.9, -0.262], [0.17, 0.85, -0.235]], 0.014, 0.036, [0, 1, 0]), 0, 0, 0);
    put("oak", rod([[-0.17, 0.2, 0], [0, 0.2, 0.01], [0.17, 0.2, 0]], 0.009), 0, 0, 0);
  },
  papers(b, x, y, z, count, turn = 0) {
    for (let i = 0; i < count; i++) b.box("paper", 0.21, 0.0022, 0.297, x + noise(i, x) * 0.03, y + i * 0.0024, z + noise(i, z) * 0.02, 0, 0, turn + noise(i, 4) * 0.3 - 0.15);
    for (let i = 0; i < 9; i++) b.box("ink", 0.12 - noise(i, x) * 0.05, 0.0006, 0.004, x + 0.01, y + count * 0.0024 + 0.0004, z - 0.09 + i * 0.022, 0, 0, turn);
  },
  /** The lamp with the glass shade that every bank had. */
  banker(b, x, y, z, turn = 0, shade = "shade-green") {
    b.add("brass", turned("lamp-foot", [[0, 0], [0.085, 0], [0.085, 0.012], [0.05, 0.022], [0.018, 0.035], [0.011, 0.06], [0.015, 0.075], [0.009, 0.09], [0.009, 0.3], [0, 0.3]], 26), x, y, z);
    b.add("brass", rod([[-0.1, 0.33, 0], [-0.09, 0.29, 0], [0, 0.275, 0], [0.09, 0.29, 0], [0.1, 0.33, 0]], 0.006), x, y, z, 0, turn);
    const hood = shape("hood", () => { const points = [], faces = [], n = 9, m = 5; for (const r of [1, 0.88]) for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = ((i / (n - 1)) - 0.5) * 2.7; points.push([((k / (m - 1)) - 0.5) * 0.3, Math.cos(a) * 0.075 * r, Math.sin(a) * 0.085 * r]); } const at = (l, i, k) => l * n * m + i * m + k; for (let i = 0; i < n - 1; i++) for (let k = 0; k < m - 1; k++) { faces.push([at(0, i, k), at(0, i + 1, k), at(0, i + 1, k + 1), at(0, i, k + 1)], [at(1, i, k), at(1, i, k + 1), at(1, i + 1, k + 1), at(1, i + 1, k)]); } for (let i = 0; i < n - 1; i++) faces.push([at(0, i, 0), at(1, i, 0), at(1, i + 1, 0), at(0, i + 1, 0)], [at(0, i, m - 1), at(0, i + 1, m - 1), at(1, i + 1, m - 1), at(1, i, m - 1)]); for (let k = 0; k < m - 1; k++) faces.push([at(0, 0, k), at(0, 0, k + 1), at(1, 0, k + 1), at(1, 0, k)], [at(0, n - 1, k), at(1, n - 1, k), at(1, n - 1, k + 1), at(0, n - 1, k + 1)]); return { points, faces }; });
    b.add(shade, hood, x, y + 0.345, z, 0, turn);
    b.add("lamp-warm", new CapsuleGeometry(0.016, 0.16, 4, 10), x, y + 0.352, z, 0, turn, Math.PI / 2);
    b.add("brass", new SphereGeometry(0.009, 10, 8), x + 0.05, y + 0.2, z + 0.02).tube("brass", 0.0015, 0.0015, 0.08, x + 0.05, y + 0.205, z + 0.02, 5);
    b.light(x, y + 0.31, z, 0.24, 0.1, lampColor(2400), 28);
  },
  /** A radio with a wooden case. */
  radio(b, x, y, z, turn = 0) {
    const at = around(x, z, turn), put = (material, geometry, dx, dy, dz, rx = 0) => { const [px, pz] = at(dx, dz); b.add(material, geometry, px, y + dy, pz, rx, turn, 0); };
    const [mx, mz] = at(0, 0);
    b.box("walnut", 0.42, 0.24, 0.165, mx, y + 0.01, mz, 0.03, 0, turn);
    const box = (name, w, h, d, dx, dy, dz) => { const [px, pz] = at(dx, dz); b.box(name, w, h, d, px, y + dy, pz, 0.004, 0, turn); };
    box("sack", 0.2, 0.17, 0.01, -0.09, 0.045, 0.086);
    for (let i = 0; i < 7; i++) box("brass", 0.2, 0.004, 0.006, -0.09, 0.06 + i * 0.023, 0.092);
    box("radio-glow", 0.15, 0.06, 0.008, 0.11, 0.145, 0.086);
    for (let i = 0; i < 9; i++) box("ink", 0.002, 0.02, 0.003, 0.05 + i * 0.015, 0.165, 0.091);
    box("red", 0.003, 0.05, 0.004, 0.125, 0.15, 0.092);
    for (const dx of [0.065, 0.155]) put("cream", new CylinderGeometry(0.022, 0.025, 0.022, 22), dx, 0.09, 0.097, Math.PI / 2);
  },
  typewriter(b, x, y, z, turn = 0, name = "aqua") {
    const at = around(x, z, turn), put = (material, geometry, dx, dy, dz, rx = 0, rz = 0) => { const [px, pz] = at(dx, dz); b.add(material, geometry, px, y + dy, pz, rx, turn, rz); };
    const box = (material, w, h, d, dx, dy, dz, rx = 0) => { const [px, pz] = at(dx, dz); b.box(material, w, h, d, px, y + dy, pz, 0.004, rx, turn); };
    put(name, soft(0.34, 0.06, 0.34), 0, 0.035, 0);
    put(name, soft(0.34, 0.11, 0.17), 0, 0.1, -0.08);
    put("ink", new CylinderGeometry(0.022, 0.022, 0.38, 18), 0, 0.165, -0.11, 0, Math.PI / 2);
    for (const side of [-1, 1]) { const g = new CylinderGeometry(0.026, 0.026, 0.02, 18); put("cream", g, side * 0.2, 0.165, -0.11, 0, Math.PI / 2); put("ink", new CylinderGeometry(0.03, 0.03, 0.012, 20), side * 0.075, 0.158, -0.055); }
    box("paper", 0.21, 0.2, 0.002, 0, 0.165, -0.135, -0.18);
    for (let i = 0; i < 5; i++) box("ink", 0.14 - noise(i) * 0.05, 0.003, 0.001, -0.01, 0.22 + i * 0.022, -0.1375 - i * 0.004, -0.18);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 10; i++) put(row === 0 && i > 7 ? "orange" : "cream", new CylinderGeometry(0.0095, 0.0095, 0.006, 12), -0.122 + i * 0.0262 + row * 0.005, 0.098 - row * 0.012, 0.035 + row * 0.031);
    box("cream", 0.15, 0.008, 0.018, 0, 0.048, 0.155);
    box("chrome", 0.06, 0.008, 0.01, -0.2, 0.19, -0.08);
  },
  /** A chunky computer. It looks away from the south, to the person at the desk. Its middle is 1.01 high. */
  computer(b, x, z, turn, name) {
    const at = around(x, z, turn), put = (material, geometry, dx, y, dz) => { const [px, pz] = at(dx, dz); b.add(material, geometry, px, y, pz, 0, turn, 0); };
    const box = (material, w, h, d, dx, y, dz, round = 0.004) => { const [px, pz] = at(dx, dz); b.box(material, w, h, d, px, y, pz, round, 0, turn); };
    b.add(name, turned("screen-foot", [[0, 0], [0.125, 0], [0.125, 0.012], [0.07, 0.03], [0.055, 0.06], [0, 0.06]], 26), x, 0.745, z);
    box(name, 0.56, 0.45, 0.2, 0, 0.795, -0.07, 0.035);
    box(name, 0.47, 0.37, 0.2, 0, 0.82, 0.1, 0.04);
    box(name, 0.33, 0.25, 0.1, 0, 0.87, 0.215, 0.03);
    box("ink", 0.5, 0.385, 0.012, 0, 0.835, -0.168);
    for (const [w, h, dx, y] of [[0.53, 0.028, 0, 1.2], [0.53, 0.028, 0, 0.815], [0.028, 0.41, -0.251, 0.815], [0.028, 0.41, 0.251, 0.815]]) box(name, w, h, 0.03, dx, y, -0.175, 0.01);
    for (const [i, knob] of ["orange", "cream", "mustard"].entries()) put(knob, new SphereGeometry(0.0105, 12, 8), 0.12 + i * 0.035, 0.829, -0.19);
    put("led-amber", new SphereGeometry(0.005, 8, 6), -0.22, 0.829, -0.19);
    for (let i = 0; i < 11; i++) box("ink", 0.24, 0.006, 0.004, 0, 0.905 + i * 0.016, 0.2655, 0);
    box("brass", 0.475, 0.008, 0.205, 0, 1.135, 0.1, 0);
    box("brass", 0.475, 0.008, 0.205, 0, 1.118, 0.1, 0);
    box("brass", 0.08, 0.03, 0.004, 0.14, 1.03, 0.2015, 0);
  },
};

Object.assign(SMALL, {
  /** A silver candlestick with three candles. */
  candles(b, x, y, z) {
    b.add("silver", turned("candelabra", [[0, 0], [0.055, 0], [0.058, 0.01], [0.02, 0.028], [0.012, 0.05], [0.02, 0.075], [0.009, 0.1], [0.009, 0.2], [0.018, 0.215], [0, 0.22]], 24), x, y, z);
    for (const s of [-1, 1]) b.add("silver", rod([[0, 0.14, 0], [s * 0.03, 0.115, 0], [s * 0.075, 0.135, 0], [s * 0.08, 0.18, 0]], 0.0055), x, y, z).add("silver", turned("drip", [[0, 0], [0.017, 0.006], [0, 0.006]], 16), x + s * 0.08, y + 0.178, z);
    for (const [dx, h] of [[0, 0.215], [-0.08, 0.182], [0.08, 0.182]]) b.tube("ivory", 0.0078, 0.0085, 0.1, x + dx, y + h, z, 12).add("flame", turned("flame-small", [[0, 0], [0.005, 0.005], [0.0065, 0.012], [0.004, 0.024], [0, 0.034]], 12), x + dx, y + h + 0.102, z);
    b.light(x, y + 0.34, z, 0.1, 0.1, lampColor(2200), 60, true);
  },
  /** A lamp with a silk shade on a china foot. */
  tableLamp(b, x, y, z) {
    b.add("china", turned("ginger-jar", [[0, 0.02], [0.05, 0.02], [0.085, 0.09], [0.08, 0.15], [0.04, 0.2], [0.03, 0.22], [0, 0.22]], 30), x, y, z).add("brass", turned("jar-foot", [[0, 0], [0.065, 0], [0.065, 0.012], [0.05, 0.022], [0, 0.022]], 28), x, y, z).tube("brass", 0.006, 0.006, 0.12, x, y + 0.21, z, 10);
    b.tube("silk", 0.085, 0.15, 0.17, x, y + 0.29, z, 40, 0, 0, true).add("lamp-warm", new SphereGeometry(0.026, 14, 10), x, y + 0.36, z);
    for (const [r, h] of [[0.085, 0.46], [0.15, 0.29]]) b.add("brass", new TorusGeometry(r, 0.0032, 6, 40), x, y + h, z, Math.PI / 2);
    b.light(x, y + 0.29, z, 0.2, 0.2, lampColor(2500), 95).light(x, y + 0.47, z, 0.12, 0.12, lampColor(2500), 100, true);
  },
  roses(b, x, y, z) {
    b.add("cut-glass", turned("bowl", [[0, 0], [0.04, 0], [0.06, 0.03], [0.055, 0.07], [0.045, 0.085], [0.05, 0.1], [0.046, 0.1], [0, 0.02]], 26), x, y, z);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, r = 0.075 * Math.sqrt(i / 11), h = 0.15 + (1 - i / 11) * 0.05, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      b.add("leaf-green", rod([[0, 0.04, 0], [Math.sin(a) * r * 0.5, 0.1, Math.cos(a) * r * 0.5], [Math.sin(a) * r, h, Math.cos(a) * r]], 0.0025), x, y, z);
      for (let k = 0; k < 7; k++) { const q = k * 2.4, s = k * 0.0034; b.add(i % 3 ? "rose" : "ivory", shape(`rose${k}`, () => cushion(0.022 - k * 0.0013, 0.02, 0.008, 0.6), 1), px + Math.sin(q) * (0.004 + s * 0.7), y + h + 0.012 - s * 0.5, pz + Math.cos(q) * (0.004 + s * 0.7), 0.25 + k * 0.08, q, 0); }
      if (i % 2) b.add("leaf-green", shape("rose-leaf", () => cushion(0.04, 0.004, 0.02, 0.6), 1), px + Math.sin(a) * 0.02, y + h - 0.02, pz + Math.cos(a) * 0.02, 0.3, a, 0);
    }
  },
  /** A game of chess that nobody finished. */
  chess(b, x, y, z) {
    b.box("walnut", 0.42, 0.018, 0.42, x, y, z, 0.004);
    const size = 0.046;
    for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) b.box((i + k) % 2 ? "ivory" : "ebony", size, 0.003, size, x + (i - 3.5) * size, y + 0.0175, z + (k - 3.5) * size, 0);
    const pawn = turned("pawn", [[0, 0], [0.014, 0], [0.014, 0.005], [0.006, 0.012], [0.0045, 0.022], [0.009, 0.026], [0.0085, 0.034], [0, 0.04]], 16), king = turned("king", [[0, 0], [0.017, 0], [0.017, 0.007], [0.008, 0.016], [0.006, 0.04], [0.012, 0.046], [0.008, 0.05], [0.013, 0.068], [0.004, 0.072], [0.004, 0.08], [0, 0.082]], 18), rook = turned("rook", [[0, 0], [0.016, 0], [0.016, 0.006], [0.009, 0.014], [0.0085, 0.032], [0.013, 0.036], [0.013, 0.046], [0, 0.046]], 16);
    const put = (name, kind, i, k) => b.add(name, kind, x + (i - 3.5) * size, y + 0.0205, z + (k - 3.5) * size);
    for (const [i, k] of [[0, 6], [1, 6], [2, 5], [3, 4], [5, 6], [6, 5], [7, 6]]) put("ivory", pawn, i, k);
    for (const [i, k] of [[0, 1], [1, 2], [3, 3], [4, 2], [6, 1], [7, 1]]) put("ebony", pawn, i, k);
    for (const [i, k] of [[0, 7], [4, 7], [3, 5]]) put("ivory", i === 4 ? king : rook, i, k);
    for (const [i, k] of [[7, 0], [4, 0], [2, 3]]) put("ebony", i === 4 ? king : rook, i, k);
    put("ivory", pawn, 9.2, 5); put("ebony", pawn, 9.3, 3); put("ebony", rook, 9.1, 4);
  },
  /** Ink, a feather and a letter: for when the computer is down. */
  inkwell(b, x, y, z, turn = 0) {
    b.box("marble-dark", 0.26, 0.02, 0.12, x, y, z, 0.006, 0, turn);
    for (const s of [-1, 1]) { const px = x + Math.cos(turn) * s * 0.075, pz = z - Math.sin(turn) * s * 0.075; b.add("cut-glass", turned("ink-pot", [[0, 0], [0.026, 0], [0.028, 0.03], [0.02, 0.036], [0, 0.036]], 20), px, y + 0.02, pz).tube("ink", 0.022, 0.022, 0.02, px, y + 0.022, pz, 18).add("brass", turned("ink-lid", [[0, 0.018], [0.012, 0.014], [0.021, 0.004], [0.021, 0], [0, 0]], 20), px, y + 0.057, pz); }
    b.add("ivory", rod([[0, 0.03, 0], [0.02, 0.1, -0.01], [0.055, 0.2, -0.02], [0.1, 0.27, -0.02]], 0.0022, 0.013), x, y, z, 0, turn);
  },
});

export const VINTAGE = {
  /** A computer as big as a wardrobe, with two tape reels and lights that blink. */
  rack(b) {
    const name = "walnut", other = "walnut";
    b.box("dark-steel", 0.86, 0.06, 0.78, 0, 0, -0.04);
    b.box(name, 0.94, 2.05, 0.84, 0, 0.06, -0.04, 0.02);
    b.box(other, 0.945, 0.045, 0.845, 0, 1.0, -0.04, 0.004).box("brass", 0.945, 0.012, 0.847, 0, 0.98, -0.04, 0);
    b.box("brass", 0.82, 0.9, 0.012, 0, 1.12, 0.378, 0.004).box("ink", 0.79, 0.87, 0.014, 0, 1.135, 0.38, 0.004);
    for (const side of [-1, 1]) b.tube("chrome", 0.02, 0.02, 0.03, side * 0.19, 1.735, 0.4, 16, Math.PI / 2);
    b.box("cream", 0.3, 0.16, 0.03, 0, 1.2, 0.388, 0.008).tube("chrome", 0.022, 0.022, 0.03, -0.1, 1.265, 0.41, 14, Math.PI / 2).tube("chrome", 0.022, 0.022, 0.03, 0.1, 1.265, 0.41, 14, Math.PI / 2);
    // Lights and switches
    b.box("dark-steel", 0.76, 0.34, 0.012, 0, 0.58, 0.38, 0.004);
    const lights = ["led-amber", "led-red", "led-green", "led-blue", "led-amber"];
    for (let row = 0; row < 4; row++) for (let i = 0; i < 14; i++) { const n = noise(i + this.seed, row); if (n > 0.3) b.box(lights[Math.floor(noise(i, row + this.seed) * 5)], 0.024, 0.016, 0.006, -0.325 + i * 0.05, 0.75 + row * 0.036, 0.389, 0); else b.box("paint", 0.024, 0.016, 0.006, -0.325 + i * 0.05, 0.75 + row * 0.036, 0.389, 0); }
    for (let i = 0; i < 10; i++) b.box(i % 3 ? "cream" : "orange", 0.022, 0.05, 0.02, -0.31 + i * 0.069, 0.635, 0.39, 0.004, noise(i, this.seed) > 0.5 ? 0.35 : -0.35);
    for (const side of [-1, 1]) b.box(other, 0.4, 0.42, 0.012, side * 0.21, 0.12, 0.38, 0.006).box("chrome", 0.1, 0.018, 0.02, side * 0.21, 0.47, 0.392, 0.004);
  },
  /** A printer for paper that never ends. */
  cooler(b) {
    b.box("orange", 0.84, 0.95, 0.7, 0, 0.08, 0, 0.03).box("ink", 0.76, 0.08, 0.6, 0, 0, 0).box("cream", 0.88, 0.07, 0.74, 0, 1.02, 0, 0.02);
    b.box("ink", 0.6, 0.05, 0.12, 0, 1.075, -0.05, 0.01);
    for (let i = 0; i < 15; i++) b.box(i % 2 ? "paper" : "mint", 0.5, 0.0025, 0.026, 0, 1.115 + Math.sin(i * 0.22) * 0.13, -0.02 + i * 0.024, 0, 1.0 - i * 0.12);
    for (let i = 0; i < 12; i++) b.box(i % 2 ? "paper" : "mint", 0.5, 0.012, 0.3, noise(i) * 0.02, 0.1 + i * 0.012, 0.52, 0, 0, noise(i, 1) * 0.03);
    b.box("oak", 0.56, 0.1, 0.36, 0, 0, 0.52, 0.01);
    for (let i = 0; i < 6; i++) b.box(["led-green", "cream", "mustard", "aqua", "cream", "red"][i], 0.04, 0.02, 0.012, -0.28 + i * 0.06, 0.88, 0.355, 0.003);
  },
  /** Leather trunks with brass corners. */
  crate(b) {
    const trunk = (y, w, h, turn, name) => {
      b.box(name, w, h * 0.68, 0.46, 0, y, 0, 0.02, 0, turn).box(name, w + 0.005, h * 0.31, 0.465, 0, y + h * 0.69, 0, 0.03, 0, turn);
      const put = (material, sw, sh, sd, dx, dy, dz) => b.box(material, sw, sh, sd, dx * Math.cos(turn) + dz * Math.sin(turn), y + dy, dz * Math.cos(turn) - dx * Math.sin(turn), 0.004, 0, turn);
      for (const dx of [-0.24, 0.24]) put("walnut", 0.045, h + 0.004, 0.475, dx * w * 1.2, 0, 0);
      put("brass", w + 0.012, 0.012, 0.472, 0, h * 0.68, 0); put("brass", 0.07, 0.09, 0.02, 0, h * 0.6, 0.228);
      for (const sx of [-1, 1]) for (const dy of [0, h - 0.05]) put("brass", 0.055, 0.055, 0.06, sx * (w / 2 - 0.022), dy, 0.206);
    };
    trunk(0, 0.84, 0.44, 0.03, "leather");
    if (this.seed % 2) trunk(0.445, 0.66, 0.26, -0.07, "green-leather");
  },
  plant(b, w, leaf) {
    const pot = ["orange", "aqua", "mustard", "cream"][this.seed % 4];
    b.add(pot, turned("pot", [[0, 0.16], [0.17, 0.16], [0.2, 0.2], [0.225, 0.42], [0.225, 0.47], [0.2, 0.47], [0.19, 0.42]], 32));
    for (let i = 0; i < 4; i++) { const a = i * (Math.PI / 2) + 0.78; b.add("oak", rod([[0.21, 0, 0], [0.2, 0.15, 0], [0.225, 0.34, 0]], 0.014), 0, 0, 0, 0, a); }
    b.add("oak", new TorusGeometry(0.2, 0.012, 8, 32), 0, 0.17, 0, Math.PI / 2);
    b.add("soil", new CircleGeometry(0.19, 22), 0, 0.44, 0, -Math.PI / 2);
    for (let i = 0; i < 28; i++) {
      const kind = (i * 5 + this.seed) % 7, lean = 0.2 + (kind % 5) * 0.2;
      b.add("leaf", leaf(kind, lean), Math.sin(i * 2.4) * 0.04, 0.44 + noise(i, this.seed) * 0.42 * (1.1 - lean), Math.cos(i * 2.4) * 0.04, (noise(i, 3) - 0.5) * 0.2, i * 2.4 + noise(i, this.seed) * 0.6);
    }
    b.tube("walnut", 0.02, 0.03, 0.5, 0, 0.42, 0, 8);
  },
  /** A leather sofa with rolled arms and buttons. */
  sofa(b, w) {
    const name = "leather", long = w - 0.1, inner = long - 0.42, seats = Math.max(2, Math.round(inner / 0.68)), wide = inner / seats;
    b.add(name, soft(long - 0.06, 0.26, 0.78), 0, 0.25, 0);
    const roll = (points) => rod(points, 0.095, 0.095, [0, 0, 1]);
    b.add(name, soft(long, 0.5, 0.17), 0, 0.5, -0.34);
    b.add(name, roll([[-long / 2 + 0.03, 0.77, -0.35], [0, 0.785, -0.35], [long / 2 - 0.03, 0.77, -0.35]]));
    for (const side of [-1, 1]) {
      b.add(name, soft(0.17, 0.56, 0.78), side * (long / 2 - 0.09), 0.42, 0.01);
      b.add(name, shape("sofa-arm", () => strand([[0, 0, -0.42], [0, 0.005, 0], [0, 0, 0.42]], () => [0.1, 0.09], () => [0, 1, 0], 8)), side * (long / 2 - 0.07), 0.71, 0);
      b.add("brass", new SphereGeometry(0.018, 14, 10), side * (long / 2 - 0.07), 0.71, 0.415);
      for (let i = 0; i < 9; i++) b.add("brass", new SphereGeometry(0.0085, 8, 6), side * (long / 2 - 0.16), 0.17 + i * 0.058, 0.4).add("brass", new SphereGeometry(0.0085, 8, 6), side * (long / 2 - 0.02), 0.17 + i * 0.058, 0.4);
      for (const z of [-0.3, 0.32]) b.add("walnut", turned("sofa-foot", [[0, 0], [0.028, 0], [0.04, 0.03], [0.03, 0.08], [0.045, 0.12], [0, 0.12]], 18), side * (long / 2 - 0.12), 0, z);
    }
    const columns = Math.round(inner / 0.17) & ~1;
    b.add(name, tufted(inner + 0.06, 0.36, columns, 4, { thick: 0.13, deep: 0.06 }), 0, 0.5, -0.27, -0.12);
    for (const [x, y] of buttons(inner + 0.06, 0.36, columns, 4)) b.add("brass", new SphereGeometry(0.0095, 10, 8), x, 0.5 + y, -0.193 - y * 0.12);
    for (let i = 0; i < seats; i++) b.add(name, soft(wide + 0.02, 0.17, 0.66, 0.35), -inner / 2 + wide * (i + 0.5), 0.42, 0.07);
    b.add("mustard-cloth", soft(0.42, 0.4, 0.16, 0.5), -inner / 2 + 0.2, 0.68, 0.0, -0.35, 0.3, 0.12);
    b.add("aqua-cloth", soft(0.36, 0.34, 0.15, 0.5), inner / 2 - 0.2, 0.66, 0.02, -0.3, -0.35, -0.1);
  },
  /** A wing chair for reading at the fire. */
  armchair(b) {
    const name = "green-leather";
    b.add(name, soft(0.76, 0.24, 0.72), 0, 0.29, 0.02).add(name, soft(0.54, 0.16, 0.62, 0.4), 0, 0.46, 0.06).add(name, soft(0.68, 0.86, 0.17, 0.05), 0, 0.78, -0.3, -0.14);
    for (const side of [-1, 1]) {
      b.add(name, soft(0.13, 0.36, 0.66), side * 0.33, 0.52, 0.03).add(name, shape("chair-arm", () => strand([[0, 0, -0.3], [0, 0.005, 0], [0, 0, 0.36]], () => [0.075, 0.07], () => [0, 1, 0], 8)), side * 0.34, 0.69, 0);
      b.add(name, soft(0.09, 0.46, 0.3, 0.1), side * 0.325, 0.95, -0.2, -0.14, side * -0.18);
      for (const z of [-0.26, 0.3]) b.add("walnut", rod([[0, 0, 0], [0, 0.1, 0], [0, 0.18, 0]], 0.02), side * 0.29, 0, z);
      for (let i = 0; i < 7; i++) b.add("brass", new SphereGeometry(0.008, 8, 6), side * 0.33, 0.38 + i * 0.045, 0.372);
    }
    b.add(name, tufted(0.56, 0.62, 4, 4, { thick: 0.11, deep: 0.05 }), 0, 0.54, -0.255, -0.14);
    for (const [x, y] of buttons(0.56, 0.62, 4, 4)) b.add("brass", new SphereGeometry(0.0095, 10, 8), x, 0.54 + y, -0.19 - y * 0.14);
    b.add("orange-cloth", soft(0.36, 0.34, 0.14, 0.5), 0.02, 0.67, -0.12, -0.3, 0, 0.1);
  },
  coffee(b) {
    b.box("oak", 0.92, 0.72, 0.72, 0, 0.14, 0, 0.012);
    for (const x of [-0.4, 0.4]) for (const z of [-0.3, 0.3]) leg(b, "oak", x, z, 0.16, 0);
    b.box("oak", 0.96, 0.04, 0.78, 0, 0.86, 0).top("oak-top", 0.93, 0.75, 0, 0.9005, 0);
    for (const [i, x] of [-0.225, 0.225].entries()) b.box(i ? "aqua" : "mustard", 0.42, 0.66, 0.02, x, 0.17, 0.365).add("brass", new SphereGeometry(0.018, 16, 12), x * 0.25, 0.55, 0.385);
    // A percolator, a tin and cups
    b.add("chrome", turned("percolator", [[0, 0], [0.085, 0], [0.09, 0.02], [0.07, 0.16], [0.055, 0.22], [0.06, 0.24], [0.045, 0.27], [0.012, 0.29], [0.016, 0.31], [0, 0.315]], 30), -0.22, 0.9005, -0.06);
    b.add("ink", rod([[0.062, 0.2, 0], [0.13, 0.19, 0], [0.13, 0.1, 0], [0.085, 0.05, 0]], 0.011), -0.22, 0.9, -0.06, 0, 2.6);
    b.add("chrome", rod([[0.075, 0.09, 0], [0.12, 0.13, 0], [0.145, 0.2, 0]], 0.012), -0.22, 0.9, -0.06, 0, -0.6);
    b.tube("orange", 0.055, 0.055, 0.14, 0.02, 0.9, -0.22, 26).tube("cream", 0.0555, 0.0555, 0.05, 0.02, 0.945, -0.22, 26, 0, 0, true).tube("brass", 0.057, 0.057, 0.016, 0.02, 1.04, -0.22, 26);
    [["red", 0.12, 0.08, 0.4], ["cream", 0.25, 0.17, -0.6], ["aqua", 0.33, -0.02, 0.2], ["mustard", 0.2, -0.16, 1.4]].forEach(([name, x, z, turn]) => SMALL.mug(b, name, x, 0.9005, z, turn));
    b.add("cream", turned("plate", [[0, 0.004], [0.06, 0.004], [0.1, 0.018], [0.1, 0.021], [0.06, 0.009], [0, 0.009]], 30), -0.18, 0.9005, 0.2);
    for (let i = 0; i < 4; i++) b.add("cookie", new TorusGeometry(0.022, 0.011, 8, 18), -0.2 + (i % 2) * 0.045, 0.921 + Math.floor(i / 3) * 0.012, 0.18 + Math.floor(i / 2) * 0.04, Math.PI / 2);
  },
  table(b, w) {
    b.add("oak", soft(w - 0.02, 0.05, 0.92), 0, 0.735, 0);
    b.top("oak-top", w - 0.3, 0.7, 0, 0.7625, 0);
    for (const x of [-1, 1]) for (const z of [-0.32, 0.32]) leg(b, "oak", x * (w / 2 - 0.12), z, 0.72, x * 0.05);
    SMALL.chair(b, -0.35, 0.55, Math.PI + 0.1, "orange-cloth");
    SMALL.chair(b, 0.4, -0.58, -0.2, "aqua-cloth");
    for (const side of [-1, 1]) b.box("paper", 0.2, 0.012, 0.29, -0.35 + side * 0.1, 0.763, 0.05, 0.004, 0, 0, side * 0.05);
    for (const side of [-1, 1]) for (let i = 0; i < 11; i++) b.box("ink", 0.14, 0.0006, 0.004, -0.35 + side * 0.1, 0.7765, -0.06 + i * 0.021, 0, 0, 0, side * 0.05);
    SMALL.mug(b, "red", 0.62, 0.7625, 0.25, 0.8);
    for (let i = 0; i < 3; i++) b.box(`book-${(this.seed + i * 3) % 8}`, 0.3, 0.045, 0.22, 0.38, 0.763 + i * 0.046, 0.12, 0.004, 0, i * 0.3 - 0.2);
    SMALL.banker(b, 0.02, 0.7625, -0.22, 0, this.seed % 2 ? "shade-green" : "shade-amber");
    if (this.seed % 2) SMALL.radio(b, 0.6, 0.7625, -0.2, -0.35);
  },
  /** A tall lamp with a silk shade. */
  lamp(b) {
    b.add("brass", turned("tall-lamp", [[0, 0], [0.15, 0], [0.15, 0.015], [0.05, 0.04], [0.022, 0.1], [0.032, 0.16], [0.014, 0.24], [0.013, 0.8], [0.03, 0.86], [0.013, 0.92], [0.012, 1.5], [0, 1.5]], 26));
    b.tube("silk", 0.15, 0.25, 0.28, 0, 1.42, 0, 40, 0, 0, true).add("lamp-warm", new SphereGeometry(0.045, 16, 12), 0, 1.55, 0);
    for (const [r, y] of [[0.15, 1.7], [0.25, 1.42]]) b.add("brass", new TorusGeometry(r, 0.005, 8, 44), 0, y, 0, Math.PI / 2);
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; b.tube("gold-cloth", 0.004, 0.005, 0.04, Math.sin(a) * 0.25, 1.38, Math.cos(a) * 0.25, 5); }
    b.light(0, 1.4, 0, 0.36, 0.36, lampColor(2500), 40).light(0, 1.72, 0, 0.2, 0.2, lampColor(2500), 50, true);
  },
  /** Drawers with cards, like in a library. */
  cabinet(b) {
    const name = "oak", tall = 1.5;
    b.box(name, 0.97, tall, 0.62, 0, 0.16, -0.12, 0.012).box(name, 1.0, 0.04, 0.68, 0, tall + 0.16, -0.11, 0.01);
    for (const x of [-0.42, 0.42]) for (const z of [-0.36, 0.12]) leg(b, name, x, z, 0.18, 0);
    for (let row = 0; row < 7; row++) for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.312, y = 0.2 + row * 0.207;
      b.box("walnut", 0.29, 0.185, 0.022, x, y, 0.198, 0.008);
      b.box("brass", 0.12, 0.05, 0.005, x, y + 0.1, 0.21, 0).box("paper", 0.104, 0.036, 0.006, x, y + 0.107, 0.2105, 0);
      b.add("brass", new SphereGeometry(0.0125, 14, 10), x, y + 0.055, 0.222);
    }
    const top = tall + 0.2, n = noise(this.seed);
    if (n > 0.66) { b.box("cardboard", 0.4, 0.24, 0.36, 0.1, top, -0.12, 0.01, 0, 0.1).box("orange", 0.402, 0.05, 0.362, 0.1, top + 0.08, -0.12, 0.004, 0, 0.1); } else if (n > 0.33) for (let i = 0; i < 6; i++) b.box(`book-${(i + this.seed) % 8}`, 0.05, 0.24 + noise(i) * 0.05, 0.19, -0.3 + i * 0.056, top, -0.12, 0.004, 0, 0, i === 5 ? 0.15 : 0);
    else b.add("aqua", VASE(), 0.1, top, -0.12);
  },
  bench(b, w) {
    b.add("oak", soft(w - 0.06, 0.05, 0.46), 0, 0.38, 0);
    const n = Math.round((w - 0.1) / 0.72), wide = (w - 0.12) / n;
    for (let i = 0; i < n; i++) b.add("leather", soft(wide, 0.09, 0.42, 0.35), -(w - 0.12) / 2 + wide * (i + 0.5), 0.445, 0);
    for (const x of [-1, 1]) for (const z of [-0.16, 0.16]) leg(b, "oak", x * (w / 2 - 0.25), z, 0.38, x * 0.06);
  },
  reception(b, w) {
    b.box("oak", w - 0.1, 1.05, 0.5, 0, 0, 0.2, 0.015);
    // Round slats, and a stripe in three colors
    for (let i = 0; i < 44; i++) b.tube("oak", 0.03, 0.03, 0.72, -w / 2 + 0.12 + i * ((w - 0.24) / 43), 0.1, 0.45, 14);
    b.box("walnut", w - 0.06, 0.16, 0.07, 0, 0.84, 0.43, 0.012).box("brass", w - 0.05, 0.012, 0.072, 0, 0.83, 0.43, 0).box("brass", w - 0.05, 0.012, 0.072, 0, 0.995, 0.43, 0);
    for (let i = 0; i < 5; i++) b.box("walnut", 0.13, 0.95, 0.09, (i / 4 - 0.5) * (w - 0.2), 0.06, 0.43, 0.012).add("brass", turned("rosette", [[0, 0.012], [0.02, 0.012], [0.03, 0.004], [0.04, 0.006], [0.042, 0], [0, 0]], 24), (i / 4 - 0.5) * (w - 0.2), 0.92, 0.476, Math.PI / 2);
    b.box("ink", w - 0.2, 0.09, 0.05, 0, 0, 0.43, 0);
    b.box("marble-dark", w, 0.05, 0.66, 0, 1.05, 0.17, 0.015).top("marble-top", w - 0.03, 0.63, 0, 1.1005, 0.17);
    b.box("oak", w - 0.1, 0.04, 0.45, 0, 0.74, -0.25);
    SMALL.typewriter(b, -0.85, 0.78, -0.24, Math.PI, "aqua");
    SMALL.phone(b, 0.72, 1.1005, 0.12, 0.2, "red");
    SMALL.pens(b, 0.42, 1.1005, 0.36, "orange");
    SMALL.notes(b, 0.3, 1.1005, 0.0);
    for (let i = 0; i < 4; i++) b.box(["aqua", "orange", "mustard", "red"][i], 0.1, 0.2, 0.004, -1.25 + i * 0.13, 1.105, 0.3, 0, -0.25).box("paper", 0.08, 0.05, 0.005, -1.25 + i * 0.13, 1.22, 0.286, 0, -0.25);
    b.box("oak", 0.55, 0.05, 0.05, -1.055, 1.1005, 0.31, 0.004);
    b.add("brass", turned("bell", [[0, 0.052], [0.02, 0.05], [0.042, 0.035], [0.05, 0.012], [0.05, 0.008], [0, 0.008]], 28), 1.12, 1.1005, 0.3).tube("walnut", 0.055, 0.055, 0.008, 1.12, 1.1005, 0.3, 28).add("brass", new SphereGeometry(0.008, 12, 8), 1.12, 1.16, 0.3);
    SMALL.banker(b, 1.05, 1.1005, 0.02, 0.1, "shade-amber");
    b.add("bronze", VASE(), -0.62, 1.1005, 0.1);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.05 + noise(i) * 0.06, h = 0.44 + noise(i, 2) * 0.14; b.add("leaf-green", rod([[0, 0.25, 0], [Math.sin(a) * r * 0.4, 0.36, Math.cos(a) * r * 0.4], [Math.sin(a) * r, h, Math.cos(a) * r]], 0.0035), -0.62, 1.1005, 0.1); for (let k = 0; k < 6; k++) b.add(["red", "ivory", "red"][i % 3], soft(0.036, 0.012, 0.022, 0.4), -0.62 + Math.sin(a) * r + Math.sin(k * 1.047) * 0.021, 1.1005 + h, 0.1 + Math.cos(a) * r + Math.cos(k * 1.047) * 0.021, 0, k * 1.047 - Math.PI / 2, 0.25); b.add("mustard", new SphereGeometry(0.0115, 12, 8), -0.62 + Math.sin(a) * r, 1.1045 + h, 0.1 + Math.cos(a) * r); }
    b.box("oak", 0.42, 0.05, 0.32, -0.15, 1.1, 0.2);
  },
  /** Its fire moves: see "flames" in world.js. */
  fireplace(b, w) {
    b.box("marble", w - 0.1, 1.15, 0.42, 0, 0, -0.28, 0.01).box("ink", 0.9, 0.78, 0.02, 0, 0.08, -0.065, 0);
    for (const side of [-1, 1]) b.box("marble", (w - 0.95) / 2, 1.15, 0.2, side * (w / 2 - 0.05 - (w - 0.95) / 4), 0, -0.0, 0.01);
    b.box("marble", w - 0.1, 0.3, 0.2, 0, 0.85, 0, 0.01).box("marble", w, 0.08, 0.62, 0, 0, 0.17, 0.012);
    b.add("oak", soft(w + 0.1, 0.1, 0.52), 0, 1.2, -0.16);
    for (const x of [-0.25, 0.25]) b.tube("ink", 0.012, 0.012, 0.34, x, 0.0, -0.02, 10, Math.PI / 2);
    for (const [x, y, z, t] of [[-0.02, 0.16, 0, 0.1], [0.04, 0.17, 0.08, -0.12], [0, 0.26, 0.04, 0.3]]) b.add("walnut", new CylinderGeometry(0.05, 0.055, 0.6, 12), x, y, z, 0, t, Math.PI / 2);
    for (let i = 0; i < 14; i++) b.add("ember", new SphereGeometry(0.016 + noise(i) * 0.012, 7, 5), -0.3 + noise(i, 1) * 0.6, 0.095, -0.03 + noise(i, 2) * 0.13);
    b.light(0, 0.4, 0.12, 0.7, 0.5, "#ff9447", 46, false, -Math.PI / 2);
    // On the mantelpiece
    for (const x of [-0.75, 0.75]) b.add("brass", turned("candle", [[0, 0], [0.045, 0], [0.045, 0.01], [0.012, 0.03], [0.01, 0.13], [0.022, 0.15], [0, 0.15]], 22), x, 1.25, -0.16).tube("cream", 0.011, 0.012, 0.15, x, 1.4, -0.16, 14).add("lamp-warm", new SphereGeometry(0.011, 10, 8), x, 1.572, -0.16);
    for (let i = 0; i < 5; i++) b.box(`book-${(i * 3) % 8}`, 0.045, 0.21 + noise(i) * 0.04, 0.16, -0.5 + i * 0.05, 1.25, -0.16, 0.004, 0, 0, i === 4 ? 0.2 : 0);
    b.add("orange", VASE(), 0.42, 1.25, -0.16);
    b.tube("brass", 0.07, 0.07, 0.25, w / 2 - 0.1, 0.08, 0.36, 24, 0, 0, true);
    for (let i = 0; i < 3; i++) b.tube("ink", 0.006, 0.006, 0.6, w / 2 - 0.13 + i * 0.03, 0.09, 0.36, 8, 0.05, i * 0.06 - 0.06);
  },
  /** A sideboard with a record player. */
  console(b, w) {
    b.box("oak", w - 0.04, 0.5, 0.48, 0, 0.2, -0.2, 0.03);
    for (const x of [-1, 1]) for (const z of [-0.36, 0]) leg(b, "oak", x * (w / 2 - 0.16), z, 0.2, x * 0.05);
    for (let i = 0; i < 26; i++) b.box("walnut", 0.018, 0.4, 0.012, -w / 2 + 0.12 + i * 0.028, 0.25, 0.055, 0.004);
    for (const [i, name] of ["orange", "cream", "aqua"].entries()) b.box(name, (w - 1.0) * 0.98, 0.115, 0.02, w / 2 - 0.09 - (w - 1.0) / 2, 0.265 + i * 0.13, 0.052, 0.006).add("brass", new SphereGeometry(0.012, 12, 8), w / 2 - 0.09 - (w - 1.0) / 2, 0.325 + i * 0.13, 0.072);
    b.box("walnut", 0.5, 0.09, 0.38, -0.45, 0.7, -0.2, 0.01).tube("chrome", 0.155, 0.155, 0.012, -0.5, 0.79, -0.2, 40).tube("ink", 0.15, 0.15, 0.006, -0.5, 0.802, -0.2, 40).tube("orange", 0.05, 0.05, 0.007, -0.5, 0.802, -0.2, 28).tube("chrome", 0.004, 0.004, 0.02, -0.5, 0.8, -0.2, 8);
    b.add("chrome", rod([[0.2, 0.83, -0.14], [0.19, 0.835, 0], [0.13, 0.825, 0.09], [0.075, 0.818, 0.1]], 0.005), -0.45, 0, -0.2).tube("chrome", 0.022, 0.022, 0.04, -0.25, 0.79, -0.34, 16);
    for (let i = 0; i < 9; i++) b.box(["red", "mustard", "aqua", "cream", "orange", "pink"][i % 6], 0.012, 0.31, 0.31, 0.12 + i * 0.022, 0.7, -0.2, 0, 0, 0, -0.1);
    b.add("bronze", VASE(), 0.62, 0.7, -0.2);
  },
  /** A tall clock. The pendulum moves: see world.js. */
  clock(b) {
    b.box("walnut", 0.56, 0.42, 0.38, 0, 0, -0.27, 0.015).box("walnut", 0.6, 0.06, 0.42, 0, 0.42, -0.27, 0.01).box("walnut", 0.4, 0.98, 0.28, 0, 0.48, -0.3, 0.01);
    b.box("walnut", 0.56, 0.56, 0.36, 0, 1.46, -0.28, 0.015).box("walnut", 0.62, 0.05, 0.42, 0, 1.44, -0.27, 0.01).box("walnut", 0.62, 0.06, 0.42, 0, 2.0, -0.27, 0.01);
    for (const side of [-1, 1]) b.add("walnut", rod([[side * 0.27, 0, 0], [side * 0.22, 0.1, 0], [side * 0.08, 0.13, 0], [side * 0.05, 0.07, 0]], 0.022), 0, 2.05, -0.1).tube("brass", 0.016, 0.016, 0.5, side * 0.245, 1.49, -0.085, 16);
    b.add("brass", new SphereGeometry(0.03, 18, 12), 0, 2.13, -0.1).box("sack", 0.3, 0.86, 0.01, 0, 0.54, -0.156, 0).box("brass", 0.32, 0.88, 0.008, 0, 0.53, -0.16, 0);
    for (const x of [-0.08, 0.08]) b.tube("brass", 0.022, 0.022, 0.2, x, 0.86 + x, -0.13, 16).tube("brass", 0.002, 0.002, 0.6, x, 1.0, -0.13, 5);
  },
  board(b, w) {
    for (const side of [-1, 1]) leg(b, "oak", side * (w / 2 - 0.05), 0.2, 2, 0);
    b.box("oak", w, 1.24, 0.05, 0, 0.72, 0.2, 0.015);
    b.box("cork", w - 0.12, 1.12, 0.02, 0, 0.78, 0.225, 0);
  },
};
