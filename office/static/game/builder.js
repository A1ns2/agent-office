// Puts thousands of small objects on the graphics card in as few jobs as possible.
//
// - Every box in the office, from a book to a wall trim, is the same shape with another size. The graphics
//   card gets that shape once, and a short list with places and sizes (instancing).
// - Other shapes that come back, such as mugs and leaves, are shared in the same way.
// - What is left is joined per material.
// - All of this happens per room, so rooms that you cannot see cost nothing.

import { BoxGeometry, BufferAttribute, Color, CylinderGeometry, Euler, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshDepthMaterial, PlaneGeometry, Quaternion, RGBADepthPacking, RoundedBoxGeometry, Sphere, Vector3, mergeGeometries } from "../vendor/three.js";
import { floorAt } from "./map.js";
import { Traced, boxShadow } from "./light.js";

const ONE = new Vector3(1, 1, 1);
const place = (x, y, z, rx, ry, rz) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), ONE);
const get = (map, key, make) => {
  if (!map.has(key)) map.set(key, make());
  return map.get(key);
};

/** The one box. "corner" says in which corner a point is, "position" how the round edge goes there. */
function boxShape(round) {
  const shape = round ? new RoundedBoxGeometry(2, 2, 2, 1, 0.5) : new BoxGeometry(2, 2, 2).toNonIndexed();
  const { position } = shape.attributes, corners = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count * 3; i++) {
    corners[i] = Math.sign(position.array[i]);
    position.array[i] = round ? (position.array[i] - corners[i] * 0.5) / 0.5 : 0;
  }
  shape.setAttribute("corner", new BufferAttribute(corners, 3));
  return shape;
}

/** The room of something, also when it hangs on or in a wall. */
const roomAt = (x, z) => {
  for (const [dx, dz] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) {
    const kind = floorAt(Math.floor(x + dx), Math.floor(z + dz));
    if (kind) return kind === "door" ? "hall" : kind;
  }
  return "hall";
};

const UPPER = 1.72;
/** The lowest point of a turned box. */
const lowest = ({ elements: m }, w, h, d) => m[13] - (Math.abs(m[1]) * w + Math.abs(m[5]) * h + Math.abs(m[9]) * d) / 2;
const WIDE = 2048; // of the picture with baked light

export class Builder {
  constructor() {
    this.specs = {};
    this.rooms = new Map();
    this.traced = new Traced();
    this.regions = [];
    this.lights = [];
    this.origin = new Matrix4();
    this.room = "hall";
    this.count = { objects: 0, jobs: 0, instances: 0 };
  }

  /** make(defines) gives a new material. size is how many metres one picture covers. glow is for lamps. */
  material(name, make, { size = 0, cast = true, receive = true, glow = 0, trace = true, color = null } = {}) {
    this.specs[name] = { make, size, cast, receive, glow, trace, color: color ? new Color(color) : make({}).userData.average || new Color("#888888") };
  }

  at(x, y, z, turn = 0) {
    this.origin = place(x, y, z, 0, turn, 0);
    this.room = roomAt(x, z);
    return this;
  }

  /** low: where the lowest point of it is. Things above your head go in a part of their own, that is not needed from above. */
  parts(low = 0) {
    return get(this.rooms, low > UPPER ? `${this.room}^` : this.room, () => ({ boxes: new Map(), shapes: new Map() }));
  }

  /** Any shape. Give it a name when it was bent by hand, so that others with that name can share it. */
  add(name, geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const matrix = this.origin.clone().multiply(place(x, y, z, rx, ry, rz));
    const key = geometry.userData.key || `${geometry.type}${JSON.stringify(geometry.parameters)}`;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const { center, radius } = geometry.boundingSphere, shapes = get(this.parts(center.clone().applyMatrix4(matrix).y - radius).shapes, name, () => new Map());
    get(shapes, key, () => ({ geometry, places: [] })).places.push(matrix);
    this.count.objects += 1;
    const spec = this.specs[name];
    // Rays do not need tiny things, such as gilded leaves
    if (spec.trace && (spec.glow || geometry.boundingSphere.radius > 0.05)) this.traced.add(simple(geometry), matrix, spec.color, spec.glow);
    return this;
  }

  /** A box with its bottom at y. Edges are a little round, so they catch the light. */
  box(name, w, h, d, x = 0, y = 0, z = 0, round = 0.012, rx = 0, ry = 0, rz = 0) {
    const matrix = this.origin.clone().multiply(place(x, y + h / 2, z, rx, ry, rz)), small = Math.min(w, h, d);
    const soft = round > 0 && small > 0.012 ? Math.min(round, small * 0.42) : 0;
    get(this.parts(lowest(matrix, w, h, d)).boxes, `${name}|${soft ? 1 : 0}`, () => []).push({ matrix, size: [w, h, d, soft] });
    this.count.objects += 1;
    const spec = this.specs[name], sides = [w, h, d].sort((a, b) => a - b);
    if (spec.trace && sides[1] > 0.035 && sides[2] > 0.07) this.traced.add(new BoxGeometry(w, h, d), matrix, spec.color, spec.glow);
    return this;
  }

  tube(name, top, bottom, h, x = 0, y = 0, z = 0, sides = 20, rx = 0, rz = 0, open = false) {
    return this.add(name, cylinder(top, bottom, h, sides, open), x, y + h / 2, z, rx, 0, rz);
  }

  /** A lamp for the baker: a flat rectangle that shines down (or up), with its light per square metre. A turned one is a window. */
  light(x, y, z, w, d, color, strength, up = false, turn = 0) {
    const matrix = this.origin.clone().multiply(place(x, y, z, turn, 0, 0)), { r, g, b } = new Color(color);
    const vector = (vx, vy, vz) => new Vector3(vx, vy, vz).transformDirection(matrix).toArray();
    this.lights.push({ middle: new Vector3().setFromMatrixPosition(matrix).toArray(), along: vector(1, 0, 0), side: vector(0, 0, 1), w, d, face: vector(0, up ? 1 : -1, 0), color: [r * strength, g * strength, b * strength] });
    return this;
  }

  /** Something that only the ray tracer sees. */
  ghost(geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    this.traced.people ??= this.traced.places.length / 9;
    this.traced.add(geometry, this.origin.clone().multiply(place(x, y, z, rx, ry, rz)), color);
  }

  roomOf({ position }) {
    return roomAt(position.x, position.z);
  }

  /** A flat part of the picture with baked light: where it starts, its two directions, and dots of "dot" metres. */
  region(start, along, up, long, high, dot) {
    const region = { start, along, up, long, high, w: Math.max(2, Math.round(long / dot) + 1), h: Math.max(2, Math.round(high / dot) + 1) };
    this.regions.push(region);
    return region;
  }

  /** A flat side with baked light, w by h, with its middle at x, y, z. Without a region it gets its own. */
  face(name, w, h, x, y, z, rx = 0, ry = 0, { region = null, dot = 0.055, traced = true, parts = [1, 1] } = {}) {
    const matrix = this.origin.clone().multiply(place(x, y, z, rx, ry, 0)), geometry = new PlaneGeometry(w, h, ...parts);
    region ||= this.region(new Vector3(-w / 2, -h / 2, 0).applyMatrix4(matrix), new Vector3(1, 0, 0).transformDirection(matrix), new Vector3(0, 1, 0).transformDirection(matrix), w, h, dot);
    const shapes = get(this.parts(lowest(matrix, w, h, 0)).shapes, `${name}|light`, () => new Map());
    get(shapes, `face${this.count.objects}`, () => ({ geometry, places: [matrix], region }));
    this.count.objects += 1;
    if (traced) this.traced.add(geometry, matrix, this.specs[name].color);
    return this;
  }

  /** The top of a table: varnished, with its own baked light and live reflections. */
  top(name, w, d, x, y, z, ry = 0) {
    return this.face(name, w, d, x, y, z, -Math.PI / 2, ry, { dot: 0.022, traced: false });
  }

  /** Gives every region a place in the picture with baked light. */
  pack() {
    let x = 0, y = 0, row = 0;
    for (const region of [...this.regions].sort((a, b) => b.h - a.h)) {
      if (x + region.w > WIDE) { x = 0; y += row + 1; row = 0; }
      Object.assign(region, { x, y });
      x += region.w + 1;
      row = Math.max(row, region.h);
    }
    return { wide: WIDE, high: Math.ceil((y + row) / 16) * 16 };
  }

  build() {
    const atlas = this.pack(), groups = {}, shapeOf = [boxShape(false), boxShape(true)];
    const shadow = boxShadow(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }));
    for (const [room, { boxes, shapes }] of this.rooms) {
      const group = new Group(), [own, upper] = room.split("^");
      groups[own] ||= new Group();
      if (upper === undefined) groups[own].add(group);
      else { group.name = "upper"; groups[own].add(group); }
      const finish = (mesh, spec, name) => {
        Object.assign(mesh, { castShadow: spec.cast, receiveShadow: spec.receive, matrixAutoUpdate: false, name });
        group.add(mesh);
        this.count.jobs += 1;
      };
      for (const [key, list] of boxes) {
        const [name, round] = key.split("|"), spec = this.specs[name];
        const shape = shapeOf[round].clone();
        const sizes = new Float32Array(list.length * 4);
        const mesh = new InstancedMesh(shape, spec.make({ OFFICE_BOX: 1, ...(spec.size ? { OFFICE_SIZE: spec.size.toFixed(3), OFFICE_SHIFT: "1.0" } : {}) }), list.length);
        list.forEach(({ matrix, size }, i) => {
          mesh.setMatrixAt(i, matrix);
          sizes.set(size, i * 4);
        });
        shape.setAttribute("boxSize", new InstancedBufferAttribute(sizes, 4));
        mesh.boundingSphere = new Sphere(new Vector3(), 1e3); // whole rooms are hidden instead
        mesh.customDepthMaterial = shadow;
        this.count.instances += list.length;
        finish(mesh, spec, key);
      }
      for (const [key, kinds] of shapes) {
        const [name, light] = key.split("|"), spec = this.specs[name], single = [];
        for (const { geometry, places, region } of kinds.values()) {
          const shape = clean(geometry, spec.size);
          if (places.length >= 4) {
            const mesh = new InstancedMesh(shape, spec.make({}), places.length);
            places.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
            mesh.boundingSphere = new Sphere(new Vector3(), 1e3);
            this.count.instances += places.length;
            finish(mesh, spec, key);
            continue;
          }
          for (const matrix of places) {
            const one = shape.clone().applyMatrix4(matrix);
            if (light) lightPlaces(one, region, atlas, spec.size);
            single.push(one);
          }
        }
        if (single.length) finish(new Mesh(mergeGeometries(single), spec.make(light ? { OFFICE_LIGHTMAP: 1 } : {})), spec, key);
      }
    }
    return { groups, atlas };
  }
}

const cylinders = new Map();
function cylinder(top, bottom, h, sides, open) {
  return get(cylinders, [top, bottom, h, sides, open].join(), () => new CylinderGeometry(top, bottom, h, sides, 1, open));
}

/** Fewer sides, for the ray tracer. */
const simpler = new WeakMap();
function simple(geometry) {
  if (geometry.userData.simple) return geometry.userData.simple;
  if (!simpler.has(geometry)) {
    const p = { ...geometry.parameters };
    let changed = false;
    for (const [name, most] of [["radialSegments", 8], ["widthSegments", 10], ["heightSegments", 6], ["tubularSegments", 14], ["segments", 10], ["capSegments", 3]]) {
      if (p[name] > most && geometry.type !== "PlaneGeometry") { p[name] = most; changed = true; }
    }
    simpler.set(geometry, changed && !geometry.userData.key ? new geometry.constructor(...Object.values(p)) : geometry);
  }
  return simpler.get(geometry);
}

/** Only what the graphics card needs, with the picture at the right scale. */
function clean(geometry, size) {
  const shape = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const extra of Object.keys(shape.attributes)) if (!["position", "normal", "uv"].includes(extra)) shape.deleteAttribute(extra);
  shape.clearGroups();
  if (size && !geometry.userData.key) flatten(shape, size); // smooth shapes bring their own places
  return shape;
}

function flatten({ attributes: { position, normal, uv } }, size) {
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i), ax = Math.abs(normal.getX(i)), ay = Math.abs(normal.getY(i)), az = Math.abs(normal.getZ(i));
    if (ay >= ax && ay >= az) uv.setXY(i, x / size, -z / size);
    else if (ax > az) uv.setXY(i, z / size, y / size);
    else uv.setXY(i, x / size, y / size);
  }
}

function lightPlaces(shape, { start, along, up, long, high, x, y, w, h }, atlas, size) {
  const { position } = shape.attributes, places = new Float32Array(position.count * 2), here = new Vector3();
  for (let i = 0; i < position.count; i++) {
    here.fromBufferAttribute(position, i).sub(start);
    places[i * 2] = (x + 0.5 + (here.dot(along) / long) * (w - 1)) / atlas.wide;
    places[i * 2 + 1] = (y + 0.5 + (here.dot(up) / high) * (h - 1)) / atlas.high;
  }
  shape.setAttribute("lightUv", new BufferAttribute(places, 2));
  if (size) flatten(shape, size); // the picture goes on from one part of a wall to the next
}
