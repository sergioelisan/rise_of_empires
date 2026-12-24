const { contextBridge, ipcRenderer } = require("electron");

let listener = null;
ipcRenderer.on("net:event", (_event, message) => listener?.(message));

contextBridge.exposeInMainWorld("roeDesktop", {
  env: Object.fromEntries(Object.entries(process.env).filter(([key]) => key.startsWith("ROE_"))),
  readSave: (name) => ipcRenderer.invoke("save:read", name),
  writeSave: (name, text) => ipcRenderer.invoke("save:write", name, text),
  netHost: (address) => ipcRenderer.invoke("net:host", address),
  netConnect: (address) => ipcRenderer.invoke("net:connect", address),
  netSend: (lines) => ipcRenderer.send("net:send", lines),
  netClose: () => ipcRenderer.send("net:close"),
  onNet: (callback) => (listener = callback),
  quit: () => ipcRenderer.send("quit"),
});
