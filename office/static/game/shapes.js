// Smooth shapes from a few corners. You give a rough cage, and every round of Catmull-Clark subdivision
// cuts each face in smaller ones and moves the points, until it looks like it was made of clay.

import { BufferAttribute, BufferGeometry } from "../vendor/three.js";

/** One round. points: [x, y, z], faces: lists of point numbers. */
export function subdivide({ points, faces }) {
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const middle = faces.map((face) => scale(face.map((i) => points[i]).reduce(add), 1 / face.length));
  const edges = new Map(), around = points.map(() => ({ faces: [], edges: [] }));
  faces.forEach((face, f) => face.forEach((a, k) => {
    const b = face[(k + 1) % face.length], key = a < b ? `${a},${b}` : `${b},${a}`;
    if (!edges.has(key)) edges.set(key, { a, b, faces: [] });
    edges.get(key).faces.push(f);
    around[a].faces.push(f);
  }));
  const next = [...middle], place = new Map();
  for (const [key, { a, b, faces: near }] of edges) {
    const half = scale(add(points[a], points[b]), 0.5);
    around[a].edges.push({ half, open: near.length < 2 });
    around[b].edges.push({ half, open: near.length < 2 });
    place.set(key, next.length);
    next.push(near.length === 2 ? scale(add(add(points[a], points[b]), add(middle[near[0]], middle[near[1]])), 0.25) : half);
  }
  const corner = next.length;
  points.forEach((p, i) => {
    const { faces: near, edges: lines } = around[i], n = near.length, open = lines.filter((line) => line.open);
    if (open.length) return next.push(add(scale(p, 0.75), scale(open.map((line) => line.half).reduce(add), 0.25 / open.length)));
    const f = scale(near.map((k) => middle[k]).reduce(add), 1 / n), e = scale(lines.map((line) => line.half).reduce(add), 1 / lines.length);
    return next.push(scale(add(add(f, scale(e, 2)), scale(p, n - 3)), 1 / n));
  });
  const smaller = [];
  faces.forEach((face, f) => face.forEach((a, k) => {
    const b = face[(k + 1) % face.length], z = face[(k + face.length - 1) % face.length], key = (p, q) => place.get(p < q ? `${p},${q}` : `${q},${p}`);
    smaller.push([corner + a, key(a, b), f, key(z, a)]);
  }));
  return { points: next, faces: smaller };
}

/** Turns a cage into a shape for the graphics card. scale: metres per picture of the surface. mould may push points, color may paint them. */
export function smooth(cage, rounds = 2, scale = 0.2, { mould = null, color = null } = {}) {
  for (let i = 0; i < rounds; i++) cage = subdivide(cage);
  if (mould) for (const point of cage.points) mould(point);
  const shape = new BufferGeometry(), index = [];
  for (const face of cage.faces) for (let i = 1; i < face.length - 1; i++) index.push(face[0], face[i], face[i + 1]);
  shape.setAttribute("position", new BufferAttribute(new Float32Array(cage.points.flat()), 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  if (color) shape.setAttribute("color", new BufferAttribute(new Float32Array(cage.points.flatMap((point) => color(point))), 3));
  const flat = shape.toNonIndexed(), { position, normal } = flat.attributes, uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 3) {
    // The whole triangle takes the same side, so the picture does not tear
    const n = [0, 1, 2].map((k) => Math.abs(normal.array[i * 3 + k] + normal.array[i * 3 + 3 + k] + normal.array[i * 3 + 6 + k]));
    const [u, v] = n[1] >= n[0] && n[1] >= n[2] ? [0, 2] : n[0] > n[2] ? [2, 1] : [0, 1];
    for (let k = i; k < i + 3; k++) {
      uv[k * 2] = position.array[k * 3 + u] / scale;
      uv[k * 2 + 1] = position.array[k * 3 + v] / scale;
    }
  }
  flat.setAttribute("uv", new BufferAttribute(uv, 2));
  return flat;
}

/** A cage around rings, from the bottom to the top: [y, half width, half depth, middle x, middle z]. */
export function rings(list, sides = 8, turn = 0.5) {
  const points = [], faces = [];
  for (const [y, w, d, x = 0, z = 0] of list) {
    for (let i = 0; i < sides; i++) {
      const a = ((i + turn) / sides) * Math.PI * 2;
      points.push([x + Math.sin(a) * w, y, z + Math.cos(a) * d]);
    }
  }
  for (let r = 0; r < list.length - 1; r++) for (let i = 0; i < sides; i++) faces.push([r * sides + i, r * sides + ((i + 1) % sides), (r + 1) * sides + ((i + 1) % sides), (r + 1) * sides + i]);
  faces.push(Array.from({ length: sides }, (_, i) => sides - 1 - i), Array.from({ length: sides }, (_, i) => (list.length - 1) * sides + i));
  return { points, faces };
}

/** A soft cushion: a box with a grid on every side, that is thicker in the middle. */
export function cushion(w, h, d, puff = 0.25) {
  const n = 3, points = [], found = new Map(), faces = [];
  const point = (x, y, z) => {
    const key = `${x},${y},${z}`;
    if (!found.has(key)) {
      const u = (x / n) * 2 - 1, v = (y / n) * 2 - 1, t = (z / n) * 2 - 1, thick = 1 - puff + puff * (1 - u * u) * (1 - t * t) * 1.7;
      found.set(key, points.length);
      points.push([(u * w * 0.55), (v * h * 0.55) * thick, (t * d * 0.55)]);
    }
    return found.get(key);
  };
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    const quad = (f) => [f(a, b), f(a + 1, b), f(a + 1, b + 1), f(a, b + 1)];
    faces.push(quad((i, k) => point(i, k, n)), quad((i, k) => point(k, i, 0)), quad((i, k) => point(n, i, k)), quad((i, k) => point(0, k, i)), quad((i, k) => point(k, n, i)), quad((i, k) => point(i, 0, k)));
  }
  return { points, faces };
}

/** Pushes clay: every bump moves the points around it, most in the middle. mirror does the other side too. */
export function mould(bumps) {
  const all = bumps.flatMap((b) => (b.mirror ? [b, { ...b, at: [-b.at[0], b.at[1], b.at[2]], push: [-b.push[0], b.push[1], b.push[2]] }] : [b]));
  return (point) => {
    const [x, y, z] = point;
    for (const { at, push, size } of all) {
      const d = ((x - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2) / (size * size);
      if (d > 6) continue;
      const much = Math.exp(-d);
      for (let k = 0; k < 3; k++) point[k] += push[k] * much;
    }
  };
}

/** A strand along a line of points: [x, y, z]. size(t) gives half the width and half the thickness. out(p) points away from the middle. */
export function strand(line, size, out, sides = 6) {
  const points = [], faces = [], n = line.length;
  const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  line.forEach((p, i) => {
    const along = unit(minus(line[Math.min(n - 1, i + 1)], line[Math.max(0, i - 1)])), side = unit(cross(along, out(p))), up = cross(side, along), [w, d] = size(i / (n - 1));
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, u = Math.cos(a) * w, v = Math.sin(a) * d;
      points.push([0, 1, 2].map((c) => p[c] + side[c] * u + up[c] * v));
    }
  });
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) faces.push([i * sides + k, (i + 1) * sides + k, (i + 1) * sides + ((k + 1) % sides), i * sides + ((k + 1) % sides)]);
  faces.push(Array.from({ length: sides }, (_, k) => k), Array.from({ length: sides }, (_, k) => (n - 1) * sides + sides - 1 - k));
  return { points, faces };
}

/** How far a shape comes to the front, on a grid. Gives a function that knows the depth at x, y. */
export function front(shape, [x0, x1], [y0, y1], step = 0.004) {
  const w = Math.ceil((x1 - x0) / step) + 1, h = Math.ceil((y1 - y0) / step) + 1, depth = new Float32Array(w * h).fill(-1), { array } = shape.attributes.position;
  for (let i = 0; i < array.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = array.subarray(i, i + 9), area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-12 || Math.max(az, bz, cz) < 0) continue;
    for (let gy = Math.max(0, Math.ceil((Math.min(ay, by, cy) - y0) / step)); gy <= Math.min(h - 1, (Math.max(ay, by, cy) - y0) / step); gy++) {
      for (let gx = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / step)); gx <= Math.min(w - 1, (Math.max(ax, bx, cx) - x0) / step); gx++) {
        const px = x0 + gx * step, py = y0 + gy * step, u = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area, v = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area;
        if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
        depth[gy * w + gx] = Math.max(depth[gy * w + gx], u * az + v * bz + (1 - u - v) * cz);
      }
    }
  }
  return (x, y) => {
    const gx = Math.max(0, Math.min(w - 1.001, (x - x0) / step)), gy = Math.max(0, Math.min(h - 1.001, (y - y0) / step)), i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, at = (a, b) => depth[b * w + a];
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  };
}
