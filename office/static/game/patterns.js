// Makes all surfaces of the office with maths: wood, carpet, stone, brick, metal and more.
// Every surface gets a color, a relief (so light catches the grooves), a gloss map and a map of dark
// grooves. This is plain maths, so it runs in the background on all processor cores.

const SIZE = 512;
const MASK = SIZE - 1;

// --- Noise that repeats without a seam ---

function random(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function noiseField(cells, octaves, seed) {
  const field = new Float32Array(SIZE * SIZE);
  let strength = 0.5, total = 0;
  for (let octave = 0; octave < octaves; octave++, cells *= 2, strength /= 2) {
    const next = random(seed + octave * 101);
    const grid = Float32Array.from({ length: cells * cells }, next);
    total += strength;
    for (let y = 0; y < SIZE; y++) {
      const gy = (y / SIZE) * cells, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy);
      const top = (y0 % cells) * cells, bottom = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < SIZE; x++) {
        const gx = (x / SIZE) * cells, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
        const left = x0 % cells, right = (x0 + 1) % cells;
        const a = grid[top + left] + (grid[top + right] - grid[top + left]) * sx;
        const b = grid[bottom + left] + (grid[bottom + right] - grid[bottom + left]) * sx;
        field[y * SIZE + x] += (a + (b - a) * sy) * strength;
      }
    }
  }
  for (let i = 0; i < field.length; i++) field[i] /= total;
  return field;
}

let soft, fine, grain;
/** The noise at a place. Between two points it is mixed, so large pictures stay smooth. */
function at(field, x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const row = (y0 & MASK) << 9, left = x0 & MASK;
  if (!fx && !fy) return field[row | left];
  const below = ((y0 + 1) & MASK) << 9, right = (x0 + 1) & MASK;
  const a = field[row | left] + (field[row | right] - field[row | left]) * fx;
  return a + (field[below | left] + (field[below | right] - field[below | left]) * fx - a) * fy;
}
const hash = (x, y) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const mix = (a, b, t) => a + (b - a) * t;
const step = (low, high, v) => {
  const t = clamp((v - low) / (high - low));
  return t * t * (3 - 2 * t);
};

// --- Surfaces. Each returns color, height (0 to 1) and roughness for one pixel. ---

/** Goes up and down again, so stretched patterns still fit together at the edge of the picture. */
const fold = (x) => {
  const place = ((x % SIZE) + SIZE) % SIZE;
  return place < SIZE / 2 ? place : Math.max(0, SIZE - 1 - place);
};

/** Long wood fibres along x. */
function wood(x, y, light, dark, seed) {
  const ox = x + Math.floor(hash(seed, 1) * 512), oy = y + Math.floor(hash(seed, 2) * 512);
  const wave = at(soft, fold(ox) / 2, oy) * 26;
  const ring = 0.5 + 0.5 * Math.sin((oy / SIZE) * Math.PI * 40 + wave * 1.5);
  const fibre = at(grain, fold(ox) / 8, oy * 2);
  const t = clamp(ring * 0.45 + fibre * 0.6 - 0.1);
  return { t, height: 0.55 + fibre * 0.16 - ring * 0.05, color: light.map((c, i) => mix(c, dark[i], t)) };
}

const SURFACES = {
  raised: (x, y) => {
    const px = x % 256, py = y % 256;
    const edge = Math.min(px, 255 - px, py, 255 - py), joint = edge < 3 ? 1 : 0;
    const hx = (px % 32) - 16, hy = (py % 32) - 16;
    const hole = px > 48 && px < 208 && py > 48 && py < 208 && Math.floor(x / 256) !== Math.floor(y / 256) ? 1 - step(5, 7.5, Math.hypot(hx, hy)) : 0;
    const speck = at(grain, x * 3, y * 3), c = 96 + speck * 26 + at(soft, x, y) * 14;
    const color = [c * 0.88, c * 0.97, c * 1.12];
    return [color.map((v) => v * (1 - joint * 0.75) * (1 - hole * 0.88)), 0.6 - joint * 0.4 - hole * 0.45 + speck * 0.03, 0.36 + speck * 0.2 + hole * 0.4];
  },
  parquet: (x, y) => {
    // Herringbone: planks of 1 by 4 blocks
    const block = 32, bx = Math.floor(x / block), by = Math.floor(y / block);
    const turn = (((bx - by) % 8) + 8) % 8, flat = turn < 4;
    const id = flat ? hash((bx - turn + 16) % 16, by) : hash(bx + 50, (by - (7 - turn) + 16) % 16);
    const along = flat ? x : y, across = flat ? y : x;
    const inAcross = across % block, start = flat ? turn === 0 : turn === 7, end = flat ? turn === 3 : turn === 4;
    let edge = Math.min(inAcross, block - 1 - inAcross);
    if (start) edge = Math.min(edge, along % block);
    if (end) edge = Math.min(edge, block - 1 - (along % block));
    const plank = wood(along, across, [222, 156, 94], [160, 100, 54], Math.floor(id * 97));
    const joint = 1 - step(0.4, 2, edge), tone = 0.78 + id * 0.4;
    return [plank.color.map((c) => c * tone * (1 - joint * 0.6)), plank.height - joint * 0.35, 0.3 + plank.t * 0.22 + joint * 0.4];
  },
  carpet: (x, y) => {
    const tile = (Math.floor(x / 256) + Math.floor(y / 256)) % 2;
    const loops = tile ? Math.abs(Math.sin(x * 0.785)) : Math.abs(Math.sin(y * 0.785));
    const fluff = at(grain, x * 2, y * 2), cloud = at(soft, x, y), edge = x % 256 < 2 || y % 256 < 2 ? 0.8 : 1;
    const c = (150 + fluff * 74 + loops * 26 - 22 + (cloud - 0.5) * 34 - tile * 12) * edge;
    return [[c, c, c], fluff * 0.65 + loops * 0.35, 0.97];
  },
  plaster: (x, y) => {
    const h = at(fine, x, y) * 0.6 + at(grain, x, y) * 0.4, c = 224 + h * 22 + (at(soft, x, y) - 0.5) * 16;
    return [[c, c, c], h, 0.9];
  },
  brick: (x, y) => {
    const row = Math.floor(y / 42.667), sx = (x + (row % 2) * 64) & MASK, column = Math.floor(sx / 128);
    const py = y % 42.667, edge = Math.min(sx % 128, 127 - (sx % 128), py, 42.667 - py) + (at(fine, x * 2, y * 2) - 0.5) * 6;
    const joint = 1 - step(2.5, 6, edge), tone = hash(column + 3, row), rough = at(fine, x * 2 + column * 60, y * 2);
    const base = [mix(142, 190, tone), mix(70, 96, tone), mix(54, 72, tone)].map((c) => c * (0.68 + rough * 0.62));
    return [base.map((c, i) => mix(c, [178, 168, 154][i] * (0.8 + rough * 0.3), joint)), mix(0.6 + rough * 0.3, 0.18, joint), 0.93];
  },
  oak: (x, y) => {
    const w = wood(x, y, [208, 164, 112], [148, 102, 60], 5);
    return [w.color, w.height, 0.42 + w.t * 0.2];
  },
  walnut: (x, y) => {
    // Polished mahogany: red-brown, with fine dark pores and bands that catch the light like silk
    const w = wood(x, y, [156, 82, 48], [84, 38, 22], 23), pore = step(0.62, 0.8, at(grain, fold(x) / 14, y * 3)), silk = 0.5 + 0.5 * Math.sin(fold(x) * 0.045 + at(soft, x, y) * 9), worn = at(fine, x, y);
    return [w.color.map((c) => c * (0.9 + silk * 0.16) * (1 - pore * 0.35)), 0.6 + w.height * 0.12 - pore * 0.16, 0.24 + w.t * 0.1 + pore * 0.25 + worn * 0.1 - silk * 0.05];
  },
  panelling: (x, y) => {
    // Classic wainscot: a frame around a raised field, two per repeat
    const px = x % 256, py = y, ex = Math.min(px, 255 - px), ey = Math.min(py, 511 - py), edge = Math.min(ex - 26, ey - 40);
    const groove = step(0, 5, edge) * (1 - step(9, 16, edge)), field = step(16, 34, edge);
    const w = wood(y, x, [172, 110, 66], [106, 60, 34], Math.floor(x / 256) + (edge < 0 ? 4 : 9));
    return [w.color.map((c) => c * (1 - groove * 0.45)), w.height * 0.3 + 0.35 - groove * 0.3 + field * 0.2, 0.32 + w.t * 0.18];
  },
  metal: (x, y) => {
    const brush = at(grain, fold(x) / 16, y * 2), c = 188 + brush * 48 - 16 + at(soft, x, y) * 14;
    return [[c, c, c * 1.02], 0.5 + brush * 0.06, 0.3 + brush * 0.22];
  },
  fabric: (x, y) => {
    const over = (Math.floor(x / 4) + Math.floor(y / 4)) % 2, thread = over ? Math.sin((x % 4) * 0.785) : Math.sin((y % 4) * 0.785);
    const fluff = at(grain, x * 2, y * 2), c = 168 + thread * 40 + fluff * 40 - 16;
    return [[c, c, c], thread * 0.7 + fluff * 0.3, 0.95];
  },
  leather: (x, y) => {
    // Small cells with creases between them, a few long folds, and places that hands and years made smooth
    const cell = Math.abs(at(fine, x * 2, y * 2) - 0.5) * 2, fold_ = step(0.05, 0, Math.abs(at(soft, x, y) - 0.5)), worn = step(0.45, 0.68, at(soft, x + 170, y + 60)), c = 172 + cell * 54 + worn * 26 - fold_ * 26;
    return [[c, c, c], step(0, 0.25, cell) * (1 - worn * 0.45) - fold_ * 0.18 + 0.18, 0.56 - worn * 0.2 + (1 - cell) * 0.2];
  },
  brass: (x, y) => {
    // Old brass: polished where hands touch it, brown and dull where nobody does, with fine scratches
    const cloud = at(soft, x, y) * 0.6 + at(fine, x, y) * 0.4, old = step(0.5, 0.66, cloud), spot = step(0.7, 0.84, at(grain, x, y)) * old, scratch = step(0.72, 0.8, at(grain, fold(x) / 20, y * 2)), c = 236 - old * 78 - spot * 40 + scratch * 8;
    return [[c, c * (1 - old * 0.07), c * (1 - old * 0.2)], 0.55 - old * 0.05 - spot * 0.1 - scratch * 0.03, 0.2 + old * 0.3 + spot * 0.15 + scratch * 0.08];
  },
  velvet: (x, y) => {
    // The pile lies in different ways, so patches are light and dark
    const lay = at(soft, x, y) * 0.65 + at(fine, x, y) * 0.35, patch = step(0.4, 0.62, lay), pile = at(grain, x * 3, y * 3), c = 138 + patch * 66 + (pile - 0.5) * 60;
    return [[c, c, c], lay * 1.6 + pile * 0.22, 0.86 - patch * 0.1];
  },
  cardboard: (x, y) => {
    const wave = Math.sin((x / SIZE) * Math.PI * 64) * 0.5 + 0.5, speck = at(grain, x, y);
    return [[196 + speck * 26 - wave * 7, 152 + speck * 24 - wave * 7, 100 + speck * 20 - wave * 6], 0.5 + wave * 0.1 + speck * 0.1, 0.88];
  },
  plastic: (x, y) => {
    const c = 226 + at(grain, x, y) * 14;
    return [[c, c, c], at(fine, x * 3, y * 3), 0.42];
  },
  // Linoleum in two colors. The tint works on the colored tiles most.
  checker: (x, y) => {
    // Marble tiles, black and ivory
    const odd = (Math.floor(x / 256) + Math.floor(y / 256)) % 2, edge = Math.min(x % 256, 255 - (x % 256), y % 256, 255 - (y % 256));
    const cloud = at(fine, x + odd * 90, y), vein = step(0.06, 0, Math.abs(at(soft, x, y + odd * 130) - 0.5 + (at(fine, x, y) - 0.5) * 0.25)), base = odd ? [30, 42, 40] : [156, 143, 122], joint = edge < 1.2 ? 0.6 : 1;
    return [base.map((c) => (c * (0.9 + cloud * 0.16) + vein * (odd ? 42 : -34)) * joint), joint < 1 ? 0.3 : 0.5, 0.15 + cloud * 0.12];
  },
  damask: (x, y) => {
    // Silk with a pattern of leaves and flowers, woven in the same color: it only shines in another way
    const half = Math.floor(y / 256) % 2, u = (((x + half * 128) % 256) - 128) / 128, v = ((y % 256) - 128) / 128, a = Math.abs(u), r = Math.hypot(u, v * 1.05 + 0.08), t = Math.atan2(a, -(v + 0.08));
    const petals = step(0.04, -0.02, r - 0.34 - 0.13 * Math.abs(Math.cos(t * 3.5)) * (1 - t * 0.12)), veins = step(0.0, 0.03, Math.abs(Math.sin(t * 7)) - 0.16 - r * 0.1), heart = step(0.13, 0.1, r) - step(0.075, 0.05, r);
    const ogee = 0.82 - 0.42 * Math.cos(v * Math.PI), vine = step(0.05, 0.02, Math.abs(a - ogee * 0.98)), leaf_ = step(0.02, -0.02, Math.abs(Math.sin(v * 15.7)) * 0.13 * step(0, 0.2, 1 - Math.abs(v)) * -1 + Math.abs(a - ogee * 0.98 + 0.07) - 0.012);
    const m = Math.max(petals * veins * (1 - step(0.13, 0.1, r)), heart, vine, leaf_ * 0.9), thread = (Math.sin(x * 1.57) * 0.5 + 0.5) * 0.04 + (at(grain, x, y) - 0.5) * 0.05;
    const c = 214 * (0.86 + m * 0.2 + thread);
    return [[c, c, c], 0.4 + m * 0.12 + thread * 0.6, 0.74 - m * 0.26 + at(fine, x, y) * 0.08];
  },
  marble: (x, y) => {
    // Clouds in the stone, wide soft veins and thin sharp ones. Polished, but a vein is a little rougher
    const cloud = at(fine, x, y), bend = (at(fine, x, y) - 0.5) * 0.35, wide = step(0.07, 0, Math.abs(at(soft, x, y) - 0.5 + bend)), sharp = step(0.014, 0, Math.abs(at(soft, x + 200, y + 90) - 0.52 + bend * 0.7)), vein = wide * 0.55 + sharp * 0.5, c = 208 + cloud * 36;
    return [[c - vein * 86, c - vein * 78, c - vein * 62], 0.5 - sharp * 0.1, 0.1 + cloud * 0.07 + vein * 0.12];
  },
  wainscot: (x, y) => {
    // Painted panels: a frame around a raised field, two per repeat
    const px = x % 256, ex = Math.min(px, 255 - px), ey = Math.min(y, 511 - y), edge = Math.min(ex - 30, ey - 46), groove = step(0, 4, edge) * (1 - step(8, 14, edge)), field = step(14, 34, edge);
    const c = 226 + (at(grain, x, y) - 0.5) * 10 - groove * 105 + step(0, 3, edge) * (1 - step(3, 6, edge)) * 30;
    return [[c, c, c], 0.35 - groove * 0.3 + field * 0.22 + at(grain, x, y) * 0.02, 0.42 + at(fine, x, y) * 0.12];
  },
  // Broad stripes with a thin line
  // Leaves and berries, after William Morris
  // Fans on top of each other, from the twenties
  // White boards next to each other
  cork: (x, y) => {
    const crumb = at(grain, x, y), cloud = at(fine, x, y), dark = crumb > 0.7 ? 0.62 : 1;
    return [[206, 156, 104].map((c) => c * (0.72 + cloud * 0.5) * dark), 0.4 + crumb * 0.5, 0.95];
  },
  leaf: (x, y) => {
    const vein = Math.abs((x % 128) - 64) < 3 ? 1 : 0, side = Math.sin((y + Math.abs((x % 128) - 64)) * 0.32) > 0.92 ? 0.6 : 0, cloud = at(soft, x, y);
    return [[60 + cloud * 34 + vein * 50, 118 + cloud * 52 + vein * 44, 58 + cloud * 20 + vein * 30], 0.5 + vein * 0.3 + side * 0.2, 0.45];
  },
};

// Surfaces that you see from close by are painted twice as large
const LARGE = new Set(["terracotta", "raised", "parquet", "carpet", "brick", "oak", "walnut", "panelling", "cork", "checker", "retro", "leaves", "fans", "whitebrick", "stripes"]);

/** Paints one surface: color, relief and [grooves, gloss], and the average color for the ray tracer. */
export function paint(name) {
  if (!soft) {
    soft = noiseField(4, 5, 11);
    fine = noiseField(24, 4, 23);
    grain = noiseField(128, 2, 37);
  }
  const scale = LARGE.has(name) ? 2 : 1, size = SIZE * scale, wrap = size - 1;
  const color = new Uint8ClampedArray(size * size * 4), rough = new Uint8ClampedArray(size * size * 4), normal = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size), gloss = new Float32Array(size * size), sum = [0, 0, 0];
  const surface = SURFACES[name];
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      const [c, h, r] = surface(x / scale, y / scale);
      // A little dust and wear, so nothing looks perfectly clean
      const dirt = scale === 2 ? (at(grain, x * 1.37, y * 1.37) - 0.5) * 9 : 0;
      for (let k = 0; k < 3; k++) {
        color[i * 4 + k] = c[k] + dirt;
        sum[k] += (color[i * 4 + k] / 255) ** 2.2;
      }
      color[i * 4 + 3] = 255;
      gloss[i] = clamp(r);
      height[i] = h;
    }
  }
  const h = (x, y) => height[(y & wrap) * size + (x & wrap)];
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      const dx = (h(x - 1, y) - h(x + 1, y)) * 3.2 * scale, dy = (h(x, y - 1) - h(x, y + 1)) * 3.2 * scale;
      const length = Math.hypot(dx, dy, 1), d = 3 * scale;
      normal[i * 4] = (dx / length) * 127.5 + 127.5;
      normal[i * 4 + 1] = (-dy / length) * 127.5 + 127.5;
      normal[i * 4 + 2] = (1 / length) * 127.5 + 127.5;
      normal[i * 4 + 3] = 255;
      // Light has a hard time reaching places that are lower than what is around them
      const around = (h(x - d, y) + h(x + d, y) + h(x, y - d) + h(x, y + d)) / 4;
      rough[i * 4] = clamp(1 - (around - height[i]) * 1.6, 0.35) * 255;
      rough[i * 4 + 1] = gloss[i] * 255;
      rough[i * 4 + 3] = 255;
    }
  }
  return { name, size, color, normal, rough, average: sum.map((v) => v / (size * size)) };
}

export const NAMES = Object.keys(SURFACES);
