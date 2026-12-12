import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate, source } from "../scripts/snapshot.ts";
import { compareAttention, orderTown, queueOrders, townCounts } from "./queue.ts";
import { countyPath, towns } from "./town-geometry.ts";
import { mapScope, partnerTownCounts } from "./town-map.ts";
import { readFileSync } from "node:fs";
import { staticRoute } from "./routes.ts";

const orders = (await evaluate(source("sample")))
  .map((o) => Object.assign({}, o, { approved: false }))
  .toSorted(compareAttention);

test("the map counts orders by agency town and covers every directory town", () => {
  const all = queueOrders(orders, 4, "");
  assert.equal(all.length, 325);
  assert.deepEqual(Object.fromEntries(townCounts(all)), {
    Conroe: 134,
    "The Woodlands": 71,
    Magnolia: 38,
    Porter: 23,
    Spring: 23,
    Montgomery: 17,
    Pinehurst: 9,
    Willis: 6,
    Richards: 4,
  });
  assert.deepEqual(towns.map((t) => t.name).toSorted(), [...townCounts(all).keys()].toSorted());
  assert.equal(orderTown({ partner: "unknown" }), "");
  assert.equal(staticRoute("/map.css")?.type, "text/css; charset=utf-8");
});

test("town filtering respects the active queue, global search and review order", () => {
  const held = queueOrders(orders, 0, "");
  assert.equal(held.length, 28);
  assert.equal(townCounts(held).get("Conroe"), 11);
  assert.equal(queueOrders(orders, 0, "", "Conroe")[0].id, "SO900581");
  assert.equal(queueOrders(orders, 0, "", "Porter").length, 2);
  assert.equal(queueOrders(orders, 0, "", "Willis").length, 0);
  assert.equal(queueOrders(orders, 4, "", "Willis").length, 6);
  assert.equal(queueOrders(orders, 0, "SO900464", "Magnolia").length, 1);
  assert.equal(queueOrders(orders, 0, "SO900464", "Conroe").length, 0);
  assert.deepEqual(queueOrders(orders, 0, "", ""), held);
});

test("SVG places use Census outlines except the Porter locality point", () => {
  assert.match(countyPath, /^M.+Z$/);
  for (const t of towns) {
    assert.ok(t.x > 0 && t.x < 640 && t.y > 0 && t.y < 560);
    if (t.name === "Porter") {
      assert.equal(t.kind, "point");
      assert.equal(t.path, "");
    } else {
      assert.match(t.path, /^M.+Z$/);
      if (t.name === "Pinehurst" || t.name === "Richards") assert.equal(t.kind, "CDP");
    }
  }
});

test("the rescue map counts each eligible agency once per directory town", () => {
  const rows = readFileSync(new URL("../sample/shared_partners.csv", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => {
      const [partner_id, , , , town] = line.split(",");
      return { partner_id, town };
    });
  // Repeating every agency, as several events or lots would, changes nothing.
  const counts = partnerTownCounts([...rows, ...rows]);
  assert.equal(
    [...counts.values()].reduce((a, b) => a + b),
    95,
  );
  assert.deepEqual(Object.fromEntries(counts), {
    Conroe: 40,
    "The Woodlands": 18,
    Magnolia: 11,
    Spring: 7,
    Porter: 6,
    Willis: 5,
    Montgomery: 4,
    Pinehurst: 3,
    Richards: 1,
  });
  for (const town of counts.keys())
    assert.ok(
      towns.some((t) => t.name === town),
      town,
    );
});

test("map labels switch in either direction without changing query text or unknown scopes", () => {
  const q = 'Search · plÁTanos  OR town:"The Woodlands"';
  const translated = 'Búsqueda · plÁTanos  OR town:"The Woodlands"';
  assert.equal(mapScope(q, "es"), translated);
  assert.equal(mapScope(translated, "en"), q);
  assert.equal(mapScope("All orders", "es"), "Todos los pedidos");
  assert.equal(mapScope("Todos los pedidos", "en"), "All orders");
  assert.equal(mapScope("P-041", "es"), "P-041");
});
