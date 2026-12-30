import assert from "node:assert/strict";
import test from "node:test";

import { BOARD, FURNITURE, HEIGHT, SEATS, START, TRAY, WIDTH, WINDOWS, canSee, findPath, floorAt, isFree, nearestFree, windowAt } from "../office/static/game/map.js";
import { CASES, STAFF, sayEvent } from "../office/static/game/staff.js";

test("you can walk to everybody and everything", () => {
  const places = { tray: TRAY, board: BOARD };
  for (const [slug, seat] of Object.entries(SEATS)) places[slug] = { x: seat.x, y: seat.y + 2 };
  for (const [name, place] of Object.entries(places)) assert.ok(findPath(START, place)?.length, `no way to ${name}`);
});

test("no free tile is locked in", () => {
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (isFree(x, y)) assert.ok(findPath(START, { x, y }), `${x}, ${y} is locked in`);
});

test("a path only uses free tiles next to each other", () => {
  let last = START;
  for (const step of findPath(START, { x: 7, y: 7 })) {
    assert.ok(isFree(step.x, step.y) && Math.abs(step.x - last.x) <= 1 && Math.abs(step.y - last.y) <= 1);
    last = step;
  }
  assert.deepEqual(last, { x: 7, y: 7 });
  assert.deepEqual(findPath(START, START), []);
  assert.equal(findPath(START, { x: 0, y: 0 }), null);
});

test("furniture stands on a floor and not in a doorway", () => {
  for (const { kind, x, y, w, h } of FURNITURE) for (let row = y; row < y + h; row++) for (let column = x; column < x + w; column++) assert.ok(floorAt(column, row), `${kind} at ${column}, ${row}`);
});

test("a tap on a wall goes to a tile next to it", () => {
  assert.ok(nearestFree({ x: 14, y: 14 }));
  assert.equal(nearestFree({ x: -50, y: -50 }), null);
});

test("every case has an agent and something to give", () => {
  assert.equal(new Set(CASES.map((c) => c.id)).size, CASES.length);
  for (const item of CASES) assert.ok(STAFF[item.agent] && (item.example || item.question));
  assert.deepEqual(Object.keys(STAFF).sort(), Object.keys(SEATS).sort());
});

test("agents say something for every event", () => {
  assert.equal(sayEvent({ type: "step", worked: true, tool: "search", arguments: { text: "x".repeat(50) } }).length < 40, true);
  assert.equal(sayEvent({ type: "step", worked: true, tool: "something new" }), "Working");
  for (const type of ["writing", "checking", "reviewing"]) assert.ok(sayEvent({ type }));
});

test("walls hide what is behind them", () => {
  assert.ok(canSee({ x: 7.5, y: 9 }, { x: 7.5, y: 5.6 }));
  assert.ok(canSee({ x: 7, y: 14 }, { x: 7, y: 8 }), "through the open door");
  assert.ok(!canSee({ x: 3, y: 14 }, { x: 3, y: 8 }));
  assert.ok(!canSee({ x: 12, y: 5 }, { x: 18, y: 5 }));
});

test("windows are in an outside wall, next to a floor", () => {
  const out = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };
  for (const { x, y, w, side } of WINDOWS) for (let i = 0; i < w; i++) {
    const [dx, dy] = out[side], tile = dx ? [x, y + i] : [x + i, y];
    assert.ok(floorAt(...tile), `${tile}`);
    for (let far = 1; far < 50; far++) assert.equal(floorAt(tile[0] + dx * far, tile[1] + dy * far), null);
    assert.ok(windowAt(...tile, side));
  }
});
