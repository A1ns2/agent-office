// The grand piano and the radio. The piano is worked out in numbers, like the steps and the rain. The radio plays
// a random episode of a music podcast, and without internet the band of the house plays something slow.

/** One note of a grand piano: strings that are a little out of tune with themselves, and a felt hammer. */
export function makeNote(note, rate, seconds = 3.6) {
  const out = new Float32Array(Math.round(rate * seconds)), pitch = 440 * 2 ** ((note - 69) / 12), stiff = 0.00028 * (pitch / 262) ** 0.6, slow = (pitch / 262) ** 0.42;
  for (let k = 1; k <= 18; k++) {
    const own = pitch * k * Math.sqrt(1 + stiff * k * k);
    if (own > Math.min(7500, rate * 0.45)) break;
    // The hammer hits an eighth of the string, so every eighth tone is missing. High tones are softer and end sooner
    const loud = (Math.abs(Math.sin((Math.PI * k) / 7.6)) + 0.05) / k ** 1.25, fall = (0.55 + 0.3 * k) * slow;
    for (const [tune, share] of [[0.9997, 0.55], [1.00035, 0.45]]) {
      const turn = (2 * Math.PI * own * tune) / rate, phase = k * 1.7 + tune * 900;
      for (let i = 0; i < out.length; i++) { const t = i / rate; out[i] += Math.sin(turn * i + phase) * loud * share * (0.72 * Math.exp(-t * fall * 2.4) + 0.28 * Math.exp(-t * fall * 0.6)); }
    }
  }
  let felt = 0, top = 0;
  for (let i = 0; i < rate * 0.03; i++) { felt += (Math.sin(i * 12.9898 + note) * 43758.5453 % 1 - felt) * 0.12; out[i] += felt * 0.5 * Math.exp(-i / (rate * 0.006)); }
  for (const v of out) top = Math.max(top, Math.abs(v));
  const rise = rate * 0.0025, end = rate * 0.2;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] / top) * 0.9 * Math.min(1, i / rise) * Math.min(1, (out.length - i) / end);
  return out;
}

export class Piano {
  /** to: where the sound goes. */
  constructor(context, to = context.destination) {
    Object.assign(this, { context, to, notes: new Map() });
  }

  /** Plays a note and gives back a function that lets the key go. */
  play(note, loud = 0.5, at = this.context.currentTime) {
    const { context } = this;
    if (!this.notes.has(note)) {
      const data = makeNote(note, 24000), buffer = context.createBuffer(1, data.length, 24000);
      buffer.getChannelData(0).set(data);
      this.notes.set(note, buffer);
    }
    const source = context.createBufferSource(), volume = context.createGain();
    source.buffer = this.notes.get(note);
    volume.gain.value = loud * 0.42;
    source.connect(volume).connect(this.to);
    source.start(Math.max(at, context.currentTime));
    return (when = context.currentTime) => { volume.gain.setTargetAtTime(0, Math.max(when, context.currentTime), 0.09); source.stop(Math.max(when, context.currentTime) + 0.8); };
  }
}

/** The first prelude of the Well-Tempered Clavier, by Johann Sebastian Bach (1722). Five notes per bar, broken up. */
const PRELUDE = `60 64 67 72 76|60 62 69 74 77|59 62 67 74 77|60 64 67 72 76|60 64 69 76 81|60 62 66 69 74|59 62 67 74 79|59 60 64 67 72|57 60 64 67 72|50 57 62 66 72|55 59 62 67 71|55 58 64 67 73|53 57 62 69 74|53 56 62 65 71|52 55 60 67 72|52 53 57 60 65|50 53 57 60 65|43 50 55 59 65|48 52 55 60 64|48 55 58 60 64|41 53 57 60 64|42 48 57 60 64|44 53 59 60 62|43 53 55 59 62|43 52 55 60 64|43 50 55 60 65|43 50 55 59 65|43 51 57 60 66|43 52 55 60 67|43 50 55 60 65|43 50 55 59 65|36 48 55 58 64`.split("|").map((bar) => bar.split(" ").map(Number));

/** All notes in order: which one, when it starts and how long it sounds, in seconds. */
export function prelude(beat = 0.215) {
  const notes = [];
  PRELUDE.forEach((bar, i) => {
    for (const half of [0, 1]) [0, 1, 2, 3, 4, 2, 3, 4].forEach((k, step) => notes.push({ note: bar[k], at: (i * 16 + half * 8 + step) * beat, long: beat * (k < 2 ? 8 - step : 1.6), loud: k === 0 ? 0.5 : 0.36 }));
  });
  const end = PRELUDE.length * 16 * beat;
  [36, 48, 52, 55, 60].forEach((note, i) => notes.push({ note, at: end + i * 0.09, long: 3.2, loud: 0.42 }));
  return notes;
}

/** The keys of the computer, from C. The row above has the black keys. */
export const LETTERS = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16 };

/** Slow jazz without a radio station: piano chords, a walking bass and a brush. */
class Band {
  constructor(context, to) {
    this.piano = new Piano(context, to);
    this.context = context;
    this.to = to;
    this.next = context.currentTime + 0.2;
    this.beat = 0;
    this.timer = setInterval(() => this.ahead(), 200);
  }

  ahead() {
    const { context } = this, long = 0.62, chords = [[50, [65, 69, 72, 76]], [43, [65, 69, 71, 76]], [48, [64, 67, 71, 74]], [45, [64, 67, 69, 73]], [50, [65, 69, 72, 77]], [43, [65, 68, 71, 75]], [48, [64, 67, 69, 74]], [48, [64, 67, 69, 74]]];
    while (this.next < context.currentTime + 0.7) {
      const bar = Math.floor(this.beat / 4), [root, chord] = chords[bar % 8], quarter = this.beat % 4, following = chords[(bar + 1) % 8][0], walk = [root, root + 4, root + 7, following + (following > root ? -1 : 1)][quarter];
      this.piano.play(walk - 12, 0.62, this.next)(this.next + long * 0.92);
      if (quarter === 0 || (quarter === 2 && Math.random() < 0.6)) for (const note of chord) this.piano.play(note, 0.17 + Math.random() * 0.06, this.next + (quarter ? long * 0.66 : 0) + Math.random() * 0.02)(this.next + long * 1.9);
      if (Math.random() < 0.55) this.piano.play(chord[Math.floor(Math.random() * 4)] + 12, 0.24, this.next + (Math.random() < 0.5 ? long * 0.66 : 0))(this.next + long * 1.7);
      if (quarter % 2) this.brush(this.next);
      this.next += long;
      this.beat += 1;
    }
  }

  brush(at) {
    const { context } = this, rate = context.sampleRate, buffer = context.createBuffer(1, rate * 0.16, rate), data = buffer.getChannelData(0), source = context.createBufferSource(), high = context.createBiquadFilter(), volume = context.createGain();
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / data.length) ** 2;
    source.buffer = buffer;
    Object.assign(high, { type: "bandpass" }).frequency.value = 3800;
    volume.gain.value = 0.045;
    source.connect(high).connect(volume).connect(this.to);
    source.start(at);
  }

  stop() {
    clearInterval(this.timer);
  }
}

/** What you hear comes from the place of the radio, and gets softer when you walk away. */
export class Radio {
  /** next: asks the server for an episode. changed: something new to show. */
  constructor(context, next, changed) {
    Object.assign(this, { context, next, changed, on: false, busy: false, playing: null, problem: "", loud: 0.6 });
    this.volume = context.createGain();
    this.volume.gain.value = 0;
    const low = context.createBiquadFilter(), high = context.createBiquadFilter();
    // A small loudspeaker behind cloth
    low.type = "highpass"; low.frequency.value = 140;
    high.type = "lowpass"; high.frequency.value = 5200;
    this.place = new PannerNode(context, { panningModel: "HRTF", distanceModel: "inverse", refDistance: 1.8, rolloffFactor: 1.1, maxDistance: 40 });
    this.enter = low;
    low.connect(high).connect(this.volume).connect(this.place).connect(context.destination);
  }

  /** at: which radio you stand at. band: do not use the internet. */
  async start(at, band = false) {
    this.stop(false);
    const turn = this.turn = Symbol("turn");
    this.place.positionX.value = at.x; this.place.positionY.value = 0.8; this.place.positionZ.value = at.z;
    Object.assign(this, { on: true, at, busy: !band, problem: "", playing: null });
    this.changed();
    if (!band) {
      try {
        // Not every episode plays, so it tries a few
        for (let i = 0; i < 3 && this.turn === turn; i++) {
          const one = await this.next();
          if (this.turn !== turn) return;
          if (await this.load(one, turn)) {
            Object.assign(this, { playing: one, busy: false });
            this.changed();
            return;
          }
        }
        if (this.turn === turn) this.problem = "The episodes do not play now, so the band of the house plays.";
      } catch (error) {
        if (this.turn === turn) this.problem = `${error.message} The band of the house plays instead.`;
      }
      if (this.turn !== turn) return;
    }
    this.band = new Band(this.context, this.enter);
    Object.assign(this, { busy: false, playing: { show: "The band of the house", title: "Slow, for a rainy evening", year: "" } });
    this.changed();
  }

  load({ id }, turn) {
    return new Promise((resolve) => {
      const sound = this.sound = new Audio(`/api/radio/${encodeURIComponent(id)}`), source = this.context.createMediaElementSource(sound);
      this.source = source;
      source.connect(this.enter);
      const give = (worked) => { clearTimeout(limit); resolve(worked && this.turn === turn); }, limit = setTimeout(() => give(false), 20000);
      sound.addEventListener("playing", () => give(true), { once: true });
      sound.addEventListener("error", () => give(false), { once: true });
      sound.addEventListener("ended", () => { if (this.turn === turn && this.on) this.start(this.at); });
      sound.play().catch(() => give(false));
    });
  }

  stop(tell = true) {
    this.turn = null;
    this.on = false;
    this.playing = null;
    this.sound?.pause();
    if (this.sound) this.sound.src = "";
    this.source?.disconnect();
    this.band?.stop();
    this.sound = this.source = this.band = null;
    if (tell) this.changed();
  }

  /** Call this often. heard: is the sound of the game on? */
  update(heard) {
    this.volume.gain.setTargetAtTime(this.on && heard ? this.loud : 0, this.context.currentTime, 0.15);
  }
}
