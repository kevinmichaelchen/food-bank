import { Schema as S } from "effect";
import type { Reviewed, Snapshot } from "./ingest.ts";
import { ledger, type Store } from "./ledger.ts";

const command = S.decodeUnknownSync(S.Struct({ id: S.NonEmptyString, revision: S.NonEmptyString }));
export type Draft = (order: Reviewed) => Promise<{ source: string; text: string }>;
export function template(o: Reviewed) {
  const timing = o.flags.some((f) => f.code === "handwritten_time_change")
    ? "The delivery time needs confirmation."
    : o.window
      ? "The driver sheet shows " + o.window + "."
      : "";
  const freezer = o.flags.some((f) => f.code.startsWith("freezer") || f.code === "uncertain")
    ? "Can you accept frozen items? We can discuss alternatives."
    : "";
  return {
    source: "Template",
    text: [
      "Hello, we are checking order " + o.id + " for " + o.date + ".",
      timing,
      freezer,
      "Please confirm your availability before we finalize arrangements. Thank you!",
    ]
      .filter(Boolean)
      .join(" "),
  };
}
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
const json = (data: unknown, status = 200) =>
  Promise.resolve({ content: JSON.stringify(data), status });

export function handle(
  snapshot: Snapshot,
  store: Store,
  method: string,
  path: string,
  body: unknown,
  draft: Draft = async (o) => template(o),
): Promise<Reply> {
  if (method === "GET" && path === "/api/revision") return json({ revision: snapshot.revision });
  const log = ledger(snapshot, store);
  if (method === "GET" && path === "/api/orders") return json(log.read());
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
  return log.approve(data.id, data.revision)
    ? json({ approved: true })
    : json({ error: "Resolve all holds in the source and re-export." }, 409);
}
export const headers = (csv?: boolean) => ({
  "cache-control": "no-store",
  "content-type": csv ? "text/csv; charset=utf-8" : "application/json",
  ...(csv ? { "content-disposition": 'attachment; filename="order-guard-holds.csv"' } : {}),
});
