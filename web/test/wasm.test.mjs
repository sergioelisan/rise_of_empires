import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildRules } from "../rules.js";
import { loadWasm } from "../src/wasm.js";

const path = await buildRules();
const start = async () => {
  const sim = await loadWasm(readFileSync(path));
  sim.call("newMatch", { seed: 42, nations: ["roma", "grecia"], ai: "Hard" });
  return sim;
};

test("WebAssembly e nativo geram os mesmos checksums", async () => {
  const sim = await start();
  const native = JSON.parse(readFileSync(new URL("checksums.json", import.meta.url), "utf8"));
  const sums = native.map(() => {
    sim.call("step", { ticks: 250, commands: [] });
    return sim.call("checksum");
  });
  assert.deepEqual(sums, native);
});

test("trocar o WebAssembly no meio da partida preserva o estado", async () => {
  const before = await start();
  before.call("step", { ticks: 400, commands: [] });
  const after = await loadWasm(readFileSync(path));
  after.call("load", { ron: before.call("save") });
  for (const sim of [before, after]) sim.call("step", { ticks: 400, commands: [] });
  assert.equal(after.call("checksum"), before.call("checksum"));
});

test("erros da simulação viram exceções", async () => {
  const sim = await loadWasm(readFileSync(path));
  assert.throws(() => sim.call("snapshot"), /nenhuma partida/);
});
