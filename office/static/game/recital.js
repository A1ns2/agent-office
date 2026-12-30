// Playing the grand piano: with the keys of your computer, with the mouse or a finger, or let it play by itself.

import { LETTERS, Piano, prelude } from "./music.js";
import { add } from "./panel.js";

const BLACK = new Set([1, 3, 6, 8, 10]), LOWEST = 36, HIGHEST = 84, WIDE = 17; // keys on the screen

export class Recital {
  /** element: where the keys come. sound: gives the AudioContext. shown: the keys of the piano in the room. leave: you get up. */
  constructor(element, { sound, heard, shown, leave }) {
    Object.assign(this, { element, sound, heard, shown, leave, on: false, first: 60, held: new Map(), song: null });
  }

  open() {
    this.on = true;
    this.element.hidden = false;
    document.body.classList.add("piano");
    this.draw();
  }

  close() {
    this.stopSong();
    for (const id of [...this.held.keys()]) this.up(id);
    this.on = false;
    this.element.hidden = true;
    document.body.classList.remove("piano");
  }

  draw() {
    this.element.replaceChildren();
    const row = add(this.element, "div", "", "row"), letters = Object.fromEntries(Object.entries(LETTERS).map(([code, step]) => [step, code === "Semicolon" ? ";" : code.slice(3)]));
    const button = (text, action) => { const one = add(row, "button", text); one.type = "button"; one.addEventListener("click", () => { one.blur(); action(); }); return one; };
    button("Lower (Z)", () => this.move(-12));
    button("Higher (X)", () => this.move(12));
    this.songButton = button(this.song ? "Stop the music" : "Play something for me", () => (this.song ? this.stopSong() : this.playSong()));
    button("Get up (Esc)", () => this.leave());
    const board = add(this.element, "div", "", "board");
    this.buttons = new Map();
    for (let step = 0; step < WIDE; step++) {
      const note = this.first + step, key = add(board, "button", "", BLACK.has(note % 12) ? "black" : "");
      key.type = "button";
      key.setAttribute("aria-label", `${["C", "C sharp", "D", "D sharp", "E", "F", "F sharp", "G", "G sharp", "A", "A sharp", "B"][note % 12]} ${Math.floor(note / 12) - 1}`);
      add(key, "span", letters[step]);
      key.addEventListener("pointerdown", (event) => { event.preventDefault(); this.down(`p${event.pointerId}`, note); });
      key.addEventListener("pointerenter", (event) => { if (event.buttons) { this.up(`p${event.pointerId}`); this.down(`p${event.pointerId}`, note); } });
      for (const end of ["pointerup", "pointerleave", "pointercancel"]) key.addEventListener(end, (event) => this.up(`p${event.pointerId}`));
      this.buttons.set(note, key);
    }
  }

  move(steps) {
    this.first = Math.max(LOWEST, Math.min(HIGHEST, this.first + steps));
    this.draw();
  }

  down(id, note, loud = 0.62) {
    if (this.held.has(id)) return;
    let release = () => {};
    if (this.heard()) {
      this.piano ||= new Piano(this.sound());
      release = this.piano.play(note, loud);
    }
    this.held.set(id, { note, release });
    this.show(note, true);
  }

  up(id) {
    const one = this.held.get(id);
    if (!one) return;
    this.held.delete(id);
    one.release();
    this.show(one.note, false);
  }

  show(note, on) {
    if (on) this.shown.press(note);
    else this.shown.release(note);
    this.buttons?.get(note)?.classList.toggle("down", on);
  }

  /** A key of the computer. Gives back true when the piano used it. */
  key(event, down) {
    if (!this.on) return false;
    if (event.code in LETTERS) {
      if (!down) this.up(event.code);
      else if (!event.repeat) { this.stopSong(); this.down(event.code, this.first + LETTERS[event.code]); }
      return true;
    }
    if (!down || event.repeat) return false;
    if (event.code === "KeyZ") this.move(-12);
    else if (event.code === "KeyX") this.move(12);
    else if (event.code === "Escape") this.leave();
    else return false;
    return true;
  }

  playSong() {
    const notes = prelude(), start = performance.now() + 250;
    let next = 0;
    this.song = setInterval(() => {
      const now = (performance.now() - start) / 1000;
      while (next < notes.length && notes[next].at < now + 0.02) {
        const { note, long, loud } = notes[next], id = `s${next}`;
        this.down(id, note, loud * 1.25);
        setTimeout(() => this.up(id), long * 1000);
        next += 1;
      }
      if (next >= notes.length && now > notes.at(-1).at + 4) this.stopSong();
    }, 15);
    this.songButton.textContent = "Stop the music";
  }

  stopSong() {
    if (!this.song) return;
    clearInterval(this.song);
    this.song = null;
    for (const id of [...this.held.keys()]) if (id[0] === "s") this.up(id);
    if (this.songButton) this.songButton.textContent = "Play something for me";
  }
}
