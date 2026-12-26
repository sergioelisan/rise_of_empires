import { readFile } from "node:fs/promises";
import { defineConfig } from "vite";
import { phone } from "./phone.js";
import { RULE_SOURCES, buildRules } from "./rules.js";

/** Serve `sim.wasm` e, ao salvar Rust ou RON, recompila e troca as regras sem perder a partida. */
function rules() {
  return {
    name: "roe-rules",
    configureServer(server) {
      let wasm = "";
      let building = null;
      let dirty = false;

      const build = async (reload) => {
        const started = performance.now();
        try {
          wasm = await buildRules();
          const ms = Math.round(performance.now() - started);
          server.config.logger.info(`regras compiladas em ${ms} ms`, { timestamp: true });
          if (reload) server.ws.send({ type: "custom", event: "roe:rules" });
        } catch (error) {
          server.config.logger.error(error.message, { timestamp: true });
          server.ws.send({ type: "error", err: { message: error.message, stack: "", plugin: "roe-rules" } });
        }
      };
      const schedule = async () => {
        dirty = true;
        if (building) return;
        while (dirty) {
          dirty = false;
          building = build(true);
          await building;
        }
        building = null;
      };

      building = build(false).then(() => {
        building = null;
        if (dirty) void schedule();
      });
      server.watcher.add(RULE_SOURCES);
      server.watcher.on("all", (event, path) => {
        if (event !== "addDir" && RULE_SOURCES.some((source) => path.startsWith(`${source}/`))) void schedule();
      });
      server.middlewares.use("/sim.wasm", async (_request, response) => {
        await building;
        if (!wasm) {
          response.statusCode = 503;
          return response.end();
        }
        response.setHeader("Content-Type", "application/wasm");
        response.end(await readFile(wasm));
      });
    },
    async generateBundle() {
      const source = await readFile(await buildRules("release"));
      this.emitFile({ type: "asset", fileName: "sim.wasm", source });
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [rules(), mode === "phone" && phone()],
  build: { target: "esnext", chunkSizeWarningLimit: 1000 },
}));
