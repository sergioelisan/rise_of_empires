// Vite com hot reload dentro da janela do Electron.

import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import electron from "electron";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const server = await createServer({ root });
await server.listen();
server.printUrls();

// `--no-sandbox`: o Electron do npm não traz o chrome-sandbox instalado como root. Só abre código local.
const window = spawn(electron, [root, "--no-sandbox", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, ROE_DEV_URL: server.resolvedUrls.local[0] },
});
window.on("close", async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => window.kill());
