import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const { module } = await runnerImport(fileURLToPath(new URL("../src/mood.ts", import.meta.url)), { configFile: false });
const { createMood } = module;

/** Campo com `mine` e `theirs` soldados frente a frente; `run` avança segundos e devolve os climas por onde passou. */
function field(mine, theirs) {
  const mood = createMood();
  const state = { mine, theirs, fighting: false, hidden: false, winner: null, buildings: [], tick: 0 };
  const soldier = (owner, i) => ({
    id: owner * 1000 + i, owner, class: "Infantry", x: 20 + owner, y: 20 + i / 10, hp: 95, maxHp: 95, attack: 12,
  });
  state.run = (seconds) => {
    const seen = [];
    for (let i = 0; i < seconds * 20; i++) {
      state.tick++;
      const hit = state.fighting && state.tick % 20 === 0;
      const now = mood.update({
        me: 0,
        visible: (x) => !(state.hidden && x >= 21),
        buildingAttack: () => 0,
        snap: {
          tick: state.tick, winner: state.winner, cities: [],
          players: [{ id: 0, defeatedBy: state.defeatedBy ?? null }, { id: 1, defeatedBy: null }, { id: 2, defeatedBy: null }],
          buildings: state.buildings,
          units: [
            ...Array.from({ length: state.mine }, (_, n) => soldier(0, n)),
            ...Array.from({ length: state.theirs }, (_, n) => soldier(1, n)),
            ...Array.from({ length: state.others ?? 0 }, (_, n) => soldier(2, n)),
          ],
          combat: hit ? [{ tick: state.tick, owner: 1, victim: state.victim ?? 0, from: [21, 20], to: [20, 20], ranged: false, siege: false }] : [],
        },
      });
      if (seen.at(-1) !== now) seen.push(now);
    }
    return seen;
  };
  return state;
}

test("sem golpes há paz, mesmo com exércitos frente a frente", () => {
  assert.deepEqual(field(3, 30).run(60), ["peace"]);
});

test("a proporção das forças decide a música da batalha", () => {
  for (const [mine, theirs, mood] of [[10, 9, "battle"], [20, 8, "winning"], [6, 15, "losing"]]) {
    const f = field(mine, theirs);
    f.fighting = true;
    assert.deepEqual(f.run(30), ["peace", mood]);
  }
});

test("escaramuça de duas tropas ou golpe isolado não muda a música", () => {
  const duel = field(1, 1);
  duel.fighting = true;
  assert.deepEqual(duel.run(30), ["peace"]);
  const single = field(10, 10);
  single.fighting = true;
  single.run(1);
  single.fighting = false;
  assert.deepEqual(single.run(30), ["peace"]);
});

test("inimigos na névoa não entram na conta", () => {
  const f = field(10, 40);
  f.hidden = true;
  f.fighting = true; // o golpe acerta uma tropa minha, à vista
  assert.deepEqual(f.run(30), ["peace", "battle"]);
});

test("perder tropas vira a música, e a tristeza dura depois da derrota", () => {
  const f = field(12, 11);
  f.fighting = true;
  assert.deepEqual(f.run(20), ["peace", "battle"]);
  f.mine = 3;
  assert.deepEqual(f.run(15), ["battle", "losing"]);
  f.mine = 0;
  f.fighting = false;
  assert.deepEqual(f.run(20), ["losing"]);
  assert.deepEqual(f.run(15), ["losing", "peace"]);
});

test("vantagem que oscila perto do limite não faz a música alternar", () => {
  const f = field(14, 10);
  f.fighting = true;
  const seen = [];
  for (let i = 0; i < 60; i++) {
    f.mine = i % 2 ? 14 : 15;
    f.theirs = i % 2 ? 11 : 10;
    seen.push(...f.run(2));
  }
  const changes = seen.filter((m, i) => m !== seen[i - 1]).length - 1;
  assert.ok(changes <= 3, `${changes} trocas em 2 minutos`);
});

test("o fim da partida escolhe entre vitória e derrota", () => {
  for (const [winner, mood] of [[0, "winning"], [1, "losing"]]) {
    const f = field(5, 5);
    f.winner = winner;
    assert.deepEqual(f.run(5), [mood]);
  }
});

test("uma luta entre dois rivais, mesmo à vista, não é batalha do jogador", () => {
  const f = field(5, 20);
  f.others = 20;
  f.victim = 2;
  f.fighting = true;
  assert.deepEqual(f.run(30), ["peace"]);
});

test("numa batalha, só pesa o rival que troca golpes com o jogador", () => {
  const f = field(10, 9);
  f.others = 40;
  f.fighting = true;
  assert.deepEqual(f.run(30), ["peace", "battle"]);
});

test("quem perde a última cidade ouve a derrota, mesmo com a guerra dos outros em curso", () => {
  const f = field(0, 5);
  f.defeatedBy = 1;
  assert.deepEqual(f.run(5), ["losing"]);
});
