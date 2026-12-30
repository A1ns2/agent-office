// The agents. Their bodies come from bodies.js. Inverse kinematics moves their arms and legs: a hand goes to a
// real key on the keyboard, a foot stays on the floor until the chair turns too far.

import { CylinderGeometry, Group, Matrix4, Mesh, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from "../vendor/three.js";
import { buildBody } from "./bodies.js";
import { twoBones } from "./ik.js";
import { plain } from "./light.js";
import { buttons, tufted } from "./noble.js";
import { cushion, smooth, strand } from "./shapes.js";
import { surface } from "./textures.js";

const UP = new Vector3(0, 1, 0);
const CHAIR_BACK = smooth(cushion(0.54, 0.8, 0.075, 0), 2, 0.4);
const SEAT = smooth(cushion(0.45, 0.08, 0.43, 0.35), 2, 0.4), SEAT_WOOD = smooth(cushion(0.5, 0.05, 0.47, 0), 2, 0.4);
const HIPS = new Vector3(0, 0.592, -0.075); // where somebody sits on the chair
const FOOT = 0.47; // how far the feet stand in front of the chair

/** The turn that has x along a direction, and y as close as possible to another one. */
function turnOf(along, other, out) {
  const x = along.clone().normalize(), y = other.clone().addScaledVector(x, -other.dot(x)).normalize();
  return out.setFromRotationMatrix(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)));
}

export class Person {
  /** body: from loadBody. keyboard and mouse: where they are in the room. */
  constructor(body, look, x, z, keyboard, mouse) {
    this.group = new Group();
    this.group.position.set(x, 0, z);
    this.keyboard = keyboard;
    this.mouse = mouse;
    this.turn = 0;
    this.lean = 0.1;
    this.gaze = { yaw: 0, pitch: 0 };
    this.dart = { x: 0, y: 0, until: 0 };
    this.eye = { x: 0, y: 0 };
    this.seed = x * 7;
    this.blink = 2;
    this.wave = 0;
    this.met = false;
    Object.assign(this, { smile: 0.4, lift: 0, open: 0, round: 0 });
    this.face = 0; // which way the chair looks
    this.pose = "desk"; // or "table" and "guest"
    this.chair(look);
    this.spare = this.group.clone(true); // an empty chair at the desk, for when they are not there
    this.place = this.group.clone(true); // and one at the long table

    const { group, bones, rest, eyes, moving, info } = buildBody(body, look);
    Object.assign(this, { bones, rest, eyes, moving, info });
    this.body.add(group);
    bones.hips.position.copy(HIPS);
    this.group.updateMatrixWorld(true);

    // How every limb lies in the standing body, to work out how far it has to turn
    this.arms = ["R", "L"].map((s) => {
      const side = s === "L" ? 1 : -1, at = (name) => rest[`${name}.${s}`], span = (a, b) => new Vector3().subVectors(at(b), at(a));
      const upper = span("upperarm", "forearm"), lower = span("forearm", "hand"), ahead = span("hand", "finger3-1"), palm = new Vector3(...info.palms[s]), hinge = new Vector3().crossVectors(upper, lower);
      const fingers = [1, 2, 3, 4, 5].map((f) => {
        const parts = [1, 2, 3].map((k) => {
          const to = k < 3 ? at(`finger${f}-${k + 1}`) : rest[`tip${f}.${s}`], way = new Vector3().subVectors(to, at(`finger${f}-${k}`));
          return { bone: bones[`finger${f}-${k}.${s}`], axis: new Vector3().crossVectors(way, palm).normalize() };
        });
        return { parts, f, bend: 0.3 };
      });
      return {
        s, side, fingers, long: [upper.length(), lower.length()], upper: turnOf(upper, hinge, new Quaternion()).invert(), lower: turnOf(lower, hinge, new Quaternion()).invert(), hold: turnOf(ahead, palm, new Quaternion()).invert(),
        ahead: ahead.normalize(), at: new Vector3(side * 0.16, 0.8, 0.35), turn: new Quaternion(), key: new Vector3(), nextKey: 0, press: 0, bend: 0.4, elbow: new Vector3(), fresh: true,
      };
    });
    this.legs = ["R", "L"].map((s) => {
      const side = s === "L" ? 1 : -1, at = (name) => rest[`${name}.${s}`], upper = new Vector3().subVectors(at("shin"), at("thigh")), lower = new Vector3().subVectors(at("foot"), at("shin")), hinge = new Vector3(1, 0, 0);
      const place = new Vector3(side * 0.13, 0, FOOT);
      return { s, side, at: place, from: place.clone(), to: place.clone(), step: 1, yaw: 0, high: at("foot").y, long: [upper.length(), lower.length()], upper: turnOf(upper, hinge, new Quaternion()).invert(), lower: turnOf(lower, hinge, new Quaternion()).invert(), knee: new Vector3() };
    });
  }

  chair(look) {
    const brass = plain({ color: "#e0ac4a", roughness: 0.3, metalness: 0.6 });
    const add = (parent, geometry, material, px = 0, py = 0, pz = 0) => {
      const mesh = new Mesh(geometry, material);
      mesh.position.set(px, py, pz);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    // A director's chair: tufted leather on a wooden foot with brass wheels. The foot stays, the rest turns.
    const wood = surface("walnut", { color: look.wood || "#8f7460", relief: 0.4, varnish: 0.6 }), seat = surface("leather", { color: look.seat || "#7a3c22", relief: 0.35, varnish: 0.4 });
    for (let i = 0; i < 5; i++) {
      const a = i * (Math.PI / 2.5) + 0.3, s = Math.sin(a), c = Math.cos(a);
      add(this.group, smooth(strand([[s * 0.02, 0.17, c * 0.02], [s * 0.12, 0.15, c * 0.12], [s * 0.23, 0.085, c * 0.23], [s * 0.285, 0.062, c * 0.285]], (t) => [0.026 - t * 0.006, 0.02], () => UP.toArray()), 2, 0.4), wood);
      const wheel = add(this.group, new TorusGeometry(0.019, 0.011, 10, 22), brass, s * 0.285, 0.031, c * 0.285);
      wheel.rotation.y = a + 1;
      add(this.group, new CylinderGeometry(0.008, 0.012, 0.03, 12), brass, s * 0.285, 0.055, c * 0.285);
    }
    add(this.group, new CylinderGeometry(0.028, 0.04, 0.26, 22), wood, 0, 0.27, 0);
    add(this.group, new CylinderGeometry(0.018, 0.018, 0.1, 18), brass, 0, 0.385, 0);
    const body = this.body = new Group();
    this.group.add(body);
    add(body, SEAT_WOOD, wood, 0, 0.415, 0.015);
    add(body, SEAT, seat, 0, 0.462, 0.02);
    // The back: tufts in front, smooth behind, and a row of nails around it
    const back = new Group();
    back.position.set(0, 0.44, -0.265);
    back.rotation.x = -0.13;
    body.add(back);
    add(back, CHAIR_BACK, seat, 0, 0.41, -0.022);
    add(back, tufted(0.5, 0.74, 6, 8, { thick: 0.085, deep: 0.042, bend: 0.03, taper: 0.12 }), seat, 0, 0.02, 0);
    for (const [x, y] of buttons(0.5, 0.74, 6, 8)) add(back, new SphereGeometry(0.0085, 12, 8), seat, x * (0.88 + (y / 0.74) * 0.12), y + 0.02, 0.05 + 0.03 * (x / 0.25) ** 2);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 17; i++) add(back, new SphereGeometry(0.006, 8, 6), brass, side * (0.243 + (i / 16) * 0.022), 0.05 + i * 0.041, 0.02);
      // Arm rests with leather on bent wood
      add(body, smooth(strand([[side * 0.24, 0.43, 0.13], [side * 0.29, 0.53, 0.15], [side * 0.295, 0.64, 0.12], [side * 0.29, 0.675, 0.02], [side * 0.28, 0.68, -0.12], [side * 0.245, 0.69, -0.25]], (t) => [0.02 + Math.sin(t * Math.PI) * 0.006, 0.016], () => [side, 0.2, 0]), 2, 0.4), wood);
      add(body, smooth(strand([[side * 0.293, 0.69, 0.1], [side * 0.29, 0.7, 0.03], [side * 0.283, 0.705, -0.09], [side * 0.265, 0.71, -0.19]], () => [0.032, 0.019], () => [0, 1, 0]), 2, 0.4), seat);
    }
  }

  /** Sits down somewhere else. face: which way the chair looks. pose: "desk", "table" for the long table, or "guest" in your office. */
  sit(x, z, face, pose) {
    Object.assign(this, { face, pose, turn: face });
    this.group.position.set(x, 0, z);
    this.group.updateMatrixWorld(true);
    for (const arm of this.arms) arm.fresh = true;
    for (const leg of this.legs) {
      const s = Math.sin(face), c = Math.cos(face), dx = leg.side * 0.13;
      leg.at.set(dx * c + FOOT * s, 0, -dx * s + FOOT * c);
      leg.to.copy(leg.at);
      Object.assign(leg, { step: 1, yaw: face });
    }
  }

  /** Say hello with a hand. */
  greet() {
    this.wave = 1.9;
  }

  /** working, talking: what they do. visitor: where the player's eyes are, or null. */
  update(time, seconds, { working, talking, visitor }) {
    const ease = 1 - Math.exp(-seconds * 6), { bones } = this;
    // Look at the visitor, and turn the chair if that is too far for the neck
    let yaw = working ? Math.sin(time * 0.9 + this.seed) * 0.07 : Math.sin(time * 0.4 + this.seed) * 0.12, pitch = working ? 0.3 + Math.max(0, Math.sin(time * 0.37 + this.seed)) * 0.16 : 0.24, turn = this.face;
    if (visitor) {
      const dx = visitor.x - this.group.position.x, dz = visitor.z - this.group.position.z, ahead = Math.atan2(dx, dz) - this.face, angle = Math.atan2(Math.sin(ahead), Math.cos(ahead));
      // At a table the chair only turns a little, the rest is up to the neck
      const own = this.pose !== "desk" ? Math.max(-0.55, Math.min(0.55, angle * 0.42)) : Math.abs(angle) > 0.9 ? angle : angle * 0.25;
      turn = this.face + own;
      yaw = Math.max(-1.0, Math.min(1.0, angle - own));
      pitch = -Math.atan2(visitor.y - 1.27, Math.hypot(dx, dz));
    }
    const way = Math.atan2(Math.sin(turn - this.turn), Math.cos(turn - this.turn));
    this.turn += way * (1 - Math.exp(-seconds * 3.4));
    this.body.rotation.y = this.turn;
    this.gaze.yaw += (yaw - this.gaze.yaw) * ease;
    this.gaze.pitch += (pitch - this.gaze.pitch) * ease;
    const off = this.turn - this.face, away = this.pose === "desk" && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 0.5, breath = Math.sin(time * 1.5 + this.seed);
    this.lean += ((away || visitor ? 0.03 : working ? 0.17 : 0.11) - this.lean) * ease;
    const sway = Math.sin(time * 0.31 + this.seed) * 0.018;
    bones.hips.rotation.set(-0.07 + this.lean * 0.3, 0, 0);
    bones.spine.rotation.set(0.03 + this.lean * 0.4, 0, sway);
    bones.chest.rotation.set(0.04 + this.lean * 0.3 - breath * 0.007, this.gaze.yaw * 0.08, -sway);
    for (const s of ["L", "R"]) bones[`clavicle.${s}`].rotation.set(0, 0, (s === "L" ? 1 : -1) * (-0.05 + breath * 0.008));
    // The head turns most of the way, the eyes do the rest
    const nod = talking ? Math.sin(time * 5.1) * 0.022 + Math.sin(time * 2.3) * 0.02 : 0, bent = this.lean + 0.0, tilt = talking ? Math.sin(time * 1.9) * 0.045 : Math.sin(time * 0.23 + this.seed) * 0.02;
    bones.neck.rotation.set((this.gaze.pitch - bent) * 0.42, this.gaze.yaw * 0.4, tilt * 0.4);
    bones.head.rotation.set((this.gaze.pitch - bent) * 0.5 + nod, this.gaze.yaw * 0.5, tilt);

    // Eyes jump from one place to another, and lids follow
    if (time > this.dart.until) this.dart = { x: (Math.random() - 0.5) * (visitor ? 0.05 : 0.34), y: (Math.random() - 0.5) * (visitor ? 0.03 : 0.12), until: time + 0.5 + Math.random() * (visitor ? 2.6 : 1.4) };
    const quick = Math.min(1, seconds * 26);
    this.eye.x += (Math.max(-0.42, Math.min(0.42, yaw - this.gaze.yaw * 0.98)) * 0.8 + this.gaze.yaw * 0.06 + this.dart.x - this.eye.x) * quick;
    this.eye.y += (this.dart.y + (pitch - bent) * 0.08 - this.eye.y) * quick;
    for (const eye of this.eyes) eye.rotation.set(this.eye.y, this.eye.x, 0);
    this.blink -= seconds;
    if (this.blink < -0.16) this.blink = 1.8 + Math.random() * 3.6;
    const shut = this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0;

    // Everybody likes a visitor. A talking mouth opens on some sounds and gets round on others
    const soft = Math.min(1, seconds * 18), beat = Math.max(0, Math.sin(time * 9.3 + Math.sin(time * 3.1) * 2)) * (0.45 + 0.55 * Math.abs(Math.sin(time * 2.7)));
    this.open += ((talking ? 0.06 + beat * 0.42 : 0) - this.open) * soft;
    this.round += ((talking ? Math.max(0, Math.sin(time * 5.7 + 1)) * 0.5 : 0) - this.round) * soft;
    this.smile += ((talking ? 0.35 : visitor ? 0.62 : working ? 0.08 : 0.22) - this.smile) * ease;
    this.lift += ((talking ? 0.3 + Math.sin(time * 2.3) * 0.3 : visitor ? 0.3 : 0) - this.lift) * ease;
    const moves = [Math.min(1, shut + Math.max(0, this.eye.y) * 0.6), this.smile, this.open, this.lift, this.round, this.smile * 0.16 * (1 - shut)];
    for (const mesh of this.moving) moves.forEach((value, i) => { mesh.morphTargetInfluences[i] = value; });

    this.body.updateWorldMatrix(true, true);
    for (const arm of this.arms) this.moveArm(arm, time, seconds, { working, talking, visitor, away });
    for (const leg of this.legs) this.moveLeg(leg, seconds);
    this.wave = Math.max(0, this.wave - seconds);
  }

  /** Turns a bone, so that it points somewhere in the room. */
  aim(bone, along, other, start) {
    const wanted = turnOf(along, other, new Quaternion()).multiply(start);
    this.give(bone, wanted);
    return wanted;
  }

  give(bone, wanted) {
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new Quaternion()).invert().multiply(wanted));
    bone.updateWorldMatrix(false, false);
  }

  moveArm(arm, time, seconds, { working, talking, visitor, away }) {
    const { side, s } = arm, { bones } = this, goal = new Vector3(), ahead = new Vector3(), palm = new Vector3();
    let bend = 0.42, speed = 13;
    arm.press = Math.max(0, arm.press - seconds * 8);
    const inRoom = (v) => this.body.localToWorld(v), turned = (v) => v.applyAxisAngle(UP, this.turn);
    if (this.wave > 0 && side === -1) {
      const swing = Math.sin(time * 10) * 0.32;
      inRoom(goal.set(-0.33 - swing * 0.05, 1.12, 0.2));
      turned(ahead.set(-0.12 - swing, 1, 0.12));
      turned(palm.set(0.1, 0, 1));
      [bend, speed] = [0.06, 8];
    } else if (talking && side === -1) {
      inRoom(goal.set(-0.2 + Math.sin(time * 1.9) * 0.03, 0.88 + Math.sin(time * 3.7) * 0.03, 0.33 + Math.sin(time * 2.4) * 0.03));
      turned(ahead.set(0.18 + Math.sin(time * 2.9) * 0.2, 0.42 + Math.sin(time * 3.7) * 0.2, 1));
      turned(palm.set(0.75, 0.6, -0.1));
      [bend, speed] = [0.3 + Math.sin(time * 4.1) * 0.12, 8];
    } else if (this.pose === "table") {
      // Listening: the hands lie on the table, and move a little now and then
      const calm = Math.sin(time * 0.5 + this.seed + side) * 0.012;
      inRoom(goal.set(side * (0.13 + calm), 0.783, 0.47 + calm));
      turned(ahead.set(-side * 0.5, -0.12, 1));
      turned(palm.set(-side * 0.1, -1, -0.1));
      [bend, speed] = [0.36, 6];
    } else if (away || this.pose === "guest") {
      inRoom(goal.set(side * 0.15, 0.735, 0.2)); // hands on the knees
      turned(ahead.set(-side * 0.18, -0.16, 1));
      turned(palm.set(0, -1, -0.16));
      [bend, speed] = [0.3, 8];
    } else {
      const active = working || (!visitor && Math.sin(time * 0.7 + this.seed) > 0);
      if (active && time > arm.nextKey) {
        // The next key: somewhere on the own half of the keyboard. Now and then a hand goes to the mouse.
        const mouse = side === 1 && Math.random() < 0.05;
        arm.onMouse = mouse;
        if (mouse) arm.key.copy(this.mouse);
        else arm.key.set(this.keyboard.x + side * (0.03 + Math.random() * 0.13), this.keyboard.y, this.keyboard.z + (Math.floor(Math.random() * 4) - 1.5) * 0.032);
        arm.finger = 2 + Math.floor(Math.random() * 4);
        arm.press = 1;
        arm.nextKey = time + (mouse ? 1.4 : 0.1 + Math.random() * (working ? 0.18 : 0.42));
      }
      if (!arm.key.y) arm.key.set(this.keyboard.x + side * 0.09, this.keyboard.y, this.keyboard.z);
      // The wrist rests before the keys, so that the fingers are on them
      goal.set(arm.key.x * 0.35 + (this.keyboard.x + side * 0.1) * 0.65, arm.key.y + 0.05, arm.key.z * 0.4 + this.keyboard.z * 0.6 - 0.142);
      if (arm.onMouse) goal.set(arm.key.x, arm.key.y + 0.042, arm.key.z - 0.115);
      ahead.set(-side * 0.1, -0.1, 1);
      palm.set(-side * 0.12, -1, -0.1);
      bend = arm.onMouse ? 0.16 : 0.34;
    }
    const quick = arm.fresh ? 1 : 1 - Math.exp(-seconds * speed);
    arm.at.lerp(goal, quick);
    arm.turn.slerp(turnOf(ahead, palm, new Quaternion()).multiply(arm.hold), arm.fresh ? 1 : 1 - Math.exp(-seconds * 11));
    arm.fresh = false;
    const upper = bones[`upperarm.${s}`], lower = bones[`forearm.${s}`], twist = bones[`twist.${s}`], hand = bones[`hand.${s}`], shoulder = upper.getWorldPosition(new Vector3()), target = arm.at.clone();
    twoBones(shoulder, target, ...arm.long, turned(new Vector3(side * 0.42, -1, -0.45)), arm.elbow);
    const a = new Vector3().subVectors(arm.elbow, shoulder), b = new Vector3().subVectors(target, arm.elbow), hinge = new Vector3().crossVectors(a, b);
    this.aim(upper, a, hinge, arm.upper);
    const low = this.aim(lower, b, hinge, arm.lower);
    // The wrist turns with the hand: half of it already in the lower arm
    const along = b.normalize(), straight = new Quaternion().setFromUnitVectors(arm.ahead.clone().applyQuaternion(arm.turn), along).multiply(arm.turn);
    this.give(twist, low.clone().slerp(straight, 0.55));
    this.give(hand, arm.turn);
    arm.bend += (bend - arm.bend) * (1 - Math.exp(-seconds * 10));
    for (const finger of arm.fingers) {
      const thumb = finger.f === 1, push = finger.f === arm.finger ? arm.press * 0.22 : 0, own = arm.bend * (0.85 + finger.f * 0.07) + Math.sin(time * 1.3 + finger.f * 1.7 + this.seed) * 0.02;
      finger.bend += (own + push - finger.bend) * Math.min(1, seconds * 24 + 0.02);
      finger.parts.forEach(({ bone, axis }, k) => bone.quaternion.setFromAxisAngle(axis, finger.bend * (thumb ? [0.15, 0.25, 0.4][k] : [0.75, 1, 0.7][k])));
    }
  }

  moveLeg(leg, seconds) {
    const s = Math.sin(this.turn), c = Math.cos(this.turn), { side, s: name } = leg, { bones } = this;
    const local = (x, y, z) => new Vector3(x * c + z * s, y, -x * s + z * c);
    const wanted = local(side * 0.13, 0, FOOT);
    const other = this.legs.find((one) => one !== leg);
    // Take a step when the foot is too far from where it should be, one foot at a time
    if (leg.step >= 1 && other.step >= 1 && leg.to.distanceTo(wanted) > 0.1) {
      leg.from.copy(leg.at);
      leg.to.copy(wanted);
      leg.step = 0;
    }
    if (leg.step < 1) {
      leg.step = Math.min(1, leg.step + seconds * 4.6);
      if (leg.step < 0.7) leg.to.lerp(wanted, 0.2);
      const t = leg.step * leg.step * (3 - 2 * leg.step);
      leg.at.lerpVectors(leg.from, leg.to, t);
      leg.at.y = Math.sin(leg.step * Math.PI) * 0.07;
      leg.yaw += Math.atan2(Math.sin(this.turn - leg.yaw), Math.cos(this.turn - leg.yaw)) * t;
    }
    const thigh = bones[`thigh.${name}`], hip = thigh.getWorldPosition(new Vector3()), ankle = leg.at.clone().add(this.group.position);
    ankle.y += leg.high + 0.003;
    twoBones(hip, ankle, ...leg.long, local(side * 0.16, 0.9, 1), leg.knee);
    const a = new Vector3().subVectors(leg.knee, hip), b = new Vector3().subVectors(ankle, leg.knee), hinge = new Vector3().crossVectors(b, a).negate();
    if (hinge.dot(local(1, 0, 0)) < 0) hinge.negate();
    this.aim(thigh, a, hinge, leg.upper);
    this.aim(bones[`shin.${name}`], b, hinge, leg.lower);
    this.give(bones[`foot.${name}`], new Quaternion().setFromAxisAngle(UP, leg.yaw + side * 0.06).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), leg.step < 1 ? Math.sin(leg.step * Math.PI) * 0.25 : 0)));
  }
}
