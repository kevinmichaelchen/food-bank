// Regression tests for the P5 search-index date fix: the cached UTC month
// formatter must produce the same search results as the previous
// `toLocaleDateString`, with Spanish terms still matching through the index.
import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluate, source } from "../scripts/snapshot.ts";
import { matches, queueOrders } from "./queue.ts";

const orders = (await evaluate(source("sample"))).map((o) =>
  Object.assign({}, o, { approved: false }),
);

test("month-name search matches the long month from the cached UTC formatter", () => {
  // Every sample order requests a December date, so the index carries the long
  // month word ("December 7") and a month-name query matches all of them.
  const december = queueOrders(orders, 0, "december").map((o) => o.id);
  assert.equal(december.length, orders.length);
  assert.deepEqual(new Set(december), new Set(orders.map((o) => o.id)));
  const o = orders.find((candidate) => candidate.date === "2026-12-07");
  assert.ok(o, "a sample order requests December 7");
  assert.ok(matches(o, "december"));
  assert.ok(!matches(o, "november"), "the index does not invent other months");
});

test("Spanish terms still match through the search index", () => {
  // "organización asociada" is a fixed Spanish term in every order's index, and
  // folding drops the accent the same way it always has.
  const org = queueOrders(orders, 0, "organización").map((o) => o.id);
  assert.equal(org.length, orders.length);
  assert.deepEqual(new Set(queueOrders(orders, 0, "organizacion").map((o) => o.id)), new Set(org));
  // The Spanish status label matches exactly the picked set.
  const preparado = queueOrders(orders, 0, "preparado").map((o) => o.id);
  assert.deepEqual(
    new Set(preparado),
    new Set(orders.filter((o) => o.status === "Picked").map((o) => o.id)),
  );
});

test("results are identical between a cold and a warm index build", () => {
  for (const q of ["frozen", "fish", "december", "P-014", "so900430", "organización"]) {
    const warm = queueOrders(orders, 0, q).map((o) => o.id);
    // Fresh objects bypass the WeakMap so the index is rebuilt with the cached
    // formatter, matching the warm path.
    const cold = queueOrders(
      orders.map((o) => Object.assign({}, o)),
      0,
      q,
    ).map((o) => o.id);
    assert.deepEqual(cold, warm, q);
  }
});
