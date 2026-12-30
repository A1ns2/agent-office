// What makes a wall more than a wall: panels, frames of plaster, columns, cornices, ceilings with roses, and
// carved doors. Everything is measured per piece of wall, so frames end up around paintings and not behind them.

import { ConeGeometry, SphereGeometry, TorusGeometry } from "../vendor/three.js";
import { FURNITURE, HEIGHT, WIDTH, floorAt, windowAt } from "./map.js";
import { rod, shape, turned } from "./vintage.js";
import { rings } from "./shapes.js";

const ROOM = 3.1, DOOR = 2.35;
const TURN = { north: 0, south: Math.PI, west: Math.PI / 2, east: -Math.PI / 2 };
const STEP = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };

// Things that hang on walls: x, z, side, half as wide, and how low and high
const HUNG = [
  [14, 4, "east", 0.84], [28, 5.4, "east", 0.92],
  [1, 5, "west", 0.5], [28, 7.9, "east", 0.5], [42, 4.4, "east", 0.5], [42, 6.5, "east", 0.62], [1, 23, "west", 0.72], [42, 22.5, "east", 1.02], [46.6, 12, "north", 0.76], [60.6, 12, "north", 0.76], [70, 6, "east", 1.85], [57, 4.6, "west", 1.02],
  [8.68, 12, "north", 0.36], [22.68, 12, "north", 0.3], [36.68, 12, "north", 0.36], [51.05, 12, "north", 0.73], [5.32, 17, "south", 0.36], [33.32, 17, "south", 0.36], [46.95, 17, "south", 0.73], [51.4, 17, "south", 0.76], [54.0, 17, "south", 0.72], [43, 3.6, "west", 0.5], [43, 22.2, "west", 1.02], [29, 6, "west", 1.08],
  [11.5, 12, "north", 0.72], [29.8, 12, "north", 0.72], [4.05, 17, "south", 0.72], [40.6, 17, "south", 0.72],
  [4.6, 12, "north", 0.76], [18.6, 12, "north", 0.76], [32.6, 12, "north", 0.76], [9.4, 17, "south", 0.76], [37.4, 17, "south", 0.76], [27.5, 12, "north", 0.4], [28, 19.6, "east", 0.9], [65.4, 17, "south", 0.76], [57, 25.1, "west", 0.72], [15, 19, "west", 0.6], [63, 27, "south", 0.6],
];

/** Straight pieces of wall without doors, windows and bookcases: middle, length and side, and what hangs there. */
export function runs() {
  const found = [];
  for (const side of Object.keys(TURN)) {
    const [dx, dy] = STEP[side], flat = dy !== 0;
    for (let row = 0; row < (flat ? HEIGHT : WIDTH); row++) {
      let start = null, room = null;
      for (let i = 0; i <= (flat ? WIDTH : HEIGHT); i++) {
        const [x, y] = flat ? [i, row] : [row, i], here = floorAt(x, y), solid = here && here !== "door" && !floorAt(x + dx, y + dy) && !windowAt(x, y, side) && !FURNITURE.some((f) => f.kind === "books" && side === "north" && y === f.y && x >= f.x && x < f.x + f.w);
        if (solid && here === room) continue;
        if (room) found.push({ side, room, from: start, to: i, line: (flat ? row : row) + (dx + dy > 0 ? 1 : 0), flat });
        [start, room] = solid ? [i, here] : [null, null];
      }
    }
  }
  return found.map((run) => {
    const half = (run.to - run.from) / 2, middle = run.from + half, turn = TURN[run.side], x = run.flat ? middle : run.line, z = run.flat ? run.line : middle, right = [Math.cos(turn), -Math.sin(turn)];
    // What ends the piece: a corner, or an opening (a window with its curtain, or a door with its frame)
    const end = (at) => { const [ax, ay] = run.flat ? [at, run.line - (STEP[run.side][1] > 0 ? 1 : 0)] : [run.line - (STEP[run.side][0] > 0 ? 1 : 0), at]; return floorAt(ax, ay) ? (windowAt(ax, ay, run.side) ? 0.42 : FURNITURE.some((f) => f.kind === "books" && ay === f.y && ax >= f.x && ax < f.x + f.w) ? 0.06 : 0.3) : 0.1; };
    const first = end(run.from - 1), last = end(run.to), mirrored = right[run.flat ? 0 : 1] < 0;
    const hung = HUNG.filter(([hx, hz, side]) => side === run.side && Math.abs((run.flat ? hz : hx) - run.line) < 0.1 && (run.flat ? hx : hz) > run.from && (run.flat ? hx : hz) < run.to).map(([hx, hz, , wide]) => ({ at: (hx - x) * right[0] + (hz - z) * right[1], wide })).sort((a, b) => a.at - b.at);
    return { ...run, x, z, turn, half, left: -half + (mirrored ? last : first), right: half - (mirrored ? first : last), hung };
  });
}

const leafy = () => shape("acanthus", () => rings([[0, 0.012, 0.004], [0.02, 0.019, 0.006, 0, 0.002], [0.045, 0.017, 0.006, 0, 0.007], [0.062, 0.011, 0.006, 0, 0.016], [0.066, 0.005, 0.005, 0, 0.022]], 8), 1);
const petal = () => shape("petal", () => rings([[0, 0.012, 0.007], [0.04, 0.026, 0.011], [0.1, 0.034, 0.012], [0.15, 0.022, 0.009], [0.168, 0.006, 0.005]], 8), 1);

/** A flat column with grooves, a foot, and a gilded top of leaves. */
function pilaster(b, x, paint, low, high) {
  const w = 0.2;
  b.box(paint, w, high - low, 0.045, x, low, 0.0225, 0.003).box(paint, w + 0.05, 0.26, 0.075, x, 0, 0.0375, 0.006).box(paint, w + 0.075, 0.03, 0.09, x, 0.255, 0.045, 0.01).box(paint, w + 0.03, 0.025, 0.07, x, 0.29, 0.035, 0.01);
  for (const dx of [-0.06, -0.02, 0.02, 0.06]) b.tube(paint, 0.0125, 0.0125, high - 0.62, x + dx, 0.36, 0.044, 10);
  const top = high - 0.2;
  b.box("gilt", w + 0.012, 0.012, 0.056, x, top - 0.02, 0.028, 0.003).box(paint, w + 0.02, 0.17, 0.05, x, top, 0.025, 0.004);
  for (let i = 0; i < 5; i++) b.add("gilt", leafy(), x + (i - 2) * 0.042, top + 0.004, 0.052);
  for (let i = 0; i < 4; i++) b.add("gilt", leafy(), x + (i - 1.5) * 0.045, top + 0.05, 0.054);
  for (const s of [-1, 1]) b.add("gilt", rod(Array.from({ length: 9 }, (_, k) => { const a = k * 0.72, r = 0.027 * (1 - k / 10); return [s * (Math.cos(a) * r), Math.sin(a) * r, 0]; }), 0.006, 0.009, [0, 0, 1], 1), x + s * 0.092, top + 0.128, 0.062);
  b.box(paint, w + 0.06, 0.03, 0.085, x, high - 0.03, 0.0425, 0.006);
}

/** A frame of plaster, with a thin gilded line in it and flowers in the corners. */
function frame(b, x0, x1, y0, y1, paint) {
  const w = x1 - x0, h = y1 - y0, x = (x0 + x1) / 2, notch = Math.min(0.09, w * 0.16);
  const bar = (name, size, deep, inset) => {
    for (const y of [y0 + inset, y1 - inset - size]) b.box(name, w - inset * 2 - notch * 2, size, deep, x, y, deep / 2, 0.006);
    for (const s of [-1, 1]) {
      b.box(name, size, h - inset * 2 - notch * 2, deep, x + s * (w / 2 - inset - size / 2), y0 + inset + notch, deep / 2, 0.006);
      // The corners step in, like in old French houses
      for (const y of [y0 + inset + notch - size, y1 - inset - notch]) b.box(name, notch + size, size, deep, x + s * (w / 2 - inset - notch / 2 - size / 2), y, deep / 2, 0.006);
      for (const y of [y0 + inset, y1 - inset - notch - size * 0]) b.box(name, size, notch, deep, x + s * (w / 2 - inset - notch - size / 2), y, deep / 2, 0.006);
    }
  };
  bar(paint, 0.034, 0.026, 0);
  bar(paint, 0.016, 0.036, 0.008);
  bar("gilt", 0.006, 0.02, 0.05);
  for (const s of [-1, 1]) for (const y of [y0 + notch * 0.45, y1 - notch * 0.45]) b.add("gilt", flower(), x + s * (w / 2 - notch * 0.45), y, 0.004, Math.PI / 2);
}
const flower = () => turned("wall-flower", [[0, 0.013], [0.008, 0.011], [0.013, 0.005], [0.02, 0.009], [0.027, 0.006], [0.029, 0], [0, 0]], 12);

/** A lamp on the wall with two candles and small silk shades. */
function sconce(b, x, y, color) {
  b.add("brass", turned("sconce", [[0, 0.02], [0.02, 0.018], [0.034, 0.012], [0.045, 0.014], [0.05, 0], [0, 0]], 26), x, y, 0.0, Math.PI / 2).add("brass", rod([[0, -0.16, 0.012], [0, -0.05, 0.022], [0, 0.09, 0.02], [0, 0.19, 0.01]], 0.014, 0.009), x, y, 0).add("brass", new SphereGeometry(0.014, 14, 10), x, y + 0.2, 0.012).add("brass", new ConeGeometry(0.012, 0.05, 12), x, y - 0.18, 0.014, Math.PI);
  for (const s of [-1, 1]) {
    b.add("brass", rod([[0, 0, 0.02], [s * 0.03, -0.035, 0.07], [s * 0.08, -0.03, 0.1], [s * 0.1, 0.02, 0.1]], 0.0065), x, y, 0).add("brass", turned("sconce-cup", [[0, 0], [0.016, 0.002], [0.026, 0.012], [0, 0.008]], 18), x + s * 0.1, y + 0.018, 0.1);
    b.tube("ivory", 0.0085, 0.0085, 0.07, x + s * 0.1, y + 0.026, 0.1, 12).add("silk", turned("sconce-shade", [[0.03, 0.17], [0.056, 0.085]], 26), x + s * 0.1, y, 0.1);
    for (const [r, h] of [[0.03, 0.17], [0.056, 0.085]]) b.add("brass", new TorusGeometry(r, 0.0022, 6, 28), x + s * 0.1, y + h, 0.1, Math.PI / 2);
    b.add("crystal", new ConeGeometry(0.007, 0.034, 5), x + s * 0.1, y - 0.008, 0.1, Math.PI);
  }
  b.light(x, y + 0.07, 0.1, 0.16, 0.05, color, 175).light(x, y + 0.18, 0.1, 0.16, 0.05, color, 200, true);
}

/** All walls of all rooms. */
export function wallsOf(b, warm) {
  for (const run of runs()) {
    b.at(run.x, 0, run.z, run.turn);
    b.room = run.room;
    const paint = `case-${run.room}`, long = run.right - run.left;
    if (long < 0.25) continue;
    // Low panels: a raised field in a frame
    const count = Math.max(1, Math.round(long / 0.86)), wide = long / count;
    for (let i = 0; i < count; i++) {
      const x = run.left + (i + 0.5) * wide, w = wide - 0.16;
      if (w < 0.12) continue;
      for (const [size, deep, more] of [[0.022, 0.02, 0], [0.01, 0.028, 0.006]]) {
        for (const y of [0.29 + more, 0.9 - more - size]) b.box(paint, w - more * 2, size, deep, x, y, deep / 2, 0.005);
        for (const s of [-1, 1]) b.box(paint, size, 0.61 - more * 2, deep, x + s * (w / 2 - more - size / 2), 0.29 + more, deep / 2, 0.005);
      }
      b.box(paint, w - 0.13, 0.48, 0.016, x, 0.355, 0.008, 0.014).box(paint, w - 0.19, 0.42, 0.021, x, 0.385, 0.0105, 0.012);
    }
    // Columns: at the ends, and between big fields
    const columns = [];
    const free = (x) => run.hung.every(({ at, wide: w }) => Math.abs(at - x) > w + 0.2) && x - 0.14 >= run.left - 0.02 && x + 0.14 <= run.right + 0.02;
    for (const x of [run.left + 0.13, run.right - 0.13]) if (long > 1.1 && free(x)) columns.push(x);
    const fields = Math.round(long / 3.4);
    for (let i = 1; i < fields; i++) for (const shift of [0, 0.35, -0.35, 0.7, -0.7]) { const x = run.left + (i / fields) * long + shift; if (free(x) && columns.every((c) => Math.abs(c - x) > 1.2)) { columns.push(x); break; } }
    columns.sort((p, q) => p - q);
    for (const x of columns) pilaster(b, x, paint, 0, ROOM - 0.2);
    // Frames between them. What hangs on the wall gets its own frame
    const borders = [run.left - 0.02, ...columns.flatMap((x) => [x - 0.13, x + 0.13]), run.right + 0.02], lamps = [];
    if (columns[0] === run.left + 0.13) borders.splice(0, 2);
    if (columns.at(-1) === run.right - 0.13) borders.splice(-2, 2);
    for (let i = 0; i + 1 < borders.length; i += 2) {
      const from = borders[i] + 0.1, to = borders[i + 1] - 0.1, inside = run.hung.filter(({ at }) => at > from && at < to), cuts = [from];
      for (const { at, wide: w } of inside) cuts.push(Math.max(cuts.at(-1), at - w - 0.02), Math.min(to, at + w + 0.02));
      cuts.push(to);
      for (let k = 0; k + 1 < cuts.length; k++) {
        const own = k % 2 === 1, w = cuts[k + 1] - cuts[k] - (own ? 0 : inside.length ? 0.06 : 0);
        if (w < 0.24) continue;
        const middle = (cuts[k] + cuts[k + 1]) / 2, n = own ? 1 : Math.max(1, Math.round(w / 1.5)), each = w / n;
        for (let q = 0; q < n; q++) { const x = middle - w / 2 + (q + 0.5) * each, size = each - (n > 1 ? 0.1 : 0); frame(b, x - size / 2, x + size / 2, 1.17, 2.78, paint); if (!own && size > 0.62) lamps.push(x); }
      }
    }
    // A lamp in some of the empty fields, never behind tall furniture
    const clear = lamps.filter((x) => { const wx = run.x + x * Math.cos(run.turn), wz = run.z - x * Math.sin(run.turn); return !FURNITURE.some((f) => ["rack", "pigeonholes", "clock", "vitrine", "statue"].includes(f.kind) && wx > f.x - 0.3 && wx < f.x + f.w + 0.3 && wz > f.y - 0.3 && wz < f.y + f.h + 0.3); });
    clear.forEach((x, i) => { if (clear.length < 3 || i % 2 === 0) sconce(b, x, 1.98, warm); });
  }
}

/** The carved edge between wall and ceiling, for one metre of wall. trim(name, h, d, low, round) makes a bar. */
export function cornice(b, trim, paint, px, pz, turn, room) {
  trim(paint, 0.05, 0.17, ROOM - 0.05); trim(paint, 0.045, 0.145, ROOM - 0.09, 0.015); trim(paint, 0.03, 0.1, ROOM - 0.12); trim(paint, 0.06, 0.05, ROOM - 0.185); trim(paint, 0.018, 0.06, ROOM - 0.2, 0.006); trim("gilt", 0.007, 0.053, ROOM - 0.207);
  b.at(px, 0, pz, turn);
  b.room = room;
  for (let i = 0; i < 9; i++) b.box(paint, 0.058, 0.042, 0.04, -0.5 + (i + 0.5) / 9, ROOM - 0.168, 0.068, 0.004);
  for (let i = 0; i < 9; i++) b.add("gilt", egg(), -0.5 + (i + 0.5) / 9, ROOM - 0.106, 0.103);
  b.at(0, 0, 0);
  b.room = room;
}
const egg = () => shape("egg", () => rings([[-0.014, 0.004, 0.004], [-0.007, 0.016, 0.009], [0.006, 0.02, 0.011], [0.013, 0.012, 0.007]], 8), 0);

/** A ceiling of dark wood in squares, with gilded lines, roses where beams cross, and a big rose for the chandelier. */
export function ceilings(b, rooms, lamps) {
  for (const [room, x0, x1, y0, y1] of rooms) {
    const wide = x1 - x0, deep = y1 - y0, nx = Math.max(2, Math.round(wide / 2.6)), ny = Math.max(2, Math.round(deep / 2.6)), cx = wide / nx, cy = deep / ny;
    b.at((x0 + x1) / 2, 0, (y0 + y1) / 2);
    b.room = room;
    const at = (i, n, size) => (i / n - 0.5) * size;
    for (let i = 1; i < nx; i++) for (const [w, h, d] of [[0.13, 0.15, 0.016], [0.2, 0.09, 0.02], [0.27, 0.035, 0.012]]) b.box("walnut", w, h, deep, at(i, nx, wide), ROOM - h, 0, d);
    for (let i = 1; i < ny; i++) for (const [w, h, d] of [[0.13, 0.148, 0.016], [0.2, 0.088, 0.02], [0.27, 0.034, 0.012]]) b.box("walnut", wide, h, w, 0, ROOM - h, at(i, ny, deep), d);
    for (let i = 1; i < nx; i++) for (let j = 1; j < ny; j++) b.add("gilt", turned("beam-rose", [[0, 0.035], [0.012, 0.03], [0.02, 0.014], [0.035, 0.02], [0.05, 0.016], [0.06, 0.004], [0.07, 0.008], [0.076, 0], [0, 0]], 28), at(i, nx, wide), ROOM - 0.15, at(j, ny, deep), Math.PI);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = at(i + 0.5, nx, wide), z = at(j + 0.5, ny, deep);
      for (const [name, inset, size, h] of [["walnut", 0.24, 0.05, 0.02], ["gilt", 0.3, 0.012, 0.012]]) for (const s of [-1, 1]) {
        b.box(name, cx - inset * 2, h, size, x, ROOM - h, z + s * (cy / 2 - inset), 0.004).box(name, size, h, cy - inset * 2, x + s * (cx / 2 - inset), ROOM - h, z, 0.004);
      }
    }
  }
  for (const [room, x, z, big] of lamps) {
    if (!big) continue;
    b.at(x, 0, z);
    b.room = room;
    for (const [r, thick] of [[0.62, 0.022], [0.55, 0.01], [0.3, 0.018], [0.13, 0.016]]) b.add(r === 0.55 ? "gilt" : "plaster-rose", new TorusGeometry(r, thick, 10, 72), 0, ROOM - 0.004, 0, Math.PI / 2);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; b.add("plaster-rose", petal(), Math.sin(a) * 0.33, ROOM - 0.008, Math.cos(a) * 0.33, Math.PI / 2 - 0.02, 0, -a + Math.PI); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.add("gilt", leafy(), Math.sin(a) * 0.15, ROOM - 0.012, Math.cos(a) * 0.15, Math.PI / 2, 0, -a + Math.PI); }
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; b.add("plaster-rose", new SphereGeometry(0.012, 10, 6), Math.sin(a) * 0.585, ROOM - 0.006, Math.cos(a) * 0.585); }
  }
}

/** Columns and a gable around a doorway. The middle of the door is at 0, 0 and its front looks along +z. */
export function doorway(b) {
  for (const s of [-1, 1]) {
    const x = s * 1.135;
    b.box("walnut", 0.17, DOOR + 0.02, 0.07, x, 0, 0.035, 0.004).box("walnut", 0.21, 0.24, 0.1, x, 0, 0.05, 0.008).box("walnut", 0.225, 0.025, 0.115, x, 0.235, 0.0575, 0.008);
    for (const dx of [-0.045, 0, 0.045]) b.tube("walnut", 0.014, 0.014, DOOR - 0.5, x + dx, 0.3, 0.07, 10);
    b.box("gilt", 0.18, 0.01, 0.078, x, DOOR - 0.17, 0.039, 0.003).box("walnut", 0.2, 0.05, 0.09, x, DOOR - 0.03, 0.045, 0.008);
    for (let i = 0; i < 4; i++) b.add("gilt", leafy(), x + (i - 1.5) * 0.042, DOOR - 0.13, 0.074);
    // Carved brackets under the ledge
    b.add("walnut", rod([[0, 0, 0.02], [0, 0.03, 0.07], [0, 0.09, 0.085], [0, 0.14, 0.11]], 0.045, 0.02, [1, 0, 0]), x, DOOR + 0.0, 0.01);
  }
  b.box("walnut", 2.5, 0.13, 0.07, 0, DOOR, 0.035, 0.004).box("gilt", 2.42, 0.008, 0.074, 0, DOOR + 0.02, 0.037, 0).box("walnut", 2.6, 0.03, 0.13, 0, DOOR + 0.14, 0.065, 0.008).box("walnut", 2.68, 0.03, 0.17, 0, DOOR + 0.165, 0.085, 0.01);
  for (let i = 0; i < 30; i++) b.box("walnut", 0.04, 0.034, 0.035, -1.2 + i * (2.4 / 29), DOOR + 0.106, 0.085, 0.003);
  // A gable that is open in the middle, with a gilded shell
  for (const s of [-1, 1]) {
    b.add("walnut", rod([[s * 1.32, 0, 0], [s * 1.0, 0.045, 0], [s * 0.62, 0.12, 0], [s * 0.36, 0.2, 0], [s * 0.3, 0.255, 0], [s * 0.35, 0.29, 0], [s * 0.4, 0.262, 0], [s * 0.37, 0.24, 0]], 0.026, 0.05, [0, 0, 1], 1), 0, DOOR + 0.205, 0.06);
    b.add("gilt", flower(), s * 0.365, DOOR + 0.462, 0.1, Math.PI / 2);
  }
  for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3; b.add("gilt", petal(), 0, DOOR + 0.2, 0.05, 0, 0, -a); }
  b.add("gilt", new SphereGeometry(0.035, 18, 12), 0, DOOR + 0.21, 0.07);
}

/** A dark line in the floor along the walls of a room. */
export function inlay(b, room, x0, x1, y0, y1) {
  b.at((x0 + x1) / 2, 0, (y0 + y1) / 2);
  b.room = room;
  const w = x1 - x0, d = y1 - y0;
  for (const [inset, size, name] of [[0.34, 0.055, "walnut-line"], [0.43, 0.012, "brass"], [0.27, 0.012, "brass"]]) for (const s of [-1, 1]) {
    b.box(name, w - inset * 2 + size, 0.003, size, 0, -0.0005, s * (d / 2 - inset), 0).box(name, size, 0.003, d - inset * 2 - size, s * (w / 2 - inset), -0.0005, 0, 0);
  }
}
