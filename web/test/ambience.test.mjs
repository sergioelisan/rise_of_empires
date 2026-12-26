import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const kinds = [...(await read("../../data/buildings.ron")).matchAll(/^ {8}id: "(\w+)"/gm)].map((m) => m[1])
  .filter((kind) => kind !== "trading_post") // Soa como o Mercado.
  .sort();

test("toda construção tem o seu som, e todo som tem origem e licença registradas", async () => {
  assert.ok(kinds.length > 20, "construções não encontradas");
  const files = (await readdir(new URL("../src/ambience", import.meta.url))).sort();
  assert.deepEqual(files, kinds.map((kind) => `${kind}.opus`));
  const credits = await read("../../CREDITS.md");
  for (const file of files) assert.ok(credits.includes(`\`${file}\``), `${file} sem crédito`);
});

test("o rodapé do menu credita todos os autores das gravações", async () => {
  // Junta os textos partidos em várias linhas do código.
  const menu = (await read("../src/menu.ts")).replace(/" \+\s*"/g, "");
  const sounds = (await read("../../CREDITS.md")).split("## Sons das construções")[1].split("\n## ")[0];
  const authors = new Set([...sounds.matchAll(/\]\(https:\/\/commons[^)]*\), (.+?), (?:\[CC|domínio)/g)].flatMap((m) => m[1].split(" / ")));
  assert.ok(authors.size > 10, "autores não encontrados");
  for (const author of ["Kevin MacLeod", ...authors]) assert.ok(menu.includes(author), `${author} sem crédito no menu`);
});
