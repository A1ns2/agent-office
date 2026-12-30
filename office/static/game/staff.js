// Who works here, and the cases that arrive at the reception.

export const STAFF = {
  phishing: {
    person: "Marlow", room: "Mail room", color: "#7a2529",
    look: { glasses: "round", frame: "#a9803e", eyes: "#5d7f6a", pattern: "argyle", top: "#5e2426", second: "#b98b45", shirt: "#e9e0cd", accent: "#7a2529", legs: "#38322e", shoes: "#4a2414", hair: "#5a3018", skin: "#d9a386", wood: "#80776c", seat: "#6a4632" },
    kind: "an e-mail",
  },
  logs: {
    person: "Ines", room: "Server room", color: "#27457a",
    look: { eyes: "#6b4526", pattern: "dots", top: "#24355c", second: "#27457a", shirt: "#ece3d2", accent: "#b08a4a", legs: "#23283a", shoes: "#241c1c", hair: "#1d120d", skin: "#b27a58", wood: "#80776c", seat: "#2c3a5e" },
    kind: "a log file",
  },
  code: {
    person: "Bo", room: "Code studio", color: "#4c5e2c",
    look: { eyes: "#5d8db0", pattern: "cable", top: "#3d5038", second: "#7a3a2a", shirt: "#d9d3c4", legs: "#5e5040", shoes: "#5a3220", hair: "#a8763c", skin: "#e3b195", wood: "#80776c", seat: "#6a4632" },
    kind: "source code",
  },
  study: {
    person: "Odette", room: "Library", color: "#1c5c4a",
    look: { glasses: "cat", frame: "#2a1512", eyes: "#4a2e1c", silk: true, top: "#1c5546", second: "#c79a4a", shirt: "#ece3d2", legs: "#16302a", shoes: "#1c1414", hair: "#b9b2aa", skin: "#8a5a42", wood: "#80776c", seat: "#6a4632" },
    kind: "a set of notes",
  },
  research: {
    person: "Tariq", room: "Archive", color: "#5f3658",
    look: { eyes: "#5a3a1e", pattern: "pinstripe", top: "#33343c", second: "#7a2434", shirt: "#eee7da", accent: "#6e1f30", legs: "#2f3038", shoes: "#2a1812", hair: "#17110f", skin: "#bd8763", wood: "#80776c", seat: "#5e3e2e" },
    kind: "a question",
  },
  data: {
    person: "Mei", room: "Counting house", color: "#80591f",
    look: { glasses: "round", frame: "#c49a4e", eyes: "#3a2416", pattern: "dots", top: "#6b4a1e", second: "#8a3a2c", shirt: "#efe6d4", accent: "#c49a4e", legs: "#2c2620", shoes: "#2a1812", hair: "#14100f", skin: "#dcb08e", wood: "#80776c", seat: "#5a3a26" },
    kind: "a table with numbers",
  },
  contract: {
    person: "Viktor", room: "Counting house", color: "#6b2f1e",
    look: { glasses: "round", frame: "#a9803e", eyes: "#7f95a3", pattern: "pinstripe", top: "#2c2a30", second: "#6b2f1e", shirt: "#f0e9dc", accent: "#8a5a24", legs: "#29272d", shoes: "#1c1210", hair: "#a9a49c", skin: "#d3a088", wood: "#80776c", seat: "#6a4632" },
    kind: "a contract",
  },
  setup: {
    person: "Nia", room: "Drawing room", color: "#2f5a63",
    look: { eyes: "#3a2214", silk: true, top: "#2c5a68", second: "#c79a4a", shirt: "#ece3d2", accent: "#c79a4a", legs: "#1c2428", shoes: "#141010", hair: "#100c0b", skin: "#6b4230", wood: "#80776c", seat: "#2f4650" },
    kind: "a settings file",
  },
  jobs: {
    person: "Luca", room: "Drawing room", color: "#7c4a3a",
    look: { eyes: "#5b4326", pattern: "argyle", top: "#7a4030", second: "#cfa860", shirt: "#e9e0cd", accent: "#3a4a5c", legs: "#33363e", shoes: "#4a2414", hair: "#2a1a12", skin: "#cf9a78", wood: "#80776c", seat: "#6a4632" },
    kind: "a CV with a job advert",
  },
};

// The notes at the doors: what they do, and what you could ask
export const DOORS = {
  phishing: ["I check if an e-mail is trying to trick you, and show where its links really go.", "Is this message about my parcel real?"],
  logs: ["I read log files and tell you what happened, with the lines that prove it.", "Did somebody break in last night?"],
  code: ["I look for security mistakes in your code, and tell you how to repair them.", "Is my web shop safe to put online?"],
  data: ["I answer questions about a table, and do all the counting.", "What did I spend the most money on?"],
  contract: ["I read the small letters before you sign: costs, traps, and how you get out.", "What does this free trial really cost?"],
  study: ["I make practice questions from your own notes, with the answers.", "Test me on chapter 5 for Friday."],
  research: ["I look things up on Wikipedia, and show my sources.", "Who invented the firewall?"],
  setup: ["I check the settings of a server or app, and write down the safer choice.", "Is my docker-compose.yml safe?"],
  jobs: ["I put your CV next to a job advert, and show what fits and what is missing.", "Do I have a chance at this internship?"],
};

export const CASES = [
  { id: "parcel", title: "The parcel that needs a PIN", text: "Anna got an e-mail about a parcel. She has to pay within 24 hours.", agent: "phishing", example: "parcel.eml" },
  { id: "break-in", title: "Noise in the night", text: "The web server was busy at half past six in the morning. Nobody was at work.", agent: "logs", example: "auth.log" },
  { id: "shop", title: "A shop in a hurry", text: "This web shop goes online tomorrow. Nobody has checked the code.", agent: "code", example: "shop.py" },
  { id: "exam", title: "Test on Friday", text: "A student has a page of notes about networks and wants to practise.", agent: "study", example: "networks.md" },
  { id: "worm", title: "An old story", text: "Who made the first computer worm that spread on the internet, and when?", agent: "research", question: "Who made the first computer worm that spread on the internet, and when?" },
  { id: "books", title: "Two books are due", text: "Anna got a second e-mail, from the library. After the parcel she trusts nothing.", agent: "phishing", example: "honest.eml" },
  { id: "quiet", title: "The night after", text: "The same server, one day later. Is it over?", agent: "logs", example: "quiet.log" },
  { id: "cafe", title: "Busy, but no money", text: "A small caf\u00e9 was full all November, and still lost money. Where did it go?", agent: "data", example: "cafe.csv", question: "Why did the caf\u00e9 earn less in November than in October?" },
  { id: "gym", title: "Free for 14 days", text: "Anna wants a free trial at the gym. She has not read the small letters.", agent: "contract", example: "gym-trial.txt" },
  { id: "door", title: "Is the door locked?", text: "Somebody set up remote login on a server, and left the company.", agent: "setup", example: "sshd_config" },
  { id: "first-job", title: "The first real job", text: "Sam wants to be a security analyst. Does his CV fit the advert?", agent: "jobs", example: "first-job" },
];

/** What an agent says while it uses a tool. */
export function sayStep(step) {
  const value = Object.values(step.arguments || {}).filter((v) => typeof v === "string").join(" ");
  const short = value.length > 22 ? value.slice(0, 21) + "\u2026" : value;
  const lines = {
    read_message: "Reading the e-mail", check_sender: "Checking the sender", check_links: "Following the links on paper", check_attachments: "Looking for attachments",
    overview: "Skimming the whole log", show_lines: "Reading a few lines closely", count_per_address: `Counting: ${short}`,
    list_files: "Opening the folder", read_file: `Reading ${short}`, search: `Searching: ${short}`,
    look_at_table: "Looking at the table", add_up: `Adding up: ${short}`, compare: "Comparing both sides", count_rows: `Counting: ${short}`, highest_rows: `Sorting: ${short}`,
    calculate: "Working out the sum", careful_sentences: "Reading the small letters", check_settings: "Checking every setting", compare_names: "Putting both side by side",
    search_wikipedia: `Looking up: ${short}`, read_article: `Reading: ${short}`, find_in_article: `Finding: ${short}`,
  };
  return lines[step.tool] || "Working";
}

export function sayEvent(event) {
  if (event.type === "step") return event.worked ? sayStep(event) : "Hmm, that did not work";
  if (event.type === "writing") return "Writing my report";
  if (event.type === "checking") return "Oops, checking my proof again";
  if (event.type === "reviewing") return "Taking a second look";
  return "";
}
