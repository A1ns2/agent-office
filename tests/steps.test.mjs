import assert from "node:assert/strict";
import { test } from "node:test";
import { floorUnder } from "../office/static/game/map.js";
import { WINDOWS, floorAt, middleOf } from "../office/static/game/map.js";
import { LETTERS, makeNote, prelude } from "../office/static/game/music.js";
import { KINDS, makeRain, makeStep, stepLength, throughGlass } from "../office/static/game/steps.js";

const RATE = 48000;
const energy = (data, from = 0, to = data.length) => data.slice(from, to).reduce((sum, v) => sum + v * v, 0);
/** How much of one height is in a sound. */
const at = (data, hertz) => { let a = 0, b = 0; for (let i = 0; i < data.length; i++) { const w = (2 * Math.PI * hertz * i) / RATE; a += data[i] * Math.cos(w); b += data[i] * Math.sin(w); } return a * a + b * b; };
const band = (data, low, high, step = 12) => { let sum = 0; for (let h = low; h < high; h += step) sum += at(data, h); return sum; };

test("a step is short, never too loud, and ends in silence", () => {
  for (const kind of KINDS) for (const run of [0, 1]) for (let seed = 1; seed < 9; seed++) {
    const step = makeStep(kind, seed, RATE, run);
    assert.ok(step.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.91), kind);
    assert.ok(energy(step, 0, RATE * 0.2) > energy(step) * 0.97, `${kind} is over quickly`);
    assert.ok(Math.abs(step.at(-1)) < 0.002);
  }
});

test("a step does not thump and does not ring", () => {
  for (const kind of KINDS) {
    let all = 0, deep = 0;
    const heights = new Map();
    for (let seed = 1; seed < 9; seed++) {
      const step = makeStep(kind, seed, RATE);
      deep += band(step, 24, 120); all += band(step, 24, 4000);
      for (let h = 150; h < 4000; h += 50) heights.set(h, (heights.get(h) || 0) + band(step, h, h + 50));
    }
    assert.ok(deep < all * 0.06, `${kind}: ${(deep / all).toFixed(3)} is deep`);
    assert.ok(Math.max(...heights.values()) < all * (kind === "rug" ? 0.32 : 0.14), `${kind} has a tone`);
  }
});

test("marble sounds brighter than wood, and wood brighter than a rug", () => {
  const middle = (kind) => { let sum = 0, all = 0; for (let seed = 1; seed < 5; seed++) { const step = makeStep(kind, seed, RATE); for (let h = 100; h < 5000; h += 40) { const v = at(step, h); sum += v * h; all += v; } } return sum / all; };
  const [marble, wood, rug] = ["marble", "wood", "rug"].map(middle);
  assert.ok(marble > wood * 1.2 && wood > rug * 1.15, [marble, wood, rug].join(" "));
});

test("no two steps are the same", () => {
  const a = makeStep("wood", 1, RATE), b = makeStep("wood", 2, RATE);
  assert.ok(a.some((v, i) => Math.abs(v - b[i]) > 0.05));
});

test("the rain has no jump where it starts again", () => {
  const rain = makeRain(RATE, 2), steps = [];
  for (let i = 1; i < rain.length; i++) steps.push(Math.abs(rain[i] - rain[i - 1]));
  assert.ok(Math.abs(rain[0] - rain.at(-1)) <= Math.max(...steps));
});

test("the floor decides the sound", () => {
  assert.equal(floorUnder(20, 14.5), "marble");
  assert.equal(floorUnder(7.5, 6), "rug");
  assert.equal(floorUnder(2, 9), "wood");
});

test("the rain is loud enough to hear, never too loud, and swells instead of thumping", () => {
  const rain = makeRain(RATE, 3), top = rain.reduce((high, v) => Math.max(high, Math.abs(v)), 0), part = Math.floor(rain.length / 12);
  assert.ok(top > 0.1 && top < 1.5, `the loudest moment is ${top}`);
  const parts = Array.from({ length: 12 }, (_, i) => Math.sqrt(rain.subarray(i * part, (i + 1) * part).reduce((sum, v) => sum + v * v, 0) / part));
  assert.ok(Math.max(...parts) / Math.min(...parts) < 2.2, parts.map((v) => v.toFixed(3)).join(" "));
});

test("rain is softer and duller far from the window and behind a wall", () => {
  const near = throughGlass(1, true), far = throughGlass(10, true), wall = throughGlass(1, false);
  assert.ok(near.high > far.high && far.high > wall.high && wall.high > 200);
  assert.ok(near.loud > wall.loud);
  assert.equal(throughGlass(30, true).loud, 0);
});

test("the rain sounds from inside the glass of every window", () => {
  for (const window of WINDOWS) { const { x, z } = middleOf(window); assert.ok(floorAt(Math.floor(x), Math.floor(z)), JSON.stringify(window)); }
});

test("a shoe: first the heel, then the sole", () => {
  for (const kind of ["marble", "wood"]) for (let seed = 1; seed < 6; seed++) {
    const step = makeStep(kind, seed, RATE), heel = energy(step, 0, RATE * 0.05), gap = energy(step, RATE * 0.06, RATE * 0.085), sole = energy(step, RATE * 0.09, RATE * 0.15);
    assert.ok(heel > sole * 1.5 && sole > gap * 1.5, `${kind} ${seed}: ${[heel, gap, sole].map((v) => v.toFixed(1))}`);
  }
});

test("walking is calm: about two steps per second", () => {
  const perSecond = (speed) => speed / stepLength(speed);
  assert.ok(perSecond(2.5) > 1.7 && perSecond(2.5) < 2.2, perSecond(2.5));
  assert.ok(perSecond(4.4) > perSecond(2.5) && perSecond(4.4) < 2.9);
});

test("the piano is in tune", () => {
  const note = makeNote(69, 24000, 1), at = (hertz) => { let a = 0, b = 0; for (let i = 0; i < 24000; i++) { const w = (2 * Math.PI * hertz * i) / 24000; a += note[i] * Math.cos(w); b += note[i] * Math.sin(w); } return Math.hypot(a, b); };
  assert.ok(at(440) > 6 * Math.max(at(415), at(466)));
  assert.ok(note.every((v) => Math.abs(v) <= 0.91) && Math.abs(note.at(-1)) < 0.01);
});

test("the prelude fits on the piano", () => {
  const notes = prelude();
  assert.equal(notes.length, 32 * 16 + 5);
  assert.ok(notes.every(({ note, at, long }) => note >= 21 && note <= 108 && at >= 0 && long > 0));
  assert.equal(new Set(Object.values(LETTERS)).size, 17);
});
