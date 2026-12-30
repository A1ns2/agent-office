import assert from "node:assert/strict";
import test from "node:test";

import { twoBones } from "../office/static/game/ik.js";
import { cushion, front, mould, rings, smooth, strand, subdivide } from "../office/static/game/shapes.js";
import { Vector3 } from "../office/static/vendor/three.js";

const isClosed = ({ faces }) => {
  const ways = new Map();
  for (const face of faces) face.forEach((a, k) => { const key = `${a},${face[(k + 1) % face.length]}`; ways.set(key, (ways.get(key) || 0) + 1); });
  for (const [key, count] of ways) assert.ok(count === 1 && ways.get(key.split(",").reverse().join()) === 1, `edge ${key}`);
};

test("subdivision keeps a shape closed, and makes four times as many faces", () => {
  const box = { points: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], faces: [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 4, 7, 3]] };
  const once = subdivide(box), twice = subdivide(once);
  assert.deepEqual([once.faces.length, twice.faces.length], [24, 96]);
  // The known Catmull-Clark result for the corner of a cube: 5/9
  assert.ok(once.points.some((p) => p.every((v) => Math.abs(Math.abs(v) - 5 / 9) < 1e-9)));
  isClosed(twice);
});

test("cages are closed and look outwards", () => {
  for (const cage of [rings([[0, 1, 1], [1, 1.2, 1], [2, 0.5, 0.5]]), cushion(1, 0.3, 0.8), strand([[0, 0, 0], [0, 1, 0.2], [0.3, 2, 0]], () => [0.2, 0.1], () => [0, 0, 1])]) {
    isClosed(cage);
    const { position } = smooth(cage, 1).attributes;
    let volume = 0;
    for (let i = 0; i < position.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, i + k));
      volume += a.dot(b.cross(c)) / 6;
    }
    assert.ok(volume > 0);
  }
});

test("a hand reaches its place, and bones keep their length", () => {
  for (let i = 0; i < 500; i++) {
    const random = () => Math.random() - 0.5, root = new Vector3(random(), random(), random()), target = new Vector3(random() * 2, random() * 2, random() * 2), wanted = target.clone(), joint = new Vector3();
    twoBones(root, target, 0.31, 0.3, new Vector3(random(), -1, random()), joint);
    assert.ok(Math.abs(joint.distanceTo(root) - 0.31) < 1e-3 && Math.abs(joint.distanceTo(target) - 0.3) < 1e-3);
    if (wanted.distanceTo(root) < 0.6 && wanted.distanceTo(root) > 0.03) assert.ok(target.distanceTo(wanted) < 1e-6);
  }
});

test("clay moves where you push it, and the front is where it ends up", () => {
  const ball = smooth(rings([[-1, 0.4, 0.4], [-0.5, 1, 1], [0.5, 1, 1], [1, 0.4, 0.4]], 12), 3), before = front(ball, [-0.5, 0.5], [-0.5, 0.5], 0.05)(0, 0);
  const pushed = smooth(rings([[-1, 0.4, 0.4], [-0.5, 1, 1], [0.5, 1, 1], [1, 0.4, 0.4]], 12), 3, 0.2, { mould: mould([{ at: [0, 0, before], push: [0, 0, 0.3], size: 0.3 }]) });
  assert.ok(Math.abs(front(pushed, [-0.5, 0.5], [-0.5, 0.5], 0.05)(0, 0) - before - 0.3) < 0.03);
});
