import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";
import { buildRules } from "../rules.js";
import { loadWasm } from "../src/wasm.js";

const { module } = await runnerImport(fileURLToPath(new URL("../src/lessons.ts", import.meta.url)), { configFile: false });
const { LESSONS, advance, isNote } = module;
const rules = readFileSync(await buildRules());
const fixed = (v) => Math.trunc((Math.round(v * 100) * 2 ** 32) / 100);

/** Uma lição jogada sem tela: guarda a seleção e a câmera, como o cliente, e manda as ordens de um jogador. */
async function play(id) {
  const sim = await loadWasm(rules);
  const { spots, squads } = sim.call("tutorial", { lesson: id });
  const queue = [];
  const game = {
    data: sim.call("data"), localPlayer: 0, camera: { x: 32, z: 95, viewHeight: 24 }, selectedUnits: [], selectedBuilding: null,
    groups: [], formation: "Box", selectedSite: null,
    get site() { return game.snap.sites.find((s) => s.id === game.selectedSite); },
    get me() { return game.snap.players[0]; },
    unit: (unit) => game.snap.units.find((u) => u.id === unit),
    building: (building) => game.snap.buildings.find((b) => b.id === building),
    isGeneral: (unit) => game.data.units.some((d) => d.id === unit.kind && d.command),
    issue: (command) => queue.push(command),
  };
  const run = (ticks) => {
    sim.call("step", { commands: queue.splice(0), ticks });
    game.snap = sim.call("snapshot");
  };
  game.snap = sim.call("snapshot");
  const owner = 0;
  const units = (accept) => game.snap.units.filter((u) => u.owner === 0 && accept(u)).map((u) => u.id);
  const own = (kind) => game.snap.buildings.filter((b) => b.owner === 0 && b.kind === kind);
  const me = {
    game, spots, squads, run, own, units,
    army: () => units((u) => !["Citizen", "Trade", "Merchant"].includes(u.class)),
    idle: () => units((u) => u.class === "Citizen" && u.idle),
    citizens: () => units((u) => u.class === "Citizen"),
    train(building, unitKind, count = 1) {
      for (let i = 0; i < count; i++) game.issue({ TrainUnit: { owner, building: own(building)[0].id, unitKind } });
    },
    /** Ergue no lugar marcado ou no primeiro em que cabe, perto da capital. */
    construct(kind, spot = null, builders = me.idle().length ? me.idle().slice(0, 3) : me.citizens().slice(-1), wonderId = null) {
      const half = Math.floor(game.data.buildings.find((d) => d.id === kind).footprint / 2);
      const fits = (tile) => sim.call("canPlace", { player: 0, kind, tile, wonder: wonderId });
      let tile = spot && [spot[0] - half, spot[1] - half];
      if (tile) assert.ok(fits(tile), `${id}: ${kind} não cabe no lugar marcado`);
      const [cx, cy] = game.snap.cities.find((c) => c.owner === 0).tile;
      for (let r = 4; !tile && r < 16; r++) {
        for (let i = 0; !tile && i < 8 * r; i++) {
          const at = [cx + Math.round(r * Math.cos(i)), cy + Math.round(r * Math.sin(i))];
          if (fits(at)) tile = at;
        }
      }
      assert.ok(tile, `${id}: sem lugar para ${kind}`);
      game.issue({ ConstructBuilding: { owner, builders, kind, tile, wonderId } });
    },
    gather: (who, building) => game.issue({ GatherAt: { owner, units: who, tile: building.tile } }),
    march: (who, [x, y]) => game.issue({ MoveUnits: { owner, units: who, target: [fixed(x + 0.5), fixed(y + 0.5)], formation: game.formation } }),
    settle: (who, kind) => game.issue({ Settle: { owner, units: who, site: game.snap.sites.find((s) => s.kind === kind).id } }),
    hunt(squad) {
      const target = squads[squad].find((enemy) => game.unit(enemy));
      if (target !== undefined) game.issue({ AttackUnit: { owner, units: me.army(), target } });
    },
    besiege(city) {
      const b = game.building(city.building);
      if (b.hp > 0) game.issue({ AttackBuilding: { owner, units: me.army(), target: b.id } });
      else me.march(units((u) => ["Infantry", "Archer", "Cavalry"].includes(u.class)), city.tile);
    },
    research: (building, techId) => game.issue({ ResearchTech: { owner, building: own(building)[0].id, techId } }),
  };
  return me;
}

const select = (kind) => (p) => (p.game.selectedBuilding = p.own(kind)[0].id);
const wait = () => {};
/** A cada segundo, enquanto o passo não acaba. */
const often = (action) => Object.assign(action, { often: true });

/** O que um jogador faz em cada passo que não é só explicação, na ordem. */
const PLAYS = {
  controls: [
    (p) => (p.game.camera.x += 10),
    (p) => (p.game.camera.viewHeight = 15),
    (p) => (p.game.camera.x -= 10),
    (p) => (p.game.selectedUnits = p.army().slice(0, 1)),
    (p) => (p.game.selectedUnits = p.army()),
    (p) => p.march(p.army(), p.spots.flag),
    (p) => (p.game.groups[1] = p.army()),
    (p) => p.game.issue({ Explore: { owner: 0, units: p.army().slice(0, 1), start: true } }),
  ],
  work: [
    select("city_center"),
    (p) => p.train("city_center", "citizen", 2),
    (p) => (p.game.selectedUnits = p.idle().slice(0, 1)),
    (p) => p.construct("lumber_camp", p.spots.forest, p.idle().slice(0, 1)),
    (p) => p.gather(p.idle().slice(0, 1), p.own("lumber_camp")[0]),
    (p) => p.construct("mine", p.spots.mountain, p.idle().slice(0, 1)),
    (p) => p.game.issue({ SetAutoRally: { owner: 0, building: p.own("city_center")[0].id, kind: "mine" } }),
    (p) => p.train("city_center", "citizen"),
    (p) => p.construct("farm", p.spots.field),
  ],
  city: [
    select("city_center"),
    (p) => p.construct("mill", p.spots.mill),
    (p) => p.construct("farm"),
    (p) => p.construct("temple"),
    (p) => p.construct("city_center", p.spots.town),
  ],
  research: [
    select("archive"),
    (p) => (p.research("archive", "mil_1"), p.research("archive", "com_1")),
    wait,
    (p) => p.game.issue({ AdvanceAge: { owner: 0, building: p.own("archive")[0].id } }),
    wait,
    (p) => p.construct("library", null, p.idle().slice(0, 1)),
    (p) => p.gather(p.idle().slice(0, 2), p.own("library")[0]),
  ],
  trade: [
    (p) => p.gather(p.idle().slice(0, 2), p.own("market")[0]),
    (p) => p.construct("market", p.spots.market),
    (p) => p.train("market", "trade_wagon"),
    wait,
    (p) => p.construct("market", p.spots.far),
    wait,
  ],
  principals: [
    (p) => (p.game.selectedUnits = p.citizens()),
    (p) => p.construct("palace", p.spots.palace, p.citizens()),
    wait,
    (p) => p.construct("forum", null, p.citizens()),
    (p) => p.construct("wonder", null, p.citizens(), "pyramids"),
  ],
  combat: [
    select("barracks"),
    (p) => p.game.issue({ SetRallyPoint: { owner: 0, building: p.own("barracks")[0].id, target: p.spots.flag.map(fixed) } }),
    (p) => p.train("barracks", "infantry", 5),
    often((p) => p.hunt("riders")),
    (p) => p.train("stable", "cavalry", 4),
    often((p) => p.hunt("slingers")),
    (p) => p.research("barracks", "inf_1"),
  ],
  defense: [
    (p) => p.game.issue({ RepairBuilding: { owner: 0, builders: p.idle(), target: p.own("barracks")[0].id } }),
    (p) => p.construct("tower", p.spots.tower),
    (p) => p.train("barracks", "archer", 3),
    (p) => {
      p.march(p.army(), p.spots.tower);
      p.game.issue({ SetStance: { owner: 0, units: p.army(), stance: "Defend" } });
    },
    // Quem só espera, ao lado da Torre, também resiste.
    (p) => p.march(p.army(), p.spots.tower),
  ],
  general: [
    (p) => p.train("castle", "general"),
    (p) => {
      p.game.selectedUnits = p.army();
      p.game.issue({ AssignCommand: { owner: 0, units: p.army() } });
    },
    (p) => (p.game.formation = "Line"),
    (p) => p.march(p.army(), p.spots.flag),
    often((p) => p.hunt("warband")),
  ],
  merchant: [
    (p) => (p.game.selectedSite = p.game.snap.sites.find((s) => s.kind === "Resource").id),
    (p) => p.train("market", "merchant"),
    (p) => p.settle(p.units((u) => u.class === "Merchant"), "Resource"),
    (p) => p.train("market", "merchant"),
    (p) => p.settle([...p.army(), ...p.units((u) => u.class === "Merchant")], "City"),
    wait,
  ],
  siege: [
    (p) => p.train("siege_workshop", "supply_wagon"),
    (p) => p.train("siege_workshop", "siege"),
    (p) => p.march(p.army(), p.spots.flag),
    often((p) => p.besiege(p.game.snap.cities.find((c) => c.tile.join() === p.spots.town.join()))),
    often((p) => p.besiege(p.game.snap.cities.find((c) => c.tile.join() === p.spots.town.join()))),
  ],
  fleet: [
    (p) => p.construct("dock", p.spots.shore),
    (p) => p.train("dock", "galley", 3),
    (p) => p.march(p.units((u) => u.class === "Naval"), p.spots.sea),
    often((p) => {
      const target = p.squads.pirates.find((id) => p.game.unit(id));
      if (target !== undefined) p.game.issue({ AttackUnit: { owner: 0, units: p.units((u) => u.class === "Naval"), target } });
    }),
    (p) => p.construct("airfield", p.spots.field),
    (p) => p.train("airfield", "airship"),
    (p) => p.game.issue({ Explore: { owner: 0, units: p.units((u) => u.class === "Air"), start: true } }),
  ],
};

/** Conduz a lição até o fim ou até `limit` ticks num passo só. */
function drive(lesson, player, plays, limit) {
  const { game, spots, squads } = player;
  let [step, next] = [0, 0];
  while (step < lesson.steps.length) {
    const current = lesson.steps[step];
    const before = { camera: { ...game.camera }, units: game.snap.units.filter((u) => u.owner === 0).map((u) => u.id) };
    const scene = { game, before, spots, squads };
    const where = `${lesson.id}, "${current.title}"`;
    current.enter?.(scene);
    const mark = current.spot?.(scene);
    if (mark) assert.ok(mark.every((v) => v >= 0 && v < game.snap.width), `${where}: marca fora do mapa`);
    if (isNote(current)) {
      step++;
      continue;
    }
    assert.equal(advance(lesson, step, scene), step, `${where}: já começa cumprido`);
    const action = plays[next++];
    assert.ok(action, `${where}: sem jogada`);
    const start = game.snap.tick;
    action(player);
    while (advance(lesson, step, scene) === step) {
      assert.ok(game.snap.tick - start < limit, `${where}: não terminou em ${limit} ticks`);
      player.run(20);
      assert.notEqual(game.snap.winner, 1, `${where}: derrota`);
      if (action.often) action(player);
    }
    step = advance(lesson, step, scene);
  }
}

test("as lições do menu são as que a simulação sabe montar", async () => {
  const source = readFileSync(new URL("../../crates/sim/src/tutorial.rs", import.meta.url), "utf8");
  const known = [...source.match(/LESSONS: [^=]+= \[([^\]]+)\]/)[1].matchAll(/"(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(LESSONS.map((l) => l.id), known);
});

for (const lesson of LESSONS.filter((l) => !l.free)) {
  test(`a lição "${lesson.name}" pode ser concluída`, async () => drive(lesson, await play(lesson.id), PLAYS[lesson.id], 2400));
}

test("os botões que as lições destacam existem", async () => {
  const icons = readFileSync(new URL("../src/icons.ts", import.meta.url), "utf8");
  const { data } = (await play("controls")).game;
  const known = new Set([...data.units, ...data.buildings, ...data.techs, ...data.ages].map((d) => d.id));
  for (const id of LESSONS.flatMap((l) => l.steps).flatMap((s) => s.point ?? []).filter((p) => !p.startsWith("."))) {
    assert.ok(known.has(id) || new RegExp(`^  ${id}:`, "m").test(icons), `ícone desconhecido: ${id}`);
  }
});

test("na batalha final, quem se prepara e contra-ataca vence", async () => {
  const lesson = LESSONS.at(-1);
  const p = await play(lesson.id);
  const { game, spots, squads } = p;
  assert.ok(lesson.free);
  p.train("siege_workshop", "siege", 2);
  p.train("siege_workshop", "supply_wagon");
  let [step, attacking] = [0, false];
  const start = game.snap.tick;
  for (let second = 0; game.snap.winner === null; second++) {
    assert.ok(second < 900, "quinze minutos sem vencer");
    if (second % 15 === 0) p.train("barracks", second % 30 ? "archer" : "infantry");
    // Repelido o primeiro ataque, parte para a cidade mais próxima.
    attacking = attacking || (second >= 240 && p.army().length >= 20);
    if (attacking && second % 5 === 0) {
      const general = p.units((u) => u.kind === "general").map((id) => game.unit(id))[0] ?? { x: 32, y: 95 };
      const far = (c) => Math.hypot(c.tile[0] - general.x, c.tile[1] - general.y);
      const [city] = game.snap.cities.filter((c) => c.owner === 1).sort((a, b) => far(a) - far(b));
      p.game.issue({ AssignCommand: { owner: 0, units: p.army() } });
      p.besiege(city);
    }
    p.run(20);
    step = advance(lesson, step, { game, before: { camera: { ...game.camera }, units: [] }, spots, squads });
  }
  assert.equal(game.snap.winner, 0);
  assert.equal(step, lesson.steps.length);
  assert.ok(game.snap.tick - start > 2 * 1200, "vitória fácil demais");
});
