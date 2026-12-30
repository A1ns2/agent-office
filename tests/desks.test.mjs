import assert from "node:assert/strict";
import test from "node:test";

import { Desks } from "../office/static/game/desks.js";

const STEP = { type: "step", tool: "overview", arguments: {}, worked: true };
const RESULT = { type: "result", findings: [] };

function office(answers = {}, saved = {}) {
  const heard = [];
  const store = { ...saved };
  const storage = { getItem: (key) => store[key] ?? null, setItem: (key, value) => { store[key] = value; } };
  const api = {
    giveTask: async () => ({ id: "t1" }),
    getTask: async (id, after) => {
      const next = (answers[id] || []).shift();
      if (!next) throw new Error("gone");
      return { finished: false, ...next, after };
    },
  };
  return { desks: new Desks(["logs", "code"], api, storage, (slug, state) => heard.push(`${slug} ${state}`)), heard, store, storage, api };
}

test("a task goes from working to done, and solves its case once", async () => {
  const { desks, heard } = office({ t1: [{ events: [STEP] }, { events: [] }, { events: [RESULT], finished: true }] });
  await desks.give("logs", null, "quiet");
  assert.equal(desks.says("logs"), "Starting");
  await desks.update();
  assert.equal(desks.says("logs"), "Skimming the whole log");
  await desks.update();
  await desks.update();
  assert.equal(desks.all.logs.state, "done");
  assert.deepEqual(heard, ["logs working", "logs working", "logs done"]);
  assert.equal(desks.read("logs"), true);
  assert.equal(desks.read("logs"), false);
  assert.ok(desks.all.logs.seen);
});

test("a second agent waits for the computer", async () => {
  const { desks, api } = office({ t1: [{ events: [STEP] }], t2: [{ events: [] }] });
  await desks.give("logs", null);
  api.giveTask = async () => ({ id: "t2" });
  await desks.give("code", null);
  await desks.update();
  assert.equal(desks.says("code"), "Waiting for the computer");
});

test("a problem is shown and the desk is free again", async () => {
  const { desks } = office({ t1: [{ events: [{ type: "error", text: "Start Ollama." }], finished: true }] });
  await desks.give("logs", null);
  await desks.update();
  assert.deepEqual([desks.all.logs.state, desks.all.logs.problem, desks.all.logs.task], ["problem", "Start Ollama.", null]);
});

test("a lost task ends after five tries", async () => {
  const { desks } = office();
  await desks.give("logs", null);
  for (let i = 0; i < 4; i++) await desks.update();
  assert.equal(desks.all.logs.state, "working");
  await desks.update();
  assert.match(desks.all.logs.problem, /give it to me again/);
});

test("work goes on after a reload", async () => {
  const first = office();
  await first.desks.give("logs", null, "quiet");
  first.desks.solved.add("shop");
  first.desks.save();
  const second = office({ t1: [{ events: [STEP, RESULT], finished: true }] }, first.store);
  assert.equal(second.desks.all.logs.state, "working");
  assert.ok(second.desks.solved.has("shop"));
  await second.desks.update();
  assert.equal(second.desks.all.logs.state, "done");
});

test("broken or forbidden storage does not stop the game", () => {
  const storage = { getItem: () => "{broken", setItem: () => { throw new Error("no"); } };
  const desks = new Desks(["logs"], {}, storage, () => {});
  desks.save();
  assert.equal(desks.all.logs.state, "idle");
});
