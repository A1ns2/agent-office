// The game: looking and walking through your own eyes, and drawing the office.

import { BoxGeometry, Color, Group, Mesh, PlaneGeometry, Scene, Vector3 } from "../vendor/three.js";
import * as api from "./api.js";
import { Above } from "./above.js";
import { Council } from "./council.js";
import { Desks } from "./desks.js";
import { EXPOSURE, Graphics } from "./graphics.js";
import { Lamps, loadLight, plain } from "./light.js";
import { BOSS, COUNCIL, HEAD, HEIGHT, LIFT, NOTES, RADIOS, SEATS, SWITCHES, TRAY, WIDTH, canSee, chairs, findPath, floorAt, floorUnder, guests, isFree, nearestFree, pianoSeat } from "./map.js";
import { Radio } from "./music.js";
import { Outside } from "./outside.js";
import { Panel, add } from "./panel.js";
import { loadBody } from "./bodies.js";
import { Person } from "./people.js";
import { Recital } from "./recital.js";
import { CASES, STAFF, sayStep } from "./staff.js";
import { Steps, stepLength } from "./steps.js";
import { paintSurfaces, board as picture } from "./textures.js";
import { Voices } from "./voices.js";
import { buildWorld } from "./world.js";

const EYES = 1.62;
const LOW = 1.0; // your eyes when you crouch
const WALK = 2.5, RUN = 4.4, CREEP = 1.25; // metres per second
const JUMP = 3.05, FALL = 9.6;
const BODY = 0.27;

const IN_APP = /Electron\//.test(navigator.userAgent);
const $ = (id) => document.getElementById(id);
const screen = $("world");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {} };
  }
})();
const remember = (key, value) => {
  try {
    storage.setItem(key, value);
  } catch {
    // Not allowed, no problem
  }
};

// seat: the chair you sit on. slide: where you move to by yourself, when you sit down or get up. up: how high you jump
const player = { x: LIFT.x, z: LIFT.z, yaw: 0, pitch: 0, speed: 0, distance: 0, stride: 0.5, path: [], then: null, face: null, seat: null, slide: null, eyes: EYES, up: 0, rise: 0 };
const CHAIRS = chairs(), PIANO = pianoSeat();
const keys = new Set();
const stick = { id: null, x: 0, y: 0, startX: 0, startY: 0 };
const drag = { id: null, x: 0, y: 0, moved: 0 };
const fingers = new Map(); // on the model, to move and pinch it
let near = null;
let wasLocked = false;
let audio = null;
let panel, voices, world, outside, scene, camera, graphics, held, above, lamps, recital, radio;
let chosen = null; // the agent you picked from above
const staffBodies = {}; // everybody as a body in the room

const game = {
  agents: {}, desks: null, carrying: null, mouseSpeed: Number(storage.getItem("agent-office-mouse")) || 1,
  get tracing() {
    return graphics.tracing;
  },
  get blur() {
    return graphics.air.blur;
  },
  setBlur(on) {
    graphics.setBlur(on);
    remember("agent-office-blur", on ? "on" : "off");
  },
  setTracing(on) {
    graphics.trace(on);
    remember("agent-office-tracing", on ? "on" : "off");
  },
  say: (slug, kind) => voices.say(slug, kind),
  api,
  council: null,
  talks: {}, // with one agent at the desk
  get radio() {
    return radio ||= new Radio(sound(), api.getEpisode, () => panel.tune?.());
  },
  /** The talk with one agent at the desk. */
  talkWith(slug) {
    const talk = game.talks[slug] ||= newTalk();
    if (!talk.on) talk.sitDown(slug).catch((problem) => { talk.problem = problem.message; panel.hear(talk); });
    return talk;
  },
  async callMeeting(idea, people, place) {
    await game.council.call(idea, people, place);
    if (place === "phone") return;
    const who = people.length === 9 ? "Everybody is" : people.length === 1 ? `${STAFF[people[0]].person} is` : `${people.length} people are`;
    await fade(`${who} coming to ${place === "office" ? "your office" : "the meeting room"}`, () => gather(people, place));
    if (!idea) subtitle(people[0], voices.say(people[0], "hello"));
  },
  endMeeting() {
    const { place, people } = game.council;
    if (place === "phone") {
      game.council.leave();
      return;
    }
    fade(people.length === 1 ? `${STAFF[people[0]].person} goes back to work` : "Everybody goes back to work", () => {
      game.council.leave();
      gather();
    });
  },
  setMouseSpeed(value) {
    game.mouseSpeed = value;
    remember("agent-office-mouse", String(value));
  },
  opened() {
    wasLocked = Boolean(document.pointerLockElement);
    if (wasLocked) document.exitPointerLock();
  },
  closed() {
    keys.clear();
    document.activeElement?.blur(); // otherwise the space bar presses the last button again, instead of jumping
    if (wasLocked) lock();
    showCalls();
  },
  takeCase(item) {
    game.carrying = item;
    held.show(item);
    play([660, 880]);
  },
  dropCase() {
    game.carrying = null;
    held.show(null);
  },
  caseSolved() {
    play([523, 659, 784, 1047]);
    showScore();
    world?.showSolved(game.desks.solved);
  },
  walkTo(slug) {
    if (inMeeting(slug)) {
      openMeeting();
      return;
    }
    if (above.on) goDown();
    const seat = SEATS[slug];
    standUp();
    walk({ x: seat.x, y: seat.y + 2 }, () => panel.agent(slug), eyesOf(slug));
  },
  /** Straight to somebody, for people who do not want to walk. */
  goTo(slug) {
    if (inMeeting(slug)) {
      openMeeting();
      return;
    }
    if (above.on) {
      choose(slug);
      panel.agent(slug);
      return;
    }
    const seat = SEATS[slug];
    leaveChair();
    Object.assign(player, { x: seat.x + 0.5, z: seat.y + 2.6, yaw: 0, pitch: -0.12, path: [], then: null });
    panel.agent(slug);
  },
};

const newTalk = () => {
  const talk = new Council(api, { speak: (slug, text) => voices.read(slug, text), talking: (slug) => voices.isTalking(slug), hush: () => voices.stop(), changed: () => panel && showWords(talk) });
  return talk;
};
const inMeeting = (slug) => game.council.on && game.council.people.includes(slug);

// --- The meeting ---

let gathered = null; // who is not at the desk: where they sit, and which way they look

/** Where somebody sits right now. */
const placeOf = (slug) => gathered?.[slug] || { x: SEATS[slug].x + 0.5, z: SEATS[slug].y + 0.7, face: 0 };
const eyesOf = (slug) => { const { x, z, face } = placeOf(slug); return { x: x - 0.1 * Math.sin(face), y: 1.3, z: z - 0.1 * Math.cos(face) }; };
/** Your own place in a meeting. */
const headOf = () => (game.council.place === "office" ? BOSS : HEAD);

/** A short dark moment, in which people can change places. */
async function fade(text, change) {
  const cover = $("cover");
  cover.textContent = text;
  cover.classList.add("on");
  await new Promise((resolve) => setTimeout(resolve, calm.matches ? 60 : 520));
  change();
  await new Promise((resolve) => setTimeout(resolve, calm.matches ? 60 : 650));
  cover.classList.remove("on");
}

/** People come to you, or go back to their desks. An empty chair stays behind. */
function gather(people = [], place = "meeting") {
  const office = place === "office" && guests(people.length);
  gathered = people.length ? Object.fromEntries(people.map((slug, i) => [slug, office ? { ...office[i], pose: "guest" } : { ...COUNCIL[slug], pose: "table" }])) : null;
  for (const [slug, person] of Object.entries(staffBodies)) {
    const { x, z, face, pose = "desk" } = placeOf(slug), seat = SEATS[slug], room = { desk: floorAt(seat.x, seat.y), table: "meeting", guest: "boss" }[pose];
    person.sit(x, z, face, pose);
    world.groups[room].add(person.group);
    person.spare.visible = pose !== "desk";
    person.place.visible = pose !== "table";
  }
  world.showIdea(gathered && !office ? game.council.idea : "");
  if (!gathered) return;
  recital.close();
  const own = headOf();
  if (above.on) lookAtMeeting();
  else Object.assign(player, { x: own.x, z: own.z, yaw: own.yaw, pitch: -0.05, path: [], then: null, face: null, slide: null, up: 0, seat: CHAIRS[office ? 1 : 0] });
}

const lookAtMeeting = () => above.visit(...(game.council.place === "office" ? [63.5, 23.6] : [63.5, 6.2]), aspect(), innerWidth > 900 ? 0.3 : 0, 19);

/** The words of who speaks, also when the window is closed. */
function showWords(talk) {
  const { now } = talk;
  if (now && !(panel.isOpen && panel.room?.council === talk)) subtitle(now.who, now.text);
  $("meet").textContent = !game.council.on ? "Meeting" : game.council.place === "phone" ? "Back to the call" : "Back to the meeting";
  panel.hear(talk);
}

function openMeeting() {
  if (above.on && gathered) lookAtMeeting();
  chosen = null;
  panel.meeting();
}

// --- Sound ---

function sound() {
  audio ||= new AudioContext();
  steps ||= new Steps(audio); // also starts the rain
  return audio;
}

function play(notes, { shape = "triangle", loud = 0.07, long = 0.14, gap = 0.09 } = {}) {
  if (!voices?.on) return;
  try {
    const context = sound();
    notes.forEach((note, index) => {
      const start = context.currentTime + index * gap;
      const tone = context.createOscillator(), volume = context.createGain();
      tone.type = shape;
      tone.frequency.value = note;
      volume.gain.setValueAtTime(loud, start);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + long);
      tone.connect(volume).connect(context.destination);
      tone.start(start);
      tone.stop(start + long);
    });
  } catch {
    // No sound is fine
  }
}

let steps = null, nextRain = 0;
function footstep(speed = player.speed) {
  if (!voices?.on || !audio) return;
  try {
    steps.play(floorUnder(player.x, player.z), speed);
  } catch {
    // No sound is fine
  }
}

// --- From above ---

const aspect = () => innerWidth / innerHeight;

function goUp() {
  keys.clear();
  wasLocked = false;
  if (document.pointerLockElement) document.exitPointerLock();
  above.open(aspect(), innerWidth > 900 ? 272 / innerWidth : 0);
  showView();
}

function goDown() {
  keys.clear();
  above.close();
  showView();
}

const switchView = () => (above.on ? goDown() : goUp());

function showView() {
  document.body.classList.toggle("above", above.on);
  $("view").textContent = above.on ? "Walk" : "From above";
  showCrew();
}

/** Picks an agent from above, and flies there. */
function choose(slug) {
  chosen = slug;
  const seat = placeOf(slug);
  above.visit(seat.x, seat.z + 0.3, aspect(), innerWidth > 900 ? 0.3 : 0);
  showCrew();
}

const STATES = { idle: "Free", working: "Working", done: "Report ready", problem: "Needs you" };

/** The list on the right, the line at the top and the button at the bottom. */
function showCrew() {
  if (!game.desks) return;
  const working = Object.entries(game.desks.all).filter(([, desk]) => desk.state === "working"), waiting = Object.values(game.desks.all).filter((desk) => ["done", "problem"].includes(desk.state) && !desk.seen).length;
  const { council } = game, meeting = council.on && council.place !== "phone";
  const now = working[Math.floor(performance.now() / 3500) % Math.max(1, working.length)];
  const line = meeting ? (council.now ? `${STAFF[council.now.who].person} is speaking` : council.minutes ? "The minutes are ready" : council.yourTurn ? "Your turn to speak" : "They are thinking") : now ? `${STAFF[now[0]].person}: ${game.desks.says(now[0])}` : waiting ? `${waiting} ${waiting === 1 ? "report is" : "reports are"} waiting for you` : "Everybody is free";
  $("live-count").textContent = meeting ? "Meeting" : `${working.length} working`;
  $("live").classList.toggle("busy", meeting || working.length > 0);
  if ($("live-text").textContent !== line) $("live-text").textContent = line;
  for (const [slug, row] of Object.entries(rows)) {
    const { state, seen } = game.desks.all[slug], text = gathered?.[slug] ? "In the meeting" : state === "done" && seen ? "Free, report read" : STATES[state];
    if (row.state.textContent !== text) row.state.textContent = text;
    row.element.classList.toggle("on", slug === chosen);
    row.element.dataset.state = (state === "done" || state === "problem") && seen ? "idle" : state;
  }
  $("picked").hidden = !chosen;
  if (!chosen) return;
  const staff = STAFF[chosen];
  $("picked").style.setProperty("--accent", staff.color);
  $("picked-name").textContent = staff.person;
  $("picked-job").textContent = game.agents[chosen].job;
  $("picked-chat").textContent = { idle: "Give a task", working: "Look along", done: "Read the report", problem: "Help" }[game.desks.all[chosen].state];
}

const rows = {};
function makeCrew() {
  for (const [slug, staff] of Object.entries(STAFF)) {
    const element = add($("crew"), "button");
    element.style.setProperty("--accent", staff.color);
    add(element, "i");
    const words = add(element, "span");
    add(words, "b", staff.person);
    add(words, "small", staff.room);
    rows[slug] = { element, state: add(element, "em") };
    element.addEventListener("click", () => {
      element.blur();
      if (chosen === slug) panel.agent(slug);
      else choose(slug);
    });
  }
}

/** A click on the model: an agent, or a place to walk to. */
function pointAt(x, y) {
  const place = above.floorBelow(camera, (x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
  const slug = Object.keys(SEATS).find((name) => Math.hypot(placeOf(name).x - place.x, placeOf(name).z + 0.2 - place.z) < (gathered?.[name] ? 0.7 : 1.7));
  if (slug) {
    if (chosen === slug) panel.agent(slug);
    else choose(slug);
    return;
  }
  const tile = { x: Math.floor(place.x), y: Math.floor(place.z) }, free = isFree(tile.x, tile.y) ? tile : nearestFree(tile, 2);
  if (free) walk(free);
}

// --- Walking ---

function canStand(x, z) {
  if (world.lift.blocks(z) && Math.abs(x - LIFT.x) < 1.2 && Math.abs(z - LIFT.doors) <= Math.abs(player.z - LIFT.doors)) return false;
  if (gathered && Object.values(gathered).some((one) => Math.hypot(one.x - x, one.z - z) < 0.55 && Math.hypot(one.x - player.x, one.z - player.z) > Math.hypot(one.x - x, one.z - z))) return false;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const length = dx && dz ? 0.72 : 1;
    if (!isFree(Math.floor(x + dx * BODY * length), Math.floor(z + dz * BODY * length))) return false;
  }
  return true;
}

// --- Sitting ---

function sit(chair) {
  Object.assign(player, { seat: chair, slide: { x: chair.x, z: chair.z }, path: [], then: null, speed: 0, up: 0, rise: 0, face: { x: chair.x - Math.sin(chair.yaw) * 3, y: chair.kind === "piano" ? -1.4 : 1.1, z: chair.z - Math.cos(chair.yaw) * 3 } });
  if (chair.kind === "piano") recital.open();
}

/** You are not on a chair any more, wherever you go next. */
function leaveChair() {
  if (recital.on) recital.close();
  Object.assign(player, { seat: null, slide: null });
}

function standUp() {
  const { seat } = player;
  if (!seat) return;
  leaveChair();
  // In front of the chair when there is room, and otherwise next to it
  const front = { x: Math.floor(seat.x - Math.sin(seat.yaw) * 0.95), y: Math.floor(seat.z - Math.cos(seat.yaw) * 0.95) }, free = (gathered || !isFree(front.x, front.y)) ? nearestFree({ x: Math.floor(seat.x), y: Math.floor(seat.z) }, 2) : front;
  if (free) player.slide = { x: free.x + 0.5, z: free.y + 0.5 };
}

function walk(target, then = null, face = null) {
  const from = { x: Math.floor(player.x), y: Math.floor(player.z) };
  const path = findPath(isFree(from.x, from.y) ? from : nearestFree(from), target);
  if (path) Object.assign(player, { path, then, face });
}

const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Turns the head a little closer to a place. Returns how far there is still to go. */
function lookAt(place, seconds, speed = 5) {
  const dx = place.x - player.x, dz = place.z - player.z;
  const yaw = Math.atan2(-dx, -dz), pitch = place.y === undefined ? -0.03 : Math.atan2(place.y - player.eyes, Math.hypot(dx, dz));
  const part = calm.matches ? 1 : 1 - Math.exp(-seconds * speed);
  const left = turnTo(player.yaw, yaw);
  player.yaw += left * part;
  player.pitch += (pitch - player.pitch) * part;
  return Math.max(Math.abs(left), Math.abs(pitch - player.pitch));
}

function move(seconds) {
  let forward = (keys.has("forward") ? 1 : 0) - (keys.has("back") ? 1 : 0) - stick.y;
  let right = (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0) + stick.x;
  if (above.on) {
    // The keys move the model instead
    const side = right + (keys.has("turn-right") ? 1 : 0) - (keys.has("turn-left") ? 1 : 0), pace = seconds * 620;
    if (side || forward) above.drag(-side * pace, forward * pace, innerHeight);
    forward = right = 0;
  }
  const turn = above.on ? 0 : (keys.has("turn-left") ? 1 : 0) - (keys.has("turn-right") ? 1 : 0);
  if (turn) player.yaw += turn * seconds * 2.1;
  if (forward || right || turn) Object.assign(player, { path: [], then: null, face: null });
  // Jumping and falling
  if (player.up > 0 || player.rise > 0) {
    player.up += player.rise * seconds;
    player.rise -= FALL * seconds;
    if (player.up <= 0) {
      Object.assign(player, { up: 0, rise: 0, stride: 0 });
      footstep(3);
    }
  }
  if (player.seat && (forward || right)) standUp();
  if (player.slide) {
    const { slide } = player, dx = slide.x - player.x, dz = slide.z - player.z, far = Math.hypot(dx, dz), step = 2.6 * seconds;
    if (far <= step) Object.assign(player, { x: slide.x, z: slide.z, slide: null });
    else Object.assign(player, { x: player.x + (dx / far) * step, z: player.z + (dz / far) * step });
    if (player.face && lookAt(player.face, seconds) < 0.05) player.face = null;
    return;
  }
  if (player.seat) {
    if (player.face && lookAt(player.face, seconds) < 0.05) player.face = null;
    player.speed = 0;
    return;
  }
  if (world.lift.ride > 0) return; // you are still on your way up

  let wanted = Math.min(1, Math.hypot(forward, right)) * (keys.has("crouch") ? CREEP : keys.has("run") ? RUN : WALK);
  if (player.path.length) {
    const next = player.path[0], goal = { x: next.x + 0.5, z: next.y + 0.5 };
    const far = Math.hypot(goal.x - player.x, goal.z - player.z), step = WALK * 1.3 * seconds;
    const ahead = player.path[Math.min(2, player.path.length - 1)];
    lookAt({ x: ahead.x + 0.5, z: ahead.y + 0.5 }, seconds, 4);
    if (world.lift.blocks(player.z)) return; // wait for the doors
    if (far <= step) {
      Object.assign(player, goal);
      player.path.shift();
    } else {
      player.x += ((goal.x - player.x) / far) * step;
      player.z += ((goal.z - player.z) / far) * step;
    }
    player.speed = WALK * 1.3;
    walked(step);
    return;
  }
  if (player.face && lookAt(player.face, seconds) < 0.05) player.face = null;
  if (!player.face && player.then) {
    const { then } = player;
    player.then = null;
    then();
    return;
  }
  player.speed += (wanted - player.speed) * (1 - Math.exp(-seconds * 11));
  if (player.speed < 0.03 || (!forward && !right)) {
    if (!wanted) Object.assign(player, { speed: 0, stride: 0.55 }); // the next first step comes soon
    return;
  }
  const length = Math.hypot(forward, right), step = player.speed * seconds;
  forward /= length;
  right /= length;
  const dx = (-Math.sin(player.yaw) * forward + Math.cos(player.yaw) * right) * step;
  const dz = (-Math.cos(player.yaw) * forward - Math.sin(player.yaw) * right) * step;
  if (canStand(player.x + dx, player.z)) player.x += dx;
  if (canStand(player.x, player.z + dz)) player.z += dz;
  walked(step);
}

function walked(step) {
  // The feet hit the floor when the view is at its lowest. Who runs takes longer steps.
  player.distance += step;
  if (player.up > 0) return;
  player.stride += step / stepLength(player.speed);
  if (player.stride >= 1) {
    player.stride %= 1;
    footstep();
  }
}

/** What you look at from close by. */
function findNear() {
  const here = { x: player.x, y: player.z };
  let best = null;
  const look = (place, reach, result) => {
    const dx = place.x - player.x, dz = place.z - player.z, far = Math.hypot(dx, dz);
    const angle = Math.abs(turnTo(player.yaw, Math.atan2(-dx, -dz)));
    if (far > reach || angle > (far < 1.3 ? 1.1 : 0.62) || !canSee(here, { x: place.x, y: place.z })) return;
    const score = angle + far * 0.07;
    if (!best || score < best.score) best = { ...result, score };
  };
  for (const slug of Object.keys(SEATS)) look(eyesOf(slug), 3.3, { kind: "agent", slug });
  look({ x: TRAY.x + 0.5, z: 20.7 }, 2.3, { kind: "tray" });
  look({ x: 17, z: 22.7 }, 2.3, { kind: "board" });
  for (const [slug, { x, z }] of Object.entries(NOTES)) if (Math.hypot(x - player.x, z - player.z) < 2.4) look({ x, z: z + (z === 12 ? 0.3 : -0.3) }, 2.2, { kind: "note", slug });
  look({ x: 63.5, z: 6 }, 4.2, { kind: "council" });
  look({ x: 65.4, z: 23.5 }, player.seat === CHAIRS[1] ? 2 : 1.9, { kind: "phone" });
  for (const one of SWITCHES) look({ x: one.x, z: one.z + (one.side === "north" ? 0.15 : -0.15) }, 1.6, { kind: "switch", room: one.room });
  for (const at of RADIOS) look({ x: at.x, z: at.z }, 1.9, { kind: "radio", at });
  if (player.seat) return best;
  look({ x: PIANO.x, z: PIANO.z - 0.3 }, 2, { kind: "piano" });
  for (const chair of CHAIRS) look({ x: chair.x, z: chair.z }, 1.75, { kind: "chair", chair });
  return best;
}

function interact() {
  if (above.on) {
    if (chosen && !panel.isOpen) panel.agent(chosen);
    return;
  }
  if (panel.isOpen) return;
  if (!near) {
    standUp();
    return;
  }
  if (near.kind === "chair") sit(near.chair);
  else if (near.kind === "piano") sit(PIANO);
  else if (near.kind === "switch") {
    lamps.toggle(near.room);
    play([1250], { shape: "square", loud: 0.018, long: 0.018 });
  } else if (near.kind === "radio") panel.radio(near.at);
  else if (near.kind === "phone") {
    if (game.council.on) openMeeting();
    else panel.meeting([], "office");
  } else if (near.kind === "council" || (near.kind === "agent" && inMeeting(near.slug))) openMeeting();
  else if (near.kind === "note") panel.note(near.slug);
  else if (near.kind === "agent") panel.agent(near.slug);
  else panel.cases();
}

function promptText() {
  if (!near) return player.seat && !player.slide ? "Get up" : "";
  if (game.council.on && (["council", "phone"].includes(near.kind) || (near.kind === "agent" && inMeeting(near.slug)))) return game.council.place === "phone" ? "Go on with the call" : "Go on with the meeting";
  if (near.kind === "chair") return near.chair.kind === "own chair" ? "Sit down in your own chair" : `Sit on the ${near.chair.kind}`;
  if (near.kind === "piano") return "Play the piano";
  if (near.kind === "switch") return lamps.isOn(near.room) ? "Turn the lights off" : "Turn the lights on";
  if (near.kind === "radio") return radio?.on ? "Change the radio" : near.at.kind === "console" ? "Play a record" : "Turn the radio on";
  if (near.kind === "phone") return "Call somebody";
  if (near.kind === "council") return "Call a meeting";
  if (near.kind === "note") return `Read about ${STAFF[near.slug].person}`;
  if (near.kind === "tray") return "Look at the cases";
  if (near.kind === "board") return "Look at the board";
  const name = STAFF[near.slug].person;
  return { idle: `Talk to ${name}`, working: `See what ${name} is doing`, done: `Read the report of ${name}`, problem: `Talk to ${name}` }[game.desks.all[near.slug].state];
}

// --- Things on top of the picture ---

let shownPrompt = null;
function showPrompt() {
  const text = panel.isOpen || above.on ? "" : promptText();
  if (text === shownPrompt) return;
  shownPrompt = text;
  const element = $("prompt");
  element.hidden = !text;
  element.replaceChildren();
  if (text) {
    add(element, "kbd", "E");
    element.append(text);
  }
  $("dot").classList.toggle("on", Boolean(text));
}

function showScore() {
  $("score").textContent = `${game.desks.solved.size}/${CASES.length}`;
}

function showCalls() {
  const calls = $("calls");
  calls.replaceChildren();
  for (const [slug, desk] of Object.entries(game.desks.all)) {
    if (!["done", "problem"].includes(desk.state) || desk.seen) continue;
    const element = add(calls, "button", desk.state === "done" ? `${STAFF[slug].person} is done` : `${STAFF[slug].person} needs you`);
    element.addEventListener("click", () => {
      element.blur();
      if (above.on) game.goTo(slug);
      else game.walkTo(slug);
    });
  }
}

function changed(slug, state) {
  const watching = panel?.isOpen && panel.slug === slug;
  if (state === "done" || state === "problem") {
    play(state === "done" ? [784, 988] : [220, 196]);
    if (!watching && !panel?.isOpen) subtitle(slug, voices.say(slug, state));
  }
  panel?.refresh(slug, state);
  if (panel) showCalls();
  showCrew();
}

let subtitleUntil = 0;
function subtitle(slug, text) {
  const element = $("subtitle");
  element.replaceChildren();
  add(element, "strong", `${STAFF[slug].person}: `);
  element.append(text);
  element.hidden = false;
  subtitleUntil = performance.now() + 1800 + text.length * 60;
}

function showSound() {
  $("sound").textContent = voices.on ? "Sound on" : "Sound off";
}

// Labels above the heads. They hide behind walls.
const labels = {};
function makeLabels() {
  for (const [slug, staff] of Object.entries(STAFF)) {
    const element = add($("labels"), "div", "", "label");
    element.style.setProperty("--accent", staff.color);
    element.addEventListener("click", () => {
      if (chosen === slug) panel.agent(slug);
      else choose(slug);
    });
    labels[slug] = { element, says: add(element, "span", "", "bubble"), name: add(element, "b", staff.person) };
  }
}

const spot = new Vector3();
function showLabels() {
  for (const [slug, { element, says }] of Object.entries(labels)) {
    const seat = placeOf(slug), desk = game.desks.all[slug];
    spot.set(seat.x, 1.78, seat.z - 0.15);
    const far = Math.hypot(spot.x - player.x, spot.z - player.z);
    const high = above.height > 0.5, seen = high || (!above.height && canSee({ x: player.x, y: player.z }, { x: spot.x, y: spot.z }));
    spot.project(camera);
    const show = seen && (!high || !gathered?.[slug] || above.look.far < 34 || game.council.now?.who === slug) && (high || far < 16) && spot.z < 1 && (high || !panel.isOpen);
    element.hidden = !show;
    if (!show) continue;
    const text = gathered?.[slug] ? (game.council.now?.who === slug ? "\u2026" : "") : { working: game.desks.says(slug), done: desk.seen ? "" : "Done!", problem: desk.seen ? "" : "Can you help me?" }[desk.state] || "";
    if (says.textContent !== text) says.textContent = text;
    says.hidden = !text;
    says.classList.toggle("call", desk.state !== "working");
    element.style.transform = `translate(-50%,-100%) translate(${((spot.x + 1) / 2) * innerWidth}px,${((1 - spot.y) / 2) * innerHeight}px) scale(${high ? Math.max(0.78, Math.min(1.05, 26 / above.look.far)) : Math.max(0.72, Math.min(1.1, 4 / Math.max(far, 3)))})`;
  }
}

// A small map in the corner
const mapPen = $("map").getContext("2d");
const MAP = 4;
let mapPicture;
function makeMap() {
  mapPicture = document.createElement("canvas");
  mapPicture.width = WIDTH * MAP;
  mapPicture.height = HEIGHT * MAP;
  const p = mapPicture.getContext("2d");
  const colors = { hall: "#d8ccb0", door: "#d8ccb0", mail: "#b07a74", server: "#7d8db0", studio: "#9aa57e", library: "#7aa39c", archive: "#a58ba3", counting: "#c2a56c", drawing: "#8a9bab", meeting: "#8fb09c", boss: "#b0686a", lift: "#c9a45c" };
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (floorAt(x, y)) {
    p.fillStyle = colors[floorAt(x, y)];
    p.fillRect(x * MAP, y * MAP, MAP, MAP);
  }
  $("map").width = mapPicture.width;
  $("map").height = mapPicture.height;
}

function drawMap(time) {
  mapPen.clearRect(0, 0, mapPicture.width, mapPicture.height);
  mapPen.drawImage(mapPicture, 0, 0);
  for (const slug of Object.keys(SEATS)) {
    const { state, seen } = game.desks.all[slug], seat = placeOf(slug);
    const calls = (state === "done" || state === "problem") && !seen;
    mapPen.fillStyle = STAFF[slug].color;
    mapPen.strokeStyle = "#fff";
    mapPen.lineWidth = 2;
    mapPen.beginPath();
    mapPen.arc(seat.x * MAP, (seat.z - 0.2) * MAP, gathered?.[slug] ? 3 : calls && Math.floor(time * 3) % 2 ? 8 : 5, 0, 7);
    mapPen.fill();
    mapPen.stroke();
  }
  mapPen.save();
  mapPen.translate(player.x * MAP, player.z * MAP);
  mapPen.rotate(-player.yaw);
  mapPen.fillStyle = "#13211f";
  mapPen.beginPath();
  mapPen.moveTo(0, -9);
  mapPen.lineTo(6, 6);
  mapPen.lineTo(0, 3);
  mapPen.lineTo(-6, 6);
  mapPen.fill();
  mapPen.stroke();
  mapPen.restore();
}

/** The case file in your hand. */
function makeHeld() {
  const group = new Group();
  const cover = new Mesh(new BoxGeometry(0.21, 0.28, 0.008), plain({ color: "#e2b95c", roughness: 0.75 }));
  const page = new Mesh(new PlaneGeometry(0.19, 0.26), plain({ roughness: 0.8 }));
  page.position.z = 0.0052;
  group.add(cover, page);
  group.position.set(0.36, -0.27, -0.62);
  group.scale.setScalar(0.72);
  group.rotation.set(-0.35, -0.28, 0.06);
  group.visible = false;
  camera.add(group);
  return {
    group,
    show(item) {
      group.visible = Boolean(item);
      if (!item) return;
      page.material.map?.dispose();
      page.material.map = picture(380, 520, (p) => {
        p.fillStyle = "#fffdf6";
        p.fillRect(0, 0, 380, 520);
        p.fillStyle = "#c8443a";
        p.fillRect(0, 0, 380, 64);
        p.fillStyle = "#fff";
        p.font = "700 34px Atkinson";
        p.fillText("Case", 24, 45);
        p.fillStyle = "#23283a";
        p.font = "700 42px Atkinson";
        let y = 130;
        const write = (text, height) => {
          let line = "";
          for (const word of text.split(" ")) {
            if (p.measureText(`${line} ${word}`).width > 330) { p.fillText(line, 24, y); y += height; line = word; } else line = line ? `${line} ${word}` : word;
          }
          p.fillText(line, 24, y);
          y += height;
        };
        write(item.title, 48);
        y += 14;
        p.font = "400 28px Atkinson";
        write(item.text, 37);
      }).texture;
      page.material.needsUpdate = true;
    },
  };
}

// --- Every moment ---

const resize = () => graphics.resize(innerWidth, innerHeight);

// Pictures per second. The AI model runs on the same graphics card, so the game takes it easy while somebody thinks
const PACE = { free: 60, busy: 24 };
let elsewhere = false; // a task from another window
const thinking = () => elsewhere || game.council.working || Object.values(game.talks).some((talk) => talk.working) || Object.values(game.desks.all).some((desk) => desk.state === "working");

let last = 0, view = 70, nextCrew = 0, nextLook = 0;
function frame(now) {
  const busy = thinking();
  if (now - last < 1000 / PACE[busy ? "busy" : "free"] - 2.5) {
    requestAnimationFrame(frame);
    return;
  }
  graphics.makeRoom(busy);
  const passed = (now - last) / 1000, seconds = Math.min(passed, 0.1), time = now / 1000;
  last = now;
  // A window that you do not look at gets fewer pictures from the computer. That says nothing about its speed
  if (document.hasFocus() && !busy && graphics.watchSpeed(Math.min(passed, 0.5)) === "size") resize();
  if (panel.isOpen) {
    player.speed = 0;
    if (panel.room?.council === game.council) {
      // Look at who speaks, or at all of them
      const { now } = game.council, face = now ? eyesOf(now.who) : game.council.place === "office" ? { x: 62.6, y: 1.25, z: 23.5 } : { x: 68, y: 1.3, z: 6 };
      if (!above.on && gathered) {
        const dx = face.x - player.x, dz = face.z - player.z, shift = innerWidth > 900 ? 0.3 : 0;
        lookAt({ x: player.x + dx * Math.cos(shift) - dz * Math.sin(shift), y: now ? 1.12 : 1.0, z: player.z + dx * Math.sin(shift) + dz * Math.cos(shift) }, seconds, 2.6);
      }
    } else if (above.on) {
      if (panel.slug && panel.slug !== chosen) choose(panel.slug);
    } else if (panel.slug) {
      // Look at the agent, a bit to the side so the window does not cover the face
      const face = eyesOf(panel.slug), wide = innerWidth > 900;
      const dx = face.x - player.x, dz = face.z - player.z, shift = wide ? 0.32 : 0;
      lookAt({ x: player.x + dx * Math.cos(shift) - dz * Math.sin(shift), y: wide ? 1.22 : 0.85, z: player.z + dx * Math.sin(shift) + dz * Math.cos(shift) }, seconds);
    }
  } else {
    // Small steps, so you walk just as fast on a slow computer and never jump through a wall
    for (let left = Math.min(passed, 0.6); left > 0 && !panel.isOpen; left -= 0.04) move(Math.min(left, 0.04));
  }
  near = above.height || recital.on || player.slide ? null : findNear();

  const bob = calm.matches ? 0 : -Math.cos(player.stride * Math.PI * 2) * 0.013 * Math.min(1, player.speed / WALK);
  const eyes = player.seat ? player.seat.eyes : keys.has("crouch") ? LOW : EYES;
  player.eyes += (eyes - player.eyes) * (calm.matches ? 1 : 1 - Math.exp(-seconds * 9));
  const hum = world.lift.ride > 0 && !calm.matches ? Math.sin(time * 47) * 0.0016 * Math.min(1, world.lift.ride) : 0, height = player.eyes + player.up + bob + hum;
  camera.position.set(player.x, height, player.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  const wanted = graphics.zoom || (panel.isOpen && panel.slug ? 58 : 70);
  view += (wanted - view) * (calm.matches ? 1 : 1 - Math.exp(-seconds * 6));
  if (Math.abs(camera.fov - view) > 0.02 || camera.near > 0.05) {
    camera.fov = view;
    camera.updateProjectionMatrix();
  }
  held.group.position.y = -0.27 + bob * 0.5;

  const high = above.update(seconds, camera, { x: player.x, y: height, z: player.z, yaw: player.yaw, pitch: player.pitch, fov: view }, calm.matches);
  above.mark(player.x, player.z, player.yaw, calm.matches ? 0 : time);
  graphics.fromAbove(high > 0);
  graphics.renderer.toneMappingExposure = EXPOSURE * (1 + high * 1.3);
  held.group.visible = Boolean(game.carrying) && !high;
  outside.group.visible = high < 0.12;
  scene.background.set(high < 0.12 ? "#0b0e14" : "#070b0a");
  for (const glass of world.panes) glass.visible = high < 0.12;
  if (high) for (const group of Object.values(world.groups)) group.visible = true;
  else graphics.hideRooms(world.groups);
  if (above.on && now > nextCrew) {
    nextCrew = now + 500;
    showCrew();
  }
  outside.update(calm.matches ? 0 : time);
  if (!calm.matches) world.move(time, seconds);
  // Clouds pull past the last light
  world.sun.intensity = 0.55 * (0.8 + 0.2 * Math.sin(time * 0.11) * Math.sin(time * 0.047 + 1.3));
  graphics.air.strength = world.sun.intensity / 0.55;
  if (steps && now > nextRain) {
    nextRain = now + 60;
    steps.rain(player, voices.on, high);
  }

  lamps.update(seconds);
  world.lift.update(Math.min(seconds, 0.1), player);
  radio?.update(voices.on);
  if (now > nextLook) {
    nextLook = now + 1000;
    world.bossScreen(Object.entries(STAFF).map(([slug, staff]) => `${staff.person}: ${gathered?.[slug] ? "with you" : STATES[game.desks.all[slug].state].toLowerCase()}`));
  }
  game.council.step();
  for (const talk of Object.values(game.talks)) talk.step();
  for (const upper of world.uppers) upper.visible = above.knife.constant > 1.75;
  const speaking = gathered ? game.council.now?.who : null;
  const blink = Math.floor(time * 2) % 2 === 0;
  for (const [slug, person] of Object.entries(staffBodies)) {
    if (gathered?.[slug]) {
      const place = speaking && speaking !== slug ? eyesOf(speaking) : { x: player.x, y: player.eyes, z: player.z }, own = headOf();
      // Who speaks looks at you, and now and then at somebody else
      const next = game.council.people.find((one) => one !== slug), other = speaking === slug && next && Math.sin(time * 0.9) > 0.55 ? eyesOf(next) : place;
      if (person.group.parent.visible) person.update(calm.matches ? 0 : time, seconds, { working: false, talking: speaking === slug, visitor: above.on && !speaking ? { x: own.x, y: 1.2, z: own.z } : other });
      world.screens[slug].show("With the boss", ["Back in a minute"], false, false);
      continue;
    }
    if (!person.group.parent.visible) continue;
    const desk = game.desks.all[slug], working = desk.state === "working";
    const visiting = panel.slug === slug && panel.isOpen;
    if (visiting && !person.met && desk.state === "idle") person.greet();
    person.met = visiting;
    const close = !working && near?.slug === slug;
    person.update(calm.matches ? 0 : time, seconds, { working, talking: voices.isTalking(slug) || game.talks[slug]?.now?.who === slug, visitor: (visiting && !above.on) || close ? { x: player.x, y: player.eyes, z: player.z } : null });
    const steps = desk.events.filter((e) => e.type === "step").map((e) => sayStep(e).slice(0, 34));
    if (working) world.screens[slug].show(game.agents[slug].name, [...steps.slice(0, -1), game.desks.says(slug)], true, blink);
    else if (desk.state === "done") world.screens[slug].show("Report ready", steps, false, false);
    else world.screens[slug].show(game.agents[slug].name, ["Ready for a task", "", game.agents[slug].job.slice(0, 36)], false, false);
  }
  const clock = new Date();
  world.hands[0].rotation.z = -((clock.getHours() % 12) + clock.getMinutes() / 60) * (Math.PI / 6);
  world.hands[1].rotation.z = -(clock.getMinutes() + clock.getSeconds() / 60) * (Math.PI / 30);
  if (!calm.matches) world.globe.rotation.y = time * 0.15;
  world.files.children.forEach((file, i) => { file.visible = i < CASES.length - game.desks.solved.size - (game.carrying ? 1 : 0); });

  graphics.draw(time, passed);
  showLabels();
  drawMap(time);
  showPrompt();
  if (subtitleUntil && now > subtitleUntil) {
    subtitleUntil = 0;
    $("subtitle").hidden = true;
  }
  requestAnimationFrame(frame);
}

// --- Input ---

const KEYS = { KeyW: "forward", ArrowUp: "forward", KeyS: "back", ArrowDown: "back", KeyA: "left", KeyD: "right", ArrowLeft: "turn-left", ArrowRight: "turn-right", ShiftLeft: "run", ShiftRight: "run", KeyC: "crouch" };

function look(dx, dy, speed) {
  player.yaw -= dx * speed * game.mouseSpeed;
  player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch - dy * speed * game.mouseSpeed));
  if (Math.abs(dx) + Math.abs(dy) > 1) Object.assign(player, { path: [], then: null, face: null });
}

function lock() {
  if (document.pointerLockElement || matchMedia("(pointer: coarse)").matches) return;
  try {
    screen.requestPointerLock()?.catch?.(() => {});
  } catch {
    // Dragging also works
  }
}

function listen() {
  addEventListener("keydown", (event) => {
    if (panel.isOpen || event.ctrlKey || event.metaKey || event.altKey) return;
    if (recital.key(event, true)) {
      event.preventDefault();
      return;
    }
    if (KEYS[event.code]) {
      keys.add(KEYS[event.code]);
      event.preventDefault();
      sound();
    } else if (event.code === "KeyE" && !event.repeat) {
      event.preventDefault();
      interact();
    } else if (event.code === "Space" && (event.target === document.body || event.target === screen)) {
      event.preventDefault();
      if (player.seat) standUp();
      else if (!event.repeat && !above.on && !player.slide && !player.up && world.lift.ride <= 0) player.rise = JUMP;
      if (player.rise > 0 && !player.up) player.up = 0.001;
    } else if (event.code === "KeyM" && !event.repeat) {
      event.preventDefault();
      switchView();
    }
  });
  let back = 0;
  screen.addEventListener("wheel", (event) => {
    event.preventDefault();
    if (panel.isOpen) return;
    const steps = Math.max(-1.5, Math.min(1.5, event.deltaY / (event.deltaMode ? 3 : 100)));
    if (above.on) {
      back = 0;
      if (!above.zoom(1.16 ** steps, aspect())) goDown();
    } else if (!above.height) {
      // Scroll back twice to fly up
      back = steps > 0 ? back + steps : 0;
      if (back >= 2) { back = 0; goUp(); }
    }
  }, { passive: false });
  addEventListener("keyup", (event) => {
    recital.key(event, false);
    keys.delete(KEYS[event.code]);
  });
  addEventListener("blur", () => keys.clear());
  addEventListener("resize", resize);

  screen.addEventListener("pointerdown", (event) => {
    if (document.pointerLockElement) {
      interact();
      return;
    }
    if (above.on) {
      fingers.set(event.pointerId, [event.clientX, event.clientY]);
      Object.assign(drag, { id: event.pointerId, x: event.clientX, y: event.clientY, moved: fingers.size > 1 ? 99 : 0 });
      screen.setPointerCapture(event.pointerId);
      return;
    }
    if (event.pointerType === "touch" && event.clientX < innerWidth / 2 && stick.id === null) {
      Object.assign(stick, { id: event.pointerId, startX: event.clientX, startY: event.clientY });
      Object.assign($("stick").style, { left: `${event.clientX}px`, top: `${event.clientY}px` });
      $("stick").hidden = false;
    } else {
      Object.assign(drag, { id: event.pointerId, x: event.clientX, y: event.clientY, moved: 0 });
    }
    screen.setPointerCapture(event.pointerId);
  });
  screen.addEventListener("pointermove", (event) => {
    if (document.pointerLockElement) {
      look(event.movementX, event.movementY, 0.0021);
    } else if (above.on) {
      if (!fingers.has(event.pointerId)) return;
      const apart = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
      const old = fingers.get(event.pointerId), wide = fingers.size === 2 ? apart() : 0;
      fingers.set(event.pointerId, [event.clientX, event.clientY]);
      const dx = event.clientX - old[0], dy = event.clientY - old[1];
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > 5) above.drag(dx / fingers.size, dy / fingers.size, innerHeight);
      if (wide) above.zoom(wide / Math.max(20, apart()), aspect());
    } else if (event.pointerId === stick.id) {
      const dx = (event.clientX - stick.startX) / 55, dy = (event.clientY - stick.startY) / 55, length = Math.max(1, Math.hypot(dx, dy));
      stick.x = dx / length;
      stick.y = dy / length;
      $("stick").firstElementChild.style.transform = `translate(${stick.x * 34}px,${stick.y * 34}px)`;
    } else if (event.pointerId === drag.id) {
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      look(dx, dy, event.pointerType === "touch" ? 0.0055 : 0.004);
      Object.assign(drag, { x: event.clientX, y: event.clientY });
    }
  });
  const release = (event) => {
    if (fingers.delete(event.pointerId)) {
      if (above.on && drag.moved < 5 && event.type === "pointerup") pointAt(event.clientX, event.clientY);
      if (!fingers.size) drag.id = null;
      return;
    }
    if (event.pointerId === stick.id) {
      Object.assign(stick, { id: null, x: 0, y: 0 });
      $("stick").hidden = true;
      $("stick").firstElementChild.style.transform = "";
    } else if (event.pointerId === drag.id) {
      drag.id = null;
      if (drag.moved < 5 && event.type === "pointerup" && event.pointerType !== "touch") lock();
    }
  };
  screen.addEventListener("pointerup", release);
  screen.addEventListener("pointercancel", release);
  document.addEventListener("pointerlockchange", () => $("dot").classList.toggle("locked", Boolean(document.pointerLockElement)));
}

// --- Start ---

async function checkModel() {
  let problem;
  try {
    problem = (await api.getModel()).problem;
  } catch (error) {
    problem = error.message;
  }
  if (!problem && graphics.software) problem = "The game runs without your graphics card, so it is slow and has no ray tracing. " + (IN_APP ? "Install the newest driver for your graphics card." : "Turn on graphics acceleration in the system settings of your browser.");
  $("warning").textContent = problem;
  $("warning").hidden = !problem;
}

const pause = () => new Promise((resolve) => setTimeout(resolve));

async function start() {
  const progress = async (part, text) => {
    $("bar").style.width = `${Math.round(part * 100)}%`;
    $("loading-text").textContent = text;
    await pause();
  };
  await progress(0.02, "Calling the staff");
  const staff = await api.getStaff();
  game.agents = Object.fromEntries(staff.map((agent) => [agent.slug, agent]));
  await Promise.all([document.fonts.load("700 20px Atkinson"), document.fonts.load("400 20px Atkinson"), document.fonts.load("20px Pixelify")]);

  scene = new Scene();
  scene.background = new Color("#0b0e14");
  graphics = new Graphics(screen, scene, storage.getItem("agent-office-tracing") || "auto");
  graphics.setBlur((storage.getItem("agent-office-blur") || (calm.matches ? "off" : "on")) === "on");
  camera = graphics.camera;
  const [{ map }, bodies] = await Promise.all([loadLight(), Promise.all(Object.keys(SEATS).map(async (slug) => [slug, await loadBody(slug)])).then(Object.fromEntries), paintSurfaces((part) => progress(0.05 + part * 0.45, "Laying the floors"))]);
  lamps = new Lamps();
  world = await buildWorld(scene, (part) => progress(0.5 + part * 0.25, "Moving the furniture"));
  if (map && map.image.height !== world.bake.atlas.high) console.warn("The office changed since the light was worked out. Run: npm run bake");
  for (const [slug, seat] of Object.entries(SEATS)) {
    staffBodies[slug] = new Person(bodies[slug], STAFF[slug].look, seat.x + 0.5, seat.y + 0.7, new Vector3(seat.x + 0.52, 0.782, seat.y + 1.26), new Vector3(seat.x + 0.9, 0.782, seat.y + 1.27));
    staffBodies[slug].update(0, 1, { working: false, talking: false, visitor: null });
    const { group, spare, place } = staffBodies[slug], table = COUNCIL[slug];
    place.position.set(table.x, 0, table.z);
    place.rotation.y = table.face;
    world.groups[floorAt(seat.x, seat.y)].add(group, spare);
    world.groups.meeting.add(place);
  }
  await progress(0.78, "Polishing the brass");
  outside = new Outside(graphics.renderer);
  scene.add(outside.group);
  graphics.setSun(world.sun);
  above = new Above(scene);
  graphics.renderer.clippingPlanes = [above.knife];
  graphics.photograph(world.groups);
  await progress(0.86, "Warming up the graphics card");
  await graphics.warmUp();
  await progress(0.97, "Making coffee");

  voices = new Voices((pitch) => play([pitch], { shape: "sine", loud: 0.05, long: 0.08 }));
  voices.on = storage.getItem("agent-office-sound") !== "off";
  game.desks = new Desks(Object.keys(STAFF), api, storage, changed);
  game.council = newTalk();
  recital = new Recital($("keys"), { sound, heard: () => voices.on, shown: world.keys, leave: standUp });
  panel = new Panel(game);
  gather();
  held = makeHeld();
  makeLabels();
  makeMap();
  makeCrew();
  resize();
  world.showSolved(game.desks.solved);
  showScore();
  showSound();
  listen();
  $("prompt").addEventListener("click", interact);
  $("cases").addEventListener("click", () => panel.cases());
  $("staff").addEventListener("click", () => panel.staff());
  $("view").addEventListener("click", () => { $("view").blur(); switchView(); });
  $("meet").addEventListener("click", openMeeting);
  $("picked-chat").addEventListener("click", () => panel.agent(chosen));
  $("picked-walk").addEventListener("click", () => game.walkTo(chosen));
  $("help").addEventListener("click", () => panel.help());
  document.body.classList.toggle("app", IN_APP);
  $("quit").hidden = !IN_APP;
  $("quit").addEventListener("click", () => window.close());
  $("sound").addEventListener("click", () => {
    $("sound").blur();
    voices.on = !voices.on;
    if (!voices.on) voices.stop();
    remember("agent-office-sound", voices.on ? "on" : "off");
    showSound();
    play([660]);
  });
  for (const element of document.querySelectorAll("nav button, #prompt")) element.addEventListener("pointerup", () => element.blur());
  graphics.draw(0, 0.016);
  world.sun.shadow.autoUpdate = false; // the sun and the furniture stand still
  $("loading").hidden = true;
  if (!storage.getItem("agent-office-seen-3d")) {
    remember("agent-office-seen-3d", "yes");
    panel.help();
  }
  // You come up from the street
  world.lift.arrive(calm.matches ? 0.01 : 3, () => play([784, 587], { shape: "sine", loud: 0.09, long: 0.9, gap: 0.28 }));
  requestAnimationFrame((now) => {
    last = now;
    frame(now);
  });
  const poll = async () => {
    const [answer] = await Promise.all([api.getBusy().catch(() => null), game.desks.update(), game.council.listen(), ...Object.values(game.talks).map((talk) => talk.listen())]);
    elsewhere = Boolean(answer?.busy);
    setTimeout(poll, 1000);
  };
  poll();
  checkModel();
  setInterval(checkModel, 15000);
  window.agentOffice = { PACE, gather, openMeeting, people: staffBodies, lamps, recital, sit, standUp, above, goUp, goDown, choose, player, game, voices, graphics, world }; // for the test robot
}

start().catch((error) => {
  console.error(error);
  $("loading").hidden = true;
  $("warning").textContent = error.message;
  $("warning").hidden = false;
});
