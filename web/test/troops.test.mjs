import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { runnerImport } from "vite";

const { module } = await runnerImport(fileURLToPath(new URL("../src/troops.ts", import.meta.url)), { configFile: false });
const { attacker, spokesman, voicesOf } = module;
const unit = (kind, unitClass, x = 0, y = 0) => ({ kind, class: unitClass, x, y });

test("unidades especiais têm som próprio e recorrem ao da classe", () => {
  assert.deepEqual(voicesOf(unit("legionary", "Infantry")), ["infantry"]);
  assert.deepEqual(voicesOf(unit("war_elephant", "Cavalry")), ["elephant-cavalry", "elephant", "cavalry"]);
  assert.deepEqual(voicesOf(unit("ballista_elephant", "Siege")), ["elephant-siege", "elephant", "siege"]);
  assert.deepEqual(voicesOf(unit("emperor", "Cavalry")), ["leader", "cavalry"]);
});

test("pela seleção fala o General, ou o tipo mais numeroso", () => {
  const army = [unit("archer", "Archer"), unit("infantry", "Infantry"), unit("legionary", "Infantry")];
  assert.equal(spokesman(army).class, "Infantry");
  assert.equal(spokesman([...army, unit("general", "Cavalry")]).kind, "general");
  assert.equal(spokesman([]), undefined);
});

test("o golpe soa como quem está de onde ele partiu; sem ninguém, como uma torre", () => {
  const units = [unit("cavalry", "Cavalry", 10, 10), unit("archer", "Archer", 11, 10)];
  assert.equal(attacker({ from: [10.1, 10], ranged: false, siege: false }, units).class, "Cavalry");
  assert.equal(attacker({ from: [10.9, 10], ranged: true, siege: false }, units).class, "Archer");
  assert.equal(attacker({ from: [30, 30], ranged: true, siege: false }, units).class, "Archer");
  assert.equal(attacker({ from: [30, 30], ranged: true, siege: true }, units).class, "Siege");
});

test("toda unidade tem som de seleção, ordem e combate, e todo som tem origem e licença registradas", async () => {
  const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
  const files = await readdir(new URL("../src/troops", import.meta.url));
  const units = [...(await read("../../data/units.ron")).matchAll(/^ {8}id: "(\w+)",\s+name: "[^"]+",\s+class: (\w+)/gm)];
  assert.ok(units.length > 20, "unidades não encontradas");
  for (const [, kind, unitClass] of units) {
    for (const action of ["Supply", "Trade", "Merchant"].includes(unitClass) ? ["select", "order"] : ["select", "order", "attack"]) {
      const groups = voicesOf(unit(kind, unitClass));
      assert.ok(groups.some((g) => files.includes(`${g}-${action}-1.opus`)), `${kind} sem som de ${action}`);
    }
  }
  const credits = await read("../../CREDITS.md");
  for (const file of files) assert.ok(credits.includes(`\`${file}\``), `${file} sem crédito`);
});

test("o rodapé do menu credita os autores dos sons das tropas", async () => {
  const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
  const menu = (await read("../src/menu.ts")).replace(/" \+\s*"/g, "");
  const table = (await read("../../CREDITS.md")).split("## Sons das tropas")[1].split("\n## ")[0];
  const authors = new Set([...table.matchAll(/^\| \[[^\n]+?\) \| ([^|]+) \|/gm)].flatMap((m) => m[1].split(" / ")));
  assert.ok(authors.size > 8, "autores não encontrados");
  for (const author of authors) assert.ok(menu.includes(author), `${author} sem crédito no menu`);
});
