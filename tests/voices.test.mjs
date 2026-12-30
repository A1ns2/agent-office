import assert from "node:assert/strict";
import test from "node:test";

import { STAFF } from "../office/static/game/staff.js";
import { Bag, LINES, Script, chooseVoices } from "../office/static/game/voices.js";

test("a line only comes back when all others were used", () => {
  const bag = new Bag(["a", "b", "c", "d"]);
  let last = null;
  for (let round = 0; round < 200; round++) {
    const heard = [bag.next(), bag.next(), bag.next(), bag.next()];
    assert.equal(new Set(heard).size, 4);
    assert.notEqual(heard[0], last);
    last = heard[3];
  }
});

test("every agent has their own words and hardly repeats a greeting", () => {
  assert.deepEqual(Object.keys(LINES).sort(), Object.keys(STAFF).sort());
  const script = new Script();
  for (const slug of Object.keys(LINES)) {
    const heard = Array.from({ length: 30 }, () => script.line(slug, "hello"));
    assert.ok(new Set(heard).size >= 20, `${slug} says only ${new Set(heard).size} different things`);
    for (let i = 1; i < heard.length; i++) assert.notEqual(heard[i], heard[i - 1]);
    for (const kind of ["start", "done", "report", "wrong", "busy", "problem"]) assert.ok(script.line(slug, kind));
  }
});

const voice = (name, lang = "en-US", localService = true) => ({ name, lang, localService });

test("agents get different voices when the computer has enough", () => {
  const windows = [voice("Microsoft David - English (United States)"), voice("Microsoft Mark - English (United States)"), voice("Microsoft Zira - English (United States)"), voice("Microsoft Frank - Dutch", "nl-NL"), voice("Google UK English Female", "en-GB", false), voice("Google UK English Male", "en-GB", false)];
  const chosen = chooseVoices(windows);
  assert.equal(new Set(Object.values(chosen).map((v) => v.name)).size, 5);
  assert.match(chosen.logs.name, /Zira/);
  assert.match(chosen.study.name, /Female/);
  assert.match(chosen.research.name, /English Male/);
});

test("one voice is shared, and other languages are not used", () => {
  const one = chooseVoices([voice("Microsoft Frank", "nl-NL"), voice("Some voice", "en_GB")]);
  for (const found of Object.values(one)) assert.equal(found.name, "Some voice");
  for (const found of Object.values(chooseVoices([voice("Microsoft Frank", "nl-NL")]))) assert.equal(found, null);
});
