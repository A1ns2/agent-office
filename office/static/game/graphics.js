// Draws the picture: which rooms are visible, live ray tracing, glow around lamps, and staying smooth.

import { ACESFilmicToneMapping, DepthTexture, EffectComposer, HalfFloatType, OutputPass, PCFShadowMap, PMREMGenerator, PerspectiveCamera, RenderPass, RoomEnvironment, SRGBColorSpace, UnrealBloomPass, Vector2, Vector3, WebGLRenderTarget, WebGLRenderer } from "../vendor/three.js";
import { AirPass } from "./air.js";
import { floorAt } from "./map.js";
import { restTracing, setTracing, shared } from "./light.js";

export const EXPOSURE = 1.3; // ACES makes bright things softer, like film

// From where the reflections of a room are photographed
const EYES = { mail: [7.5, 1.5, 7.6], server: [21.5, 1.5, 8], studio: [35.5, 1.5, 7.6], library: [7.5, 1.5, 21], archive: [35.5, 1.5, 21], hall: [21.5, 1.6, 15.5], counting: [49.5, 1.5, 8], drawing: [49.5, 1.5, 21], meeting: [63.5, 1.7, 8.4], boss: [61.5, 1.6, 22.4], lift: [22, 1.5, 25.9] };

export class Graphics {
  /** choice: "on", "off" or "auto", for live ray tracing. */
  constructor(canvas, scene, choice) {
    try {
      this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    } catch {
      throw new Error("Your browser cannot show 3D pictures. Turn on hardware acceleration in the settings of your browser.");
    }
    const { renderer } = this;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = EXPOSURE;
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    const context = renderer.getContext(), info = context.getExtension("WEBGL_debug_renderer_info");
    this.card = String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER));
    this.software = /swiftshader|basic render|llvmpipe|software/i.test(this.card);
    this.scene = scene;
    this.camera = new PerspectiveCamera(70, 1, 0.05, 1600);
    this.camera.rotation.order = "YXZ";
    scene.add(this.camera);
    this.quality = 1;
    this.glow = true;
    this.slow = this.frames = 0;
    this.choice = choice;
    this.tracing = choice === "on" || (choice !== "off" && !this.software);

    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: this.software ? 0 : 4, depthTexture: new DepthTexture(1, 1) });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, this.camera));
    this.air = new AirPass(this.camera);
    this.air.beams = !this.software;
    this.air.light = shared;
    this.composer.addPass(this.air);
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.2, 0.62, 1.15);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.maker = new PMREMGenerator(renderer);
    scene.environment = this.maker.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.5;
  }

  resize(width, height) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2) * this.quality;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setSun(sun) {
    this.air.sun = sun;
    this.air.sunWay = sun.position.clone().sub(sun.target.position).normalize();
  }

  setBlur(on) {
    this.air.blur = on;
  }

  /** From above there are no sunbeams, no motion blur and no traced reflections, because you see all rooms at once. */
  fromAbove(on) {
    if (on === this.high) return;
    this.high = on;
    restTracing(on || this.shared);
    this.frames = 0;
  }

  /** The AI model needs the same graphics card. While it thinks, the game leaves out what costs the most. */
  makeRoom(on) {
    if (on === this.shared) return;
    this.shared = on;
    restTracing(on || this.high);
    this.frames = 0;
  }

  /** Takes a round photo in every room, so metal and glass show the room they are in. */
  photograph(groups) {
    for (const group of Object.values(groups)) group.visible = true;
    const photos = Object.entries(EYES).map(([room, eye]) => [room, this.maker.fromScene(this.scene, 0, 0.05, 1600, { size: 256, position: new Vector3(...eye) }).texture]);
    for (const [room, photo] of photos) {
      groups[room]?.traverse(({ material }) => {
        if (material?.isMeshStandardMaterial) material.envMap = photo;
      });
    }
    this.photos = Object.fromEntries(photos);
    this.maker.dispose();
  }

  /** Prepares all materials, so nothing stutters later. */
  async warmUp() {
    setTracing(this.tracing);
    this.renderer.setRenderTarget(this.composer.renderTarget1);
    await this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
  }

  trace(on) {
    this.choice = on ? "on" : "off";
    this.tracing = on;
    setTracing(on);
    this.frames = 0;
  }

  /** Hides rooms that no line of sight can reach. */
  hideRooms(groups, always = null) {
    const { position, rotation, fov, aspect } = this.camera;
    const half = Math.atan(Math.tan((fov * Math.PI) / 360) * aspect) + 0.06, seen = new Set(["hall"]);
    if (always) seen.add(always);
    // Looking steeply up or down shows more to the sides
    const wide = Math.abs(rotation.x) > 0.7 ? Math.PI : half;
    for (let i = 0; i <= 110; i++) {
      const angle = rotation.y - wide + (i / 110) * wide * 2, dx = -Math.sin(angle) * 0.2, dz = -Math.cos(angle) * 0.2;
      let x = position.x, z = position.z;
      for (let step = 0; step < 220; step++) {
        const room = floorAt(Math.floor(x), Math.floor(z));
        if (!room) break;
        if (room !== "door") seen.add(room);
        x += dx;
        z += dz;
      }
    }
    for (const [room, group] of Object.entries(groups)) group.visible = seen.has(room);
  }

  draw(time, seconds) {
    this.air.resting = Boolean(this.high);
    this.air.still = Boolean(this.shared);
    this.air.time(time, seconds);
    this.composer.render();
  }

  /** Makes the picture simpler on slow computers: first no ray tracing, then no sunbeams, then fewer dots, then no glow. Returns what changed. */
  watchSpeed(seconds) {
    this.frames += 1;
    if (this.frames < 60) {
      this.slow = 1 / 45;
      return "";
    }
    this.slow = this.slow * 0.96 + seconds * 0.04;
    if (this.frames % 90) return "";
    const { slow } = this;
    if (slow > 1 / 34) {
      if (this.tracing && this.choice === "auto") {
        this.tracing = false;
        setTracing(false);
        this.frames = 0;
        return "tracing";
      }
      if (this.air.beams) {
        this.air.beams = false;
        this.frames = 0;
        return "beams";
      }
      if (this.quality > 0.5) this.quality = Math.max(0.5, this.quality - 0.15);
      else if (this.glow) this.glow = this.bloom.enabled = false;
      else return "";
      return "size";
    }
    if (slow < 1 / 55 && this.quality < 1) {
      this.quality = Math.min(1, this.quality + 0.1);
      return "size";
    }
    return "";
  }
}
