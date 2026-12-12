import { describe } from "./catalog.ts";
import { parse } from "csv-parse/sync";
import { Effect, Schema as S } from "effect";
import type { Row, Input, Flag } from "./model.ts";
import { check, freezerConflict } from "./rules.ts";

export const files = ["p3_orders.csv", "p3_order_lines.csv", "p3_delivery_sheets.csv"] as const;
const str = S.String,
  key = S.NonEmptyString;
const wholeCount = (value: string) => /^\d+$/.test(value) && Number.isSafeInteger(Number(value));
function calendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}
const Order = S.Struct({
  order_no: key,
  partner_id: key,
  requested_date: key,
  delivery_or_pickup: key,
  time_partner_chose: str,
  status: key,
  comment_box: str,
  lines: key,
});
const Line = S.Struct({
  order_no: key,
  item_code: key,
  description: key,
  storage: S.Literals(["Frozen", "Refrigerated", "Dry"]),
  cases_ordered: str,
  cases_picked: str,
  cases_released: str,
  line_result: str,
});
const Stop = S.Struct({
  order_no: str,
  stop_type: key,
  who: key,
  date: key,
  time_partner_chose: str,
  window_given: str,
  handwritten_note: str,
  pallets_frozen: str,
});
export class InvalidExport extends S.TaggedError<InvalidExport>()("InvalidExport", {
  message: S.String,
}) {}
function parseRows(text: string) {
  return parse(text, {
    bom: true,
    trim: true,
    skip_empty_lines: true,
    columns: (names: string[]) => {
      if (new Set(names).size !== names.length) throw Error("Duplicate columns");
      return names;
    },
  }) as unknown;
}
function unique(rows: readonly Row[]) {
  const map = new Map<string, Row>();
  for (const r of rows) {
    if (map.has(r.order_no)) throw Error("Duplicate order " + r.order_no);
    map.set(r.order_no, r);
  }
  return map;
}
export const ingest = (csv: readonly string[]) =>
  Effect.try({
    try: () => {
      const orders = unique(S.decodeUnknownSync(S.Array(Order))(parseRows(csv[0])));
      if (!orders.size) throw Error("Empty order snapshot");
      for (const order of orders.values()) {
        if (!calendarDate(order.requested_date))
          throw Error("Invalid order date " + order.order_no);
        if (!wholeCount(order.lines)) throw Error("Invalid line count " + order.order_no);
      }
      const rawLines = parseRows(csv[1]);
      const lines = S.decodeUnknownSync(S.Array(Line))(rawLines);
      const fingerprints = new Set<string>();
      for (const row of rawLines as Row[]) {
        const fingerprint = JSON.stringify(row);
        if (fingerprints.has(fingerprint))
          throw Error("Duplicate source line requires verification " + row.order_no);
        fingerprints.add(fingerprint);
      }
      const stops = unique(
        S.decodeUnknownSync(S.Array(Stop))(parseRows(csv[2])).filter(
          (s) => s.stop_type === "Delivery",
        ),
      );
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
        if (!calendarDate(s.date) || !wholeCount(s.pallets_frozen))
          throw Error("Invalid delivery date or frozen pallet count " + id);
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
        if (
          !group.length ||
          group.filter((l) => l.cases_ordered !== "").length !== Number(order.lines)
        )
          throw Error("Incomplete lines " + order.order_no);
        return { order, lines: group, delivery: stops.get(order.order_no) };
      });
    },
    catch: (e) => new InvalidExport({ message: String(e).slice(0, 200) }),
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
            Effect.catch(() => Effect.succeed(null)),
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
