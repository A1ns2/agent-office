// The desktop app. It starts the agents in Docker, waits until they are ready, and shows the game.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BrowserWindow, Menu, app, ipcMain, screen, session, shell } from "electron";

const HERE = dirname(fileURLToPath(import.meta.url));
const OFFICE = app.isPackaged ? join(process.resourcesPath, "office") : join(HERE, "..");
const GAME = "http://localhost:8200";
const DOWNLOADS = { docker: "https://www.docker.com/products/docker-desktop/", ollama: "https://ollama.com/download" };

// The fast graphics card, always
for (const name of ["force_high_performance_gpu", "ignore-gpu-blocklist", "enable-gpu-rasterization", "disable-renderer-backgrounding"]) app.commandLine.appendSwitch(name);

let window = null;
let startedByUs = false;
let starting = false;

const tell = (text, { problem = false, link = "" } = {}) => window?.webContents.send("status", { text, problem, link });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs a program without a black window. Gives back its exit code and what it said. */
function run(program, options, heard = () => {}) {
  return new Promise((resolve) => {
    let said = "";
    const listen = (data) => {
      said = (said + data).slice(-6000);
      heard(String(data));
    };
    const child = spawn(program, options, { cwd: OFFICE, windowsHide: true });
    child.stdout.on("data", listen);
    child.stderr.on("data", listen);
    child.on("error", (error) => resolve({ code: error.code, said }));
    child.on("close", (code) => resolve({ code, said }));
  });
}

async function isOpen() {
  try {
    return (await fetch(`${GAME}/health`, { signal: AbortSignal.timeout(1500) })).ok;
  } catch {
    return false;
  }
}

async function startDocker() {
  const { code } = await run("docker", ["info"]);
  if (code === 0) return true;
  if (code === "ENOENT") {
    tell("The agents live in Docker, and Docker is not installed. Install Docker Desktop, start it once, and try again.", { problem: true, link: "docker" });
    return false;
  }
  tell("Starting Docker");
  const { code: started } = await run("docker", ["desktop", "start"]);
  const program = join(process.env.ProgramFiles || "", "Docker", "Docker", "Docker Desktop.exe");
  if (started !== 0 && existsSync(program)) await shell.openPath(program);
  for (let i = 0; i < 60; i++) {
    if ((await run("docker", ["info"])).code === 0) return true;
    await pause(2000);
  }
  tell("Docker does not start. Open Docker Desktop, wait until it says that it is running, and try again.", { problem: true });
  return false;
}

async function open() {
  if (starting) return;
  starting = true;
  try {
    tell("Calling the agents");
    const wasOpen = await isOpen();
    if (!(await startDocker())) return;
    tell("Getting the office ready. The first time takes a few minutes");
    let { code, said } = await run("docker", ["compose", "up", "--build", "--detach"]);
    if (code !== 0) {
      // Without internet, the office of last time still works
      const old = await run("docker", ["compose", "up", "--no-build", "--detach"]);
      if (old.code === 0) code = 0;
    }
    if (code !== 0) {
      const reason = /port is already allocated|address already in use/i.test(said) ? "Another program uses port 8200. Close it and try again." : said.trim().split("\n").slice(-3).join("\n");
      tell(`The agents could not start.\n${reason}`, { problem: true });
      return;
    }
    startedByUs = !wasOpen;
    tell("Opening the doors");
    for (let i = 0; i < 60; i++) {
      if (await isOpen()) {
        await window?.loadURL(GAME);
        return;
      }
      await pause(500);
    }
    tell("The office does not answer. Try again, or look in Docker Desktop at the container agent-office.", { problem: true });
  } finally {
    starting = false;
  }
}

function createWindow() {
  window = new BrowserWindow({
    width: 1440, height: 900, minWidth: 800, minHeight: 560, backgroundColor: "#1c2238", title: "Agent Office", icon: join(HERE, "icon.png"), show: false,
    webPreferences: { preload: join(HERE, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  window.maximize();
  // The taskbar can come back after the window was made. Then the game has to fit above it again
  const fit = () => {
    if (!window || window.isDestroyed() || !window.isMaximized() || window.isFullScreen()) return;
    const { workArea } = screen.getDisplayMatching(window.getBounds()), inside = window.getContentBounds();
    if (inside.y + inside.height <= workArea.y + workArea.height + 2) return;
    window.unmaximize();
    window.maximize();
  };
  window.on("focus", fit);
  screen.on("display-metrics-changed", fit);
  window.webContents.setWindowOpenHandler(({ url }) => {
    // Links in a report, such as the sources of Tariq, open in the normal browser
    if (url.startsWith("https://")) shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin === GAME) return;
    event.preventDefault();
    if (url.startsWith("https://")) shell.openExternal(url);
  });
  window.webContents.on("before-input-event", (event, { type, key, control, shift }) => {
    if (type !== "keyDown") return;
    if (key === "F11") window.setFullScreen(!window.isFullScreen());
    else if (key === "F12" || (control && shift && key.toLowerCase() === "i")) window.webContents.toggleDevTools();
    else return;
    event.preventDefault();
  });
  window.on("closed", () => { window = null; });
  window.loadFile(join(HERE, "starting.html"));
  window.webContents.once("did-finish-load", () => {
    window.show();
    open();
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    // The game may hold the mouse and fill the screen, and nothing else
    session.defaultSession.setPermissionRequestHandler((contents, permission, answer) => answer(["pointerLock", "fullscreen"].includes(permission)));
    ipcMain.on("again", (event) => event.senderFrame?.url.startsWith("file:") && open());
    ipcMain.on("download", (event, name) => event.senderFrame?.url.startsWith("file:") && DOWNLOADS[name] && shell.openExternal(DOWNLOADS[name]));
    if (process.platform === "win32" && app.isPackaged && process.argv.includes("--shortcut")) {
      shell.writeShortcutLink(join(app.getPath("desktop"), "Agent Office.lnk"), { target: process.execPath, description: "Walk to an AI agent and give it a task" });
    }
    createWindow();
  });
  app.on("window-all-closed", () => {
    // Leave the computer as it was: agents that we started go home too
    if (startedByUs) spawn("docker", ["compose", "stop"], { cwd: OFFICE, detached: true, windowsHide: true, stdio: "ignore" }).on("error", () => {}).unref();
    app.quit();
  });
}
