// Works out all light in the office again. Do this after you move furniture, lamps or walls.
// Start tests/fake_office.py first. You need Chrome and a C compiler. It takes some minutes.
//
//   npm run bake

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import puppeteer from "puppeteer-core";

const { ADDRESS = "http://localhost:8200/", CHROME = "/usr/bin/google-chrome", DOTS = "160", AIR = "400" } = process.env;
const here = (name) => new URL(name, import.meta.url).pathname, scene = join(tmpdir(), "office-scene.bin"), result = join(tmpdir(), "office-light.bin"), baker = join(tmpdir(), "office-bake");

const browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"], protocolTimeout: 300000 });
const page = await browser.newPage();
await page.setViewport({ width: 300, height: 200 });
await page.goto(ADDRESS);
await page.waitForFunction(() => window.agentOffice, { timeout: 200000 });
const { text, atlas, grid, brightest } = await page.evaluate(async () => {
  const { GRID, BRIGHTEST } = await import("/static/game/light.js"), { WIDTH, HEIGHT, floorAt } = await import("/static/game/map.js");
  const { traced, regions, atlas, lights } = agentOffice.world.bake, { sun } = agentOffice.world, { places, colors } = traced;
  const list = [places.length / 9, lights.length, regions.length, atlas.wide, atlas.high, GRID.nx, GRID.ny, GRID.nz, GRID.x, GRID.y, GRID.z, GRID.step];
  list.push(...sun.position.clone().sub(sun.target.position).toArray(), ...[sun.color.r, sun.color.g, sun.color.b].map((v) => v * sun.intensity), WIDTH, HEIGHT);
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) list.push(floorAt(x, y) ? 1 : 0);
  for (let i = 0; i < places.length / 9; i++) {
    for (let k = 0; k < 9; k++) list.push(places[i * 9 + k]);
    for (let k = 0; k < 3; k++) list.push(colors[i * 12 + k]);
    list.push(i >= traced.people ? -1 : colors[i * 12 + 3]);
  }
  for (const l of lights) list.push(...l.middle, ...l.along, ...l.side, ...l.color, l.w, l.d, ...l.face);
  for (const r of regions) list.push(...r.start.toArray(), ...r.along.toArray(), ...r.up.toArray(), r.long, r.high, r.x, r.y, r.w, r.h);
  const bytes = new Uint8Array(new Float32Array(list).buffer);
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { text: btoa(text), atlas, grid: GRID, brightest: BRIGHTEST };
});
writeFileSync(scene, Buffer.from(text, "base64"));
execFileSync("cc", ["-O3", "-march=native", "-ffast-math", "-fopenmp", here("bake.c"), "-lm", "-o", baker], { stdio: "inherit" });
execFileSync(baker, [scene, result, DOTS, AIR], { stdio: "inherit", env: { ...process.env, OMP_NUM_THREADS: String(availableParallelism()) } });

const raw = readFileSync(result), light = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), dots = atlas.wide * atlas.high, cells = grid.nx * grid.ny * grid.nz;
// A little random noise hides steps between shades
const shade = (v) => Math.max(0, Math.min(255, Math.floor(Math.sqrt(Math.max(0, v) / brightest) * 255 + Math.random())));
const picture = Buffer.alloc(dots * 3), air = Buffer.alloc(cells * 8, 255);
for (let i = 0; i < dots * 3; i++) picture[i] = shade(light[i]);
for (let i = 0; i < cells; i++) for (let k = 0; k < 3; k++) {
  air[i * 4 + k] = shade(light[dots * 3 + i * 3 + k]);
  air[(cells + i) * 4 + k] = Math.max(0, Math.min(255, Math.round((light[(dots + cells) * 3 + i * 3 + k] / 4 + 0.5) * 255)));
}
writeFileSync(here("../office/static/light/light.bin"), air);
const jpg = await page.evaluate((text, w, h) => {
  const bytes = atob(text), canvas = document.createElement("canvas"), data = new ImageData(w, h);
  canvas.width = w;
  canvas.height = h;
  for (let i = 0; i < w * h; i++) data.data.set([bytes.charCodeAt(i * 3), bytes.charCodeAt(i * 3 + 1), bytes.charCodeAt(i * 3 + 2), 255], i * 4);
  canvas.getContext("2d").putImageData(data, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.94).split(",")[1];
}, picture.toString("base64"), atlas.wide, atlas.high);
writeFileSync(here("../office/static/light/light.jpg"), Buffer.from(jpg, "base64"));
await browser.close();
console.log("The light is ready");
