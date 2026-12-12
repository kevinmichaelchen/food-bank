import { test } from "node:test";
import assert from "node:assert/strict";
import { Effect, Schema as S } from "effect";
import { evaluate, source } from "../scripts/snapshot.ts";
import { handle, holds, orderAttention } from "./api.ts";
import { heading, pickedReason } from "./queue.ts";
import type { Entry, Store } from "./ledger.ts";
import { defined, inOrder } from "./test-fixture-assert.ts";

class SimulatedOffline extends S.TaggedError<SimulatedOffline, { readonly brand: unique symbol }>()(
  "SimulatedOffline",
  {
    message: S.String,
  },
) {}
const ordersJson = S.decodeUnknownSync(
  S.fromJsonString(S.Struct({ orders: S.Array(S.Struct({ id: S.String, approved: S.Boolean })) })),
);
const attentionJson = S.decodeUnknownSync(S.fromJsonString(S.Unknown));
const attentionSummary = S.decodeUnknownSync(S.fromJsonString(S.Struct({ summary: S.String })));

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
  const invalids = [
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
  ];
  await inOrder(invalids, async (invalid) => {
    await assert.rejects(evaluate(invalid));
  });
});
test("no override or stale approval, idempotent replay, fresh snapshot invalidates approvals", async () => {
  const { store, entries } = fixture();
  const approve = (id: string, revision = "first") =>
    handle(snapshot, store, "POST", "/api/approve", { id, revision });
  await inOrder(
    orders.filter((o) => o.flags.length),
    async (order) => {
      assert.equal((await approve(order.id)).status, 409);
    },
  );
  const { id } = defined(
    orders.find((o) => !o.flags.length),
    "an unflagged order",
  );
  assert.equal((await approve(id, "old")).status, 409);
  await inOrder(["first", "replay"], async () => {
    assert.equal((await approve(id)).status, 200);
  });
  assert.equal(entries.length, 2);
  const read = async (revision: string) =>
    defined(
      ordersJson(
        (await handle({ ...snapshot, revision }, store, "GET", "/api/orders", null)).content,
      ).orders.find((o) => o.id === id),
      id + " in /api/orders",
    ).approved;
  assert.equal(await read("first"), true);
  assert.equal(await read("second"), false);
});
test("correcting time alone cannot clear a frozen shipment", async () => {
  const corrected = csv.map((s) =>
    s.replace("SO900430,10:00,07:00-09:00", "SO900430,10:00,09:00-11:00"),
  );
  const flags = async () =>
    defined(
      (await evaluate(corrected)).find((o) => o.id === "SO900430"),
      "SO900430",
    ).flags;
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
  const uncertain = await evaluate(csv, () =>
    Effect.fail(new SimulatedOffline({ message: "simulated offline" })),
  );
  assert.ok(uncertain.some((o) => o.flags.some((f) => f.code === "uncertain")));
  const low = await evaluate(csv, () => Effect.succeed(0));
  assert.equal(
    defined(
      low.find((o) => o.id === "SO900430"),
      "SO900430",
    ).flags.length,
    2,
  );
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
  const attention = async (list: typeof orders) =>
    (await handle({ ...snapshot, orders: list }, store, "GET", "/api/attention", null)).content;
  const summary = async (list: typeof orders) => attentionJson(await attention(list));
  const held = defined(
    orders.find((o) => o.id === "SO900581"),
    "SO900581",
  );
  assert.doesNotMatch(held.flags[0].action, /truck/);
  assert.match(held.flags[0].action, /pickup/);
  assert.deepEqual(await summary(orders), {
    attention: { status: "held", count: 28, task: "pickedNoSpace", cases: 1 },
    summary: "28 orders on hold. 1 frozen case picked despite no freezer space.",
  });
  assert.match(
    attentionSummary(
      await attention(orders.filter((o) => o.flags[0]?.code === "awaiting_schedule")),
    ).summary,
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
