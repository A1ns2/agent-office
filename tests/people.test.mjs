import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { STAFF } from "../office/static/game/staff.js";

const folder = new URL("../office/static/people/", import.meta.url);

for (const slug of Object.keys(STAFF)) test(`${STAFF[slug].person} is complete`, () => {
  const data = gunzipSync(readFileSync(new URL(`${slug}.bin`, folder))), long = data.readUInt32LE(0), info = JSON.parse(data.subarray(4, 4 + long)), size = data.length - 4 - long;
  const names = info.parts.map((part) => part.material);
  for (const name of ["head", "hands", "top", "trousers", "shoes", "teeth"]) assert.ok(names.includes(name), name);
  const bones = new Set();
  for (const [name, parent] of info.bones) { assert.ok(!parent || bones.has(parent), `${name} comes after ${parent}`); assert.equal(info.joints[name].length, 3); bones.add(name); }
  for (const part of info.parts) {
    const start = 4 + long + part.f, step = part.wide ? 4 : 2;
    assert.ok(part.f + part.corners * step <= size);
    for (let i = 0; i < part.corners; i++) assert.ok((part.wide ? data.readUInt32LE(start + i * step) : data.readUInt16LE(start + i * step)) < part.points);
    for (let i = 0; i < part.points * 4; i++) assert.ok(data[4 + long + part.joints + i] < info.bones.length);
  }
  const eyes = (info.eyes.L[1] + info.eyes.R[1]) / 2;
  assert.ok(info.top - eyes > 0.09 && info.top - eyes < 0.15, "a head of a normal size");
  for (const picture of ["head", "head-relief", "hands", "hands-relief"]) assert.ok(statSync(new URL(`${slug}-${picture}.jpg`, folder)).size > 5000);
});
