// The start screen may hear how it goes, and ask to try again. The game itself gets nothing from here.
const { contextBridge, ipcRenderer } = require("electron");

if (location.protocol === "file:") {
  contextBridge.exposeInMainWorld("office", {
    onStatus: (listener) => ipcRenderer.on("status", (event, status) => listener(status)),
    again: () => ipcRenderer.send("again"),
    download: (name) => ipcRenderer.send("download", name),
  });
}
