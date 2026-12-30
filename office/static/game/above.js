// The office from above, like a scale model on a table. You fly up out of the room, the walls are cut
// open at chest height, and a golden line shows every room. Fly back down and you walk again.

import { BufferAttribute, BufferGeometry, Color, ConeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, Plane, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, Vector3 } from "../vendor/three.js";
import { FURNITURE, HEIGHT, WIDTH, floorAt } from "./map.js";

export const CUT = 1.62; // where the walls are cut
const OPEN = 60; // nothing is cut
const TILT = 0.86, LENS = 30; // how steep you look down, and how wide
const NEAREST = 11, BORDER = 1.1;
const TALL = new Set(["books", "rack", "pigeonholes", "vitrine", "clock", "fireplace"]);

/** The line around all floors, as corners in order. All rooms are connected, so it is one line. */
export function outline() {
  const next = new Map(), key = (x, y) => `${x},${y}`;
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (floorAt(x, y)) {
    if (!floorAt(x, y - 1)) next.set(key(x, y), [x + 1, y]);
    if (!floorAt(x + 1, y)) next.set(key(x + 1, y), [x + 1, y + 1]);
    if (!floorAt(x, y + 1)) next.set(key(x + 1, y + 1), [x, y + 1]);
    if (!floorAt(x - 1, y)) next.set(key(x, y + 1), [x, y]);
  }
  const all = [], first = next.keys().next().value;
  let here = first.split(",").map(Number);
  do {
    all.push(here);
    here = next.get(key(...here));
  } while (here && key(...here) !== first);
  // Only the corners
  return all.filter(([x, y], i) => {
    const [ax, ay] = all.at(i - 1), [bx, by] = all[(i + 1) % all.length];
    return (x - ax) * (by - y) !== (y - ay) * (bx - x);
  });
}

/** Rounds the corners off. */
export function rounded(corners, radius, steps = 7) {
  const line = [];
  corners.forEach(([x, y], i) => {
    const towards = ([px, py]) => { const far = Math.hypot(px - x, py - y), r = Math.min(radius, far * 0.42); return [x + ((px - x) / far) * r, y + ((py - y) / far) * r]; };
    const [ax, ay] = towards(corners.at(i - 1)), [bx, by] = towards(corners[(i + 1) % corners.length]);
    for (let k = 0; k <= steps; k++) { const t = k / steps, u = 1 - t; line.push([u * u * ax + 2 * u * t * x + t * t * bx, u * u * ay + 2 * u * t * y + t * t * by]); }
  });
  return line;
}

/** A flat ribbon along a closed line. */
function ribbon(line, wide) {
  const n = line.length, points = new Float32Array(n * 6), index = [];
  line.forEach(([x, y], i) => {
    const [ax, ay] = line.at(i - 1), [bx, by] = line[(i + 1) % n], long = Math.hypot(bx - ax, by - ay) || 1, sx = (-(by - ay) / long) * wide / 2, sy = ((bx - ax) / long) * wide / 2;
    points.set([x + sx, 0, y + sy, x - sx, 0, y - sy], i * 6);
    const a = i * 2, b = ((i + 1) % n) * 2;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(points, 3));
  geometry.setIndex(index);
  return geometry;
}

const soft = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const between = (a, b, t) => a + (b - a) * t;
const part = (low, high, t) => Math.min(1, Math.max(0, (t - low) / (high - low)));

export class Above {
  constructor(scene) {
    this.scene = scene;
    this.on = false;
    this.covered = 0;
    this.height = 0; // 0: in the room, 1: above the office
    this.knife = new Plane(new Vector3(0, -1, 0), OPEN);
    this.look = { x: WIDTH / 2, z: HEIGHT / 2, far: 60 };
    this.goal = { ...this.look };
    this.model = new Group();
    this.model.visible = false;
    this.marker = new Group();
    this.marker.visible = false;
    scene.add(this.model, this.marker);
    this.build();
  }

  build() {
    const line = rounded(outline(), 0.42), flat = (geometry) => geometry.rotateX(Math.PI / 2); // a drawing with y to the south becomes a floor
    const plate = new Shape(rounded([[-BORDER, 1 - BORDER], [WIDTH + BORDER, 1 - BORDER], [WIDTH + BORDER, HEIGHT + BORDER], [-BORDER, HEIGHT + BORDER]], 1.6, 12).map(([x, y]) => new Vector3(x, y)));
    plate.holes.push(new Path(line.map(([x, y]) => new Vector3(x, y))));
    const wall = new MeshBasicMaterial({ color: "#12272a", side: 2 }), gold = new MeshBasicMaterial({ color: new Color("#e9bd6a").multiplyScalar(1.25), side: 2 }), wood = new MeshBasicMaterial({ color: "#2b1a12", side: 2 }), thin = new MeshBasicMaterial({ color: "#7d6236", side: 2 });
    const put = (geometry, material, y) => { const mesh = new Mesh(geometry, material); mesh.position.y = y; this.model.add(mesh); return mesh; };
    put(flat(new ShapeGeometry(plate)), wall, 0);
    put(ribbon(line, 0.09), gold, 0.001);
    put(ribbon(rounded([[-BORDER, 1 - BORDER], [WIDTH + BORDER, 1 - BORDER], [WIDTH + BORDER, HEIGHT + BORDER], [-BORDER, HEIGHT + BORDER]], 1.6, 12), 0.07), thin, 0.001);
    // Tall furniture is cut as well, and gets a lid of wood
    this.lids = new Group();
    for (const { kind, x, y, w, h, turn } of FURNITURE) {
      if (!TALL.has(kind)) continue;
      const deep = { books: 0.52, clock: 0.55, vitrine: 0.5, fireplace: 0.5 }[kind] || 0.8, long = 0.04;
      // The back of furniture is at the wall: north, or west and east when it is turned
      let box = [x + long, y + (kind === "rack" ? 0.1 : 0), x + w - long, y + deep];
      if (turn % 4 === 1) box = [x, y + long, x + deep, y + h - long];
      if (turn % 4 === 3 || turn === -1) box = [x + 1 - deep, y + long, x + 1, y + h - long];
      const [a, b, c, d] = box, corners = [[a, b], [c, b], [c, d], [a, d]];
      const lid = new Mesh(flat(new ShapeGeometry(new Shape(corners.map(([px, py]) => new Vector3(px, py))))), wood), edge = new Mesh(ribbon(rounded(corners, 0.05, 2), 0.03), thin);
      edge.position.y = 0.001;
      this.lids.add(lid, edge);
    }
    this.model.add(this.lids);
    this.wall = wall;
    // You, as a golden pawn
    const brass = new MeshStandardMaterial({ color: "#f0c468", emissive: "#c98a2a", emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.3 });
    const body = new Mesh(new ConeGeometry(0.26, 1.05, 28), brass), head = new Mesh(new SphereGeometry(0.21, 24, 18), brass), nose = new Mesh(new ConeGeometry(0.12, 0.34, 3), gold);
    body.position.y = 0.55;
    head.position.y = 1.18;
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 0.06, -0.72);
    this.ring = new Mesh(new TorusGeometry(0.48, 0.03, 8, 48).rotateX(Math.PI / 2), gold);
    this.ring.position.y = 0.05;
    this.marker.add(body, head, nose, this.ring);
  }

  /** The distance from which the whole office fits. */
  whole(aspect) {
    const lens = Math.tan((LENS * Math.PI) / 360), free = aspect * (1 - this.covered);
    // The front of the model is closer to you, so it looks wider
    return Math.max((WIDTH / 2 + BORDER + 0.4) / (lens * free) + (HEIGHT / 2) * Math.cos(TILT), (HEIGHT / 2) * Math.sin(TILT) / (lens * 0.78));
  }

  /** covered: the part of the screen, on the right, that the staff list takes. */
  open(aspect, covered = 0) {
    this.on = true;
    this.covered = covered;
    const far = this.whole(aspect);
    this.goal = { x: WIDTH / 2 + far * Math.tan((LENS * Math.PI) / 360) * aspect * covered, z: HEIGHT / 2 + 0.6, far };
    if (!this.height) Object.assign(this.look, this.goal);
  }

  close() {
    this.on = false;
  }

  /** Moves over the model. dx and dy in pixels. */
  drag(dx, dy, high) {
    const size = (2 * this.look.far * Math.tan((LENS * Math.PI) / 360)) / high;
    this.goal.x = Math.max(0, Math.min(WIDTH + 8, this.goal.x - dx * size));
    this.goal.z = Math.max(0, Math.min(HEIGHT + 2, this.goal.z - (dy * size) / Math.sin(TILT)));
  }

  /** Returns false when you want to go closer than possible: then you go down into the room. */
  zoom(factor, aspect) {
    const far = this.goal.far * factor, most = this.whole(aspect) * 1.1;
    if (far < NEAREST && factor < 1 && this.goal.far <= NEAREST * 1.02) return false;
    this.goal.far = Math.max(NEAREST, Math.min(most, far));
    return true;
  }

  /** Flies to a place. aside: how much of the width of the screen is covered on the right. */
  visit(x, z, aspect, aside = 0, far = 17) {
    const shift = far * Math.tan((LENS * Math.PI) / 360) * aspect * aside;
    this.goal = { x: x + shift, z: z + 0.4, far };
  }

  /** Sets the camera. person: the place and direction of your own eyes. */
  update(seconds, camera, person, still) {
    this.height = still ? Number(this.on) : Math.min(1, Math.max(0, this.height + (this.on ? 1 : -1) * seconds / 1.7));
    const quick = still ? 1 : 1 - Math.exp(-seconds * 7);
    for (const name of ["x", "z", "far"]) this.look[name] += (this.goal[name] - this.look[name]) * quick;
    const t = soft(this.height), { look } = this;
    this.model.visible = this.marker.visible = t > 0.02;
    if (!t) {
      camera.near = 0.05;
      this.knife.constant = OPEN;
      return 0;
    }
    // First the roof opens, then the walls go down
    const cut = between(3.4, CUT, soft(part(0.03, 0.62, t)));
    this.knife.constant = cut;
    this.model.position.y = cut - 0.0015; // just under the knife, or it would be cut too
    this.lids.visible = cut < 1.9;
    camera.position.set(between(person.x, look.x, t), between(person.y, look.far * Math.sin(TILT), t), between(person.z, look.z + look.far * Math.cos(TILT), t));
    const yaw = Math.atan2(Math.sin(person.yaw), Math.cos(person.yaw));
    camera.rotation.set(between(person.pitch, -TILT, soft(part(0, 0.8, t))), yaw * (1 - t), 0);
    camera.near = between(0.05, 4, t); // sharper depth, so thin lines do not flicker
    camera.fov = between(person.fov, LENS, t);
    camera.updateProjectionMatrix();
    return t;
  }

  /** Shows where you are. */
  mark(x, z, yaw, time) {
    this.marker.position.set(x, 0, z);
    this.marker.rotation.y = yaw;
    this.ring.scale.setScalar(1 + 0.14 * Math.sin(time * 3));
  }

  /** The place on the floor under a point of the screen (from -1 to 1). */
  floorBelow(camera, x, y) {
    const way = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position), far = -camera.position.y / way.y;
    return { x: camera.position.x + way.x * far, z: camera.position.z + way.z * far };
  }
}
