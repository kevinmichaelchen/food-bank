import { OrderRow as Order, LineRow as Line, StopRow as Stop } from "./exports.ts";
import { describe } from "./catalog.ts";
import { parse } from "csv-parse/sync";
import { Effect, Schema as S } from "effect";
import type { Row, Input, Flag } from "./model.ts";
import { check, freezerConflict } from "./rules.ts";

export const files = ["p3_orders.csv", "p3_order_lines.csv", "p3_delivery_sheets.csv"] as const;

export class InvalidExport extends S.TaggedError<
  InvalidExport,
  { readonly brand: unique symbol }
>()("InvalidExport", {
  message: S.String,
}) {}
// With columns and no cast, csv-parse yields one string per header and throws on
// a ragged row. Callers still decode each row against its export schema.
export function parseRows(text: string) {
  return parse<Row>(text, {
    bom: true,
    trim: true,
    skip_empty_lines: true,
    columns: (names: string[]) => {
      if (new Set(names).size !== names.length) throw Error("Duplicate columns");
      return names;
    },
  });
}
function unique(rows: readonly Row[]) {
  const map = new Map<string, Row>();
  for (const r of rows) {
    if (map.has(r.order_no)) throw Error("Duplicate order " + r.order_no);
    map.set(r.order_no, r);
  }
  return map;
}

const attempt = <A>(f: () => A) =>
  Effect.try({ try: f, catch: (e) => new InvalidExport({ message: String(e).slice(0, 200) }) });
const schemaFailure = (e: S.SchemaError) => new InvalidExport({ message: String(e).slice(0, 200) });
const decodeOrders = S.decodeUnknownEffect(S.Array(Order));
const decodeLines = S.decodeUnknownEffect(S.Array(Line));
const decodeStops = S.decodeUnknownEffect(S.Array(Stop));

function join(orders: Map<string, Row>, lines: readonly Row[], stopRows: readonly Row[]) {
  const stops = unique(stopRows.filter((s) => s.stop_type === "Delivery"));
  const byOrder = new Map<string, Row[]>();
  for (const l of lines) {
    if (!orders.has(l.order_no)) throw Error("Orphan line " + l.order_no);
    for (const q of [l.cases_ordered, l.cases_released, l.cases_picked])
      if (q !== "" && (!/^\d+$/.test(q) || !Number.isSafeInteger(Number(q))))
        throw Error("Invalid quantity " + l.order_no);
    const group = byOrder.get(l.order_no) ?? [];
    group.push(l);
    byOrder.set(l.order_no, group);
  }
  for (const [id, s] of stops) {
    const o = orders.get(id);
    if (
      !o ||
      o.partner_id !== s.who ||
      o.requested_date !== s.date ||
      o.delivery_or_pickup !== "Delivery" ||
      o.time_partner_chose !== s.time_partner_chose
    )
      throw Error("Inconsistent delivery " + id);
  }
  return Array.from(orders.values(), (order): Input => {
    const group = byOrder.get(order.order_no) ?? [];
    if (!group.length || group.filter((l) => l.cases_ordered !== "").length !== Number(order.lines))
      throw Error("Incomplete lines " + order.order_no);
    return { order, lines: group, delivery: stops.get(order.order_no) };
  });
}

// Same checks and messages, in the same order, as one synchronous pass.
export const ingest = (csv: readonly string[]) =>
  Effect.gen(function* () {
    const orderRows = yield* attempt(() => parseRows(csv[0])).pipe(
      Effect.flatMap((rows) => Effect.mapError(decodeOrders(rows), schemaFailure)),
    );
    const orders = yield* attempt(() => {
      const map = unique(orderRows);
      if (!map.size) throw Error("Empty order snapshot");
      return map;
    });
    const lines = yield* attempt(() => parseRows(csv[1])).pipe(
      Effect.flatMap((rows) => Effect.mapError(decodeLines(rows), schemaFailure)),
    );
    const stops = yield* attempt(() => parseRows(csv[2])).pipe(
      Effect.flatMap((rows) => Effect.mapError(decodeStops(rows), schemaFailure)),
    );
    return yield* attempt(() => join(orders, lines, stops));
  });

export type Classify = (text: string) => Effect.Effect<number, Error>;
export const review = (inputs: Input[], classify?: Classify) =>
  Effect.forEach(
    inputs,
    (input) =>
      Effect.gen(function* () {
        const { order: o, lines, delivery } = input;
        const flags: Flag[] = check(input);
        const extra = freezerConflict(input);
        if (
          extra &&
          o.comment_box &&
          classify &&
          !flags.some((f) => f.code.startsWith("freezer"))
        ) {
          const score = yield* classify(o.comment_box).pipe(
            Effect.timeout("8 seconds"),
            Effect.orElseSucceed(() => null),
          );
          if (
            score === null ||
            !Number.isFinite(score) ||
            score < 0 ||
            score > 1 ||
            (score > 0.1 && score < 0.9)
          )
            flags.push({
              code: "uncertain",
              reason: "Freezer instruction needs verification",
              action: "Confirm storage and recheck before approval",
            });
          else if (score >= 0.9) flags.push(extra);
        }
        return {
          id: o.order_no,
          partner: o.partner_id,
          date: o.requested_date,
          mode: o.delivery_or_pickup,
          time: o.time_partner_chose,
          window: delivery?.window_given ?? "",
          comment: o.comment_box,
          status: o.status,
          flags,
          lines: lines.map(describe),
        };
      }),
    { concurrency: 4 },
  );
export type Reviewed = Effect.Success<ReturnType<typeof review>>[number];
export type Snapshot = { revision: string; orders: Reviewed[] };
