// Regression tests for the P6 UI rerender fixes in the orders review view:
// caret-only no-op, single-pass queue group counts, and hoisted remainingItems.
// review.ts mounts the DOM at import, so these test the small extracted helpers
// it now uses instead.
import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluate, source } from "../scripts/snapshot.ts";
import { ledger, type Entry, type Store } from "./ledger.ts";
import { inGroup, isCold, frozenLines, orderChoices, type Order } from "./queue.ts";
import { change } from "./changes.ts";
import { caretOnlyChanges } from "./review-caret.ts";
import { queueGroupCounts } from "./review-groups.ts";
import { remainingItems } from "./review-items.ts";

const reviewed = await evaluate(source("sample"));
const entries: Entry[] = [];
const store: Store = {
  list: (revision) => entries.filter((e) => e.revision === revision),
  append: (e) => {
    entries.push(e);
  },
};
// `ledger` adds the `approved` field the view's `Order` type requires.
const orders = ledger({ revision: "perf-test", orders: reviewed }, store).read().orders;
const choices = orderChoices(orders);

// --- caret-only rerenders (P6, task 3) ---

test("a caret-only move on a valid query keeps the model identity", () => {
  assert.equal(caretOnlyChanges("frozen", choices, 3, 4), false);
  assert.equal(caretOnlyChanges("frozen", choices, 4, 5), false);
  assert.equal(caretOnlyChanges("frozen", choices, 5, 5), false, "same caret");
  assert.equal(caretOnlyChanges("", choices, 0, 1), false, "blank query");
});

test("a caret move into an invalid filter token still updates", () => {
  // "bogus" is not a status value: outside the token it is a problem, inside
  // it is a pending preview, so the model must update.
  assert.equal(caretOnlyChanges("status:bogus", choices, -1, 9), true);
  // Moving within the same invalid token changes nothing.
  assert.equal(caretOnlyChanges("status:bogus", choices, 9, 10), false);
});

// --- single-pass queue group counts (P6, task 4) ---

test("queue group counts equal the old per-group inGroup filter", () => {
  const counts = queueGroupCounts(orders);
  for (const g of [0, 1, 2, 3, 5, 4]) {
    assert.equal(counts[g], orders.filter((x) => inGroup(x, g)).length, `group ${g}`);
  }
  assert.equal(counts[4], orders.length, "group 4 is every order");
});

test("queue group counts are cached per orders array identity", () => {
  assert.equal(queueGroupCounts(orders), queueGroupCounts(orders), "same array identity");
  assert.notEqual(queueGroupCounts([...orders]), queueGroupCounts(orders), "fresh array identity");
});

// --- remainingItems unchanged (P6, task 4) ---

function referenceRemaining(o: Order) {
  const shown = o.flags.some((f) => isCold(f.code)) ? frozenLines(o) : [];
  return o.lines
    .filter((l) => !shown.includes(l))
    .toSorted((a, b) => Number(!!change(b)) - Number(!!change(a)));
}

test("remainingItems matches the pre-refactor inline behavior on sample data", () => {
  for (const o of orders) assert.deepEqual(remainingItems(o), referenceRemaining(o), o.id);
});

test("remainingItems excludes frozen lines and leads with changed lines", () => {
  const cold = orders.find((o) => o.flags.some((f) => isCold(f.code)));
  assert.ok(cold, "sample data has a cold order");
  const items = remainingItems(cold);
  for (const f of frozenLines(cold)) assert.ok(!items.includes(f), "frozen line excluded");
  const firstUnchanged = items.findIndex((l) => !change(l));
  if (firstUnchanged >= 0)
    for (const l of items.slice(firstUnchanged + 1)) assert.ok(!change(l), "changed lines first");
});
