import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const { module } = await runnerImport(fileURLToPath(new URL("../src/playlist.ts", import.meta.url)), { configFile: false });
const { shuffle } = module;
const TRACKS = ["a", "b", "c", "d", "e"];

test("a ordem sorteada tem todas as faixas uma vez e não repete a última", () => {
  for (let i = 0; i < 500; i++) {
    const order = shuffle(TRACKS, "c");
    assert.deepEqual([...order].sort(), TRACKS);
    assert.notEqual(order[0], "c");
  }
});

test("qualquer faixa pode abrir, com chances parecidas", () => {
  const opened = Object.fromEntries(TRACKS.map((t) => [t, 0]));
  for (let i = 0; i < 5000; i++) opened[shuffle(TRACKS, null)[0]]++;
  for (const n of Object.values(opened)) assert.ok(n > 800 && n < 1200, JSON.stringify(opened));
});

test("uma lista de uma faixa só a repete", () => {
  assert.deepEqual(shuffle(["a"], "a"), ["a"]);
});
