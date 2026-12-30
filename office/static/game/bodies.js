// Loads a person that tools/people/make.py made: skin, clothes, hair and a skeleton.

import { Bone, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, RepeatWrapping, Skeleton, SkinnedMesh, SRGBColorSpace, SphereGeometry, TextureLoader, Vector3 } from "../vendor/three.js";
import { plain as plainInRoom } from "./light.js";
import { board, surface as surfaceInRoom } from "./textures.js";

// 1: cloth and hair, 2: skin. See OFFICE_BODY in light.js
const plain = (options, kind = "1.0") => plainInRoom(options, { OFFICE_BODY: kind });
const surface = (name, options) => surfaceInRoom(name, { ...options, defines: { OFFICE_BODY: "1.0" } });
const FOLDER = "/static/people/";
const noise = (x, y = 0) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

async function unpack(answer) {
  const stream = answer.body.pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

const loader = new TextureLoader();
const picture = async (name, color) => {
  const texture = await loader.loadAsync(FOLDER + name);
  if (color) texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

/** Gets everything about a person from the server. */
export async function loadBody(slug) {
  const [answer, head, headRelief, hands, handsRelief] = await Promise.all([
    // Read it at once. A browser has six lines to a server, and answers that nobody reads keep them busy
    fetch(`${FOLDER}${slug}.bin`).then(async (one) => ({ ok: one.ok, raw: await one.arrayBuffer() })), picture(`${slug}-head.jpg`, true), picture(`${slug}-head-relief.jpg`), picture(`${slug}-hands.jpg`, true), picture(`${slug}-hands-relief.jpg`),
  ]);
  if (!answer.ok) throw new Error(`The office cannot find ${slug}.`);
  // Some servers and browsers unpack the file on the way
  let data = await (async () => { const { raw } = answer, start = new Uint8Array(raw, 0, 2); return start[0] === 0x1f && start[1] === 0x8b ? unpack(new Response(raw)) : raw; })();
  const long = new DataView(data).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, long)));
  return { info, data, start: 4 + long, pictures: { head, headRelief, hands, handsRelief } };
}

function places({ info, data, start }, at, count) {
  const packed = new Uint16Array(data, start + at, count * 3), out = new Float32Array(count * 3);
  for (let i = 0; i < out.length; i++) out[i] = info.low[i % 3] + (packed[i] / 65535) * (info.high[i % 3] - info.low[i % 3]);
  return out;
}

function movesOf({ info, data, start }, at, count, spread = 1) {
  return info.moves.map((_, k) => {
    const packed = new Int16Array(data, start + at + k * count * 6, count * 3), out = new Float32Array(count * spread * 3);
    for (let i = 0; i < count; i++) for (let j = 0; j < spread; j++) for (let c = 0; c < 3; c++) out[(i * spread + j) * 3 + c] = (packed[i * 3 + c] / 32767) * info.reach;
    return new BufferAttribute(out, 3);
  });
}

function shapeOf(body, part) {
  const { data, start } = body, shape = new BufferGeometry(), n = part.points;
  shape.setAttribute("position", new BufferAttribute(places(body, part.p, n), 3));
  shape.setAttribute("normal", new BufferAttribute(new Int8Array(data, start + part.n, n * 3), 3, true));
  shape.setAttribute("uv", new BufferAttribute(new Float32Array(data, start + part.uv, n * 2), 2));
  shape.setAttribute("skinIndex", new BufferAttribute(new Uint8Array(data, start + part.joints, n * 4), 4));
  shape.setAttribute("skinWeight", new BufferAttribute(new Uint8Array(data, start + part.weights, n * 4), 4, true));
  if (part.c !== undefined) {
    const packed = new Uint8Array(data, start + part.c, n * 3), color = new Float32Array(n * 3), c = new Color();
    for (let i = 0; i < n; i++) c.setRGB(packed[i * 3] / 255, packed[i * 3 + 1] / 255, packed[i * 3 + 2] / 255, SRGBColorSpace).toArray(color, i * 3);
    shape.setAttribute("color", new BufferAttribute(color, 3));
  }
  if (part.m !== undefined) {
    shape.morphAttributes.position = movesOf(body, part.m, n);
    shape.morphTargetsRelative = true;
  }
  shape.setIndex(new BufferAttribute(part.wide ? new Uint32Array(data, start + part.f, part.corners) : new Uint16Array(data, start + part.f, part.corners), 1));
  return shape;
}

/** Turns lines into thin ribbons that lie on the head. Every hair has its own shade. */
function hairShape(body, hairs) {
  const { count, steps, wide } = hairs, line = places(body, hairs.p, count * steps), [cx, cy, cz] = body.info.skull;
  const n = count * steps * 2, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), color = new Float32Array(n * 3), index = new Uint32Array(count * (steps - 1) * 6), base = new Color(hairs.color), c = new Color(), hsl = {};
  const along = new Vector3(), out = new Vector3(), side = new Vector3(), p = new Vector3(), q = new Vector3();
  base.getHSL(hsl);
  let corner = 0;
  for (let i = 0; i < count; i++) {
    const own = noise(i, 1), other = noise(i, 2), twist = (noise(i, 3) - 0.5) * 1.1;
    for (let k = 0; k < steps; k++) {
      const at = (i * steps + k) * 3, before = (i * steps + Math.max(0, k - 1)) * 3, after = (i * steps + Math.min(steps - 1, k + 1)) * 3, t = k / (steps - 1);
      p.fromArray(line, at);
      along.fromArray(line, after).sub(q.fromArray(line, before)).normalize();
      out.set(p.x - cx, (p.y - cy) * 0.9, p.z - cz).normalize();
      side.crossVectors(along, out).normalize();
      out.crossVectors(side, along).normalize();
      // Turn every ribbon a little around itself
      q.copy(side).multiplyScalar(Math.cos(twist)).addScaledVector(out, Math.sin(twist));
      out.addScaledVector(side, -Math.sin(twist) * 0.6).normalize();
      const w = wide * 0.5 * (hairs.kind === "face" ? 1 - t * 0.85 : Math.min(0.35 + t * 5, 1, 1.6 - t * 1.35)) * (0.75 + own * 0.5);
      // Darker at the roots, lighter at the ends
      c.setHSL(hsl.h + (other - 0.5) * 0.02, hsl.s * (0.85 + other * 0.3), hsl.l * (hairs.kind === "face" ? 0.8 + own * 0.35 : (0.42 + own * 0.75) * (0.55 + 0.6 * Math.min(1, t * 2.2))));
      for (const sign of [-1, 1]) {
        const v = (i * steps + k) * 2 + (sign > 0 ? 1 : 0);
        position.set([p.x + q.x * w * sign, p.y + q.y * w * sign, p.z + q.z * w * sign], v * 3);
        // Round, like a thread
        normal.set([out.x * 0.8 + q.x * sign * 0.6, out.y * 0.8 + q.y * sign * 0.6, out.z * 0.8 + q.z * sign * 0.6], v * 3);
        c.toArray(color, v * 3);
      }
      if (k < steps - 1) {
        const v = (i * steps + k) * 2;
        index.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], corner);
        corner += 6;
      }
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute("position", new BufferAttribute(position, 3));
  shape.setAttribute("normal", new BufferAttribute(normal, 3));
  shape.setAttribute("color", new BufferAttribute(color, 3));
  shape.setIndex(new BufferAttribute(index, 1));
  if (hairs.m !== undefined) {
    shape.morphAttributes.position = movesOf(body, hairs.m, count, steps * 2);
    shape.morphTargetsRelative = true;
  }
  return shape;
}

/** An eye: the white with small veins, a deep iris, and a clear dome on top. */
function eyePicture(color) {
  return board(1024, 512, (p, w, h) => {
    const x0 = w * 0.25, y0 = h / 2, r = 80, base = new Color(color), css = (c) => `#${c.getHexString()}`;
    const white = p.createRadialGradient(x0, y0, r, x0, y0, 330);
    white.addColorStop(0, "#d2c9c0"); white.addColorStop(0.45, "#bfb0a6"); white.addColorStop(1, "#a07468");
    p.fillStyle = white;
    p.fillRect(0, 0, w, h);
    p.lineCap = "round";
    for (let i = 0; i < 90; i++) {
      let a = noise(i, 4) * 6.283, far = 250 + noise(i, 5) * 70;
      p.strokeStyle = `rgba(176,66,56,${0.05 + noise(i, 6) * 0.16})`;
      p.lineWidth = 0.6 + noise(i, 7) * 1.3;
      p.beginPath(); p.moveTo(x0 + Math.cos(a) * far, y0 + Math.sin(a) * far);
      for (let k = 0; k < 9; k++) { far -= 9 + noise(i, k + 9) * 9; a += (noise(i, k + 30) - 0.5) * 0.13; p.lineTo(x0 + Math.cos(a) * far, y0 + Math.sin(a) * far); }
      p.stroke();
    }
    const ring = p.createRadialGradient(x0, y0, 20, x0, y0, r + 5), deep = base.clone().multiplyScalar(0.3), light = base.clone().lerp(new Color("#d8b070"), 0.18);
    ring.addColorStop(0, css(base.clone().multiplyScalar(0.55))); ring.addColorStop(0.4, css(base)); ring.addColorStop(0.72, css(base.clone().multiplyScalar(0.62))); ring.addColorStop(0.9, css(deep)); ring.addColorStop(1, "rgba(30,20,16,0)");
    p.fillStyle = ring;
    p.beginPath(); p.arc(x0, y0, r + 5, 0, 7); p.fill();
    for (let i = 0; i < 260; i++) {
      const a = (i / 260) * 6.283 + noise(i) * 0.03, from = 28 + noise(i, 2) * 10, to = 46 + noise(i, 3) * 24;
      p.strokeStyle = i % 3 ? `${css(light)}55` : `${css(deep)}66`;
      p.lineWidth = 0.8 + noise(i, 8) * 1.4;
      p.beginPath(); p.moveTo(x0 + Math.cos(a) * from, y0 + Math.sin(a) * from); p.lineTo(x0 + Math.cos(a + 0.03) * to, y0 + Math.sin(a + 0.03) * to); p.stroke();
    }
    const pupil = p.createRadialGradient(x0, y0, 28, x0, y0, 35);
    pupil.addColorStop(0, "#050404"); pupil.addColorStop(1, "rgba(5,4,4,0)");
    p.fillStyle = pupil;
    p.beginPath(); p.arc(x0, y0, 36, 0, 7); p.fill();
  }).texture;
}

/** Cloth with a pattern: draw(pen, size) paints one tile. */
function woven(size, metres, draw) {
  const { texture } = board(size, size, draw);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(1 / metres, 1 / metres);
  return texture;
}

const PATTERNS = {
  argyle: ({ top, second }) => woven(256, 0.085, (p, s) => {
    p.fillStyle = top; p.fillRect(0, 0, s, s);
    p.fillStyle = second; p.globalAlpha = 0.85;
    p.beginPath(); p.moveTo(s / 2, s * 0.06); p.lineTo(s * 0.86, s / 2); p.lineTo(s / 2, s * 0.94); p.lineTo(s * 0.14, s / 2); p.fill();
    p.globalAlpha = 0.6; p.strokeStyle = "#e8dcc0"; p.lineWidth = 3; p.setLineDash([7, 6]);
    p.beginPath(); p.moveTo(0, 0); p.lineTo(s, s); p.moveTo(s, 0); p.lineTo(0, s); p.stroke();
    knit(p, s, 32);
  }),
  dots: ({ shirt, second }) => woven(128, 0.022, (p, s) => { p.fillStyle = shirt; p.fillRect(0, 0, s, s); p.fillStyle = second; for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]]) { p.beginPath(); p.arc(x * s, y * s, s * 0.09, 0, 7); p.fill(); } }),
  cable: ({ top }) => woven(256, 0.05, (p, s) => { p.fillStyle = top; p.fillRect(0, 0, s, s); knit(p, s, 16); for (const x of [0.1, 0.6]) { const g = p.createLinearGradient(x * s, 0, (x + 0.3) * s, 0); g.addColorStop(0, "rgba(0,0,0,.28)"); g.addColorStop(0.3, "rgba(255,255,255,.13)"); g.addColorStop(0.7, "rgba(255,255,255,.1)"); g.addColorStop(1, "rgba(0,0,0,.28)"); p.fillStyle = g; p.fillRect(x * s, 0, 0.3 * s, s); } }),
  pinstripe: ({ top }) => woven(256, 0.036, (p, s) => { p.fillStyle = top; p.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 4) { p.fillStyle = "rgba(214,204,186,.34)"; p.fillRect(s * 0.25, y, 3, 3); p.fillRect(s * 0.75, y, 3, 3); } }),
};
function knit(p, s, n) {
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i / n) * s, y = (j / n) * s, d = s / n; p.strokeStyle = "rgba(0,0,0,.3)"; p.lineWidth = d * 0.16; p.beginPath(); p.moveTo(x, y); p.lineTo(x + d / 2, y + d * 0.55); p.lineTo(x + d, y); p.stroke(); }
}

/** What every part is made of. */
function materials(look, pictures) {
  const flesh = (more) => plain({ roughness: 0.52, clearcoat: 0.16, clearcoatRoughness: 0.42, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new Color("#ff8a66"), ...more }, "2.0");
  const cloth = (color, more = {}) => { const base = surface("fabric", { color, relief: 0.55, velvet: 0.35, side: DoubleSide, ...more }); return base; };
  const pattern = (name, more = {}) => { const map = PATTERNS[name](look); return plain({ map, bumpMap: map, bumpScale: name === "pinstripe" ? 0.3 : 1.2, roughness: 0.94, sheen: 0.45, sheenRoughness: 0.6, sheenColor: new Color(look.top).lerp(new Color("#ffffff"), 0.35), side: DoubleSide, ...more }); };
  const list = {
    head: () => flesh({ map: pictures.head, normalMap: pictures.headRelief }),
    hands: () => flesh({ map: pictures.hands, normalMap: pictures.handsRelief }),
    skin: () => flesh({ vertexColors: true }),
    mouth: () => plain({ vertexColors: true, roughness: 0.4 }),
    teeth: () => plain({ color: "#e4dccb", roughness: 0.22, clearcoat: 0.6 }),
    tongue: () => plain({ color: "#a04c4a", roughness: 0.35, clearcoat: 0.4 }),
    shirt: () => (look.pattern === "dots" ? pattern("dots") : cloth(look.shirt)),
    top: () => (look.pattern && look.pattern !== "dots" ? pattern(look.pattern) : cloth(look.top, look.silk ? { relief: 0.12, velvet: 0.6 } : {})),
    lapel: () => cloth(look.top),
    accent: () => surface("fabric", { color: look.accent || look.second, relief: 0.3, varnish: 0.2, side: DoubleSide }),
    trousers: () => cloth(look.legs, { relief: 0.4 }),
    shoes: () => plain({ color: look.shoes || "#4a2414", vertexColors: true, roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.2, side: DoubleSide }),
    horn: () => plain({ color: "#3a2416", roughness: 0.3, clearcoat: 0.5 }),
    pearl: () => plain({ color: "#f6ece2", roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.6, sheenColor: new Color("#ffd8e4") }),
    gold: () => plain({ color: "#d9a24a", roughness: 0.24, metalness: 0.9 }),
    frame: () => plain({ color: look.frame || "#8a5a2c", roughness: 0.22, metalness: look.glasses === "cat" ? 0 : 0.7, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
    lens: () => plain({ color: "#dfe8ea", transparent: true, opacity: 0.09, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, side: DoubleSide }),
    leather: () => surface("leather", { color: "#5a3422", relief: 0.4 }),
    strap: () => plain({ color: "#4a2818", roughness: 0.55, side: DoubleSide }),
    dial: () => plain({ color: "#f3ead6", roughness: 0.3 }),
    dark: () => plain({ color: "#17120f", roughness: 0.4 }),
  };
  const made = {};
  return (name) => (made[name] ??= (list[name] || list.dark)());
}

/** Builds the meshes and the skeleton. Every bone starts without a turn, so turning it is easy. */
export function buildBody(body, look) {
  const { info } = body, group = new Group(), bones = {}, rest = {}, material = materials(look, body.pictures);
  for (const [name, place] of Object.entries(info.joints)) rest[name] = new Vector3(...place);
  const all = info.bones.map(([name, parent]) => {
    const bone = bones[name] = new Bone();
    bone.name = name;
    bone.position.copy(rest[name]);
    if (parent) { bone.position.sub(rest[parent]); bones[parent].add(bone); } else group.add(bone);
    return bone;
  });
  group.updateMatrixWorld(true);
  const skeleton = new Skeleton(all), moving = [];
  const finish = (mesh) => {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    if (mesh.morphTargetInfluences) moving.push(mesh);
    return mesh;
  };
  for (const part of info.parts) {
    const shape = shapeOf(body, part), stuff = material(part.material), { uv } = shape.attributes;
    if (stuff.roughnessMap) { const scaled = uv.array.map((v) => v / 0.16); shape.setAttribute("uv", new BufferAttribute(scaled, 2)); } // painted surfaces repeat every 16 cm
    const mesh = finish(new SkinnedMesh(shape, stuff));
    mesh.name = part.material;
    if (part.material === "lens") { mesh.castShadow = false; mesh.renderOrder = 3; }
    group.add(mesh);
    mesh.bind(skeleton);
  }
  // Hair and eyes move with the head and do not bend
  const onHead = new Group();
  onHead.position.copy(rest.head).negate();
  bones.head.add(onHead);
  for (const hairs of info.hairs) {
    const bright = new Color(hairs.color), hair = plain({ vertexColors: true, roughness: hairs.kind === "face" ? 0.62 : 0.4, sheen: 0.5, sheenRoughness: 0.4, sheenColor: bright.clone().lerp(new Color("#ffd9a8"), 0.3).multiplyScalar(0.7), side: DoubleSide });
    onHead.add(finish(new Mesh(hairShape(body, hairs), hair)));
  }
  const white = plain({ map: eyePicture(look.eyes), roughness: 0.32 }), dome = plain({ color: "#ffffff", transparent: true, opacity: 0.03, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.01, depthWrite: false }), glint = plain({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 0.9, transparent: true, opacity: 0.75, depthWrite: false });
  const eyes = ["L", "R"].map((s) => {
    const [x, y, z, r] = info.eyes[s], eye = new Group();
    eye.position.set(x, y, z);
    const ball = new Mesh(new SphereGeometry(r * 0.985, 48, 32), white), clear = new Mesh(new SphereGeometry(r * 0.62, 28, 18), dome), light = new Mesh(new SphereGeometry(r * 0.045, 10, 8), glint);
    clear.position.z = r * 0.475;
    light.position.set(r * 0.2, r * 0.26, r * 1.02);
    light.renderOrder = clear.renderOrder = 2;
    eye.add(ball, clear, light);
    onHead.add(eye);
    return eye;
  });
  return { group, bones, rest, eyes, moving, info };
}
