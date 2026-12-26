import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

// O Vite traduz o TypeScript, que nem todo Node sabe ler.
const { module } = await runnerImport(fileURLToPath(new URL("../src/streets.ts", import.meta.url)), { configFile: false });
const { planStreets } = module;

const SIZE = 40;
/** Mapa plano onde `#` não se atravessa. */
const land = (wall = () => false) => ({ width: SIZE, height: SIZE, cost: (x, y) => (wall(x, y) ? Infinity : 1) });
const city = (id, x, y, owner = 0) => ({ id, owner, building: id * 100, tile: [x, y], range: 12 });
const hall = (c) => ({ id: c.building, owner: c.owner, tile: [c.tile[0] - 1, c.tile[1] - 1], footprint: 3, complete: true });
const plot = (id, x, y, more = {}) => ({ id, owner: 0, tile: [x, y], footprint: 2, complete: true, ...more });
const covers = ({ tile: [bx, by], footprint: f }, [x, y]) => x >= bx && y >= by && x < bx + f && y < by + f;
const touches = (b, [x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => covers(b, [x + dx, y + dy]));

/** Confere que a rua vai do Centro Urbano à construção, sem saltos. */
function check(street, center, target) {
  const { tiles } = street;
  assert.ok(touches(center, tiles[0]), "não termina no centro urbano");
  assert.ok(touches(target, tiles.at(-1)), "não chega à construção");
  tiles.slice(1).forEach(([x, y], i) => {
    assert.equal(Math.max(Math.abs(x - tiles[i][0]), Math.abs(y - tiles[i][1])), 1, "rua interrompida");
  });
}

test("toda construção pronta da cidade tem rua até o centro, sem atravessar nada", () => {
  const c = city(1, 20, 20);
  const wall = (x, y) => x === 24 && y > 12 && y < 27;
  const buildings = [hall(c), plot(101, 27, 20), plot(102, 14, 20), plot(103, 20, 28), plot(104, 27, 23), plot(105, 20, 11)];
  const streets = planStreets(land(wall), buildings, [c]);
  assert.deepEqual(streets.map((s) => s.building), [101, 102, 103, 104, 105]);
  for (const street of streets) {
    check(street, buildings[0], buildings.find((b) => b.id === street.building));
    assert.equal(street.pieces.length, 1);
    for (const tile of street.tiles) {
      assert.ok(!wall(...tile) && !buildings.some((b) => covers(b, tile)), `rua sobre um obstáculo em ${tile}`);
    }
  }
});

test("obras, construções fora do alcance e de outro dono não têm rua", () => {
  const [mine, other] = [city(1, 12, 20), city(2, 32, 20, 1)];
  const buildings = [
    hall(mine), hall(other), plot(101, 8, 20, { complete: false }), plot(102, 12, 35), plot(103, 30, 26, { owner: 1 }),
  ];
  const streets = planStreets(land(), buildings, [mine, other]);
  assert.deepEqual(streets.map((s) => [s.building, s.city]), [[103, 2]]);
});

test("a rua some com a construção e desvia de uma obra nova", () => {
  const c = city(1, 20, 20);
  const far = plot(101, 29, 20);
  const plan = (...more) => planStreets(land(), [hall(c), ...more], [c]);
  assert.equal(plan().length, 0);
  const [before] = plan(far);
  const site = plot(102, 25, before.tiles[Math.floor(before.tiles.length / 2)][1], { complete: false });
  const [after] = plan(far, site);
  check(after, hall(c), far);
  assert.ok(before.tiles.some((tile) => covers(site, tile)));
  assert.ok(!after.tiles.some((tile) => covers(site, tile)));
});

test("construção cercada por outras se liga pela vizinha", () => {
  const c = city(1, 20, 20);
  const middle = plot(105, 28, 20);
  const ring = [plot(101, 28, 18), plot(102, 30, 20), plot(103, 28, 22), plot(104, 26, 20)];
  const street = planStreets(land(), [hall(c), ...ring, middle], [c]).find((s) => s.building === 105);
  check(street, hall(c), middle);
  for (const piece of street.pieces) {
    for (const [x, y] of piece.slice(1, -1)) assert.ok(!ring.some((b) => covers(b, [Math.floor(x), Math.floor(y)])));
  }
});
