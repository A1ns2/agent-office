import assert from "node:assert/strict";
import { test } from "node:test";
import { outline, rounded } from "../office/static/game/above.js";
import { HEIGHT, WIDTH, floorAt } from "../office/static/game/map.js";

const area = (line) => Math.abs(line.reduce((sum, [x, y], i) => { const [bx, by] = line[(i + 1) % line.length]; return sum + x * by - bx * y; }, 0) / 2);

test("one golden line goes around all rooms", () => {
  let tiles = 0;
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (floorAt(x, y)) tiles += 1;
  assert.equal(area(outline()), tiles); // so no room is left out
  for (const [i, [x, y]] of outline().entries()) { const [bx, by] = outline().at(i - 1); assert.ok(x === bx || y === by); }
});

test("round corners stay inside the rooms", () => {
  const line = outline(), soft = rounded(line, 0.42);
  assert.ok(Math.abs(area(soft) - area(line)) < line.length * 0.1);
  for (const [x, y] of soft) assert.ok(Number.isFinite(x) && x >= 1 && x <= WIDTH - 1 && y >= 2 && y <= HEIGHT - 1);
});
