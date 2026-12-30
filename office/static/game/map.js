// The floor plan. One tile is one metre. x goes east and y goes south. Nothing here draws.

export const WIDTH = 71;
export const HEIGHT = 28;

// Areas you can walk in: x, y, width, height, kind of floor
const FLOORS = [
  [1, 2, 13, 8, "mail"], [15, 2, 13, 8, "server"], [29, 2, 13, 8, "studio"],
  [43, 2, 13, 8, "counting"], [43, 19, 13, 8, "drawing"],
  [57, 2, 13, 8, "meeting"],
  [1, 12, 69, 5, "hall"], [15, 17, 13, 10, "hall"],
  [1, 19, 13, 8, "library"], [29, 19, 13, 8, "archive"], [57, 19, 13, 8, "boss"],
  // The elevator: a wall around it, and the cabin
  [20, 25, 4, 2, null], [21, 25, 2, 2, "lift"],
  // Doorways
  [6, 10, 2, 2, "door"], [20, 10, 2, 2, "door"], [34, 10, 2, 2, "door"], [48, 10, 2, 2, "door"], [48, 17, 2, 2, "door"], [62, 10, 2, 2, "door"], [6, 17, 2, 2, "door"], [34, 17, 2, 2, "door"], [62, 17, 2, 2, "door"],
];

// Openings in the outer walls: the first tile next to it, how many tiles wide, and which side of that floor
export const WINDOWS = [
  { x: 5, y: 2, w: 5, side: "north" }, { x: 30, y: 2, w: 5, side: "north" }, { x: 36, y: 2, w: 5, side: "north" },
  { x: 3, y: 26, w: 7, side: "south" }, { x: 31, y: 26, w: 8, side: "south" },
  { x: 16, y: 26, w: 3, side: "south" }, { x: 24, y: 26, w: 3, side: "south" },
  { x: 1, y: 13, w: 4, side: "west" }, { x: 69, y: 13, w: 4, side: "east" }, { x: 58, y: 26, w: 4, side: "south" }, { x: 65, y: 26, w: 4, side: "south" }, { x: 69, y: 21, w: 4, side: "east" },
  { x: 58, y: 2, w: 4, side: "north" }, { x: 65, y: 2, w: 4, side: "north" },
  { x: 44, y: 2, w: 4, side: "north" }, { x: 51, y: 2, w: 4, side: "north" }, { x: 44, y: 26, w: 4, side: "south" }, { x: 51, y: 26, w: 4, side: "south" },
];

/** The window in the wall on one side of a tile. */
export function windowAt(x, y, side) {
  const flat = side === "north" || side === "south";
  return WINDOWS.find((w) => w.side === side && (flat ? w.y === y && x >= w.x && x < w.x + w.w : w.x === x && y >= w.y && y < w.y + w.w));
}

// kind, x, y, width, height, and quarter turns to the left. An object blocks its own tiles, unless it is flat.
export const FURNITURE = [
  ["pigeonholes", 1, 2, 4, 1], ["pigeonholes", 10, 2, 4, 1], ["parcels", 1, 8, 2, 1], ["parcels", 11, 8, 2, 1], ["trolley", 11, 5, 1, 1], ["vitrine", 13, 5, 1, 2, -1], ["sidetable", 3, 8, 1, 1], ["rug", 4, 4, 7, 5],
  ["rack", 15, 2, 1, 1], ["rack", 16, 2, 1, 1], ["rack", 17, 2, 1, 1], ["rack", 18, 2, 1, 1], ["rack", 24, 2, 1, 1], ["rack", 25, 2, 1, 1], ["rack", 26, 2, 1, 1], ["rack", 27, 2, 1, 1], ["cooler", 15, 7, 1, 1], ["armchair", 15, 9, 1, 1, 1], ["sidetable", 16, 9, 1, 1], ["crate", 26, 8, 1, 1], ["crate", 27, 8, 1, 1], ["rug", 18, 4, 7, 5],
  ["plant", 29, 9, 1, 1], ["plant", 41, 2, 1, 1], ["sofa", 38, 8, 3, 1, 2], ["coffee", 29, 2, 1, 1], ["console", 29, 5, 1, 2, 1], ["bar", 41, 6, 1, 1, -1], ["rug", 32, 4, 7, 5], ["armchair", 30, 8, 1, 1, 1], ["sidetable", 37, 9, 1, 1],
  ["books", 1, 19, 2, 1], ["books", 3, 19, 2, 1], ["books", 9, 19, 2, 1], ["books", 11, 19, 2, 1], ["fireplace", 1, 22, 1, 2, 1], ["armchair", 3, 23, 1, 1, -1], ["clock", 13, 23, 1, 1, -1], ["table", 10, 24, 2, 1], ["lamp", 13, 26, 1, 1], ["sidetable", 1, 24, 1, 1], ["plant", 1, 26, 1, 1], ["rug", 4, 21, 7, 5],
  ["cabinet", 29, 19, 1, 1], ["cabinet", 30, 19, 1, 1], ["cabinet", 31, 19, 1, 1], ["cabinet", 32, 19, 1, 1], ["cabinet", 38, 19, 1, 1], ["cabinet", 39, 19, 1, 1], ["cabinet", 40, 19, 1, 1], ["cabinet", 41, 19, 1, 1], ["globe", 30, 24, 1, 1], ["vitrine", 29, 21, 1, 2, 1], ["armchair", 41, 26, 1, 1, -1], ["sidetable", 41, 25, 1, 1], ["rug", 32, 21, 7, 5], ["table", 39, 24, 2, 1],
  ["plant", 43, 2, 1, 1], ["plant", 55, 2, 1, 1], ["vitrine", 43, 5, 1, 2, 1], ["rug", 44, 4, 5, 4], ["rug", 50, 4, 5, 4], ["armchair", 43, 9, 1, 1, 1], ["sidetable", 44, 9, 1, 1], ["lamp", 55, 9, 1, 1], ["sofa", 52, 9, 3, 1, 2],
  ["books", 43, 19, 2, 1], ["books", 45, 19, 2, 1], ["books", 51, 19, 2, 1], ["books", 53, 19, 2, 1], ["rug", 44, 21, 5, 4], ["rug", 50, 21, 5, 4], ["plant", 55, 19, 1, 1], ["armchair", 43, 25, 1, 1, 1], ["sidetable", 43, 24, 1, 1], ["lamp", 43, 26, 1, 1], ["plant", 55, 26, 1, 1], ["table", 49, 25, 2, 1],
  ["plant", 1, 12, 1, 1], ["plant", 55, 12, 1, 1], ["plant", 69, 12, 1, 1], ["plant", 69, 16, 1, 1], ["statue", 57, 12, 1, 1], ["bench", 65, 12, 3, 1], ["rug", 57, 13, 11, 3],
  ["rug", 59, 3, 9, 6], ["council", 60, 5, 7, 2], ["plant", 57, 2, 1, 1], ["plant", 69, 2, 1, 1], ["vitrine", 57, 8, 1, 2, 1], ["cabinet", 66, 9, 1, 1, 2], ["cabinet", 67, 9, 1, 1, 2], ["cabinet", 68, 9, 1, 1, 2], ["lamp", 69, 9, 1, 1], ["sidetable", 60, 9, 1, 1], ["bench", 52, 12, 3, 1], ["statue", 43, 12, 1, 1], ["rug", 43, 13, 11, 3], ["bench", 10, 12, 3, 1], ["bench", 28, 12, 3, 1], ["books", 14, 12, 3, 1], ["books", 23, 12, 4, 1], ["statue", 4, 12, 1, 1], ["statue", 38, 12, 1, 1], ["rug", 2, 13, 11, 3], ["rug", 30, 13, 11, 3],
  ["rug", 18, 22, 7, 3], ["reception", 20, 20, 3, 1], ["board", 16, 22, 2, 1], ["plant", 15, 26, 1, 1], ["plant", 27, 26, 1, 1], ["plant", 19, 26, 1, 1], ["plant", 24, 26, 1, 1], ["sofa", 27, 22, 1, 2, -1], ["sidetable", 27, 24, 1, 1], ["radio", 15, 18, 1, 2, 1], ["piano", 25, 18, 2, 2],
  // Your own office
  ["rug", 60, 21, 8, 5], ["bossdesk", 65, 22, 1, 3, -1], ["books", 57, 19, 2, 1], ["books", 59, 19, 2, 1], ["books", 65, 19, 2, 1], ["books", 67, 19, 2, 1], ["plant", 69, 19, 1, 1], ["plant", 57, 26, 1, 1], ["radio", 62, 26, 2, 1, 2], ["lamp", 69, 26, 1, 1], ["vitrine", 57, 22, 1, 2, 1], ["clock", 57, 21, 1, 1, 1],
].map(([kind, x, y, w, h, turn = 0]) => ({ kind, x, y, w, h, turn }));

const FLAT = new Set(["rug"]);

// Every agent sits at x, y. The desk is the row below.
export const SEATS = {
  phishing: { x: 7, y: 5 }, logs: { x: 21, y: 5 }, code: { x: 35, y: 5 }, study: { x: 7, y: 22 }, research: { x: 35, y: 22 },
  data: { x: 46, y: 5 }, contract: { x: 52, y: 5 }, setup: { x: 46, y: 22 }, jobs: { x: 52, y: 22 },
};
// The meeting room: where everybody sits at the long table, and which way they look. You sit at the head.
export const COUNCIL = {
  code: { x: 60.7, z: 4.74, face: 0 }, data: { x: 62.1, z: 4.74, face: 0 }, study: { x: 63.5, z: 4.74, face: 0 }, logs: { x: 64.9, z: 4.74, face: 0 }, phishing: { x: 66.3, z: 4.74, face: 0 },
  contract: { x: 60.7, z: 7.26, face: Math.PI }, setup: { x: 62.1, z: 7.26, face: Math.PI }, research: { x: 64.2, z: 7.26, face: Math.PI }, jobs: { x: 65.9, z: 7.26, face: Math.PI },
};
export const HEAD = { x: 59.2, z: 6, yaw: -Math.PI / 2 };
// Your own chair, behind your desk
export const BOSS = { x: 66.55, z: 23.5, yaw: Math.PI / 2 };

/** Where guests sit in your office: in front of your desk, in one row or two. */
export function guests(count) {
  const front = Math.min(count, count > 5 ? 4 : 5), rows = [[63.55, front], [62.2, count - front]];
  return rows.flatMap(([x, many]) => Array.from({ length: many }, (_, i) => {
    const z = BOSS.z + (i - (many - 1) / 2) * 1.12;
    return { x, z, face: Math.atan2(BOSS.x - x, BOSS.z - z) };
  }));
}

// The notes at the doors: on which wall, and next to which door
export const NOTES = {
  phishing: { x: 8.68, z: 12 }, logs: { x: 22.68, z: 12 }, code: { x: 36.68, z: 12 }, data: { x: 50.68, z: 12 }, contract: { x: 51.42, z: 12 },
  study: { x: 5.32, z: 17 }, research: { x: 33.32, z: 17 }, setup: { x: 47.32, z: 17 }, jobs: { x: 46.58, z: 17 },
};
export const TRAY = { x: 21, y: 21 }; // where you stand to pick up a case
export const BOARD = { x: 16, y: 23 };
export const START = { x: 21, y: 26 }; // you arrive in the elevator
export const LIFT = { x: 22, z: 26.1, doors: 25 };

// Light switches: the room, where on the wall, and on which side of it
export const SWITCHES = [
  ["mail", 8.6, 10, "south"], ["server", 22.6, 10, "south"], ["studio", 36.6, 10, "south"], ["counting", 50.6, 10, "south"], ["meeting", 64.6, 10, "south"],
  ["drawing", 47.4, 19, "north"], ["library", 5.4, 19, "north"], ["archive", 33.4, 19, "north"], ["boss", 61.4, 19, "north"],
  ["hall", 19.4, 12, "north"], ["hall", 5.4, 12, "north"], ["hall", 64.6, 12, "north"],
].map(([room, x, z, side]) => ({ room, x, z, side }));

const floor = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(null));
for (const [x, y, w, h, kind] of FLOORS) {
  for (let row = y; row < y + h; row++) for (let column = x; column < x + w; column++) floor[row][column] = kind;
}
const blocked = floor.map((row) => row.map((kind) => kind === null));
function block(x, y, w, h) {
  for (let row = y; row < y + h; row++) for (let column = x; column < x + w; column++) blocked[row][column] = true;
}
for (const item of FURNITURE) if (!FLAT.has(item.kind)) block(item.x, item.y, item.w, item.h);
block(60, 4, 7, 1); // the chairs at the long table
block(60, 7, 7, 1);
block(59, 5, 1, 2); // your chair there
block(66, 23, 1, 1); // and in your office
for (const seat of Object.values(SEATS)) {
  block(seat.x, seat.y, 1, 1);
  block(seat.x - 1, seat.y + 1, 3, 1);
}

export function floorAt(x, y) {
  return floor[y]?.[x] ?? null;
}

export function isFree(x, y) {
  return blocked[y]?.[x] === false;
}

/** The shortest way over free tiles, without the start, or null. Diagonal steps never cut a corner. */
export function findPath(from, to) {
  if (!isFree(to.x, to.y)) return null;
  const key = (p) => p.y * WIDTH + p.x;
  const cameFrom = new Map([[key(from), null]]);
  let edge = [from];
  while (edge.length) {
    const next = [];
    for (const place of edge) {
      if (place.x === to.x && place.y === to.y) {
        const path = [];
        for (let step = place; step && step !== from; step = cameFrom.get(key(step))) path.unshift({ x: step.x, y: step.y });
        return path;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const step = { x: place.x + dx, y: place.y + dy };
        if (!isFree(step.x, step.y) || cameFrom.has(key(step))) continue;
        if (dx && dy && (!isFree(place.x + dx, place.y) || !isFree(place.x, place.y + dy))) continue;
        cameFrom.set(key(step), place);
        next.push(step);
      }
    }
    edge = next;
  }
  return null;
}

/** Can you see one place from another, or is a wall in between? */
export function canSee(from, to) {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 8);
  for (let i = 1; i < steps; i++) {
    if (!floorAt(Math.floor(from.x + ((to.x - from.x) * i) / steps), Math.floor(from.y + ((to.y - from.y) * i) / steps))) return false;
  }
  return true;
}

/** The free tile closest to a tile, for taps on a wall or a desk. */
export function nearestFree(target, limit = 3) {
  let best = null;
  for (let y = target.y - limit; y <= target.y + limit; y++) {
    for (let x = target.x - limit; x <= target.x + limit; x++) {
      const distance = Math.hypot(x - target.x, y - target.y);
      if (isFree(x, y) && (!best || distance < best.distance)) best = { x, y, distance };
    }
  }
  return best && { x: best.x, y: best.y };
}

/** What you walk on: "rug", "marble" or "wood". */
export function floorUnder(x, z) {
  if (FURNITURE.some((f) => f.kind === "rug" && x > f.x && x < f.x + f.w && z > f.y && z < f.y + f.h)) return "rug";
  return floorAt(Math.floor(x), Math.floor(z)) === "hall" ? "marble" : "wood";
}

/** The middle of a window, just inside the glass. */
export function middleOf({ x, y, w, side }) {
  const half = w / 2;
  return { north: { x: x + half, z: y + 0.1 }, south: { x: x + half, z: y + 0.9 }, west: { x: x + 0.1, z: y + half }, east: { x: x + 0.9, z: y + half } }[side];
}

/** Something next to a piece of furniture. right and ahead: metres from its middle, as you stand in front of it. */
function beside({ x, y, w, h, turn }, right, ahead) {
  const a = (turn * Math.PI) / 2;
  return { x: x + w / 2 + right * Math.cos(a) + ahead * Math.sin(a), z: y + h / 2 - right * Math.sin(a) + ahead * Math.cos(a) };
}

/** Every place where you can sit: where, which way you look, how high your eyes are, and what it is. */
export function chairs() {
  const found = [{ ...HEAD, eyes: 1.2, kind: "chair at the table" }, { ...BOSS, eyes: 1.22, kind: "own chair" }];
  for (const item of FURNITURE) {
    const yaw = (item.turn * Math.PI) / 2 + Math.PI, wide = item.turn % 2 ? item.h : item.w, put = (right, ahead, kind, eyes, extra = 0) => found.push({ ...beside(item, right, ahead), yaw: yaw + extra, eyes, kind });
    if (item.kind === "armchair") put(0, 0.02, "armchair", 1.12);
    if (item.kind === "sofa") for (const side of wide > 2.5 ? [-0.7, 0, 0.7] : [-0.36, 0.36]) put(side, 0.04, "sofa", 1.08);
    if (item.kind === "bench") for (const side of [-0.8, 0, 0.8]) put(side, 0, "bench", 1.14);
    if (item.kind === "table") { put(-0.35, 0.58, "chair", 1.16, Math.PI); put(0.4, -0.6, "chair", 1.16); }
  }
  return found;
}

/** The bench of the piano. You look at the keys. */
export function pianoSeat() {
  const item = FURNITURE.find((f) => f.kind === "piano");
  return { ...beside(item, 0, 0.98), yaw: (item.turn * Math.PI) / 2, eyes: 1.18, kind: "piano" };
}

/** Radios, and the record player: what you hear comes from there. */
export const RADIOS = FURNITURE.filter((f) => ["radio", "console"].includes(f.kind)).map((f) => ({ ...beside(f, f.kind === "console" ? -0.45 : 0, -0.1), kind: f.kind }));
