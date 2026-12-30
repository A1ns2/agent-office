// Makes the app: node build.js [platform]. The result is in app/dist.

import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { packager } from "@electron/packager";

const here = dirname(fileURLToPath(import.meta.url)), office = join(here, "build", "office");

// The game and the recipe for the agents travel inside the app
await rm(join(here, "build"), { recursive: true, force: true });
await mkdir(office, { recursive: true });
for (const name of ["Dockerfile", "docker-compose.yml", ".dockerignore", "office"]) {
  await cp(join(here, "..", name), join(office, name), { recursive: true, filter: (path) => !path.includes("__pycache__") });
}
const [folder] = await packager({
  dir: here,
  out: join(here, "dist"),
  platform: process.argv[2] || process.platform,
  arch: "x64",
  electronVersion: "45.8.2",
  overwrite: true,
  asar: true,
  icon: join(here, "icon"),
  ignore: [/^\/dist/, /^\/build/, /^\/node_modules/, /^\/build\.js/],
  extraResource: [office],
});
console.log(`The app is ready: ${folder}`);
