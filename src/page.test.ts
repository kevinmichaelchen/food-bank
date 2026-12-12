import { agency, changedCount, inGroup } from "./queue.ts";
import { template } from "./api.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  limitComparison,
  compareAttention,
  pickedConflict,
  driverNote,
  frozenSteps,
  bucket,
  heading,
  matches,
  windowTime,
  type Order,
} from "./queue.ts";
import { evaluate, source } from "../scripts/snapshot.ts";

const orders = await evaluate(source("sample"));
function order(id: string): Order {
  const o = orders.find((candidate) => candidate.id === id);
  assert.ok(o);
  return { ...o, approved: false };
}
test("a dispatch-only hold never claims zero frozen cases", () => {
  const pallet = order("SO900315");
  assert.equal(heading(pallet, pallet.flags[0].code), "Verify frozen pallets with dispatch");
});
test("the review names each issue and formats the window", () => {
  const o = order("SO900430");
  assert.deepEqual(
    o.flags.map((f) => heading(o, f.code)),
    ["Hold 9 frozen cases", "Confirm delivery time"],
  );
  assert.equal(windowTime(o), "7–9 AM");
  assert.equal(bucket(o), 0);
});
test("search uses partner, order and item data, excluding internal fields", () => {
  const o = order("SO900430");
  for (const q of ["so900430", "P-014", "fish", "F5040"]) assert.ok(matches(o, q));
  for (const q of ["storage", "true", "overLimit"]) assert.ok(!matches(o, q));
});
test("catalog comparison is advisory and independent of picked quantities", () => {
  const fish = order("SO900430").lines.find((l) => l.code === "F5040");
  assert.ok(fish, "SO900430 has an F5040 line");
  assert.deepEqual(limitComparison(fish.overLimit), { requested: 6, limit: 4, extra: 2 });
  assert.equal(limitComparison(""), undefined);
  assert.equal(limitComparison("Check with dispatch"), undefined);
});
test("show the original driver note without treating it as confirmed", () => {
  assert.equal(driverNote(order("SO900201")), "Moved to 1pm");
  assert.equal(driverNote(order("SO900641")), "Moved to 1pm");
  assert.equal(driverNote(order("SO900430")), undefined);
});
test("picked instructions only apply to picked cases", () => {
  assert.equal(frozenSteps(order("SO900430")).length, 2);
  assert.deepEqual(frozenSteps(order("SO900431")), []);
  assert.deepEqual(frozenSteps(order("SO900315")), []);
});

test("find an agency by town, type, ZIP, note or reference", () => {
  const pantry = order("SO900143");
  assert.equal(agency(pantry.partner), "Church pantry in Conroe");
  for (const q of ["conroe milk", "church 77302", "P035", "partner P-035", "8 gallons", "900143"])
    assert.ok(matches(pantry, q), q);
  const pickup = order("SO900146");
  assert.equal(agency(pickup.partner), "School pantry in Porter");
  assert.ok(matches(pickup, "Porter pickup eggs"));
  assert.ok(!matches(pickup, "Conroe"));
});
test("review changes match the draft and exclude unchanged quantities", () => {
  const original = orders.find((o) => o.id === "SO900464");
  assert.ok(original, "SO900464");
  const review = order(original.id);
  assert.equal(changedCount(review), 2);
  assert.ok(inGroup(review, 5));
  const { text } = template(original);
  assert.match(text, /5 to 4 cases/);
  assert.match(text, /deli meals — removed/i);
  assert.match(text, /7 AM–9 AM/);
  assert.equal(changedCount(order("SO900430")), 0);
  assert.equal(changedCount(order("SO900160")), 1);
  assert.equal(orders.filter((o) => inGroup({ ...o, approved: false }, 5)).length, 107);
});

test("the first holds are picked freezer conflicts, then other picked holds, in export date order", () => {
  const holds = orders
    .filter((o) => o.flags.some((f) => f.code !== "awaiting_schedule"))
    .toReversed()
    .toSorted(compareAttention);
  assert.deepEqual(
    holds.slice(0, 3).map((o) => o.id),
    ["SO900581", "SO900430", "SO900435"],
  );
  assert.equal(pickedConflict(holds[0]), 1);
  assert.equal(pickedConflict(holds[1]), 9);
  assert.equal(pickedConflict(holds[2]), 0);
  assert.equal(pickedConflict(order("SO900315")), 0);
  assert.equal(pickedConflict(order("SO900431")), 0);
  assert.equal(holds.find((o) => o.status !== "Picked")?.id, "SO900288");
  const earlier = { ...holds[1], date: "2026-12-09" };
  assert.ok(compareAttention(earlier, holds[0]) < 0);
  assert.ok(compareAttention({ ...earlier, flags: [] }, holds[0]) > 0);
});
test("a historical pickup needs a handoff check, not an assumed truck departure", () => {
  const pickup = order("SO900581");
  const steps = frozenSteps(pickup).join(" ");
  assert.match(steps, /whether the order was picked up/);
  assert.match(steps, /set the frozen case aside/);
  assert.doesNotMatch(steps, /truck|dispatch|overdue/i);
  assert.match(frozenSteps(order("SO900430")).join(" "), /If the truck hasn’t left/);
  const unpicked = {
    ...pickup,
    lines: pickup.lines.map((line) => Object.assign({}, line, { stage: "ordered" })),
  };
  assert.equal(pickedConflict(unpicked), 0);
  assert.deepEqual(frozenSteps(unpicked), []);
});
