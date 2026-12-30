// Turns painted surfaces into materials, and makes small canvases to draw on.

import { CanvasTexture, Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalMaterial, MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, Vector2 } from "../vendor/three.js";
import { NAMES } from "./patterns.js";
import { shine } from "./light.js";

const maps = {};

function picture(data, size, space) {
  const result = new DataTexture(new Uint8Array(data.buffer), size, size);
  result.wrapS = result.wrapT = RepeatWrapping;
  result.minFilter = LinearMipmapLinearFilter;
  result.magFilter = LinearFilter;
  result.generateMipmaps = true;
  result.anisotropy = 8;
  result.colorSpace = space;
  result.needsUpdate = true;
  return result;
}

/** Paints all surfaces, on as many processor cores as there are. */
export async function paintSurfaces(progress) {
  const waiting = [...NAMES];
  let ready = 0;
  const work = () => new Promise((resolve, reject) => {
    const painter = new Worker(new URL("./painter.js", import.meta.url), { type: "module" });
    const next = () => {
      if (waiting.length) return painter.postMessage(waiting.pop());
      painter.terminate();
      return resolve();
    };
    painter.onerror = () => reject(new Error("The surfaces could not be painted. Reload the page."));
    painter.onmessage = ({ data: { name, size, color, normal, rough, average } }) => {
      maps[name] = { average, map: picture(color, size, SRGBColorSpace), normalMap: picture(normal, size, NoColorSpace), roughnessMap: picture(rough, size, NoColorSpace) };
      ready += 1;
      progress(ready / NAMES.length);
      next();
    };
    next();
  });
  const cores = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 2) - 1));
  await Promise.all(Array.from({ length: cores }, work));
}

/** A material with a painted surface. color tints it. relief is how deep the grooves look. varnish and velvet are extra layers. */
export function surface(name, { color = "#ffffff", relief = 1, metal = 0, varnish = 0, velvet = 0, mirror = false, defines = {}, ...more } = {}) {
  const { average, ...pictures } = maps[name];
  const layers = varnish ? { clearcoat: varnish, clearcoatRoughness: 0.18 } : velvet ? { sheen: velvet, sheenRoughness: 0.55, sheenColor: new Color(color).lerp(new Color("#ffffff"), 0.35) } : null;
  const Kind = layers ? MeshPhysicalMaterial : MeshStandardMaterial;
  const material = new Kind({ ...pictures, ...layers, color: new Color(color), metalness: metal, roughness: 1, ...more });
  material.normalScale = new Vector2(relief, relief);
  material.userData.average = new Color(...average).multiply(material.color);
  return shine(material, { ...defines, OFFICE_GROOVES: 1 }, mirror);
}

/** A small canvas to draw on, for signs, screens and paper. */
export function board(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  draw(pen, width, height);
  const result = new CanvasTexture(canvas);
  result.colorSpace = SRGBColorSpace;
  result.anisotropy = 8;
  return { texture: result, pen, canvas };
}
