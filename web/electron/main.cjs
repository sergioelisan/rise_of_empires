// Aplicativo desktop: janela, saves em disco e a conexão TCP do multiplayer.

const { app, BrowserWindow, ipcMain, net: http, protocol } = require("electron");
const fs = require("node:fs/promises");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const DIST = path.join(__dirname, "../dist");
const SCREENSHOT = process.env.ROE_SCREENSHOT;
const saveDir = process.platform === "linux"
  ? path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local/share"), "rise-of-empires/saves")
  : path.join(app.getPath("userData"), "saves");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// --- Saves ---

function savePath(name) {
  if (name !== "quicksave" && name !== "campaign") throw new Error("save desconhecido");
  return path.join(saveDir, `${name}.ron`);
}
ipcMain.handle("save:read", async (_event, name) => {
  try {
    return await fs.readFile(savePath(name), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
});
ipcMain.handle("save:write", async (_event, name, text) => {
  const target = savePath(name);
  await fs.mkdir(saveDir, { recursive: true });
  // Grava ao lado e renomeia, para uma queda no meio não estragar o save anterior.
  await fs.writeFile(`${target}.tmp`, text);
  await fs.rename(`${target}.tmp`, target);
});

// --- Multiplayer: uma mensagem por linha ---

let server = null;
let socket = null;

function closeNet() {
  server?.close();
  socket?.destroy();
  server = socket = null;
}

function parseAddress(address) {
  const at = address.lastIndexOf(":");
  const port = Number(address.slice(at + 1));
  if (at < 1 || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("endereço inválido; use IP:porta");
  }
  return { host: address.slice(0, at), port };
}

function attach(peer, sender) {
  socket = peer;
  const emit = (event) => {
    if (socket === peer && !sender.isDestroyed()) sender.send("net:event", event);
  };
  let pending = "";
  peer.setNoDelay(true);
  peer.setEncoding("utf8");
  peer.on("data", (chunk) => {
    const lines = (pending + chunk).split("\n");
    pending = lines.pop();
    for (const line of lines) if (line.trim()) emit({ type: "line", line });
  });
  const end = (reason) => {
    emit({ type: "closed", reason });
    if (socket === peer) closeNet();
  };
  peer.on("error", (error) => end(error.message));
  peer.on("close", () => end("o oponente saiu"));
  emit({ type: "connected" });
}

ipcMain.handle("net:host", async (event, address) => {
  closeNet();
  const target = parseAddress(address);
  const listener = (server = net.createServer((peer) => {
    if (socket) return peer.destroy();
    listener.close();
    attach(peer, event.sender);
  }));
  await new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(target, resolve);
  });
  event.sender.send("net:event", { type: "listening", address });
});
ipcMain.handle("net:connect", async (event, address) => {
  closeNet();
  const peer = (socket = net.connect({ ...parseAddress(address), timeout: 8000 }));
  await new Promise((resolve, reject) => {
    peer.once("connect", resolve);
    peer.once("error", reject);
    peer.once("timeout", () => peer.destroy(new Error("tempo esgotado")));
  });
  peer.setTimeout(0);
  if (socket === peer) attach(peer, event.sender);
});
ipcMain.on("net:send", (_event, lines) => {
  if (lines.length) socket?.write(lines.map((line) => `${line}\n`).join(""));
});
ipcMain.on("net:close", closeNet);
ipcMain.on("quit", () => app.quit());

// --- Janela ---

async function capture(window) {
  // Tempo para os primeiros ticks e quadros.
  await new Promise((resolve) => setTimeout(resolve, 3000));
  await fs.writeFile(SCREENSHOT, (await window.webContents.capturePage()).toPNG());
  app.quit();
}

app.whenReady().then(async () => {
  protocol.handle("app", (request) => {
    const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(request.url).pathname)));
    if (!file.startsWith(DIST + path.sep)) return new Response(null, { status: 403 });
    return http.fetch(pathToFileURL(file).href);
  });
  const window = new BrowserWindow({
    width: 1280,
    height: 720,
    title: "Rise of Empires",
    icon: path.join(__dirname, "icon.png"),
    useContentSize: true,
    autoHideMenuBar: true,
    // Branca como a abertura do jogo, para não piscar outra cor antes dela.
    backgroundColor: "#ffffff",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      // Minimizar não pode parar a partida do oponente.
      backgroundThrottling: false,
      autoplayPolicy: "no-user-gesture-required",
    },
  });
  if (app.isPackaged) window.removeMenu();
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.on("closed", closeNet);
  await window.loadURL(process.env.ROE_DEV_URL ?? "app://game/index.html");
  if (SCREENSHOT) await capture(window);
});
app.on("window-all-closed", () => app.quit());
