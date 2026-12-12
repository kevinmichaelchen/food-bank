import { test } from "node:test";
import assert from "node:assert/strict";
import { Effect } from "effect";
import { evaluate, source } from "../scripts/snapshot.ts";
import { handle, holds, orderAttention } from "./api.ts";
import { heading, pickedReason } from "./queue.ts";
import type { Entry, Store } from "./ledger.ts";

const csv = source("sample");
const orders = await evaluate(csv);
const snapshot = { revision: "first", orders };
const fixture = () => {
  const entries: Entry[] = [];
  const store: Store = {
    append: (e) => entries.push(e),
    list: (r) => entries.filter((e) => e.revision === r),
  };
  return { store, entries };
};
test("sample export regression, including missing sheets and pre-pick conflicts", () => {
  assert.equal(orders.length, 325);
  const affected = (code: string) => orders.filter((o) => o.flags.some((f) => f.code === code));
  assert.equal(affected("time_outside_window").length, 22);
  assert.equal(affected("awaiting_schedule").length, 67);
  assert.deepEqual(
    affected("freezer_conflict").map((o) => o.id),
    ["SO900288", "SO900315", "SO900430", "SO900431", "SO900581"],
  );
  assert.equal(orders.find((o) => o.id === "SO900430")?.flags.length, 2);
  assert.match(holds(snapshot), /SO900431/);
});
test("reject duplicate orders, partial lines, mismatched stops and invalid quantities", async () => {
  const [a, b, c] = csv;
  for (const invalid of [
    [a.trim() + "\n" + a.split("\n")[1], b, c],
    [
      a,
      b
        .split("\n")
        .filter((_, i) => i !== 1)
        .join("\n"),
      c,
    ],
    [a, b, c.replace("P-041,SO900457", "P-999,SO900457")],
    [a, b.replace("Frozen,6,6,6", "Frozen,6,6,-1"), c],
  ]) {
    await assert.rejects(evaluate(invalid));
  }
});
test("no override or stale approval, idempotent replay, fresh snapshot invalidates approvals", async () => {
  const { store, entries } = fixture();
  const approve = (id: string, revision = "first") =>
    handle(snapshot, store, "POST", "/api/approve", { id, revision });
  for (const order of orders.filter((o) => o.flags.length))
    assert.equal((await approve(order.id)).status, 409);
  const id = orders.find((o) => !o.flags.length)!.id;
  assert.equal((await approve(id, "old")).status, 409);
  for (let i = 0; i < 2; i++) assert.equal((await approve(id)).status, 200);
  assert.equal(entries.length, 2);
  const read = async (revision: string) =>
    JSON.parse(
      (await handle({ ...snapshot, revision }, store, "GET", "/api/orders", null)).content,
    ).orders.find((o: { id: string }) => o.id === id).approved;
  assert.equal(await read("first"), true);
  assert.equal(await read("second"), false);
});
test("correcting time alone cannot clear a frozen shipment", async () => {
  const corrected = csv.map((s) =>
    s.replace("SO900430,10:00,07:00-09:00", "SO900430,10:00,09:00-11:00"),
  );
  const flags = async () => (await evaluate(corrected)).find((o) => o.id === "SO900430")!.flags;
  assert.deepEqual(
    (await flags()).map((f) => f.code),
    ["freezer_conflict"],
  );
  corrected[1] = corrected[1].replace(/(SO900430,.*?,Frozen,\d+,\d+,)\d+/g, "$10");
  assert.match((await flags())[0].reason, /frozen pallets/);
  corrected[2] = corrected[2].replace(
    "SO900430,10:00,09:00-11:00,1,0,1",
    "SO900430,10:00,09:00-11:00,1,0,0",
  );
  assert.deepEqual(await flags(), []);
});
test("model uncertainty holds, no model can clear a hard conflict", async () => {
  const uncertain = await evaluate(csv, () => Effect.fail(new Error("simulated offline")));
  assert.ok(uncertain.some((o) => o.flags.some((f) => f.code === "uncertain")));
  const low = await evaluate(csv, () => Effect.succeed(0));
  assert.equal(low.find((o) => o.id === "SO900430")!.flags.length, 2);
});

test("catalog explains every sample SKU without guessing pallet contents or placeholder quantities", () => {
  const lines = orders.flatMap((o) => o.lines);
  assert.equal(new Set(lines.map((l) => l.code)).size, 54);
  assert.ok(lines.every((l) => l.pack && l.category));
  assert.equal(lines.find((l) => l.code === "F5040")?.description, "Frozen fish fillets");
  assert.ok(lines.find((l) => l.code === "N9001")?.contentsUnknown);
  assert.equal(lines.filter((l) => l.quantity === "See note").length, 27);
  assert.equal(lines.filter((l) => l.overLimit).length, 307);
});

test("homepage returns a minimal aggregate and the first actual intervention", async () => {
  const { store } = fixture();
  const summary = async (list: typeof orders) =>
    JSON.parse(
      (await handle({ ...snapshot, orders: list }, store, "GET", "/api/attention", null)).content,
    );
  const held = orders.find((o) => o.id === "SO900581")!;
  assert.doesNotMatch(held.flags[0].action, /truck/);
  assert.match(held.flags[0].action, /pickup/);
  assert.deepEqual(await summary(orders), {
    attention: { status: "held", count: 28, task: "pickedNoSpace", cases: 1 },
    summary: "28 orders on hold. 1 frozen case picked despite no freezer space.",
  });
  assert.match(
    (await summary(orders.filter((o) => o.flags[0]?.code === "awaiting_schedule"))).summary,
    /driver sheet/,
  );
  assert.deepEqual(await summary([]), {
    summary: "No orders need review.",
    attention: { status: "none", count: 0 },
  });
});

test("every sample hold preserves its original English intervention", () => {
  for (const order of orders) {
    const hold = order.flags.find((flag) => flag.code !== "awaiting_schedule");
    if (!hold) continue;
    const row = { ...order, approved: false };
    assert.equal(
      orderAttention([row]),
      "1 order on hold. " + (pickedReason(row) || heading(row, hold.code)) + ".",
      order.id,
    );
  }
});
