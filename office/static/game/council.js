// Talking with one agent at the desk, with a few in your office, or with everybody at the long table. This file
// keeps track of who says what, one after the other. panel.js shows the words, main.js moves the people.

const READ = 46, LEAST = 2400; // how long a sentence stays when nobody reads it out loud, in milliseconds

export class Council {
  /**
   * api: callMeeting, openDesk, listen, answer and closeMeeting.
   * speak(slug, text): reads it out loud and returns how many milliseconds that takes at most, or 0 without a voice.
   * talking(slug): is that voice still busy? changed(): something new to show.
   */
  constructor(api, { speak, talking, hush, changed, clock = () => performance.now() }) {
    Object.assign(this, { api, speak, talking, hush, changed, clock });
    this.clear();
  }

  clear() {
    Object.assign(this, { on: false, id: null, idea: "", heard: 0, queue: [], lines: [], people: [], place: "meeting", doing: null, old: false, minutes: null, problem: "", working: false, ended: false, thinking: null, now: null, until: 0, failures: 0 });
  }

  /** people: who should come. place: "meeting", "office" or "phone". Without an idea they come and wait for what you say. */
  async call(idea, people = [], place = "meeting") {
    const { id } = await this.api.callMeeting(idea, people, place);
    this.clear();
    Object.assign(this, { on: true, id, idea, people, place, working: Boolean(idea) });
    this.changed();
  }

  /** The talk with one agent at the desk. What you said before is still there. */
  async sitDown(slug) {
    if (this.on) return;
    const { id } = await this.api.openDesk(slug);
    if (this.on) return;
    this.clear();
    Object.assign(this, { on: true, id, people: [slug], place: "desk", working: true, old: true });
    await this.listen();
  }

  async say(text, to) {
    await this.api.answer(this.id, text, to);
    this.problem = "";
    this.working = true;
    this.changed();
  }

  async close() {
    await this.api.closeMeeting(this.id, true);
    this.problem = "";
    this.working = this.ended = true;
    this.changed();
  }

  leave() {
    // Also without minutes they remember what you talked about
    if (this.on && !this.ended && this.place !== "desk" && this.lines.length) this.api.closeMeeting(this.id, false).catch(() => {});
    this.hush();
    this.clear();
    this.changed();
  }

  /** Everybody said what they wanted, and you heard all of it. */
  get yourTurn() {
    return this.on && !this.working && !this.queue.length && !this.now;
  }

  /** Who has the word: a slug, "boss", or null. */
  get speaker() {
    return this.now?.who || (this.yourTurn ? "boss" : null);
  }

  async listen() {
    if (!this.on || (!this.working && !this.behind)) return;
    const { id } = this;
    let data;
    try {
      data = await this.api.listen(id, this.heard);
      this.failures = 0;
    } catch {
      this.failures += 1;
      if (this.failures >= 5 && this.id === id) {
        if (this.place === "desk") this.on = false; // the next word starts it again
        Object.assign(this, { working: false, problem: "I lost the meeting, because the app stopped or started again. Please call everybody again." });
        this.changed();
      }
      return;
    }
    if (this.id !== id) return;
    this.heard += data.events.length;
    if (this.old) {
      // You heard this last time
      for (const event of data.events) if (["said", "you"].includes(event.type)) this.lines.push({ who: event.who || "boss", text: event.text, doubt: event.doubt });
      this.old = false;
    } else this.queue.push(...data.events);
    this.behind = data.working;
    this.working = data.working;
    if (data.events.length || !data.working) this.changed();
  }

  /** Goes on to the next sentence when the last one was heard. Call this often. */
  step() {
    if (!this.on) return;
    if (this.now) {
      if (this.clock() < this.until && !(this.now.aloud && this.clock() > this.now.from + 900 && !this.talking(this.now.who))) return;
      this.now = null;
      this.changed();
    }
    while (this.queue.length && !this.now) this.show(this.queue.shift());
  }

  show(event) {
    if (event.type === "thinking") Object.assign(this, { thinking: event.who, doing: null });
    if (event.type === "step") this.doing = event;
    if (event.type === "silent") this.thinking = null;
    if (event.type === "you") this.lines.push({ who: "boss", text: event.text });
    if (event.type === "said") {
      this.thinking = null;
      this.doing = null;
      this.lines.push({ who: event.who, text: event.text, to: event.to, doubt: event.doubt });
      const aloud = this.speak(event.who, event.text), from = this.clock();
      this.now = { who: event.who, text: event.text, aloud: aloud > 0, from };
      this.until = from + (aloud || Math.max(LEAST, event.text.length * READ));
    }
    if (event.type === "error") Object.assign(this, { problem: event.text, thinking: null, ended: this.ended && Boolean(this.minutes) });
    if (event.type === "minutes") this.minutes = event;
    this.changed();
  }

  /** Do not wait for the voice. all: everything that was said until now. */
  skip(all = false) {
    this.hush();
    this.now = null;
    if (all) while (this.queue.length) { this.show(this.queue.shift()); this.hush(); this.now = null; }
    else this.step();
    this.changed();
  }

  /** The minutes as text, to copy. */
  text(names) {
    const { minutes: m } = this, list = (title, items) => (items.length ? `\n${title}\n${items.map((item) => `- ${item.who ? `${names[item.who]}: ${item.text}` : item}`).join("\n")}\n` : "");
    return `The idea\n${this.idea}\n\nIn short\n${m.summary}\n${list("Best ideas", m.ideas)}${list("Risks", m.risks)}${list("Questions for you", m.questions)}${list("First steps", m.next)}`;
  }
}
