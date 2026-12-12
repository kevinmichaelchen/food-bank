import { template } from "./template.ts";
export { template } from "./template.ts";
import { Schema as S } from "effect";
import type { Reviewed, Snapshot } from "./ingest.ts";
import { describeAttention, type OrderAttention, type HoldTask } from "./order-attention.ts";
import { bucket, compareAttention, frozenLines, pickedConflict, type Order } from "./queue.ts";
import { ledger, type Store } from "./ledger.ts";

const command = S.decodeUnknownSync(S.Struct({ id: S.NonEmptyString, revision: S.NonEmptyString }));
export type Draft = (order: Reviewed) => Promise<{ source: string; text: string }>;
const cell = (s: string) =>
  '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
export function holds(snapshot: Snapshot) {
  const data = snapshot.orders.flatMap((o) =>
    o.flags.map((f) => [
      o.id,
      o.partner,
      o.date,
      o.mode,
      o.status,
      o.time,
      o.window,
      f.code,
      f.reason,
      f.action,
      snapshot.revision,
    ]),
  );
  return (
    [
      [
        "Order",
        "Partner",
        "Date",
        "Mode",
        "Stage",
        "Requested",
        "Window",
        "Hold",
        "Reason",
        "Staff action",
        "Revision",
      ],
      ...data,
    ]
      .map((row) => row.map(cell).join(","))
      .join("\r\n") + "\r\n"
  );
}
export type Reply = { status: number; content: string; csv?: boolean };
// Every JSON body this API sends. Encoding through the schema keeps the exact
// `JSON.stringify` output while naming what each route may return.
type ReplyBody =
  | { revision: string }
  | { summary: string; attention: OrderAttention }
  | ReturnType<ReturnType<typeof ledger>["read"]>
  | Awaited<ReturnType<Draft>>
  | { approved: true }
  | { error: string };
const encodeJson = S.encodeSync(S.fromJsonString(S.Unknown));
const json = (data: ReplyBody, status = 200) =>
  Promise.resolve({ content: encodeJson(data), status });

// Send a short, source-derived task to the homepage without exposing rows,
// internal notes, partner identities or the full order export.
function holdTask(order: Order): HoldTask {
  const picked = pickedConflict(order);
  if (picked)
    return {
      task: order.flags.some((f) => f.code === "freezer_conflict_model")
        ? "pickedVerify"
        : /freezer/i.test(order.comment)
          ? "pickedNoSpace"
          : "pickedNoFrozen",
      cases: picked,
    };
  const code = order.flags.find((f) => f.code !== "awaiting_schedule")?.code;
  switch (code) {
    case "freezer_conflict":
    case "freezer_conflict_model": {
      const cases = frozenLines(order).reduce((sum, line) => sum + Number(line.quantity), 0);
      return cases ? { task: "holdFrozen", cases } : { task: "verifyPallets" };
    }
    case "time_outside_window":
      return { task: "confirmDelivery" };
    case "handwritten_time_change":
      return { task: "confirmChange" };
    case "freezer_statement_unclear":
    case "uncertain":
      return { task: "confirmSpace" };
    case undefined:
    default:
      return { task: "checkData" };
  }
}

function attentionFor(orders: readonly Order[]): OrderAttention {
  const held = orders.filter((o) => bucket(o) === 0).toSorted(compareAttention);
  if (held[0]) return { status: "held", count: held.length, ...holdTask(held[0]) };
  const waiting = orders.filter((o) => bucket(o) === 1).length;
  if (waiting) return { status: "awaitingSchedule", count: waiting };
  const ready = orders.filter((o) => bucket(o) === 2).length;
  return ready ? { status: "ready", count: ready } : { status: "none", count: 0 };
}

export function orderAttention(orders: readonly Order[]) {
  return describeAttention(attentionFor(orders), "en");
}

export function handle(
  snapshot: Snapshot,
  store: Store,
  method: string,
  path: string,
  body: unknown,
  draft: Draft = async (o) => template(o),
): Promise<Reply> {
  if (method === "GET" && path === "/api/revision") return json({ revision: snapshot.revision });
  // `ledger(snapshot, store)` reads (and may seed) SQLite, so only run it on
  // routes that actually read the ledger; holds.csv and draft never do.
  if (method === "GET" && path === "/api/attention") {
    const log = ledger(snapshot, store);
    const attention = attentionFor(log.read().orders);
    return json({ summary: describeAttention(attention, "en"), attention });
  }
  if (method === "GET" && path === "/api/orders") return json(ledger(snapshot, store).read());
  if (method === "GET" && path === "/api/holds.csv")
    return Promise.resolve({ content: holds(snapshot), csv: true, status: 200 });
  if (method !== "POST" || !["/api/approve", "/api/draft"].includes(path))
    return json({ error: "Not found" }, 404);
  let data;
  try {
    data = command(body);
  } catch {
    return json({ error: "Missing order or revision" }, 400);
  }
  const order = snapshot.orders.find((o) => o.id === data.id);
  if (!order || data.revision !== snapshot.revision)
    return json({ error: "Snapshot changed. Refresh and review again." }, 409);
  if (path === "/api/draft") return draft(order).then((result) => json(result));
  const log = ledger(snapshot, store);
  return log.approve(data.id, data.revision)
    ? json({ approved: true })
    : json({ error: "Resolve all holds in the source and re-export." }, 409);
}
export const headers = (csv?: boolean) => ({
  "cache-control": "private, no-store",
  "content-type": csv ? "text/csv; charset=utf-8" : "application/json",
  ...(csv ? { "content-disposition": 'attachment; filename="order-guard-holds.csv"' } : {}),
});
