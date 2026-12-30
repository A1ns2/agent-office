import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";

import { NAMES, paint } from "../office/static/game/patterns.js";

const file = (name) => new URL(`../office/static/${name}`, import.meta.url);

test("the baked light fits the grid of the game", () => {
  const source = readFileSync(file("game/light.js"), "utf8");
  const [, nx, ny, nz] = source.match(/nx: (\d+), ny: (\d+), nz: (\d+)/).map(Number);
  assert.equal(statSync(file("light/light.bin")).size, nx * ny * nz * 8);
  assert.ok(statSync(file("light/light.jpg")).size > 100000);
});

test("surfaces have no seam where the picture starts again", () => {
  for (const name of NAMES.filter((n) => !["terrazzo"].includes(n))) {
    const { size, color, average } = paint(name);
    assert.ok(average.every((v) => v > 0 && v < 1), name);
    const step = (a, b) => {
      let sum = 0;
      for (let y = 0; y < size; y++) for (let k = 0; k < 3; k++) sum += Math.abs(color[(y * size + a) * 4 + k] - color[(y * size + b) * 4 + k]);
      return sum / size / 3;
    };
    let normal = 0;
    for (let x = 0; x < size - 1; x += 7) normal = Math.max(normal, step(x, x + 1));
    assert.ok(step(size - 1, 0) <= normal * 1.6 + 2, `${name}: ${step(size - 1, 0)} at the edge, at most ${normal} elsewhere`);
  }
});
