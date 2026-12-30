// The sound of walking and of rain, worked out in numbers. There are no sound files.
//
// A step is a leather shoe: first the heel, a short dry knock, and a tenth of a second later the sole, softer and
// wider. Then the room answers very quietly. Every part dies out within a few hundredths of a second, so nothing
// rings like metal and nothing thuds like a block.

import { WINDOWS, floorAt, middleOf } from "./map.js";

const roomAt = (x, z) => { const room = floorAt(Math.floor(x), Math.floor(z)); return room === "door" ? "hall" : room; };

/**
 * knock: the heel, as heights (hertz) with how long (seconds) and how loud each is. sole: from how low to how high the soft part
 * sounds, how long and how loud. room: how much the walls answer. top: nothing sounds above this.
 */
const FLOORS = {
  marble: { knock: [[290, 0.012, 0.42], [560, 0.009, 0.7], [930, 0.007, 0.72], [1480, 0.005, 0.55], [2300, 0.003, 0.32]], sole: [380, 1700, 0.036, 0.62], room: 0.2, top: 3400, loud: 0.62 },
  wood: { knock: [[195, 0.013, 0.46], [330, 0.011, 0.66], [540, 0.0095, 0.7], [860, 0.006, 0.4], [1300, 0.004, 0.2]], sole: [230, 1050, 0.042, 0.62], room: 0.13, top: 2200, loud: 0.78 },
  rug: { knock: [[160, 0.016, 0.6], [240, 0.012, 0.52], [360, 0.01, 0.4], [540, 0.006, 0.18]], sole: [160, 640, 0.055, 0.7], room: 0.03, top: 900, loud: 0.8 },
};
export const KINDS = Object.keys(FLOORS);

/** Random numbers that are the same every time. */
function dice(seed) {
  let a = seed * 7919 + 13;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** A filter that lets sounds through below (or above) a height, twice as steep as a simple one. */
function filter(data, high, rate, above = false) {
  const part = 1 - Math.exp((-2 * Math.PI * high) / rate);
  for (let round = 0; round < 2; round++) {
    let v = 0;
    for (let i = 0; i < data.length; i++) { v += (data[i] - v) * part; data[i] = above ? data[i] - v : v; }
  }
  return data;
}

/** One footstep as numbers from -1 to 1. seed: every step is a little different. run: 0 walking, 1 running. */
export function makeStep(kind, seed, rate, run = 0) {
  const floor = FLOORS[kind], random = dice(seed), out = new Float32Array(Math.round(rate * 0.34)), own = 0.93 + random() * 0.14;
  /** A touch: a height that dies out at once, mixed with rustle around it. Like a knuckle on wood, never like a bell. */
  const tap = (start, height, long, loud, rise = 0.0009) => {
    const turn = (2 * Math.PI * height) / rate, from = Math.round(start * rate), phase = random() * 0.5;
    let a = 0, b = 0;
    for (let i = 0; i < long * rate * 6 && from + i < out.length; i++) {
      const t = i / rate;
      a += -turn * b + (random() * 2 - 1) * 0.5 - a * turn * 0.7;
      b += turn * a;
      out[from + i] += (Math.sin(turn * i * (1 - t * 2.5) + phase) * 0.6 + a * 1.1) * Math.min(1, t / rise) * Math.exp(-t / long) * loud;
    }
  };
  // The heel
  for (const [height, long, loud] of floor.knock) tap(random() * 0.0008, height * own * (0.97 + random() * 0.06), long, loud * (0.85 + random() * 0.3));
  // The sole rolls down: many small touches from the heel to the toes
  const [low, high, long, loud] = floor.sole, later = (run ? 0.052 : 0.092) + random() * 0.012, touches = 26;
  for (let k = 0; k < touches; k++) { const when = random(); tap(later + when * long, low * (high / low) ** random() * own, 0.003 + random() * 0.005, (loud / 5) * (1 - when * 0.6) * (0.5 + random()), 0.0022); }
  // Leather moves a little over the floor in between
  for (let k = 0; k < 9; k++) tap(0.02 + random() * (later - 0.02), low * 1.3 * (1 + random()), 0.004, loud * 0.05, 0.003);
  // The walls answer: a few quiet copies
  const dry = out.slice();
  for (const [delay, share] of [[0.013, 0.5], [0.021, 0.42], [0.034, 0.34], [0.049, 0.24], [0.068, 0.17], [0.09, 0.1]]) { const d = Math.round(delay * rate); for (let i = d; i < out.length; i++) out[i] += dry[i - d] * share * floor.room; }
  filter(out, 115, rate, true);
  filter(out, floor.top * (run ? 1.12 : 1), rate);
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  const fade = rate * 0.06;
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh((out[i] / top) * 1.15) * 0.9 * Math.min(1, (out.length - i) / fade);
  return out;
}

/** Rain against a window, as a loop: a rush that swells a little and gets less, and drops that tick on the glass. */
export function makeRain(rate, seconds = 11) {
  const count = Math.round(rate * seconds), random = dice(31), tail = Math.round(rate * 0.7), rush = new Float32Array(count + tail), deep = new Float32Array(count + tail);
  for (let i = 0; i < rush.length; i++) { rush[i] = random() * 2 - 1; deep[i] = random() * 2 - 1; }
  filter(rush, 2600, rate); filter(rush, 380, rate, true);
  filter(deep, 420, rate); filter(deep, 90, rate, true); // the rain on the roofs further away
  // The wind: whole waves, so it fits together at the end
  for (let i = 0; i < rush.length; i++) { const a = (2 * Math.PI * i) / count; rush[i] = (rush[i] * (0.8 + 0.16 * Math.sin(a * 2) + 0.1 * Math.sin(a * 5 + 1)) + deep[i] * (1.5 + 0.4 * Math.sin(a * 3 + 2))) * 0.8; }
  // The end flows into the beginning, so you never hear the loop
  for (let i = 0; i < tail; i++) { const t = i / tail; rush[i] = rush[i] * Math.sqrt(t) + rush[count + i] * Math.sqrt(1 - t); }
  for (let k = 0; k < seconds * 34; k++) {
    const at = Math.floor(random() * count), force = 0.1 + random() ** 3 * 0.6, height = 700 + random() * 1900, long = 0.003 + random() * 0.007;
    for (let i = 0; i < rate * long * 6; i++) { const t = i / rate; rush[(at + i) % count] += Math.sin(2 * Math.PI * height * (1 - t * 6) * t) * Math.exp(-t / long) * Math.min(1, t / 0.001) * force * 0.3; }
  }
  return rush.slice(0, count);
}

/** What you hear of the rain at one window. far: metres. same: are you in the same room? Glass takes away the high sounds, and a wall takes away more. */
export function throughGlass(far, same) {
  return { loud: (same ? 1 : 0.4) * Math.min(1, Math.max(0, (18 - far) / 4)), high: (same ? 1500 : 480) - Math.min(far, 12) * (same ? 45 : 15) };
}

const SHAPES = 8; // different steps per floor, so you never hear the same one twice in a row

export class Steps {
  constructor(context) {
    this.context = context;
    const { sampleRate } = context;
    this.sounds = {};
    // One of everything now, the others one by one, so the game does not stop for it
    const waiting = [];
    for (let i = 0; i < SHAPES; i++) for (const run of [0, 1]) for (const kind of KINDS) waiting.push([kind, run, i]);
    const make = () => { const [kind, run, i] = waiting.shift(); (this.sounds[kind + run] ||= []).push(this.buffer(makeStep(kind, i + 1 + run * 50, sampleRate, run))); };
    for (let i = 0; i < KINDS.length * 2; i++) make();
    const next = () => { if (!waiting.length) return; make(); setTimeout(next, 60); };
    setTimeout(next, 60);
    this.left = false;
    this.last = -1;
  }

  buffer(data) {
    const result = this.context.createBuffer(1, data.length, this.context.sampleRate);
    result.getChannelData(0).set(data);
    return result;
  }

  /** One step. speed: metres per second. */
  play(kind, speed) {
    const { context } = this, run = speed > 4 ? 1 : 0, ready = this.sounds[kind + run].length;
    let pick = Math.floor(Math.random() * ready);
    if (pick === this.last) pick = (pick + 1) % ready;
    this.last = pick;
    this.left = !this.left;
    const source = context.createBufferSource(), volume = context.createGain(), side = context.createStereoPanner();
    source.buffer = this.sounds[kind + run][pick];
    source.playbackRate.value = (this.left ? 0.985 : 1.015) * (0.97 + Math.random() * 0.06); // a little higher or lower every time
    volume.gain.value = FLOORS[kind].loud * (0.2 + run * 0.05) * (0.85 + Math.random() * 0.3) * (speed < 1.5 ? 0.45 : 1);
    side.pan.value = this.left ? -0.1 : 0.1;
    source.connect(volume).connect(side).connect(context.destination);
    source.start();
  }

  /** The rain comes from the windows. Every window has its own place in the room, so you hear where it is. */
  startRain() {
    const { context } = this, sound = this.buffer(makeRain(context.sampleRate));
    this.shower = context.createGain();
    this.shower.gain.value = 0;
    this.shower.connect(context.destination);
    this.panes = WINDOWS.map((window, i) => {
      const source = context.createBufferSource(), glass = context.createBiquadFilter(), volume = context.createGain(), place = middleOf(window);
      const panner = new PannerNode(context, { panningModel: "HRTF", distanceModel: "inverse", refDistance: 2, rolloffFactor: 0.85, maxDistance: 30, positionX: place.x, positionY: 1.6, positionZ: place.z });
      source.buffer = sound;
      source.loop = true;
      source.playbackRate.value = 0.96 + (i % 5) * 0.02; // no two windows sound the same
      glass.type = "lowpass";
      glass.Q.value = 0.4;
      volume.gain.value = 0;
      source.connect(glass).connect(volume).connect(panner);
      source.start(0, (i * 2.7) % sound.duration);
      return { ...place, glass, volume, panner, size: Math.sqrt(window.w / 4), room: roomAt(place.x, place.z), playing: false };
    });
  }

  /** Call this often. you: x, z, yaw and pitch. high: 1 when you look from above. */
  rain(you, on, high = 0) {
    const { context } = this, now = context.currentTime, ear = context.listener;
    if (!this.shower) {
      if (!on) return;
      this.startRain();
    }
    this.shower.gain.setTargetAtTime(on ? 0.38 * (1 - high * 0.5) : 0, now, 0.25);
    const set = (name, value) => ear[name]?.setTargetAtTime(value, now, 0.04);
    if (ear.positionX) {
      set("positionX", you.x); set("positionY", 1.6); set("positionZ", you.z);
      set("forwardX", -Math.sin(you.yaw)); set("forwardY", 0); set("forwardZ", -Math.cos(you.yaw));
    } else {
      ear.setPosition(you.x, 1.6, you.z); // Firefox
      ear.setOrientation(-Math.sin(you.yaw), 0, -Math.cos(you.yaw), 0, 1, 0);
    }
    const room = roomAt(you.x, you.z);
    for (const pane of this.panes) {
      const { loud, high: top } = throughGlass(Math.hypot(pane.x - you.x, pane.z - you.z), pane.room === room), heard = on && loud > 0;
      // A window that you cannot hear costs nothing
      if (heard !== pane.playing && (heard || pane.volume.gain.value < 0.002)) {
        pane.playing = heard;
        if (heard) pane.panner.connect(this.shower);
        else pane.panner.disconnect();
      }
      pane.volume.gain.setTargetAtTime(heard ? loud * pane.size : 0, now, 0.3);
      pane.glass.frequency.setTargetAtTime(top, now, 0.3);
    }
  }
}

/** How far you come with one step, in metres. Who goes faster takes longer steps, so walking stays calm. */
export const stepLength = (speed) => 0.66 + 0.225 * speed;
