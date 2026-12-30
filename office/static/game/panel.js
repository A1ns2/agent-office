// The window with an agent, the cases and the staff list. Text from the model or a
// file always goes in as text, never as HTML.

import { CASES, DOORS, STAFF, sayStep } from "./staff.js";

const dialog = document.getElementById("panel");

export function add(parent, tag, text = "", className = "") {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

function button(parent, text, className, action) {
  const element = add(parent, "button", text, className);
  element.type = "button";
  element.addEventListener("click", action);
  return element;
}

export class Panel {
  constructor(game) {
    this.game = game; // agents, desks, carrying, and actions
    this.slug = null;
    this.room = null; // the talk that this window shows
    dialog.addEventListener("close", () => {
      this.slug = this.room = null;
      game.closed();
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) this.close();
    });
  }

  get isOpen() {
    return dialog.open;
  }

  close() {
    dialog.close();
  }

  /** side: next to the agent, so you can still see who you talk to. */
  start(title, subtitle, color, side = false) {
    this.room = null;
    dialog.replaceChildren();
    dialog.style.setProperty("--accent", color);
    dialog.classList.toggle("side", side);
    const top = add(dialog, "div", "", "top");
    const words = add(top, "div");
    add(words, "h2", title).id = "panel-title";
    if (subtitle) add(words, "p", subtitle);
    button(top, "Close", "", () => this.close());
    const body = add(dialog, "div", "", "body");
    if (!dialog.open) {
      this.game.opened();
      dialog.showModal();
    }
    dialog.scrollTop = 0;
    return body;
  }

  // --- One agent ---

  /** kind of line to say. Without it the agent says what fits the situation. */
  agent(slug, kind = "") {
    this.slug = slug;
    const staff = STAFF[slug], info = this.game.agents[slug], desk = this.game.desks.all[slug];
    const body = this.start(staff.person, `${info.name}, ${staff.room}`, staff.color, true);
    const { carrying } = this.game;
    kind ||= { working: "busy", done: "report", problem: "problem" }[desk.state] || (carrying && carrying.agent !== slug ? "wrong" : "hello");
    add(body, "p", `"${this.game.say(slug, kind)}"`, "says");
    if (desk.state === "working") this.working(body, slug);
    else {
      this.chat(body, slug);
      if (desk.state === "done") this.report(body, slug);
      else this.askForTask(body, slug);
    }
  }

  /** Talk with one agent: about the task they just did, an old one, or anything else. */
  chat(body, slug) {
    const box = add(body, "section", "", "chat"), name = STAFF[slug].person;
    add(box, "h3", `Talk with ${name}`);
    this.talkIn(box, this.game.talkWith(slug), { slug, hint: this.game.desks.all[slug].state === "done" ? "Ask anything about this report" : `Ask ${name} something, also about earlier tasks` });
  }

  /** Something changed at a desk while its window is open. */
  refresh(slug, state) {
    if (!this.isOpen || this.slug !== slug || state === "idle") return;
    const steps = dialog.querySelector(".steps");
    if (state === "working" && steps) this.steps(steps, slug);
    else this.agent(slug, state === "done" ? "done" : "");
  }

  askForTask(body, slug) {
    const { carrying, agents, desks } = this.game;
    const staff = STAFF[slug], info = agents[slug], desk = desks.all[slug];
    desk.seen = true;
    if (desk.state === "problem") add(body, "p", desk.problem, "error");
    const error = add(body, "p", "", "error");
    error.setAttribute("role", "alert");
    const send = async (form, caseId, control) => {
      form.set("slug", slug);
      control.disabled = true;
      error.textContent = "";
      try {
        await desks.give(slug, form, caseId);
        if (caseId) this.game.dropCase();
        this.agent(slug, "start");
      } catch (problem) {
        error.textContent = problem.message;
        control.disabled = false;
        error.scrollIntoView({ block: "nearest" });
      }
    };

    if (carrying) {
      const box = add(body, "div", "", "case");
      add(box, "h4", carrying.title);
      add(box, "p", carrying.text);
      if (carrying.agent === slug) {
        const hand = button(box, `Give this case to ${staff.person}`, "main", () => {
          const form = new FormData();
          for (const part of ["example", "question"]) if (carrying[part]) form.set(part, carrying[part]);
          send(form, carrying.id, hand);
        });
      } else {
        const right = STAFF[carrying.agent];
        add(box, "p", `"That is ${right.kind}. You need ${right.person} in the ${right.room.toLowerCase()}."`);
      }
    }

    add(body, "h3", "Give your own task");
    add(body, "p", `${info.job}. You get: ${info.get[0].toLowerCase()}${info.get.slice(1)}.`, "note");
    const form = add(body, "form");
    const field = (tag, name, label, hint) => {
      const text = add(form, "label", label + (hint ? " " : ""));
      if (hint) add(text, "span", hint);
      const input = add(form, tag);
      input.name = name;
      input.id = `field-${name}`;
      text.htmlFor = input.id;
      return input;
    };
    if (info.files) {
      Object.assign(field("input", "files", "Choose files"), { type: "file", multiple: true });
      Object.assign(field("textarea", "text", "Or paste the text"), { rows: 5, spellcheck: false });
    }
    const question = field("input", "question", info.task_label, info.files ? "You can leave this empty" : "");
    question.maxLength = 500;
    if (info.task) question.placeholder = info.task;
    const go = add(form, "button", "Give the task", "main");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      send(new FormData(form), null, go);
    });
    if (info.examples.length) {
      add(body, "h3", "Or try an example");
      const row = add(body, "div", "", "row");
      for (const name of info.examples) {
        const one = button(row, name, "plain", () => {
          const example = new FormData();
          example.set("example", name);
          send(example, null, one);
        });
      }
    }
  }

  working(body, slug) {
    add(body, "p", "You can walk around. You get a call when the report is ready.");
    this.steps(add(body, "ol", "", "steps"), slug);
    button(body, "Walk around", "main", () => this.close());
  }

  steps(list, slug) {
    const { desks } = this.game;
    list.replaceChildren();
    for (const event of desks.all[slug].events) if (event.type === "step") add(list, "li", sayStep(event) + (event.worked ? "" : " (did not work)"));
    add(list, "li", desks.says(slug) + "\u2026", "note");
  }

  report(body, slug) {
    const { desks, agents } = this.game;
    const desk = desks.all[slug], result = desk.result, quiz = slug === "study";
    if (desks.read(slug)) {
      const solved = CASES.find((c) => c.id === desk.caseId);
      const box = add(body, "div", "", "case");
      add(box, "h4", "Case solved");
      add(box, "p", `"${solved.title}" goes on the board. ${desks.solved.size} of ${CASES.length} cases are done.`);
      this.game.caseSolved();
    }
    if (result.verdict) add(body, "p", result.verdict.text[0].toUpperCase() + result.verdict.text.slice(1), `verdict w${result.verdict.weight}`);
    if (result.verdict?.raised) add(body, "p", "The AI was milder, but fixed rules found clear warning signs.", "note");
    if (!quiz) add(body, "p", result.conclusion);
    this.notes(body, "Check this yourself. It was not in the material:", result.unproven);
    if (result.findings.length) add(body, "h3", agents[slug].result_word);
    for (const finding of result.findings) this.finding(body, finding, quiz);
    this.notes(body, "Found by fixed rules, not by the AI", result.warnings);
    this.notes(body, "Left out, because there was no exact proof", result.removed.map((item) => item.title));
    this.notes(body, "Left out after a second look", result.dropped);
    const details = add(body, "details");
    add(details, "summary", "How I worked");
    const list = add(details, "ol", "", "steps");
    for (const event of desk.events) if (event.type === "step") add(list, "li", sayStep(event) + (event.worked ? "" : " (did not work)"));
    add(body, "p", "An AI model wrote this. The marked lines are real, but the model can miss things or explain them wrongly.", "note");
    button(body, "Give another task", "main", () => {
      desks.clear(slug);
      this.agent(slug, "hello");
    });
  }

  finding(body, finding, quiz) {
    const article = add(body, "article", "", "finding");
    const title = add(article, "h4", finding.title);
    if (finding.level) add(title, "span", `, ${finding.level}`, "level");
    let inside = article;
    if (quiz) {
      inside = add(article, "details");
      add(inside, "summary", "Show the answer");
    }
    add(inside, "p", finding.explanation);
    add(add(inside, "blockquote"), "mark", finding.full_line);
    const where = add(inside, "p", "", "where");
    if (finding.link?.startsWith("https://en.wikipedia.org/")) {
      const link = add(where, "a", `${finding.source} on Wikipedia`);
      Object.assign(link, { href: finding.link, target: "_blank", rel: "noreferrer" });
    } else {
      where.textContent = `${finding.source}, line ${finding.line}`;
    }
  }

  notes(body, title, items) {
    if (!items?.length) return;
    const box = add(body, "div", "", "careful");
    add(box, "strong", title);
    const list = add(box, "ul");
    for (const item of items) add(list, "li", item);
  }

  // --- Talking ---

  /** What everybody says, or the place to call them. people: who is chosen already. */
  meeting(people = null, place = "meeting") {
    this.slug = null;
    const { council } = this.game, name = { meeting: "Meeting room", office: "Your office", phone: "On the phone" }[council.on ? council.place : place];
    const names = council.people.map((slug) => STAFF[slug].person), about = council.idea ? council.idea.slice(0, 90) + (council.idea.length > 90 ? "\u2026" : "") : `With ${names.length > 3 ? `${names.length} people` : names.join(", ")}`;
    const body = this.start(council.on ? name : "Call your people", council.on ? about : "One, a few, or everybody", "#1f4a38", true);
    if (council.on) this.talkIn(body, council);
    else this.call(body, people || Object.keys(STAFF), place);
  }

  /** Choose who comes, and where. */
  call(body, people, place) {
    const form = add(body, "form"), chosen = new Set(people), boxes = {};
    add(form, "h3", "Who do you want to talk to?");
    const list = add(form, "div", "", "people");
    const count = () => {
      const many = chosen.size;
      go.textContent = where.value === "phone" ? `Phone ${many === 1 ? STAFF[[...chosen][0]].person : `${many} people`}` : `Call ${many === 9 ? "everybody" : many === 1 ? STAFF[[...chosen][0]].person : `${many} people`}`;
      go.disabled = !many;
      all.textContent = many === 9 ? "Nobody" : "Everybody";
    };
    for (const [slug, staff] of Object.entries(STAFF)) {
      const label = add(list, "label", "", "person"), box = boxes[slug] = add(label, "input");
      label.style.setProperty("--accent", staff.color);
      Object.assign(box, { type: "checkbox", checked: chosen.has(slug) });
      const words = add(label, "span");
      add(words, "b", staff.person);
      add(words, "small", this.game.agents[slug].name.replace(" agent", ""));
      box.addEventListener("change", () => { if (box.checked) chosen.add(slug); else chosen.delete(slug); count(); });
    }
    const all = button(form, "Everybody", "plain", () => {
      const on = chosen.size < 9;
      for (const [slug, box] of Object.entries(boxes)) { box.checked = on; if (on) chosen.add(slug); else chosen.delete(slug); }
      count();
    });
    const label = add(form, "label", "Where?"), where = add(form, "select");
    where.id = "where";
    label.htmlFor = where.id;
    for (const [value, text] of [["meeting", "In the meeting room"], ["office", "In my office"], ["phone", "On the phone. Everybody stays at the desk"]]) add(where, "option", text).value = value;
    where.value = place;
    where.addEventListener("change", count);
    const about = add(form, "label", "What is it about? "), idea = add(form, "textarea");
    add(about, "span", "You can leave this empty, and just start talking");
    Object.assign(idea, { rows: 5, maxLength: 3000, id: "idea", value: this.draft || "", placeholder: "An idea, a project, a question, or a task that somebody did before. For example: a free app where students of my school swap their old textbooks." });
    about.htmlFor = idea.id;
    idea.className = "words";
    idea.addEventListener("input", () => { this.draft = idea.value; });
    const error = add(form, "p", "", "error"), go = add(form, "button", "", "main");
    error.setAttribute("role", "alert");
    count();
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      go.disabled = true;
      error.textContent = "";
      try {
        await this.game.callMeeting(idea.value.trim(), Object.keys(STAFF).filter((slug) => chosen.has(slug)), where.value);
        this.draft = "";
        this.meeting();
      } catch (problem) {
        error.textContent = problem.message;
        go.disabled = false;
      }
    });
    add(body, "p", "It is one AI model that plays nine people. You get opinions and questions, not checked facts. They remember what you talk about. Everything stays on this computer.", "note");
  }

  /** Puts a talk in this window. */
  talkIn(body, council, { slug = "", hint = "" } = {}) {
    const talk = add(body, "div", "", "talk"), after = add(body, "div");
    talk.setAttribute("role", "log");
    this.room = { council, talk, after, slug, hint, shown: 0, stage: "" };
    this.hear();
  }

  /** Adds what is new, so the page does not jump while you read. */
  hear(from = this.room?.council) {
    const { room } = this;
    if (!this.isOpen || !room || room.council !== from) return;
    const { council, talk, after } = room, desk = Boolean(room.slug);
    if (!council.on && !desk) {
      this.meeting();
      return;
    }
    const low = dialog.scrollTop + dialog.clientHeight > dialog.scrollHeight - 90;
    // At a desk only the last part of a long talk
    if (desk && !room.shown && council.lines.length > 6) room.shown = council.lines.length - 6;
    for (; room.shown < council.lines.length; room.shown += 1) {
      const { who, text, to, doubt } = council.lines[room.shown], staff = STAFF[who], line = add(talk, "div", "", who === "boss" ? "line you" : "line");
      line.style.setProperty("--accent", staff?.color || "#13211f");
      add(line, "b", `${staff?.person || "You"}${to ? ` to ${STAFF[to].person}` : ""}`);
      add(line, "p", text);
      if (doubt) add(line, "p", `Check this yourself: ${doubt.join(", ")} did not stand in the notes.`, "note");
    }
    const stage = council.minutes && !council.queue.length && !council.now ? "minutes" : council.problem ? "problem" : council.yourTurn || (desk && !council.on) ? "turn" : council.ended ? "writing" : "talking";
    const { doing } = council, name = (one) => STAFF[one].person;
    const wait = council.now ? `${name(council.now.who)} is speaking` : council.thinking ? `${name(council.thinking)} ${doing ? `looks it up again: ${sayStep(doing).toLowerCase()}` : "is thinking"}${this.queueAt()}` : council.ended ? "Odette writes the minutes" : council.lines.length || desk ? "Listening to you" : "Everybody is sitting down";
    if (stage !== room.stage) {
      room.stage = stage;
      after.replaceChildren();
      if (stage === "talking" || stage === "writing") this.waiting(after, council, stage);
      if (stage === "turn") this.reply(after, council, room);
      if (stage === "minutes") this.minutes(after);
      if (stage === "problem") {
        add(after, "p", council.problem, "error");
        if (desk) this.reply(after, council, room);
        else {
          if (council.lines.length) this.reply(after, council, room);
          this.leaveButton(after, "Send everybody back");
        }
      }
    }
    const status = after.querySelector(".status");
    if (status && status.textContent !== `${wait}\u2026`) status.textContent = `${wait}\u2026`;
    if (low && !desk) dialog.scrollTop = dialog.scrollHeight;
  }

  /** Somebody at a desk had a task already. The model does one thing at a time. */
  queueAt() {
    const { desks } = this.game, first = Object.entries(desks.all).find(([, desk]) => desk.state === "working");
    return first ? `. The computer also works on the task of ${STAFF[first[0]].person}, so this takes longer` : "";
  }

  waiting(body, council, stage) {
    add(body, "p", "", "note status");
    if (stage === "writing") return; // nothing to skip
    const row = add(body, "div", "", "row");
    button(row, "Next", "plain", () => council.skip());
    if (council.people.length !== 1) button(row, "Show all", "plain", () => council.skip(true));
  }

  leaveButton(body, text) {
    button(body, text, "main", () => {
      this.close();
      this.game.endMeeting();
    });
  }

  reply(body, council, room) {
    const form = add(body, "form"), error = add(body, "p", "", "error"), alone = council.people.length === 1 || room.slug;
    error.setAttribute("role", "alert");
    const label = add(form, "label", room.hint || (council.lines.length ? "Your turn. Answer them, or ask something" : "They are here. What do you want to say?")), text = add(form, "textarea");
    Object.assign(text, { rows: room.slug ? 2 : 3, maxLength: 1000, id: "answer" });
    text.className = "words";
    label.htmlFor = text.id;
    const row = add(form, "div", "", "row"), who = add(row, "select");
    who.setAttribute("aria-label", "Who should answer");
    who.hidden = Boolean(alone);
    add(who, "option", "Whoever knows it best").value = "";
    for (const slug of council.people) add(who, "option", STAFF[slug].person).value = slug;
    const send = async (action, control) => {
      control.disabled = true;
      error.textContent = "";
      try {
        await action();
      } catch (problem) {
        error.textContent = problem.message;
        control.disabled = false;
      }
    };
    const say = add(row, "button", "Say it", "main");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!text.value.trim()) return;
      send(async () => {
        if (room.slug && !council.on) await council.sitDown(room.slug);
        await council.say(text.value, who.value);
      }, say);
    });
    // Enter sends it, like in every chat. Shift and Enter make a new line
    text.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      form.requestSubmit();
    });
    if (council.lines.length && !room.slug) text.focus({ preventScroll: true });
    if (room.slug) return;
    const ends = add(body, "div", "", "row");
    if (council.lines.length) {
      const end = button(ends, "End it, and write the minutes", "plain", () => send(() => council.close(), end));
    }
    button(ends, council.place === "phone" ? "Hang up" : "Send them back to work", "plain", () => { this.close(); this.game.endMeeting(); });
  }

  minutes(body) {
    const { council } = this.game, { minutes } = council;
    add(body, "h3", "Minutes");
    add(body, "p", minutes.summary);
    const list = (title, items) => {
      if (!items.length) return;
      add(body, "h4", title);
      const all = add(body, "ul");
      for (const item of items) {
        const row = add(all, "li");
        if (item.who) add(row, "b", `${STAFF[item.who].person}: `);
        row.append(item.who ? item.text : item);
      }
    };
    list("Best ideas", minutes.ideas);
    list("Risks", minutes.risks);
    list("Questions for you", minutes.questions);
    list("First steps", minutes.next);
    add(body, "p", "These are opinions of an AI model. Check facts and prices yourself before you spend money.", "note");
    const row = add(body, "div", "", "row");
    const copy = button(row, "Copy the minutes", "plain", async () => {
      try {
        await navigator.clipboard.writeText(council.text(Object.fromEntries(Object.entries(STAFF).map(([slug, one]) => [slug, one.person]))));
        copy.textContent = "Copied";
      } catch {
        copy.textContent = "Select the text to copy it";
      }
    });
    this.leaveButton(body, "Send everybody back");
  }

  /** The note at a door, a bit bigger. */
  note(slug) {
    this.slug = null;
    const staff = STAFF[slug], [does, ask] = DOORS[slug], body = this.start(staff.person, `${this.game.agents[slug].name}, ${staff.room}`, staff.color);
    add(body, "p", does, "says");
    add(body, "h3", "You could ask");
    add(body, "p", `\u201c${ask}\u201d`);
    add(body, "p", `Bring: ${this.game.agents[slug].give[0].toLowerCase()}${this.game.agents[slug].give.slice(1)}.`, "note");
    button(body, "Go in", "main", () => { this.close(); this.game.walkTo(slug); });
  }

  // --- Other windows ---

  cases() {
    this.slug = null;
    const { desks, carrying } = this.game;
    const body = this.start("Cases", `${desks.solved.size} of ${CASES.length} solved`, "#8a5d42");
    add(body, "p", carrying ? `You carry "${carrying.title}". Bring it to the agent who can solve it.` : "Take a case and bring it to the right agent. Look at the signs next to the doors.", "says");
    const list = add(body, "ul", "", "list");
    for (const item of CASES) {
      const row = add(list, "li");
      const words = add(row, "div");
      add(words, "h4", item.title);
      add(words, "p", item.text, "note");
      const busy = Object.values(desks.all).some((d) => d.caseId === item.id && d.state === "working");
      if (desks.solved.has(item.id)) add(row, "strong", "Solved");
      else if (busy) add(row, "strong", "In progress");
      else if (carrying === item) button(row, "Put it back", "plain", () => { this.game.dropCase(); this.cases(); });
      else button(row, "Take this case", "plain", () => { this.game.takeCase(item); this.close(); });
    }
  }

  staff() {
    this.slug = null;
    const { agents, desks } = this.game;
    const body = this.start("Staff", `${Object.keys(STAFF).length} agents work here`, "#3a4460");
    const top = add(body, "div", "", "row");
    button(top, "Call them together", "plain", () => this.meeting());
    button(top, "What they remember", "plain", () => this.memory());
    const list = add(body, "ul", "", "list");
    for (const [slug, staff] of Object.entries(STAFF)) {
      const row = add(list, "li");
      const words = add(row, "div");
      add(words, "h4", `${staff.person}, ${staff.room.toLowerCase()}`);
      const state = { idle: "Free", working: "Working", done: "Has a report for you", problem: "Needs you" }[desks.all[slug].state];
      add(words, "p", `${agents[slug].job}. ${state}.`, "note");
      const buttons = add(row, "div", "", "row");
      button(buttons, "Walk there", "plain", () => { this.close(); this.game.walkTo(slug); });
      button(buttons, "Talk now", "plain", () => this.game.goTo(slug));
    }
  }

  /** Their notebook. You can read everything, and tear pages out. */
  async memory() {
    this.slug = null;
    const body = this.start("What they remember", "Everybody reads the same notebook", "#3a4460"), { api } = this.game;
    let data;
    try {
      data = await api.getMemory();
    } catch (problem) {
      add(body, "p", problem.message, "error");
      return;
    }
    const show = (now) => {
      body.replaceChildren();
      add(body, "p", now.saved ? "This is saved on your computer only, also when you close the app. The text of the last 15 tasks is saved with it, so they can look things up again." : "This is only remembered until the app stops.", "note");
      const tear = (parent, what, label = "Forget") => { const control = button(parent, label, "plain", async () => { control.disabled = true; try { show(await api.forget(what)); } catch (problem) { control.disabled = false; control.textContent = problem.message; } }); };
      add(body, "h3", "About you");
      if (!now.facts.length) add(body, "p", "Nothing yet. Tell them who you are.");
      const facts = add(body, "ul", "", "list");
      for (const fact of now.facts) { const row = add(facts, "li"); add(row, "p", fact); tear(row, { fact }); }
      add(body, "h3", "Tasks and talks");
      if (!now.notes.length) add(body, "p", "Nothing yet. Give somebody a task.");
      const notes = add(body, "ul", "", "list");
      for (const note of now.notes) {
        const row = add(notes, "li"), words = add(row, "div"), names = note.who.length === 9 ? "Everybody" : note.who.map((slug) => STAFF[slug].person).join(", ");
        add(words, "h4", `${names}: ${note.title}`);
        add(words, "p", `${note.when}. ${note.text}`, "note");
        tear(row, { note: note.id });
      }
      if (!now.notes.length && !now.facts.length) return;
      const all = button(body, "Forget everything", "plain", () => {
        const sure = add(body, "div", "", "careful");
        all.remove();
        add(sure, "strong", "They will not know you or their old tasks any more. This cannot be undone.");
        tear(add(sure, "div", "", "row"), { everything: "yes" }, "Yes, forget everything");
      });
    };
    show(data);
  }

  /** The radio and the record player. */
  radio(at) {
    this.slug = null;
    const body = this.start(at.kind === "console" ? "Record player" : "Radio", "Records from a hundred years ago", "#5a3420"), { game } = this;
    const now = add(body, "div"), row = add(body, "div", "", "row");
    const loud = add(body, "label", "Volume"), slide = add(body, "input");
    Object.assign(slide, { type: "range", min: 0.05, max: 1, step: 0.05, value: game.radio.loud, id: "volume" });
    loud.htmlFor = slide.id;
    slide.addEventListener("input", () => { game.radio.loud = Number(slide.value); });
    add(body, "p", "It plays a random episode of a music podcast from the internet: \u201cMusic From 100 Years Ago\u201d by Brice Fuqua, or \u201cAt the Jazz Band Ball\u201d. Without internet, the band of the house plays. You hear it from the place where it stands, so it gets softer when you walk away.", "note");
    this.tune = () => {
      if (!now.isConnected) return;
      const { on, busy, playing, problem } = game.radio;
      now.replaceChildren();
      row.replaceChildren();
      add(now, "p", busy ? "Looking for a station\u2026" : playing ? playing.title : "The radio is off.", "says");
      if (playing) add(now, "p", `${playing.show}${playing.year ? `, ${playing.year}` : ""}`);
      if (problem) add(now, "p", problem, "error");
      button(row, on ? "Something else" : "Turn it on", "main", () => game.radio.start(at));
      button(row, "The band of the house", "plain", () => game.radio.start(at, true));
      if (on) button(row, "Turn it off", "plain", () => game.radio.stop());
    };
    this.tune();
  }

  help() {
    this.slug = null;
    const body = this.start("Welcome to the office", "", "#1f7a8c");
    add(body, "p", "Nine AI agents work here. They are real: when you give one a task, an AI model on your computer does the work.", "says");
    const list = add(body, "ul");
    const line = (parts) => {
      const item = add(list, "li");
      for (const part of parts) add(item, part.trim().length === 1 || part.startsWith("Arrow") ? "kbd" : "span", part);
    };
    line(["Walk with ", "W", " ", "A", " ", "S", " ", "D", ". Hold Shift to walk faster."]);
    line(["Click once and move the mouse to look around. Press Esc to get your mouse back."]);
    line(["No mouse? Use the ", "Arrow keys", " to walk and turn. On a phone, use the left half of the screen to walk and the right half to look."]);
    line(["Press ", "E", " when you look at somebody."]);
    line(["Press ", "M", " to see the whole office from above, or scroll back twice. Click on somebody to give a task, drag to move, and scroll to zoom. Press ", "M", " again to walk."]);
    line(["Press ", "C", " to crouch and ", "Space", " to jump. With ", "E", " you sit down, play the piano, turn lights and radios on, and more."]);
    line(["Click Meeting to call one agent, a few, or all nine: to the long table, to your own office, or on the phone. Your office is across the hall from the meeting room."]);
    line(["They remember you, their tasks and your talks. Ask about a report right below it. Under Staff you can read what they remember, and let them forget it."]);
    line(["A note at every door says who sits there and what you could ask."]);
    line(["Pick up a case at the reception and find out who can solve it, or give an agent your own task."]);
    add(body, "p", "Your files stay on this computer. Only Tariq in the archive uses the internet, to search Wikipedia, and the radio, for music.", "note");
    const label = add(body, "label", "Mouse speed");
    const speed = add(body, "input");
    Object.assign(speed, { type: "range", min: 0.3, max: 2.5, step: 0.1, value: this.game.mouseSpeed, id: "mouse-speed" });
    label.htmlFor = speed.id;
    speed.addEventListener("input", () => this.game.setMouseSpeed(Number(speed.value)));
    const check = (text, on, action) => {
      const choice = add(body, "label", "", "check"), box = add(choice, "input");
      Object.assign(box, { type: "checkbox", checked: on });
      add(choice, "span", text);
      box.addEventListener("change", () => action(box.checked));
    };
    check("Live ray tracing (turn it off if the game is not smooth)", this.game.tracing, (on) => this.game.setTracing(on));
    check("Motion blur", this.game.blur, (on) => this.game.setBlur(on));
    button(body, "Start", "main", () => this.close());
  }
}
