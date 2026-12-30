// Keeps track of what every agent is doing. Knows nothing about drawing.

import { sayEvent } from "./staff.js";

const STORE = "agent-office";

export class Desks {
  /** api: getTask and giveTask. storage: something like localStorage. */
  constructor(slugs, api, storage, changed) {
    this.api = api;
    this.storage = storage;
    this.changed = changed;
    this.solved = new Set();
    this.all = Object.fromEntries(slugs.map((slug) => [slug, this.empty()]));
    this.load();
  }

  empty() {
    return { state: "idle", task: null, events: [], result: null, problem: "", caseId: null, failures: 0, seen: false };
  }

  load() {
    try {
      const saved = JSON.parse(this.storage.getItem(STORE) || "{}");
      for (const id of saved.solved || []) this.solved.add(id);
      for (const [slug, { task, caseId, seen }] of Object.entries(saved.tasks || {})) {
        if (this.all[slug]) Object.assign(this.all[slug], { state: "working", task, caseId: caseId || null, seen: Boolean(seen) });
      }
    } catch {
      // Nothing saved, or the browser does not allow it
    }
  }

  save() {
    const tasks = Object.fromEntries(Object.entries(this.all).filter(([, d]) => d.task).map(([slug, d]) => [slug, { task: d.task, caseId: d.caseId, seen: d.seen }]));
    try {
      this.storage.setItem(STORE, JSON.stringify({ solved: [...this.solved], tasks }));
    } catch {
      // The game also works without saving
    }
  }

  async give(slug, form, caseId = null) {
    const { id } = await this.api.giveTask(form);
    this.all[slug] = Object.assign(this.empty(), { state: "working", task: id, caseId });
    this.save();
    this.changed(slug, "working");
  }

  clear(slug) {
    this.all[slug] = this.empty();
    this.save();
    this.changed(slug, "idle");
  }

  /** The player looks at the report. Returns true when that solves a case for the first time. */
  read(slug) {
    const desk = this.all[slug], { result, caseId } = desk;
    desk.seen = true;
    this.save();
    if (!result || !caseId || this.solved.has(caseId)) return false;
    this.solved.add(caseId);
    this.save();
    return true;
  }

  says(slug) {
    const desk = this.all[slug];
    if (desk.state !== "working") return "";
    if (desk.events.length) return sayEvent(desk.events.at(-1));
    const other = Object.values(this.all).some((d) => d !== desk && d.state === "working" && d.events.length);
    return other ? "Waiting for the computer" : "Starting";
  }

  async update() {
    await Promise.all(Object.keys(this.all).filter((slug) => this.all[slug].state === "working").map((slug) => this.updateOne(slug)));
  }

  async updateOne(slug) {
    const desk = this.all[slug];
    let data;
    try {
      data = await this.api.getTask(desk.task, desk.events.length);
      desk.failures = 0;
    } catch {
      desk.failures += 1;
      if (desk.failures >= 5) this.finish(slug, desk, "I lost this task, because the app stopped or started again. Please give it to me again.");
      return;
    }
    if (this.all[slug] !== desk) return; // a new task was given in the meantime
    desk.events.push(...data.events);
    const last = desk.events.at(-1);
    if (last?.type === "result") {
      Object.assign(desk, { state: "done", result: last });
      this.changed(slug, "done");
    } else if (last?.type === "error" || data.finished) {
      this.finish(slug, desk, last?.text || "Something went wrong. Please give me the task again.");
    } else if (data.events.length) {
      this.changed(slug, "working");
    }
  }

  finish(slug, desk, problem) {
    Object.assign(desk, { state: "problem", problem, task: null });
    this.save();
    this.changed(slug, "problem");
  }
}
