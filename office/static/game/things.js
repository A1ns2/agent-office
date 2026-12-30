// Your own office, the elevator, radios and light switches: what stands there, and the parts of it that move.

import { BoxGeometry, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, TorusGeometry } from "../vendor/three.js";
import { lampColor, plain } from "./light.js";
import { BOSS, FURNITURE, HEAD, LIFT, SWITCHES, pianoSeat } from "./map.js";
import { buttons, tufted } from "./noble.js";
import { board, surface } from "./textures.js";
import { SMALL, VASE, rod, soft, turned } from "./vintage.js";
import { doorway } from "./walls.js";

export const THINGS = {
  /** Your desk. The front with the panels is for your guests, you sit on the other side. */
  bossdesk(b, w) {
    const wide = w - 0.1;
    b.box("walnut", wide, 0.045, 1.04, 0, 0.745, 0, 0.014).box("walnut", wide - 0.08, 0.03, 0.96, 0, 0.716, 0, 0.01).box("gilt", wide - 0.06, 0.006, 0.98, 0, 0.739, 0, 0);
    b.top("walnut-top", wide - 0.03, 1.01, 0, 0.7905, 0).face("gilt", 2.02, 0.76, 0, 0.7908, 0, -Math.PI / 2, 0, { traced: false }).face("inlay", 1.98, 0.72, 0, 0.7911, 0, -Math.PI / 2, 0, { traced: false, dot: 0.03 });
    for (const s of [-1, 1]) {
      b.box("walnut", 0.86, 0.64, 0.88, s * (wide / 2 - 0.47), 0.08, 0, 0.012).box("walnut", 0.92, 0.09, 0.94, s * (wide / 2 - 0.47), 0, 0, 0.014).box("gilt", 0.875, 0.008, 0.895, s * (wide / 2 - 0.47), 0.095, 0, 0);
      for (let i = 0; i < 3; i++) b.box("walnut", 0.72, 0.17, 0.016, s * (wide / 2 - 0.47), 0.13 + i * 0.193, -0.446, 0.006).box("walnut-line", 0.64, 0.115, 0.004, s * (wide / 2 - 0.47), 0.157 + i * 0.193, -0.456, 0).add("brass", new TorusGeometry(0.03, 0.0045, 8, 24), s * (wide / 2 - 0.47), 0.205 + i * 0.193, -0.466, 0.2);
      for (const [size, deep, name] of [[0.0, 0.016, "walnut"], [0.05, 0.02, "gilt"], [0.06, 0.022, "walnut-line"], [0.1, 0.03, "walnut"]]) b.box(name, 0.72 - size * 2, 0.5 - size * 2, deep, s * (wide / 2 - 0.47), 0.15 + size, 0.44, 0.004);
      for (const dx of [-0.4, 0.4]) for (let k = 0; k < 3; k++) b.tube("walnut", 0.011, 0.011, 0.56, s * (wide / 2 - 0.47) + dx + (k - 1) * 0.02, 0.11, 0.447, 8);
    }
    b.box("walnut", wide - 1.8, 0.56, 0.03, 0, 0.16, 0.36, 0.006).box("gilt", wide - 2.0, 0.4, 0.034, 0, 0.24, 0.36, 0).box("walnut", wide - 2.02, 0.38, 0.038, 0, 0.25, 0.36, 0.006);
    const y = 0.7915;
    SMALL.computer(b, -1.0, 0.1, 0.55, "bakelite");
    SMALL.banker(b, 1.12, y, 0.18, -0.3, "shade-green");
    SMALL.phone(b, 0.62, y, -0.12, Math.PI - 0.35, "ink");
    SMALL.inkwell(b, 0.16, y, 0.34, 0.1);
    SMALL.papers(b, 0.02, y, -0.12, 6);
    SMALL.pens(b, 0.86, y, 0.32, "leather");
    b.box("brass", 0.36, 0.075, 0.03, -0.28, y, 0.4, 0.006, -0.25).box("walnut", 0.4, 0.02, 0.08, -0.28, y, 0.4, 0.006);
  },
  /** A big radio on the floor, like families had in 1935. Its scale glows. */
  radio(b, w) {
    b.box("walnut", 0.86, 1.02, 0.42, 0, 0.08, -0.2, 0.05).box("walnut", 0.92, 0.09, 0.48, 0, 0, -0.2, 0.014).box("walnut", 0.92, 0.035, 0.48, 0, 1.08, -0.2, 0.014).box("gilt", 0.87, 0.006, 0.43, 0, 0.1, -0.2, 0);
    b.box("sack", 0.62, 0.46, 0.012, 0, 0.16, 0.012, 0).box("walnut-line", 0.66, 0.5, 0.008, 0, 0.14, 0.01, 0);
    for (let i = -3; i <= 3; i++) b.box("walnut", 0.028, 0.48, 0.02, i * 0.09, 0.15, 0.018, 0.006);
    b.add("walnut", rod([[-0.31, 0.6, 0.02], [-0.2, 0.68, 0.02], [0, 0.71, 0.02], [0.2, 0.68, 0.02], [0.31, 0.6, 0.02]], 0.014, 0.012));
    b.box("radio-glow", 0.4, 0.12, 0.01, 0, 0.86, 0.012, 0).box("brass", 0.44, 0.01, 0.016, 0, 0.985, 0.014, 0.003).box("brass", 0.44, 0.01, 0.016, 0, 0.845, 0.014, 0.003);
    for (let i = 0; i < 21; i++) b.box("ink", 0.003, i % 5 ? 0.03 : 0.06, 0.003, -0.18 + i * 0.018, 0.9, 0.019, 0);
    b.box("red", 0.004, 0.1, 0.004, 0.05, 0.87, 0.021, 0);
    for (const x of [-0.24, 0, 0.24]) b.add("ivory", new CylinderGeometry(0.026, 0.03, 0.03, 24), x, 0.785, 0.026, Math.PI / 2);
    SMALL.tableLamp(b, -0.24, 1.115, -0.22);
    b.add("bronze", VASE(), 0.24, 1.115, -0.22);
    if (w > 1.5) for (let i = 0; i < 9; i++) b.box(["red", "mustard", "aqua", "cream", "orange"][i % 5], 0.014, 0.31, 0.31, 0.56 + i * 0.02, 0, -0.24, 0, 0, 0, -0.12); // records against the wall
  },
};

/** Your chair: high, with buttons, and with a brass foot on wheels. Its front looks along +z. */
function bossChair(b) {
  const name = "leather";
  for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3, s = Math.sin(a), c = Math.cos(a); b.add("walnut", rod([[s * 0.03, 0.17, c * 0.03], [s * 0.18, 0.13, c * 0.18], [s * 0.31, 0.065, c * 0.31]], 0.026, 0.02)).add("brass", new TorusGeometry(0.02, 0.011, 8, 20), s * 0.315, 0.031, c * 0.315, 0, a + 1); }
  b.tube("brass", 0.026, 0.036, 0.26, 0, 0.16, 0, 22).add("walnut", soft(0.6, 0.05, 0.56), 0, 0.43, 0).add(name, soft(0.56, 0.13, 0.54, 0.35), 0, 0.5, 0.01);
  b.add(name, soft(0.6, 0.9, 0.09), 0, 0.98, -0.3, -0.1).add(name, tufted(0.56, 0.84, 6, 8, { thick: 0.09, deep: 0.045, bend: 0.03 }), 0, 0.56, -0.255, -0.1);
  for (const [x, y] of buttons(0.56, 0.84, 6, 8)) b.add("brass", new SphereGeometry(0.0085, 10, 8), x, 0.56 + y, -0.195 - y * 0.1);
  for (const s of [-1, 1]) {
    b.add("walnut", rod([[s * 0.28, 0.44, 0.16], [s * 0.33, 0.56, 0.18], [s * 0.335, 0.68, 0.12], [s * 0.325, 0.72, -0.06], [s * 0.29, 0.73, -0.27]], 0.022, 0.018)).add(name, soft(0.075, 0.04, 0.3, 0.4), s * 0.333, 0.735, 0.0);
    for (let i = 0; i < 18; i++) b.add("brass", new SphereGeometry(0.007, 8, 6), s * 0.293, 0.6 + i * 0.046, -0.262 - i * 0.0046);
  }
  b.add("walnut", rod([[-0.28, 1.42, -0.35], [-0.16, 1.47, -0.355], [0, 1.49, -0.355], [0.16, 1.47, -0.355], [0.28, 1.42, -0.35]], 0.02, 0.03, [0, 1, 0]));
}

/** What does not move: the elevator, your chairs, and the plates of the light switches. */
export function build(b) {
  for (const { x, z, yaw } of [HEAD, BOSS]) { b.at(x, 0, z, yaw + Math.PI); bossChair(b); }
  // The front of the elevator, on the side of the hall
  b.at(LIFT.x, 0, LIFT.doors, Math.PI);
  b.room = "hall";
  doorway(b);
  b.box("walnut", 2.0, 0.76, 0.05, 0, 2.34, -0.03, 0).box("brass", 2, 0.008, 0.12, 0, 0, -0.06, 0);
  // Above it an arrow shows the floor. It moves: see Lift
  b.add("brass", turned("floor-dial", [[0, 0.012], [0.2, 0.012], [0.22, 0.02], [0.235, 0.008], [0.235, 0], [0, 0]], 40), 0, 2.68, 0.19, Math.PI / 2);
  b.box("brass", 0.11, 0.24, 0.012, -1.42, 1.06, 0.006, 0.004).add("lamp-warm", new CylinderGeometry(0.016, 0.016, 0.01, 20), -1.42, 1.21, 0.015, Math.PI / 2).add("ivory", new CylinderGeometry(0.018, 0.018, 0.012, 20), -1.42, 1.14, 0.015, Math.PI / 2);
  // The cabin: a low ceiling with a lamp, rails, a mirror, and buttons
  b.at(LIFT.x, 0, 26);
  b.room = "lift";
  b.box("walnut", 1.98, 0.05, 1.98, 0, 2.5, 0, 0).box("gilt", 1.7, 0.01, 1.7, 0, 2.492, 0, 0).box("walnut", 1.66, 0.012, 1.66, 0, 2.488, 0, 0).box("lamp-warm", 0.62, 0.012, 0.62, 0, 2.478, 0, 0).box("brass", 0.7, 0.02, 0.7, 0, 2.482, 0, 0.006);
  b.light(0, 2.47, 0, 0.6, 0.6, lampColor(2600), 34);
  for (const s of [-1, 1]) {
    b.tube("brass", 0.018, 0.018, 1.6, s * 0.93, 0.95 - 0.8, 0, 14, Math.PI / 2);
    for (const z of [-0.7, 0.7]) b.tube("brass", 0.012, 0.012, 0.07, s * 0.965, 0.915, z, 10, 0, Math.PI / 2);
  }
  b.tube("brass", 0.018, 0.018, 1.6, 0, 0.15, 0.93, 14, 0, Math.PI / 2);
  b.at(LIFT.x, 0, 27, Math.PI);
  b.room = "lift";
  b.box("gilt", 1.3, 1.14, 0.03, 0, 1.13, 0.03, 0.01).face("mirror", 1.2, 1.04, 0, 1.7, 0.048, 0, 0, { traced: false, dot: 0.1 });
  b.at(23, 0, 25.42, -Math.PI / 2);
  b.room = "lift";
  b.box("brass", 0.2, 0.62, 0.014, 0, 1.0, 0.035, 0.006);
  for (let i = 0; i < 10; i++) b.add(i === 9 ? "lamp-warm" : "ivory", new CylinderGeometry(0.018, 0.018, 0.012, 20), i % 2 ? 0.042 : -0.042, 1.09 + Math.floor(i / 2) * 0.095, 0.046, Math.PI / 2);
  // Brass plates with a round switch
  for (const { x, z, side } of SWITCHES) {
    b.at(x, 0, z, side === "south" ? Math.PI : 0);
    b.box("brass", 0.1, 0.16, 0.01, 0, 1.1, 0.03, 0.004).add("brass", turned("switch-ring", [[0, 0.01], [0.026, 0.01], [0.032, 0.004], [0.034, 0], [0, 0]], 24), 0, 1.18, 0.034, Math.PI / 2);
  }
  b.at(0, 0, 0);
}

const ease = (t) => t * t * (3 - 2 * t);

/** The doors of the elevator, and the arrow above them. */
export class Lift {
  constructor(put) {
    const brass = surface("metal", { color: "#b88a48", metal: 0.75, relief: 0.5 }), line = plain({ color: "#5a3c1c", metalness: 0.6, roughness: 0.5 });
    this.leaves = [-1, 1].map((side) => {
      const leaf = new Group(), add = (geometry, material, x, y, z) => { const mesh = new Mesh(geometry, material); mesh.position.set(x, y, z); leaf.add(mesh); };
      const panel = new BoxGeometry(0.998, 2.33, 0.035), { uv } = panel.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 3.2, uv.getX(i) * 1.4 + side);
      add(panel, brass, 0, 1.17, 0);
      // Rays that spread from the middle, like on old elevators in New York
      for (const z of [-0.0185, 0.0185]) {
        for (let i = 0; i < 9; i++) {
          const a = i * 0.165 + 0.04, long = Math.min(1.24 / Math.cos(a), 0.92 / Math.sin(a)), ray = new Mesh(new BoxGeometry(i % 2 ? 0.006 : 0.013, long, 0.004), line);
          ray.position.set(side * (Math.sin(a) * long * 0.5 - 0.485), 0.22 + Math.cos(a) * long * 0.5, z);
          ray.rotation.z = -side * a;
          leaf.add(ray);
        }
        for (const [y, h] of [[0.19, 0.02], [1.5, 0.012], [1.55, 0.035], [1.61, 0.012], [2.2, 0.012]]) add(new BoxGeometry(0.99, h, 0.004), line, 0, y, z);
        for (let i = 0; i < 5; i++) add(new BoxGeometry(0.012, 0.5, 0.004), line, -side * 0.42 + side * i * 0.19, 1.9, z);
      }
      leaf.position.set(LIFT.x + side * 0.5, 0, LIFT.doors + 0.07);
      leaf.userData = { side, room: "hall" };
      put.add(leaf);
      return leaf;
    });
    this.arrow = new Mesh(new BoxGeometry(0.012, 0.17, 0.006).translate(0, 0.075, 0), new MeshBasicMaterial({ color: "#2a1a0c" }));
    this.arrow.position.set(LIFT.x, 2.66, LIFT.doors - 0.215);
    put.add(this.arrow);
    this.open = 0; // 0 closed, 1 open
    this.ride = 0; // seconds until you arrive
  }

  /** You come up from the street. rung: when you are there. */
  arrive(seconds, rung) {
    Object.assign(this, { ride: seconds, long: seconds, rung, open: 0 });
  }

  update(seconds, player) {
    if (this.ride > 0) {
      this.ride = Math.max(0, this.ride - seconds);
      if (this.ride <= 0) this.rung?.();
    }
    const near = this.ride <= 0 && Math.hypot(player.x - LIFT.x, player.z - LIFT.doors) < 2.5;
    this.open = Math.max(0, Math.min(1, this.open + (near ? seconds : -seconds) / 1.3));
    for (const leaf of this.leaves) leaf.position.x = LIFT.x + leaf.userData.side * (0.5 + ease(this.open) * 0.985);
    // Ten floors, from left to right
    const floor = this.ride > 0 ? 1 - this.ride / this.long : 1;
    this.arrow.rotation.z = 1.25 - ease(floor) * 2.2;
  }

  /** Nobody walks through a closed door. */
  blocks(z) {
    return this.open < 0.75 && Math.abs(z - LIFT.doors) < 0.45;
  }
}

/** Shows which keys of the piano are down. */
export class Keys {
  constructor(put) {
    const { x } = FURNITURE.find((f) => f.kind === "piano"), middle = x + 1, z = pianoSeat().z - 0.98 + 0.505;
    this.white = plain({ color: "#fff3d8", emissive: "#ffb44a", emissiveIntensity: 0.55, roughness: 0.3 });
    this.black = plain({ color: "#3a2412", emissive: "#ff9a2a", emissiveIntensity: 0.6, roughness: 0.3 });
    this.group = new Group();
    this.group.userData.room = "hall";
    put.add(this.group);
    this.down = new Map();
    this.place = (note) => {
      // 21 is the lowest A. Count the white keys below it
      const octave = Math.floor(note / 12), step = note % 12, black = [1, 3, 6, 8, 10].includes(step), white = octave * 7 + [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][step] - 12;
      return { black, x: middle - 0.61 + (white - (0)) * (1.22 / 51) + (black ? 0.0235 : 0.012), z };
    };
  }

  press(note) {
    if (this.down.has(note)) return;
    const { black, x, z } = this.place(note), mesh = new Mesh(new BoxGeometry(black ? 0.0135 : 0.021, 0.004, black ? 0.09 : 0.142), black ? this.black : this.white);
    mesh.position.set(x, black ? 0.7175 : 0.7055, z - (black ? 0.031 : 0));
    this.group.add(mesh);
    this.down.set(note, mesh);
  }

  release(note) {
    const mesh = this.down.get(note);
    if (!mesh) return;
    this.group.remove(mesh);
    mesh.geometry.dispose();
    this.down.delete(note);
  }
}

/** The screen on your own desk: who is doing what. */
export function bossScreen(put) {
  const item = FURNITURE.find((f) => f.kind === "bossdesk"), view = board(512, 386, () => {}), a = (item.turn * Math.PI) / 2, turn = 0.55, lx = -1.0 - Math.sin(turn) * 0.181, lz = 0.1 - Math.cos(turn) * 0.181;
  const mesh = new Mesh(new PlaneGeometry(0.47, 0.355), new MeshBasicMaterial({ map: view.texture, color: new Color(1.3, 1.3, 1.3) })), x = item.x + item.w / 2, z = item.y + item.h / 2;
  mesh.position.set(x + lx * Math.cos(a) + lz * Math.sin(a), 1.0275, z - lx * Math.sin(a) + lz * Math.cos(a));
  mesh.rotation.y = a + turn + Math.PI;
  put.add(mesh);
  let shown = "";
  return (lines) => {
    if (lines.join() === shown) return;
    shown = lines.join();
    const p = view.pen;
    p.fillStyle = "#04120c"; p.fillRect(0, 0, 512, 386);
    p.fillStyle = "#8fffb8"; p.shadowColor = "#8fffb8"; p.shadowBlur = 7;
    p.fillRect(24, 20, 464, 38); p.font = "30px Pixelify"; p.textBaseline = "middle";
    lines.forEach((line, i) => p.fillText(line, 28, 82 + i * 33));
    p.shadowBlur = 0; p.fillStyle = "#04120c"; p.fillText("My agents", 34, 40);
    p.fillStyle = "rgba(0,0,0,.2)"; for (let y = 0; y < 386; y += 4) p.fillRect(0, y, 512, 1.6);
    view.texture.needsUpdate = true;
  };
}
