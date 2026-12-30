// What the agents say, and how it sounds. The computer reads the lines out loud.

export const LINES = {
  phishing: {
    voice: { names: ["david", "ryan", "guy", "daniel", "male"], pitch: 0.95, rate: 1.06 },
    hello: ["What's up, boss?", "Morning, chief.", "Ah, a visitor!", "Hey there.", "Oh, hello you.", "Well, look who it is.", "Mind the parcels.", "Good to see you, boss.", "Hey hey.", "Special delivery?"],
    ask: ["Got mail for me?", "Anything smell funny in your inbox?", "How can I help you?", "Which letter are we opening today?", "Need me to check a sender?", "Who is trying to trick you now?", "Hand it over, I won't click anything.", "What can I sort out for you?", "Did somebody promise you a prize again?", "Show me the suspicious one."],
  },
  logs: {
    voice: { names: ["zira", "aria", "jenny", "samantha", "female"], pitch: 1, rate: 1.02 },
    hello: ["Hey there.", "Oh, hi. Didn't hear you over the fans.", "Welcome to the cold room.", "Hi, boss.", "There you are.", "Hello, hello.", "Yes, come in.", "Good timing.", "Hey, watch the cables.", "Back again?"],
    ask: ["What happened this time?", "Which server is acting up?", "How can I help?", "Shall I read some logs for you?", "Did something go bump in the night?", "Tell me the time and I'll find the line.", "Who logged in that shouldn't have?", "What do you want to know?", "Need a timeline?", "Got a log file for me?"],
  },
  code: {
    voice: { names: ["mark", "eric", "brian", "alex", "male"], pitch: 1.18, rate: 1.14 },
    hello: ["Yo!", "Sup, boss?", "Hey, hey!", "One second. Okay, done.", "Oh nice, company.", "What's cooking?", "Hey, grab a beanbag.", "Welcome to the studio.", "Hiya!", "You caught me between two bugs."],
    ask: ["Got some code for me?", "What are we breaking today?", "Need a second pair of eyes?", "What can I do for you?", "Show me the scary part.", "Is it a bug, or is it a feature?", "Want me to look for holes?", "Which file keeps you awake?", "Ready to ship, or ready to cry?", "How can I help you out?"],
  },
  study: {
    voice: { names: ["hazel", "susan", "sonia", "libby", "zira", "female"], pitch: 0.86, rate: 0.95 },
    hello: ["Hello, dear.", "Welcome to the library.", "Ah, my favourite student.", "Good day.", "Shh. Just kidding, come in.", "Oh, how lovely to see you.", "Come, sit down.", "Well, hello there.", "Look at you, studying.", "You're right on time."],
    ask: ["What shall we practise today?", "How may I help you?", "Did you bring your notes?", "Is there a test coming up?", "Shall I ask you a few questions?", "Which chapter is giving you trouble?", "Ready for a little quiz?", "What are we learning?", "Do you want an easy one first?", "Show me what you wrote down."],
  },
  research: {
    voice: { names: ["george", "thomas", "christopher", "james", "david", "male"], pitch: 0.78, rate: 0.98 },
    hello: ["Greetings, friend.", "Ah, a curious mind.", "Hello, boss.", "Welcome to the archive.", "Good to see you.", "Hey there.", "Come in, come in.", "Yes, my friend?", "You found me.", "Salam, welcome."],
    ask: ["What would you like to know?", "What can I look up for you?", "How can I help you today?", "Which mystery are we solving?", "Got a question for me?", "Ask me anything.", "What are you wondering about?", "Shall I open the big cabinet?", "Who, what, where or when?", "Give me a hard one."],
  },
  data: {
    voice: { names: ["heera", "natasha", "ana", "michelle", "karen", "female"], pitch: 1.14, rate: 1.08 },
    hello: ["Hi, boss.", "Oh good, a break from the columns.", "Hello!", "Hey, mind the abacus.", "One, two, three, you.", "Nice to see you.", "Come in, sit down.", "Hi there.", "You again? That makes four times.", "Welcome to the counting house."],
    ask: ["What are we counting?", "Got numbers for me?", "Where did the money go this time?", "Which table is giving you a headache?", "How can I help you?", "Need a total?", "Shall I add it all up?", "Do you want the short answer or the exact one?", "Something does not add up?", "Is it a spreadsheet kind of day?"],
  },
  contract: {
    voice: { names: ["george", "guy", "roger", "william", "mark", "male"], pitch: 0.7, rate: 0.93 },
    hello: ["Good day.", "Ah, there you are.", "Hello, boss.", "Please, have a seat.", "Welcome.", "You did not sign anything yet, did you?", "Good to see you.", "Mm, a visitor.", "Come in, quietly.", "At your service."],
    ask: ["What are they asking you to sign?", "Shall I read the small letters?", "How may I help you?", "Is there a contract that worries you?", "Which page did you skip?", "Who wants your signature?", "Free trial, was it?", "Show me what you agreed to.", "What does it say on the last page?", "Do you want to know how you get out?"],
  },
  setup: {
    voice: { names: ["libby", "sonia", "hazel", "jenny", "zira", "female"], pitch: 0.94, rate: 1.04 },
    hello: ["Hey, boss.", "Hi! Close the door behind you.", "There you are.", "Hello hello.", "Good timing.", "Hey, how is it going?", "Hi, come on in.", "Oh, hey you.", "Welcome, welcome.", "You knocked. I like that."],
    ask: ["Which server are we locking up?", "Got a settings file for me?", "What did they leave open this time?", "How can I help?", "Is it safe, or does it only look safe?", "Who still uses the default password?", "What needs checking?", "Shall I try the doors?", "Need a second look before it goes live?", "What are we tightening today?"],
  },
  jobs: {
    voice: { names: ["ryan", "liam", "eric", "daniel", "david", "male"], pitch: 1.06, rate: 1.08 },
    hello: ["Hey, good to see you!", "Ciao, boss!", "Hi there!", "Looking sharp today.", "Hello, future star.", "Hey hey, come in.", "Oh, perfect timing.", "Welcome!", "My favourite candidate.", "There you are!"],
    ask: ["Which job are we going for?", "Got a CV for me?", "What's the dream?", "How can I help you?", "Shall we see if it fits?", "Did you find a good vacancy?", "Want to know what is missing?", "Ready to impress somebody?", "Who is hiring?", "What do you want them to know about you?"],
  },
};

const START = ["On it.", "Leave it to me.", "Right away, boss.", "Give me a minute.", "Okay, let me have a look.", "Consider it done.", "I'll get started.", "Interesting. Let me see.", "You got it.", "Let's find out."];
const DONE = ["All done!", "Boss, I've got something for you.", "Your report is ready.", "Finished. Come and have a look.", "Here's what I found.", "Done! Want to see it?", "That was a good one. It's ready.", "Okay, I have an answer."];
const REPORT = ["Here's what I found.", "Take a look at this.", "This is my report.", "Okay, so here it is.", "Have a read."];
const WRONG = ["Hmm, that's not for me.", "Wrong desk, I'm afraid.", "Not my department.", "Close, but no.", "I would only make a mess of that one."];
const BUSY = ["I'm still working on it.", "Almost there.", "Give me a little longer.", "Good things take time.", "Still busy, boss."];
const PROBLEM = ["Sorry, something went wrong.", "Hmm, I need your help.", "That didn't work, I'm afraid."];

/** Goes through a list in a random order, and only starts again when every line was used. */
export class Bag {
  constructor(items, random = Math.random) {
    this.items = items;
    this.random = random;
    this.left = [];
    this.last = null;
  }

  next() {
    if (!this.left.length) {
      this.left = [...this.items];
      for (let i = this.left.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.left[i], this.left[j]] = [this.left[j], this.left[i]];
      }
      if (this.left.at(-1) === this.last && this.left.length > 1) this.left.unshift(this.left.pop());
    }
    this.last = this.left.pop();
    return this.last;
  }
}

/** Chooses the words. Knows nothing about sound. */
export class Script {
  constructor(random = Math.random) {
    const bag = (items) => new Bag(items, random);
    this.own = Object.fromEntries(Object.entries(LINES).map(([slug, { hello, ask }]) => [slug, { hello: bag(hello), ask: bag(ask), start: bag(START), done: bag(DONE), report: bag(REPORT), wrong: bag(WRONG), busy: bag(BUSY), problem: bag(PROBLEM) }]));
  }

  line(slug, kind) {
    const own = this.own[slug];
    return kind === "hello" ? `${own.hello.next()} ${own.ask.next()}` : own[kind].next();
  }
}

/** Finds a voice that fits. Voices on this computer come first, and every agent gets another one if possible. */
export function chooseVoices(voices) {
  const english = voices.filter((v) => /^en\b|^en[-_]/i.test(v.lang));
  const good = [...english.filter((v) => v.localService), ...english.filter((v) => !v.localService)];
  const chosen = {}, used = new Set();
  for (const [slug, { voice }] of Object.entries(LINES)) {
    const fits = (free) => {
      for (const name of voice.names) {
        const word = new RegExp(`(^|[^a-z])${name}([^a-z]|$)`, "i");
        const found = good.find((v) => word.test(v.name) && (!free || !used.has(v.name)));
        if (found) return found;
      }
      return null;
    };
    const found = fits(true) || fits(false) || good.find((v) => !used.has(v.name)) || good[0] || null;
    if (found) used.add(found.name);
    chosen[slug] = found;
  }
  return chosen;
}

export class Voices {
  /** beep(pitch): a short tone, for computers without voices. */
  constructor(beep) {
    this.script = new Script();
    this.beep = beep;
    this.on = true;
    this.speaking = null; // { slug, until }
    this.chosen = {};
    this.synth = globalThis.speechSynthesis || null;
    if (this.synth) {
      const load = () => { this.chosen = chooseVoices(this.synth.getVoices()); };
      load();
      this.synth.addEventListener?.("voiceschanged", load);
    }
  }

  /** Says a line and returns its words, so they can be shown too. */
  say(slug, kind) {
    const text = this.script.line(slug, kind);
    this.stop();
    const seconds = 0.5 + text.length * 0.062;
    const talk = this.speaking = { slug, text, until: performance.now() + seconds * 1000 };
    if (!this.on) return text;
    const voice = this.chosen[slug];
    if (!voice) {
      const { pitch } = LINES[slug].voice;
      for (let i = 0; i < Math.min(16, text.length / 4); i++) setTimeout(() => this.speaking === talk && this.beep(170 * pitch * (1 + Math.random() * 0.5)), i * 95);
      return text;
    }
    const words = new SpeechSynthesisUtterance(text);
    Object.assign(words, { voice, lang: voice.lang, pitch: LINES[slug].voice.pitch, rate: LINES[slug].voice.rate });
    talk.until += 4000; // the end event is more exact
    words.onend = words.onerror = () => { if (this.speaking === talk) this.speaking = null; };
    this.synth.speak(words);
    return text;
  }

  /** Reads words of the model out loud. Only with a voice of this computer, because your ideas stay here. Returns how long it takes at most, or 0. */
  read(slug, text) {
    this.stop();
    if (!this.on) return 0;
    let voice = this.chosen[slug];
    if (!voice?.localService) voice = this.synth?.getVoices().find((one) => one.localService && /^en/i.test(one.lang));
    if (!voice) return 0;
    const talk = this.speaking = { slug, text, until: performance.now() + 4000 + text.length * 110 }, words = new SpeechSynthesisUtterance(text);
    Object.assign(words, { voice, lang: voice.lang, pitch: LINES[slug].voice.pitch, rate: LINES[slug].voice.rate * 1.06 });
    words.onend = words.onerror = () => { if (this.speaking === talk) this.speaking = null; };
    this.synth.speak(words);
    return 4000 + text.length * 110;
  }

  stop() {
    this.speaking = null;
    this.synth?.cancel();
  }

  isTalking(slug) {
    if (this.speaking && performance.now() > this.speaking.until) this.speaking = null;
    return this.speaking?.slug === slug;
  }
}
