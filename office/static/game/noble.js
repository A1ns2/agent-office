// The old money part of the office: built-in bookcases with arches, crystal chandeliers, curtains, tufted
// leather, persian rugs and marble. Every object stands with its middle at 0, 0 and its front to the south.

import { BufferAttribute, BufferGeometry, ConeGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry } from "../vendor/three.js";
import { lampColor } from "./light.js";
import { rings } from "./shapes.js";
import { SMALL, VASE, rod, shape, turned } from "./vintage.js";

const noise = (x, y = 0) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

const sheets = new Map();
/** A bent sheet. place(u, v) gives [x, y, z] for u and v from 0 to 1. The ray tracer gets a simpler one. */
export function sheet(key, columns, rows, place, scale = 1) {
  if (!sheets.has(key)) {
    const make = (n, m) => {
      const points = new Float32Array((n + 1) * (m + 1) * 3), uv = new Float32Array((n + 1) * (m + 1) * 2), index = [];
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
        const k = j * (n + 1) + i, p = place(i / n, j / m);
        points.set(p, k * 3);
        uv.set([(p[0] + p[2]) / scale, p[1] / scale], k * 2);
        if (i < n && j < m) index.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1);
      }
      const result = new BufferGeometry();
      result.setAttribute("position", new BufferAttribute(points, 3));
      result.setAttribute("uv", new BufferAttribute(uv, 2));
      result.setIndex(index);
      result.computeVertexNormals();
      return result;
    };
    const full = make(columns, rows);
    full.userData = { key: `sheet${key}`, simple: make(Math.min(columns, 10), Math.min(rows, 4)) };
    sheets.set(key, full);
  }
  return sheets.get(key);
}

/** The wall above an arch. r: half as wide as the opening, rise: how high the arch is, top: how much wall is above it. */
const above = (r, rise, top) => sheet(`above${[r, rise, top]}`, 28, 1, (u, v) => { const a = Math.PI * (1 - u), y = Math.sin(a) * rise; return [Math.cos(a) * r, y + (rise + top - y) * v, 0]; });
/** The inside of an arch. */
const inside = (r, rise, deep) => sheet(`inside${[r, rise, deep]}`, 28, 1, (u, v) => { const a = Math.PI * (1 - u); return [Math.cos(a) * r, Math.sin(a) * rise, -deep * v]; });
const bow = (r, rise, thick, deep = thick) => rod([[-r, -0.02, 0], ...Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1 - (i + 0.5) / 13); return [Math.cos(a) * r, Math.sin(a) * rise, 0]; }), [r, -0.02, 0]], thick, deep, [0, 0, 1], 1);

/** An arch in a wall, with its bottom corners at y. */
export function arch(b, name, x, y, z, r, rise, top, deep = 0) {
  b.add(name, above(r, rise, top), x, y, z);
  if (deep) b.add(name, inside(r, rise, deep), x, y, z);
  b.add(name, bow(r - 0.012, rise - 0.012, 0.02, 0.016), x, y, z + 0.004);
}

/** Leather with folds and buttons. Its back lies at z = 0. */
export function tufted(w, h, columns, rows, { thick = 0.09, deep = 0.045, bend = 0, taper = 0 } = {}) {
  return sheet(`tuft${[w, h, columns, rows, thick, deep, bend, taper]}`, columns * 12, rows * 12, (u, v) => {
    const a = (u * columns + v * rows) / 2, c = (u * columns - v * rows) / 2, fold = Math.sqrt(Math.abs(Math.sin(a * Math.PI) * Math.sin(c * Math.PI)));
    const edge = Math.min(1, Math.min(u, 1 - u) * columns * 1.5) * Math.min(1, Math.min(v, 1 - v) * rows * 1.5), s = u * 2 - 1, wide = 1 - taper * (1 - v);
    return [s * (w / 2) * wide, v * h - Math.abs(s) ** 5 * 0.05 * h * v, (thick - deep + deep * fold) * Math.sqrt(1 - (1 - edge) ** 2) + bend * s * s];
  }, 0.12);
}
/** A flat shape with an outline (x, z), like the case of a piano. */
function slab(key, outline, high) {
  if (sheets.has(key)) return sheets.get(key);
  // Round off the outline
  const line = [];
  for (let i = 0; i < outline.length; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => outline[(i + k + outline.length) % outline.length]), sharp = i < 1 || i === outline.length - 1;
    for (let k = 0; k < (sharp ? 1 : 5); k++) { const t = k / 5; line.push([0, 1].map((c) => (i < 2 && k === 0 ? p1[c] : 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t)))); }
  }
  const points = [], uv = [], n = line.length, middle = [line.reduce((s, p) => s + p[0], 0) / n, line.reduce((s, p) => s + p[1], 0) / n];
  const add = (a, b, c) => { for (const p of [a, b, c]) { points.push(...p); uv.push(p[0] + p[1], p[2]); } };
  let around = 0;
  for (let i = 0; i < n; i++) around += line[i][0] * line[(i + 1) % n][1] - line[(i + 1) % n][0] * line[i][1];
  if (around > 0) line.reverse();
  for (let i = 0; i < n; i++) {
    const [a, b] = [line[i], line[(i + 1) % n]], A = [a[0], 0, a[1]], B = [b[0], 0, b[1]], C = [b[0], high, b[1]], D = [a[0], high, a[1]];
    add(A, B, C); add(A, C, D);
    add(D, C, [middle[0], high, middle[1]]); add(B, A, [middle[0], 0, middle[1]]);
  }
  const result = new BufferGeometry();
  result.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  result.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  result.computeVertexNormals();
  result.userData = { key: `slab${key}` };
  sheets.set(key, result);
  return result;
}
/** Where the buttons go. */
export const buttons = (w, h, columns, rows) => {
  const list = [];
  for (let j = 1; j < rows; j++) for (let i = 1; i < columns; i++) if ((i + j) % 2 === 0) list.push([(i / columns - 0.5) * w, (j / rows) * h]);
  return list;
};

const CHEST = () => shape("bust-chest", () => rings([[0.09, 0.03, 0.03], [0.1, 0.075, 0.055], [0.14, 0.13, 0.075], [0.2, 0.155, 0.08], [0.235, 0.135, 0.07], [0.255, 0.05, 0.05], [0.29, 0.04, 0.043, 0, 0.006], [0.34, 0.038, 0.042, 0, 0.01]], 10), 2, 0.3);
const HEAD = () => shape("bust-head", () => rings([[0.295, 0.012, 0.012, 0, 0.045], [0.3, 0.036, 0.034, 0, 0.034], [0.325, 0.058, 0.062, 0, 0.02], [0.365, 0.067, 0.083, 0, 0.012], [0.405, 0.069, 0.088, 0, 0.004], [0.44, 0.06, 0.077, 0, 0], [0.462, 0.034, 0.045, 0, -0.002], [0.468, 0.01, 0.012]], 12), 2, 0.3);
/** The marble head of somebody from long ago. */
export function bust(b, x, y, z, turn = 0) {
  b.add("marble-dark", turned("bust-foot", [[0, 0], [0.062, 0], [0.062, 0.018], [0.04, 0.032], [0.03, 0.065], [0.045, 0.1], [0, 0.1]], 26), x, y, z);
  b.add("marble", CHEST(), x, y, z, 0, turn).add("marble", HEAD(), x, y, z, 0, turn);
  const at = (dx, dz) => [x + dx * Math.cos(turn) + dz * Math.sin(turn), z - dx * Math.sin(turn) + dz * Math.cos(turn)];
  const put = (geometry, dx, dy, dz, rx = 0, name = "marble") => { const [px, pz] = at(dx, dz); b.add(name, geometry, px, y + dy, pz, rx, turn); };
  put(shape("bust-nose", () => rings([[-0.004, 0.012, 0.016], [0.01, 0.011, 0.016], [0.045, 0.006, 0.006]], 6), 2), 0, 0.358, 0.082, -0.12);
  for (const side of [-1, 1]) {
    put(rod([[side * 0.009, 0, 0.004], [side * 0.026, 0.005, 0.002], [side * 0.045, -0.001, -0.012]], 0.0065), 0, 0.404, 0.078);
    put(new SphereGeometry(0.0105, 14, 10), side * 0.0255, 0.389, 0.0705);
    put(new SphereGeometry(0.0125, 10, 8), side * 0.0665, 0.378, 0.0);
  }
  put(rod([[-0.017, 0, -0.005], [0, 0.0015, 0.002], [0.017, 0, -0.005]], 0.0048), 0, 0.341, 0.0755);
  put(rod([[-0.012, 0, -0.003], [0, -0.001, 0.002], [0.012, 0, -0.003]], 0.005), 0, 0.331, 0.0735);
  // Curls, and a cloth over the shoulder
  for (let i = 0; i < 64; i++) { const a = i * 2.4, t = i / 63, h = 0.385 + t * 0.083, r = 0.071 * Math.sqrt(1 - Math.max(0, (t - 0.25) / 0.78) ** 2); if (Math.cos(a) < 0.25 || h > 0.428) put(new SphereGeometry(0.0145, 8, 6), Math.sin(a) * r, h, Math.cos(a) * r * 1.22 + 0.002); }
  for (let i = 0; i < 4; i++) put(rod([[-0.13 + i * 0.016, 0.12 + i * 0.014, 0.02], [-0.06, 0.13 + i * 0.022, 0.066], [0.03, 0.17 + i * 0.02, 0.068], [0.115, 0.226 + i * 0.006, 0.02]], 0.007), 0, 0, 0.006);
}

/** A crystal chandelier. y is the ceiling. */
export function chandelier(b, x, z, y, color, strength) {
  const arms = 8, r = 0.4, low = y - 0.98;
  b.tube("brass", 0.075, 0.05, 0.035, x, y - 0.035, z, 28).tube("brass", 0.006, 0.006, 0.3, x, y - 0.32, z, 8);
  for (let i = 0; i < 9; i++) b.add("brass", new TorusGeometry(0.013, 0.003, 6, 12), x, y - 0.06 - i * 0.026, z, 0, (i % 2) * 1.57);
  b.add("brass", turned("chandelier", [[0, 0], [0.02, 0.01], [0.035, 0.04], [0.02, 0.075], [0.06, 0.11], [0.07, 0.14], [0.03, 0.18], [0.018, 0.26], [0.035, 0.34], [0.045, 0.38], [0.02, 0.43], [0.014, 0.55], [0.05, 0.6], [0.055, 0.63], [0.015, 0.67], [0, 0.69]], 26), x, low, z);
  b.add("brass", new TorusGeometry(0.13, 0.007, 8, 40), x, low + 0.61, z, Math.PI / 2).add("crystal", new SphereGeometry(0.034, 12, 8), x, low - 0.035, z);
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), next = a + Math.PI / arms;
    b.add("brass", rod([[0.05, 0.13, 0], [0.13, 0.06, 0], [0.25, 0.04, 0], [0.36, 0.1, 0], [r, 0.2, 0]], 0.0085), x, low, z, 0, a - Math.PI / 2);
    b.add("brass", rod([[0.03, 0.4, 0], [0.09, 0.46, 0], [0.14, 0.42, 0], [0.12, 0.36, 0]], 0.005), x, low, z, 0, a - Math.PI / 2);
    b.add("crystal", turned("bobeche", [[0.0, 0], [0.03, 0.002], [0.055, 0.014], [0.053, 0.018], [0, 0.006]], 18), x + s * r, low + 0.2, z + c * r);
    b.tube("ivory", 0.0105, 0.011, 0.1, x + s * r, low + 0.21, z + c * r, 12).add("flame", turned("flame", [[0, 0], [0.008, 0.008], [0.0105, 0.018], [0.006, 0.036], [0, 0.052]], 12), x + s * r, low + 0.31, z + c * r);
    // Crystals that hang down, and strings of them
    for (let k = 0; k < 4; k++) { const t = a + k * 1.57; b.add("crystal", new ConeGeometry(0.0085, 0.045, 5), x + s * r + Math.sin(t) * 0.047, low + 0.17, z + c * r + Math.cos(t) * 0.047, Math.PI); }
    for (let k = 0; k <= 10; k++) {
      const t = k / 10, out = 0.13 + (r - 0.05 - 0.13) * t, h = 0.6 - 0.38 * t - Math.sin(t * Math.PI) * 0.1;
      b.add("crystal", new IcosahedronGeometry(0.0115, 0), x + s * out, low + h, z + c * out, k, k * 2);
      const w = a + t * ((Math.PI * 2) / arms), sag = 0.19 - Math.sin(t * Math.PI) * 0.075;
      if (k && k < 10) b.add("crystal", new IcosahedronGeometry(0.0105, 0), x + Math.sin(w) * (r - 0.02), low + sag, z + Math.cos(w) * (r - 0.02), k * 2, k);
    }
    b.add("crystal", new ConeGeometry(0.013, 0.075, 6), x + Math.sin(next) * (r - 0.02), low + 0.065, z + Math.cos(next) * (r - 0.02), Math.PI);
    b.add("crystal", new ConeGeometry(0.01, 0.06, 6), x + s * 0.13, low + 0.565, z + c * 0.13, Math.PI).add("crystal", new ConeGeometry(0.01, 0.055, 6), x + s * 0.09, low + 0.05, z + c * 0.09, Math.PI);
  }
  const { room } = b;
  b.light(x, y - 0.42, z, 0.6, 0.6, color, strength).light(x, low + 0.7, z, 0.4, 0.4, color, strength * 0.9, true);
  // The candles also shine on the walls
  for (let i = 0; i < 4; i++) b.at(x, 0, z, (i * Math.PI) / 2).light(0, low + 0.34, 0.42, 0.7, 0.3, color, strength * 0.62, false, -Math.PI / 2);
  b.at(0, 0, 0);
  b.room = room;
}

/** A lamp with a silk shade on the ceiling. */
export function pendant(b, x, z, y, color, strength) {
  b.tube("brass", 0.06, 0.045, 0.03, x, y - 0.03, z, 26).tube("brass", 0.006, 0.006, 0.4, x, y - 0.42, z, 8);
  b.tube("silk", 0.17, 0.21, 0.2, x, y - 0.62, z, 40, 0, 0, true);
  for (const [r, h] of [[0.17, -0.42], [0.21, -0.62]]) b.add("brass", new TorusGeometry(r, 0.005, 8, 44), x, y + h, z, Math.PI / 2);
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; b.tube("gold-cloth", 0.004, 0.005, 0.035, x + Math.sin(a) * 0.21, y - 0.658, z + Math.cos(a) * 0.21, 5); }
  b.add("lamp-warm", new SphereGeometry(0.04, 16, 12), x, y - 0.52, z);
  b.light(x, y - 0.67, z, 0.3, 0.3, color, strength).light(x, y - 0.38, z, 0.25, 0.25, color, strength * 0.7, true);
}

/** A heavy curtain that is tied to one side (side: -1 left, 1 right). */
export function curtain(b, x, z, side, top) {
  const cloth = sheet(`curtain${side}${top}`, 84, 22, (u, v) => {
    const y = 0.015 + v * (top - 0.015), tie = Math.exp(-(((y - 1.05) / 0.42) ** 2)), wide = 0.62 * (1 - tie * 0.52) * (0.86 + 0.14 * Math.abs(v - 0.35));
    const fold = Math.sin(u * Math.PI * 13 + Math.sin(v * 3) * 0.5), deep = 0.042 * (1 - tie * 0.35) * (1 - v * 0.25);
    return [side * 0.31 + (side > 0 ? u - 1 : u) * wide + Math.sin(u * 40 + v * 4) * 0.004, y, fold * deep + Math.sin(u * 9 + v * 2) * 0.012];
  }, 0.35);
  b.add("curtain", cloth, x, 0, z);
  b.add("gold-cloth", rod([[-0.16, 0.03, 0], [-0.1, 0, 0.055], [0, -0.02, 0.07], [0.1, 0, 0.055], [0.16, 0.03, 0]], 0.013), x + side * 0.16, 1.05, z);
  b.tube("gold-cloth", 0.012, 0.024, 0.13, x + side * 0.1, 0.89, z + 0.07, 12);
  for (let i = 0; i < 7; i++) b.add("brass", new TorusGeometry(0.02, 0.003, 6, 14), x + side * (0.28 - i * 0.085), top + 0.012, z, 0, Math.PI / 2);
}

/** Things on a shelf, about as high as h. */
const shelfLamp = (b, x, y, z) => { b.add("brass", turned("shelf-lamp", [[0, 0], [0.05, 0], [0.05, 0.012], [0.014, 0.03], [0.022, 0.08], [0.01, 0.12], [0.008, 0.2], [0, 0.2]], 22), x, y, z).add("silk", turned("shelf-shade", [[0.045, 0.27], [0.085, 0.17]], 28), x, y, z); b.light(x, y + 0.16, z, 0.05, 0.05, lampColor(2500), 620); };
const SHOW = [
  (b, x, y, z, h) => { if (h > 0.4) bust(b, x, y, z, noise(x, y) * 0.8 - 0.4); else b.add("bronze", VASE(), x, y, z); },
  shelfLamp,
  (b, x, y, z, h, art) => { b.box("gilt", 0.23, 0.28, 0.02, x, y, z - 0.04, 0.008, -0.12).box(art, 0.17, 0.22, 0.021, x, y + 0.03, z - 0.0375, 0, -0.12).box("sack", 0.075, 0.09, 0.0215, x, y + 0.05, z - 0.0365, 0, -0.12); },
  (b, x, y, z) => { b.tube("walnut", 0.05, 0.06, 0.02, x, y, z, 22).tube("brass", 0.008, 0.012, 0.05, x, y + 0.02, z, 12).add("globe-old", new SphereGeometry(0.085, 26, 18), x, y + 0.165, z, 0.3, x * 3).add("brass", new TorusGeometry(0.094, 0.004, 8, 34), x, y + 0.165, z, 0, 0.5, 0.4); },
  (b, x, y, z) => { b.add("marble-dark", VASE(), x - 0.05, y, z).add("brass", new SphereGeometry(0.04, 20, 14), x + 0.09, y + 0.04, z + 0.02); },
  (b, x, y, z) => { b.box("brass", 0.11, 0.17, 0.08, x, y, z, 0.01).tube("ivory", 0.036, 0.036, 0.004, x, y + 0.093, z + 0.041, 24, Math.PI / 2).box("ink", 0.003, 0.028, 0.002, x, y + 0.095, z + 0.0445, 0).box("ink", 0.02, 0.003, 0.002, x + 0.009, y + 0.094, z + 0.0445, 0).add("brass", new TorusGeometry(0.025, 0.004, 8, 20, Math.PI), x, y + 0.17, z); },
];

/** Books on a shelf from x0 to x1. */
function row(b, x0, x1, y, z, tall, seed) {
  let x = x0, set = 0, kind = 0, size = 0;
  while (x < x1 - 0.02) {
    if (set-- <= 0) { set = 2 + Math.floor(noise(x * 37 + seed, 1) * 9); kind = Math.floor(noise(x * 53, seed) * 8); size = 0.68 + noise(x * 17, seed + 3) * 0.27; }
    const n = noise(x * 91, seed), thick = 0.021 + (kind % 3) * 0.006 + n * 0.004, high = tall * size * (0.985 + n * 0.02), last = x + thick * 2.6 > x1, lean = last && n > 0.4 ? 0.13 : 0;
    b.box(`book-${kind}`, thick, high, 0.19, x + thick / 2 + lean * 0.12, y, z, 0.004, 0, 0, lean);
    if (!lean) for (const part of kind % 2 ? [0.16, 0.8] : [0.2, 0.7, 0.76]) b.box("gilt", thick + 0.0015, 0.0045, 0.002, x + thick / 2, y + high * part, z + 0.0952, 0);
    x += thick + 0.0015 + lean * 0.3;
  }
}

export const NOBLE = {
  /** Bookcases that are part of the wall, with cupboards below and arches on top. */
  books(b, w) {
    const paint = `case-${b.room}`, dark = `dark-${b.room}`, bays = Math.round(w), wide = w / bays, r = wide / 2 - 0.065, back = -0.485, face = -0.1, spring = 2.36, rise = Math.min(0.4, r), shelves = [0.87, 1.26, 1.64, 2.01];
    b.box(dark, w, 2.1, 0.02, 0, 0.86, back, 0).box(paint, w, 0.8, 0.4, 0, 0.05, -0.28, 0.004).box(paint, w, 0.1, 0.43, 0, 0, -0.275, 0.008);
    b.box(paint, w, 0.035, 0.46, 0, 0.835, -0.265, 0.01).box(paint, w, 0.05, 0.44, 0, 2.95, -0.27, 0.01).box(paint, w, 0.03, 0.48, 0, 2.99, -0.25, 0.01);
    for (let i = 0; i <= bays; i++) {
      // Pillars with grooves
      const x = Math.max(-w / 2 + 0.035, Math.min(w / 2 - 0.035, -w / 2 + i * wide)), thin = i === 0 || i === bays ? 0.07 : 0.13;
      b.box(paint, thin, 2.12, 0.385, x, 0.86, -0.293, 0.004).box(paint, thin + 0.02, 0.09, 0.03, x, 0.87, face + 0.01, 0.006).box(paint, thin + 0.025, 0.06, 0.03, x, spring - 0.06, face + 0.01, 0.006);
      for (const dx of thin > 0.1 ? [-0.04, 0, 0.04] : [0]) b.tube(paint, 0.013, 0.013, spring - 1.04, x + dx, 0.97, face + 0.002, 10);
    }
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + (i + 0.5) * wide, seed = this.seed * 3 + i * 7;
      arch(b, paint, x, spring, face, r, rise, 2.97 - spring - rise, 0.38);
      for (const side of [-1, 1]) {
        const door = wide / 2 - 0.05, dx = x + side * (door / 2 + 0.006);
        b.box(paint, door - 0.01, 0.66, 0.018, dx, 0.13, -0.074, 0.006).box(paint, door - 0.12, 0.54, 0.016, dx, 0.19, -0.066, 0.012).box(dark, door - 0.09, 0.57, 0.004, dx, 0.175, -0.0645, 0);
        b.add("brass", new SphereGeometry(0.013, 14, 10), x + side * 0.045, 0.52, -0.045).tube("brass", 0.02, 0.02, 0.004, x + side * 0.045, 0.518, -0.062, 16, Math.PI / 2);
      }
      shelves.forEach((y, k) => {
        if (k) b.box(paint, r * 2, 0.028, 0.35, x, y - 0.028, -0.3, 0.005);
        const n = noise(seed, k), space = k === 3 ? 0.44 : 0.33, z = -0.255, art = ["rug-blue", "red", "green"][(i + k) % 3];
        const item = SHOW[Math.floor(noise(seed + k * 5, 7) * SHOW.length)];
        if (k === 3) { // under the arch: one thing in the middle, and a few books
          if ((i + this.seed) % 2) { SHOW[0](b, x, y, z, 0.5); row(b, x - r + 0.03, x - 0.17, y, z, 0.27, seed); } else { row(b, x - r + 0.03, x + 0.12, y, z, 0.29, seed); (item === SHOW[0] ? SHOW[3] : item)(b, x + r - 0.16, y, z, 0.3, art); }
        } else if (n < 0.42) row(b, x - r + 0.01, x + r - 0.01, y, z, space - 0.03, seed + k);
        else if (n < 0.7) { row(b, x - r + 0.01, x + 0.08, y, z, space - 0.03, seed + k); item(b, x + r - 0.15, y, z, 0.3, art); } else { item(b, x - r + 0.16, y, z, 0.3, art); row(b, x - r + 0.33, x + r - 0.01, y, z, space - 0.03, seed + k); }
      });
    }
  },
  /** A persian rug. The pattern is a picture, see persian() in world.js. */
  rug(b, w, h) {
    const name = `persian-${b.room}`;
    b.box(b.room === "server" ? "rug-blue" : b.room === "studio" ? "rug-green" : "rug", w, 0.006, h, 0, 0, 0, 0).face(name, w, h, 0, 0.0065, 0, -Math.PI / 2, 0, { traced: false });
    const n = Math.round(h / 0.04);
    for (const side of [-1, 1]) for (let i = 0; i < n; i++) b.box("rug-light", 0.075, 0.003, 0.011, side * (w / 2 + 0.034), 0, -h / 2 + 0.02 + i * ((h - 0.04) / (n - 1)), 0, 0, noise(i, side) * 0.5 - 0.25);
  },
  /** The long table of the meeting room, with paper, water and candles for ten. */
  council(b, w, d) {
    const long = w + 0.1, deep = d - 0.42, y = 0.735;
    b.box("walnut", long, 0.03, deep, 0, y - 0.03, 0, 0.012).box("walnut", long - 0.08, 0.026, deep - 0.08, 0, y - 0.056, 0, 0.01).box("gilt", long - 0.1, 0.005, deep - 0.1, 0, y - 0.06, 0, 0);
    b.top("walnut-top", long - 0.03, deep - 0.03, 0, y + 0.0005, 0);
    b.face("gilt", long - 0.62, deep - 0.62, 0, y + 0.0009, 0, -Math.PI / 2, 0, { traced: false }).face("walnut-top", long - 0.65, deep - 0.65, 0, y + 0.0013, 0, -Math.PI / 2, 0, { traced: false, dot: 0.03 });
    b.box("walnut", long - 0.5, 0.1, deep - 0.4, 0, y - 0.16, 0, 0.006);
    // Three feet, each with a column and four lion legs
    const column = turned("council-column", [[0, 0.1], [0.13, 0.1], [0.15, 0.16], [0.1, 0.22], [0.075, 0.3], [0.12, 0.4], [0.13, 0.47], [0.085, 0.53], [0.14, 0.585], [0, 0.585]], 30);
    for (const x of [-w * 0.34, 0, w * 0.34]) {
      b.add("walnut", column, x, 0, 0);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add("walnut", rod([[sx * 0.06, 0.2, sz * 0.08], [sx * 0.16, 0.19, sz * 0.24], [sx * 0.24, 0.07, sz * 0.4], [sx * 0.29, 0.035, sz * 0.5]], 0.04, 0.045), x, 0, 0).add("brass", new SphereGeometry(0.034, 16, 12), x + sx * 0.3, 0.032, sz * 0.52);
      b.add("gilt", new TorusGeometry(0.125, 0.01, 8, 36), x, 0.5, 0, Math.PI / 2);
    }
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      const x = s < 0 ? (i - 2) * 1.4 : [-2.8, -1.4, 0.7, 2.4, 9][i], z = s * (deep / 2 - 0.3);
      if (x > 5) continue;
      const turn = s < 0 ? Math.PI : 0;
      b.box("leather", 0.42, 0.004, 0.3, x, y + 0.002, z, 0).box("paper", 0.21, 0.004, 0.28, x - s * 0.03, y + 0.006, z, 0, 0, turn + (noise(i, s) - 0.5) * 0.3).tube("brass", 0.004, 0.004, 0.14, x + s * 0.15, y - 0.056, z, 8, Math.PI / 2);
      b.add("cut-glass", turned("tumbler", [[0, 0], [0.03, 0], [0.036, 0.09], [0.033, 0.09], [0.028, 0.008], [0, 0.008]], 24), x + s * 0.27, y, z - s * 0.12);
    }
    for (const x of [-1.75, 1.75]) SMALL.candles(b, x, y, 0);
    SMALL.roses(b, 0, y, 0);
    for (const x of [-0.75, 0.85]) b.add("cut-glass", turned("carafe", [[0, 0], [0.06, 0], [0.075, 0.03], [0.07, 0.11], [0.03, 0.17], [0.026, 0.23], [0.036, 0.25], [0.032, 0.25], [0, 0.02]], 28), x, y, 0.02);
  },
  /** A small grand piano, with its lid open, and a bench. */
  piano(b) {
    const line = [[-0.73, 0.4], [0.73, 0.4], [0.735, 0.1], [0.72, -0.16], [0.63, -0.38], [0.42, -0.54], [0.2, -0.68], [0.04, -0.84], [-0.16, -0.95], [-0.42, -0.98], [-0.64, -0.92], [-0.73, -0.76]];
    const y = 0.62;
    b.add("ebony", slab("piano", line, 0.3), 0, y, 0).add("gilt", slab("piano-inside", line.map(([x, z]) => [x * 0.93, z * 0.93 - 0.03]), 0.004), 0, y + 0.301, 0).box("ebony", 1.46, 0.02, 0.34, 0, y + 0.305, 0.24, 0.006);
    for (let i = 0; i < 34; i++) { const x = -0.62 + i * 0.036, long = 1.12 - Math.max(0, x + 0.2) * 1.05; b.tube("brass", 0.0012, 0.0012, long, x, y + 0.312 - long / 2, -0.02 - long / 2 + 0.05, 4, Math.PI / 2); }
    // The lid is hinged on the long side
    b.add("ebony", slab("piano-lid", line.map(([x, z]) => [x + 0.73, Math.min(z, 0.06)]), 0.022), -0.73, y + 0.325, 0, 0, 0, 0.62).tube("ebony", 0.008, 0.008, 0.62, 0.36, y + 0.31, -0.2, 8, 0, 0.12);
    // Keys
    b.box("ebony", 1.46, 0.05, 0.2, 0, y + 0.02, 0.49, 0.008).box("ivory", 1.24, 0.014, 0.145, 0, y + 0.07, 0.505, 0.002);
    for (let i = 0; i < 52; i++) { const x = -0.61 + i * (1.22 / 51); b.box("ink", 0.0012, 0.0155, 0.146, x, y + 0.0695, 0.505, 0); if (![2, 6].includes(i % 7) && i < 51) b.box("ebony", 0.0125, 0.012, 0.09, x + 0.0235, y + 0.084, 0.474, 0.003); }
    for (const s of [-1, 1]) b.box("ebony", 0.11, 0.085, 0.2, s * 0.675, y + 0.055, 0.49, 0.02);
    b.box("ebony", 1.24, 0.13, 0.016, 0, y + 0.09, 0.405, 0.004).box("gilt", 0.2, 0.018, 0.002, 0, y + 0.14, 0.4145, 0);
    // Music
    b.box("ebony", 0.62, 0.22, 0.012, 0, y + 0.33, 0.24, 0.004, -0.3); for (const s of [-1, 1]) { b.box("paper", 0.2, 0.26, 0.003, s * 0.102, y + 0.345, 0.262, 0, -0.3); for (let i = 0; i < 7; i++) for (let k = 0; k < 5; k++) b.box("ink", 0.16, 0.0008, 0.001, s * 0.102, y + 0.375 + i * 0.03 + k * 0.0036, 0.2545 - i * 0.009, 0, -0.3); }
    const leg = turned("piano-leg", [[0, 0.06], [0.026, 0.06], [0.04, 0.09], [0.03, 0.13], [0.036, 0.16], [0.062, 0.44], [0.066, 0.5], [0.046, 0.53], [0.07, 0.57], [0.075, 0.62], [0, 0.62]], 28);
    for (const [x, z] of [[-0.62, 0.3], [0.62, 0.3], [-0.38, -0.78]]) b.add("ebony", leg, x, 0, z).add("brass", new TorusGeometry(0.02, 0.012, 8, 20), x, 0.032, z);
    b.box("ebony", 0.16, 0.44, 0.04, 0, 0.18, 0.05, 0.01).box("ebony", 0.26, 0.05, 0.12, 0, 0.13, 0.07, 0.01); for (const x of [-0.07, 0, 0.07]) b.box("brass", 0.022, 0.012, 0.11, x, 0.1, 0.16, 0.005);
    // The bench
    b.box("ebony", 0.66, 0.07, 0.3, 0, 0.4, 0.82, 0.008).add("leather", tufted(0.64, 0.28, 6, 3, { thick: 0.055, deep: 0.022 }), 0, 0.47, 0.96, -Math.PI / 2);
    for (const x of [-0.28, 0.28]) for (const z of [0.7, 0.94]) b.tube("ebony", 0.022, 0.014, 0.4, x, 0, z, 14);
    SMALL.candles(b, 0.5, y + 0.325, 0.24);
  },
  /** A small table with one round leg: a lamp, flowers, or a game of chess. */
  sidetable(b) {
    b.add("walnut", turned("side-leg", [[0, 0.1], [0.05, 0.1], [0.075, 0.16], [0.05, 0.24], [0.028, 0.3], [0.04, 0.42], [0.058, 0.5], [0.03, 0.6], [0.05, 0.66], [0.11, 0.69], [0, 0.69]], 28));
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; b.add("walnut", rod([[0.03, 0.17, 0], [0.12, 0.16, 0], [0.2, 0.06, 0], [0.27, 0.025, 0], [0.31, 0.03, 0]], 0.022, 0.026), 0, 0, 0, 0, a).add("brass", new SphereGeometry(0.022, 14, 10), Math.cos(a) * 0.31, 0.022, -Math.sin(a) * 0.31); }
    b.add("walnut", turned("side-top", [[0, 0.69], [0.33, 0.69], [0.355, 0.7], [0.36, 0.712], [0.35, 0.722], [0, 0.722]], 48)).add("gilt", new TorusGeometry(0.332, 0.004, 6, 64), 0, 0.722, 0, Math.PI / 2);
    if (this.seed % 3 === 0) SMALL.chess(b, 0, 0.7225, 0); else { SMALL.tableLamp(b, -0.08, 0.7225, -0.1); if (this.seed % 3 === 1) SMALL.roses(b, 0.16, 0.7225, 0.1); else { b.box("book-2", 0.2, 0.035, 0.15, 0.12, 0.7225, 0.13, 0.004, 0, 0.4).box("book-5", 0.18, 0.03, 0.14, 0.12, 0.7575, 0.13, 0.004, 0, 0.1); } }
  },
  /** A cupboard with glass doors, for porcelain and silver. */
  vitrine(b, w) {
    const wide = Math.min(w, 1.5) - 0.08, back = -0.46, front = -0.02;
    b.box("walnut", wide, 0.7, 0.44, 0, 0.1, -0.25, 0.008).box("walnut", wide + 0.06, 0.1, 0.5, 0, 0, -0.24, 0.012).box("walnut", wide + 0.06, 0.035, 0.5, 0, 0.8, -0.24, 0.01);
    b.box("velvet", wide - 0.06, 1.22, 0.012, 0, 0.835, back + 0.01, 0);
    for (const s of [-1, 1]) { b.box("walnut", 0.05, 1.26, 0.38, s * (wide / 2 - 0.025), 0.835, -0.27, 0.006).tube("walnut", 0.02, 0.02, 1.1, s * (wide / 2 - 0.025), 0.92, front - 0.045, 14); for (const y of [0.885, 2.02]) b.box("gilt", 0.056, 0.035, 0.06, s * (wide / 2 - 0.025), y, front - 0.05, 0.004); }
    b.box("walnut", wide + 0.02, 0.09, 0.42, 0, 2.06, -0.265, 0.008).box("walnut", wide + 0.1, 0.045, 0.48, 0, 2.15, -0.25, 0.016);
    for (const s of [-1, 1]) b.add("walnut", rod([[s * (wide / 2), 0, 0], [s * wide * 0.3, 0.03, 0], [s * wide * 0.14, 0.13, 0], [s * 0.06, 0.16, 0], [s * 0.035, 0.11, 0]], 0.02, 0.028, [0, 0, 1], 1), 0, 2.2, -0.06).add("gilt", turned("finial", [[0, 0], [0.02, 0], [0.012, 0.02], [0.026, 0.05], [0.014, 0.085], [0, 0.1]], 18), s * (wide / 2 - 0.02), 2.195, -0.06);
    b.add("gilt", new SphereGeometry(0.03, 16, 12), 0, 2.3, -0.06);
    const doors = 2, d = (wide - 0.1) / doors;
    for (let i = 0; i < doors; i++) {
      const x = (i - 0.5) * d;
      for (const s of [-1, 1]) b.box("walnut", 0.035, 1.2, 0.022, x + s * (d / 2 - 0.018), 0.845, front - 0.07, 0.004);
      for (const y of [0.845, 2.01]) b.box("walnut", d, 0.04, 0.022, x, y, front - 0.07, 0.004);
      arch(b, "walnut", x, 1.9, front - 0.062, d / 2 - 0.035, 0.09, 0.03);
      b.box("pane", d - 0.07, 1.14, 0.004, x, 0.88, front - 0.07, 0);
      b.add("brass", new SphereGeometry(0.011, 12, 8), (i ? 1 : -1) * 0.03, 1.42, front - 0.045);
      b.box("walnut", d - 0.03, 0.56, 0.016, x, 0.17, front - 0.004, 0.006).box("walnut-line", d - 0.13, 0.46, 0.004, x, 0.22, front + 0.004, 0).box("walnut", d - 0.15, 0.44, 0.014, x, 0.23, front + 0.001, 0.012).add("brass", new TorusGeometry(0.018, 0.0035, 8, 20), (i ? 1 : -1) * 0.05, 0.46, front + 0.016);
    }
    for (const y of [1.22, 1.6]) b.box("cut-glass", wide - 0.12, 0.008, 0.34, 0, y, -0.27, 0).box("brass", wide - 0.12, 0.006, 0.004, 0, y + 0.001, -0.1, 0);
    const plate = () => turned("china", [[0, 0.004], [0.05, 0.004], [0.085, 0.016], [0.086, 0.019], [0.05, 0.008], [0, 0.008]], 30);
    for (let i = 0; i < 5; i++) { const x = (i / 4 - 0.5) * (wide - 0.3); b.add("china", plate(), x, 0.92, -0.38, 1.35).add("gilt", new TorusGeometry(0.084, 0.0016, 6, 40), x, 0.923, -0.364, -0.22); b.add(i % 2 ? "china" : "bronze", VASE(), x, 1.232, -0.28); b.add("cut-glass", turned("goblet", [[0, 0], [0.028, 0], [0.004, 0.008], [0.004, 0.06], [0.026, 0.085], [0.032, 0.13], [0.03, 0.13], [0, 0.07]], 20), x, 1.61, -0.28).tube("port", 0.024, 0.02, 0.022, x, 1.69, -0.28, 16); }
    b.box("lamp-warm", wide - 0.2, 0.01, 0.02, 0, 2.05, -0.14, 0).light(0, 2.04, -0.2, wide - 0.2, 0.1, lampColor(2500), 20);
  },
  /** A marble head on a pillar. */
  statue(b) {
    b.box("marble-dark", 0.42, 0.09, 0.42, 0, 0, -0.1, 0.01).add("marble-dark", turned("pillar", [[0, 0.09], [0.19, 0.09], [0.19, 0.13], [0.15, 0.17], [0.135, 0.2], [0.12, 0.95], [0.14, 0.98], [0.17, 1.02], [0, 1.02]], 34), 0, 0, -0.1).box("marble-dark", 0.38, 0.06, 0.38, 0, 1.02, -0.1, 0.01);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; b.tube("marble-dark", 0.0105, 0.012, 0.74, Math.sin(a) * 0.127, 0.21, -0.1 + Math.cos(a) * 0.127, 8); }
    bust(b, 0, 1.08, -0.1, 0.2);
  },
  /** A cupboard with things to drink, for after work. */
  bar(b) {
    b.box("walnut", 0.92, 0.76, 0.5, 0, 0.12, -0.2, 0.012).box("walnut", 0.96, 0.035, 0.56, 0, 0.88, -0.19, 0.01).top("walnut-top", 0.94, 0.54, 0, 0.9155, -0.19);
    for (const x of [-0.4, 0.4]) for (const z of [-0.38, 0]) b.tube("walnut", 0.03, 0.02, 0.12, x, 0, z, 16);
    for (const side of [-1, 1]) { b.box("walnut", 0.42, 0.66, 0.02, side * 0.22, 0.17, 0.055, 0.008).box("walnut", 0.3, 0.54, 0.016, side * 0.22, 0.23, 0.063, 0.012); b.add("brass", new TorusGeometry(0.022, 0.0045, 8, 22), side * 0.05, 0.5, 0.078); }
    // Bottles and glasses on a tray
    b.tube("brass", 0.25, 0.25, 0.012, -0.08, 0.9155, -0.18, 40).add("brass", new TorusGeometry(0.25, 0.008, 8, 48), -0.08, 0.935, -0.18, Math.PI / 2);
    const bottle = turned("decanter", [[0, 0], [0.052, 0], [0.058, 0.02], [0.056, 0.1], [0.03, 0.14], [0.016, 0.16], [0.016, 0.2], [0.026, 0.21], [0, 0.21]], 22);
    [[-0.2, -0.24, "whisky"], [-0.05, -0.28, "port"], [0.07, -0.2, "whisky"]].forEach(([x, z, drink]) => b.tube(drink, 0.049, 0.05, 0.08, x, 0.93, z, 20).add("cut-glass", bottle, x, 0.928, z).add("crystal", new IcosahedronGeometry(0.024, 1), x, 1.155, z));
    for (const [x, z] of [[-0.18, -0.08], [-0.07, -0.06], [0.04, -0.07]]) b.tube("cut-glass", 0.034, 0.03, 0.08, x, 0.928, z, 18, 0, 0, true).tube("whisky", 0.029, 0.029, 0.02, x, 0.93, z, 16);
    shelfLamp(b, 0.33, 0.9155, -0.2);
  },
};

/** Draws a persian rug. Colors: field, border, light, gold, second. */
export function persian(p, w, h, [field, border, light, gold, second]) {
  const s = h * 0.66; // how big the small shapes are
  const dot = (x, y, r, color) => { p.fillStyle = color; p.beginPath(); p.arc(x, y, r, 0, 7); p.fill(); };
  const four = (draw) => { for (const sx of [-1, 1]) for (const sy of [-1, 1]) { p.save(); p.translate(w / 2, h / 2); p.scale(sx, sy); draw(); p.restore(); } };
  const flower = (x, y, r, a, b) => { for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; dot(x + Math.cos(t) * r, y + Math.sin(t) * r, r * 0.42, i % 2 ? a : b); } dot(x, y, r * 0.62, light); dot(x, y, r * 0.32, a); };
  const band = (inset, color) => { p.fillStyle = color; p.fillRect(inset, inset, w - inset * 2, h - inset * 2); };
  const edge = s * 0.17;
  [[0, border], [s * 0.014, gold], [s * 0.02, border], [s * 0.034, light], [s * 0.04, field], [s * 0.058, gold], [s * 0.063, border], [edge - s * 0.026, gold], [edge - s * 0.02, light], [edge - s * 0.007, second], [edge, field]].forEach(([inset, color]) => band(inset, color));
  // Small stitches in the outer band, flowers with vines in the wide one
  const round = (inset, step, draw) => { const nx = Math.round((w - inset * 2) / step), ny = Math.round((h - inset * 2) / step); for (let i = 0; i <= nx; i++) for (const y of [inset, h - inset]) draw(inset + (i / nx) * (w - inset * 2), y, i, 0); for (let i = 1; i < ny; i++) for (const x of [inset, w - inset]) draw(x, inset + (i / ny) * (h - inset * 2), i, 1); };
  round(s * 0.0265, s * 0.016, (x, y, i) => dot(x, y, s * 0.0034, i % 2 ? light : second));
  round(s * 0.049, s * 0.021, (x, y, i) => dot(x, y, s * 0.005, i % 2 ? gold : light));
  const mid = (s * 0.063 + edge - s * 0.026) / 2;
  round(mid, s * 0.026, (x, y, i, side) => dot(x + (side ? Math.sin(i * 0.9) * s * 0.017 : 0), y + (side ? 0 : Math.sin(i * 0.9) * s * 0.017), s * 0.0032, second));
  round(mid, s * 0.082, (x, y, i) => (i % 2 ? flower(x, y, s * 0.017, gold, light) : flower(x, y, s * 0.022, field, gold)));
  // The field is full of vines and leaves
  p.save(); p.beginPath(); p.rect(edge, edge, w - edge * 2, h - edge * 2); p.clip();
  const step = s * 0.071;
  four(() => {
    for (let i = 0; i < w / 2 / step; i++) for (let j = 0; j < h / 2 / step; j++) {
      const x = (i + 0.5) * step + (j % 2) * step * 0.5, y = (j + 0.5) * step, n = noise(i, j);
      p.strokeStyle = second; p.lineWidth = s * 0.0032; p.beginPath(); p.arc(x, y, step * 0.42, n * 6, n * 6 + 3.6); p.stroke();
      if (n < 0.4) flower(x, y, s * 0.0125, gold, second); else if (n < 0.72) { p.save(); p.translate(x, y); p.rotate(n * 9); p.fillStyle = border; p.beginPath(); p.ellipse(0, 0, step * 0.3, step * 0.13, 0, 0, 7); p.fill(); p.fillStyle = gold; p.beginPath(); p.ellipse(0, 0, step * 0.17, step * 0.05, 0, 0, 7); p.fill(); p.restore(); } else { dot(x, y, s * 0.009, light); dot(x, y, s * 0.0045, field); }
      dot(x + step * 0.48, y + step * 0.1, s * 0.0036, light);
    }
  });
  // Corners and the shape in the middle
  const star = (x, y, rx, ry, color, n = 16, deep = 0.13) => { p.fillStyle = color; p.beginPath(); for (let i = 0; i <= 240; i++) { const t = (i / 240) * Math.PI * 2, k = 1 - deep * Math.abs(Math.sin((t * n) / 2)); p.lineTo(x + Math.cos(t) * rx * k, y + Math.sin(t) * ry * k); } p.fill(); };
  for (const x of [edge, w - edge]) for (const y of [edge, h - edge]) { star(x, y, h * 0.245, h * 0.2, gold); star(x, y, h * 0.236, h * 0.191, border); for (let i = 0; i < 18; i++) { const t = (i / 18) * 6.283; flower(x + Math.cos(t) * h * 0.15, y + Math.sin(t) * h * 0.12, s * 0.0125, gold, light); } star(x, y, s * 0.09, s * 0.075, second); star(x, y, s * 0.06, s * 0.05, light); }
  for (const [k, color] of [[1, gold], [0.965, border], [0.72, gold], [0.69, light], [0.66, field], [0.4, gold], [0.37, second], [0.2, light], [0.15, border]]) star(w / 2, h / 2, h * 0.36 * k, h * 0.255 * k, color, k > 0.5 ? 20 : 12);
  for (let i = 0; i < 20; i++) { const t = ((i + 0.5) / 20) * 6.283; flower(w / 2 + Math.cos(t) * h * 0.285, h / 2 + Math.sin(t) * h * 0.2, s * 0.0125, gold, light); if (i % 2) flower(w / 2 + Math.cos(t) * h * 0.18, h / 2 + Math.sin(t) * h * 0.128, s * 0.014, border, gold); }
  p.restore();
  // Every knot has its own shade, and some places are worn
  const image = p.getImageData(0, 0, w, h), { data } = image;
  for (let y = 0; y < h; y++) { const line = 0.93 + noise(Math.floor(y / 5), 4) * 0.12; for (let x = 0; x < w; x++) { const k = (y * w + x) * 4, n = line * (0.84 + noise(x >> 1, y >> 1) * 0.3); data[k] *= n; data[k + 1] *= n; data[k + 2] *= n; } }
  p.putImageData(image, 0, 0);
}
