import assert from "node:assert/strict";
import { test } from "node:test";
import { Council } from "../office/static/game/council.js";
import { BOSS, COUNCIL, NOTES, RADIOS, SEATS, START, SWITCHES, canSee, chairs, findPath, floorAt, guests, nearestFree, pianoSeat } from "../office/static/game/map.js";
import { DOORS, STAFF } from "../office/static/game/staff.js";

const events = [{ type: "thinking", who: "code" }, { type: "said", who: "code", text: "Start with a list on paper." }, { type: "thinking", who: "data" }, { type: "said", who: "data", text: "Who pays for it?", to: "code" }];

function setup(all = events, { voice = 0 } = {}) {
  let now = 0;
  const state = { talking: false, said: [], left: [...all], working: true };
  const api = {
    callMeeting: async () => ({ id: "a" }), answer: async (...parts) => { state.answered = parts; state.working = true; }, closeMeeting: async () => { state.working = true; },
    listen: async (id, after) => ({ events: state.left.slice(after), working: state.working }),
  };
  const council = new Council(api, { speak: (who) => { state.said.push(who); state.talking = voice > 0; return voice; }, talking: () => state.talking, hush: () => { state.talking = false; }, changed() {}, clock: () => now });
  return { council, state, wait: (ms) => { now += ms; council.step(); } };
}

test("people speak one after the other, and then it is your turn", async () => {
  const { council, state, wait } = setup();
  await council.call("An idea");
  state.working = false;
  await council.listen();
  council.step();
  assert.equal(council.speaker, "code");
  wait(1000);
  assert.equal(council.lines.length, 1); // time to read
  wait(3000);
  assert.equal(council.speaker, "data");
  assert.equal(council.lines[1].to, "code");
  assert.equal(council.yourTurn, false);
  wait(4000);
  assert.equal(council.yourTurn, true);
  assert.deepEqual(state.said, ["code", "data"]);
});

test("a voice may finish its sentence", async () => {
  const { council, state, wait } = setup(events, { voice: 20000 });
  await council.call("An idea");
  await council.listen();
  council.step();
  wait(9000);
  assert.equal(council.speaker, "code");
  state.talking = false;
  wait(10);
  assert.equal(council.speaker, "data");
});

test("you can skip, answer, and read the minutes", async () => {
  const { council, state, wait } = setup();
  await council.call("An idea");
  state.working = false;
  await council.listen();
  council.skip(true);
  assert.equal(council.lines.length, 2);
  assert.equal(council.yourTurn, true);
  await council.say("I will pay", "data");
  assert.deepEqual(state.answered, ["a", "I will pay", "data"]);
  state.left.push({ type: "minutes", summary: "Good.", ideas: [{ who: "code", text: "Paper first" }], risks: [], questions: ["Who pays?"], next: [] });
  state.working = false;
  await council.listen();
  wait(0);
  assert.match(council.text({ code: "Bo" }), /- Bo: Paper first\n[\s\S]*- Who pays\?/);
  council.leave();
  assert.equal(council.on, false);
});

test("a lost connection is explained", async () => {
  const { council } = setup();
  await council.call("An idea");
  council.api.listen = async () => { throw new Error("gone"); };
  for (let i = 0; i < 5; i++) await council.listen();
  assert.match(council.problem, /lost the meeting/);
});

test("there is a chair and a note for everybody", () => {
  const all = Object.keys(STAFF).sort();
  for (const list of [COUNCIL, NOTES, DOORS]) assert.deepEqual(Object.keys(list).sort(), all);
  const seats = Object.values(COUNCIL);
  for (const [i, a] of seats.entries()) for (const b of seats.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.2);
  for (const slug of all) {
    const { x, z } = NOTES[slug], front = { x, y: z + (z === 12 ? 1.2 : -1.2) };
    assert.ok(canSee(front, { x, y: z + (z === 12 ? 0.2 : -0.2) }));
    assert.ok(SEATS[slug]);
  }
});

test("one of them, a few, or everybody has a place in your office", () => {
  for (let count = 1; count <= 9; count++) {
    const places = guests(count);
    assert.equal(places.length, count);
    for (const [i, a] of places.entries()) {
      assert.equal(floorAt(Math.floor(a.x), Math.floor(a.z)), "boss");
      assert.ok(Math.abs(Math.atan2(BOSS.x - a.x, BOSS.z - a.z) - a.face) < 0.01, "they look at you");
      for (const b of places.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1);
    }
  }
});

test("you can get up from every chair, and reach every radio and switch", () => {
  const seats = [...chairs(), pianoSeat()];
  assert.ok(seats.length > 25);
  for (const { x, z, kind } of seats) assert.ok(findPath(START, nearestFree({ x: Math.floor(x), y: Math.floor(z) }, 1) || { x: -1, y: -1 }), `${kind} at ${x}, ${z}`);
  for (const { x, z } of RADIOS) assert.ok(nearestFree({ x: Math.floor(x), y: Math.floor(z) }, 1));
  for (const { room, x, z, side } of SWITCHES) assert.equal(floorAt(Math.floor(x), Math.floor(z + (side === "north" ? 0.2 : -0.2))), room);
  assert.equal(new Set(SWITCHES.map((s) => s.room)).size, 10);
});

test("the desk talk goes on where it stopped, without reading it out again", async () => {
  const { council, state, wait } = setup([{ type: "you", text: "Is it free?" }, { type: "said", who: "contract", text: "Only for 14 days." }]);
  council.api.openDesk = async () => ({ id: "d" });
  state.working = false;
  await council.sitDown("contract");
  assert.deepEqual(council.lines.map((line) => line.who), ["boss", "contract"]);
  assert.deepEqual(state.said, []);
  await council.say("And after that?");
  state.left.push({ type: "you", text: "And after that?" }, { type: "step", who: "contract", tool: "search", arguments: {}, worked: true }, { type: "said", who: "contract", text: "Then it costs money." });
  state.working = false;
  await council.listen();
  wait(0);
  assert.deepEqual(state.said, ["contract"]);
  assert.equal(council.lines.length, 4);
});
