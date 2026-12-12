import { foldText, labelFor, productLabel, statusLabel } from "./i18n/search.ts";
import agencies from "../sample/partners.json" with { type: "json" };
import { searchChoices, searchMatcher, type SearchFields } from "./search-data.ts";
import { selectedFilter, setFilter } from "./search-query.ts";
import { change } from "./changes.ts";
import { Schema as S } from "effect";
const str = S.String;
export const Order = S.Struct({
  id: str,
  partner: str,
  date: str,
  status: str,
  mode: str,
  time: str,
  window: str,
  comment: str,
  approved: S.Boolean,
  flags: S.Array(S.Struct({ code: str, reason: str, action: str })),
  lines: S.Array(
    S.Struct({
      code: str,
      description: str,
      original: str,
      storage: str,
      pack: str,
      quantity: str,
      ordered: str,
      stage: str,
      contentsUnknown: S.Boolean,
      overLimit: str,
    }),
  ),
});
export type Order = typeof Order.Type;
export const groups = [
  "On hold",
  "Awaiting schedule",
  "Ready to approve",
  "Approved",
  "All orders",
  "Changed items",
];
export function bucket(o: Order) {
  return o.flags.some((f) => f.code !== "awaiting_schedule")
    ? 0
    : o.flags.length
      ? 1
      : o.approved
        ? 3
        : 2;
}
type AttentionOrder = Pick<Order, "id" | "date" | "status" | "flags"> & {
  readonly lines: readonly Pick<Order["lines"][number], "quantity" | "storage" | "stage">[];
};
export const isCold = (code: string) =>
  code === "freezer_conflict" || code === "freezer_conflict_model";
export function pickedConflict(o: AttentionOrder) {
  if (o.status.toLowerCase() !== "picked" || !o.flags.some((f) => isCold(f.code))) return 0;
  return o.lines.reduce(
    (total, line) =>
      line.storage === "Frozen" && line.stage === "picked" && /^\d+$/.test(line.quantity)
        ? total + Number(line.quantity)
        : total,
    0,
  );
}

// A picked conflict can require a physical change to the load. Dates are export
// values for breaking ties, never evidence that a handoff is pending or overdue.
function priority(o: AttentionOrder) {
  if (!o.flags.some((f) => f.code !== "awaiting_schedule")) return 3;
  if (pickedConflict(o)) return 0;
  return o.status.toLowerCase() === "picked" ? 1 : 2;
}
export function compareAttention(a: AttentionOrder, b: AttentionOrder) {
  return priority(a) - priority(b) || a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
}

const directory = new Map<string, string[]>(Object.entries(agencies));
export function agency(id: string) {
  const entry = directory.get(id);
  return entry ? entry[0] + " in " + entry[1] : "Agency " + id;
}
export const changedCount = (o: Order) => o.lines.filter(change).length;
export const inGroup = (o: Order, g: number) =>
  g === 4 || (g === 5 ? changedCount(o) > 0 : bucket(o) === g);
const normalize = (s: string) =>
  foldText(s)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function lineSearchText(l: Order["lines"][number]) {
  return [
    l.description,
    productLabel(l.code, l.original, l.storage, l.description, "es"),
    l.original,
    l.code,
    change(l),
  ].join(" ");
}
// Cached Intl formatter: constructing `Intl.DateTimeFormat` is the single
// largest cost of a cold `/orders` search-index build (see .local/audits).
// Formatted at UTC so the month/day always match `o.date` with no TZ drift.
const monthDay = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});
const index = new WeakMap<Order, string>();
function matchesText(o: Order, q: string) {
  let text = index.get(o);
  if (!text) {
    text = normalize(
      [
        "agency partner organización asociada",
        agency(o.partner),
        labelFor(directory.get(o.partner)?.[0] ?? "", "es"),
        directory.get(o.partner)?.[2],
        o.partner,
        o.partner.replace("-", ""),
        "order pedido",
        o.id,
        o.date,
        monthDay.format(new Date(o.date + "T00:00:00Z")),
        o.mode,
        labelFor(o.mode, "es"),
        o.status,
        statusLabel(o.status, "es"),
        o.comment,
        groups[bucket(o)],
        labelFor(groups[bucket(o)], "es"),
        changedCount(o) ? "changed modificados" : "",
        ...o.flags.map((f) => heading(o, f.code)),
        ...o.lines.map(lineSearchText),
      ].join(" "),
    );
    index.set(o, text);
  }
  return normalize(q)
    .split(" ")
    .every((word) => {
      if (word === "deli") return text.split(" ").includes(word);
      if (/^p\d{3}$/.test(word)) return word === o.partner.toLowerCase().replace("-", "");
      return text.includes(word);
    });
}
export function clock(s: string) {
  if (!/^\d{1,2}:\d\d$/.test(s)) return s;
  const [hour, min] = s.split(":"),
    h = Number(hour);
  return (h % 12 || 12) + (min === "00" ? "" : ":" + min) + (h < 12 ? " AM" : " PM");
}
export const windowTime = (o: Order) =>
  o.window
    .split("-")
    .map(clock)
    .join("–")
    .replace(/ (AM|PM)–(?=.*\1)/, "–");
export const frozenLines = (o: Order) =>
  o.lines.filter((l) => l.storage === "Frozen" && Number(l.quantity) > 0);
export function heading(o: Order, code: string) {
  switch (code) {
    case "freezer_conflict":
    case "freezer_conflict_model": {
      const n = frozenLines(o).reduce((sum, l) => sum + Number(l.quantity), 0);
      return n
        ? "Hold " + n + " frozen case" + (n === 1 ? "" : "s")
        : "Verify frozen pallets with dispatch";
    }
    case "time_outside_window":
      return "Confirm delivery time";
    case "handwritten_time_change":
      return "Confirm the time change";
    case "awaiting_schedule":
      return "Waiting for the driver sheet";
    case "freezer_statement_unclear":
    case "uncertain":
      return "Confirm freezer space";
    default:
      return "Check order data";
  }
}

// These strings are part of the stored review snapshot. Preserve the full text
// when a source uses a format we don't recognize.
export function limitComparison(text: string) {
  const match = /^Requested (\d+) · Dec 11 limit (\d+)\. Verify applicable limit\.$/.exec(text);
  if (!match) return;
  const requested = Number(match[1]),
    limit = Number(match[2]);
  if (requested > limit) return { requested, limit, extra: requested - limit };
}
export function driverNote(o: Order) {
  const flag = o.flags.find((f) => f.code === "handwritten_time_change");
  return flag?.reason.replace(/^Driver sheet note changes the time: "(.*)"$/s, "$1");
}
export function pickedReason(o: Order) {
  const count = pickedConflict(o);
  if (!count) return "";
  const label = count + (count === 1 ? " frozen case picked" : " frozen cases picked");
  if (o.flags.some((f) => f.code === "freezer_conflict_model"))
    return label + " · verify freezer space";
  return (
    label +
    (/freezer/i.test(o.comment)
      ? " despite no freezer space"
      : " despite a request for no frozen food")
  );
}

export function frozenSteps(o: Order) {
  const count = pickedConflict(o);
  if (!count) return [];
  const item = count === 1 ? "the frozen case" : "the frozen cases";
  return [
    o.mode === "Delivery"
      ? "Check with dispatch. If the truck hasn’t left, set " + item + " aside."
      : "Check whether the order was picked up. If it’s still here, set " + item + " aside.",
    "Call the partner to confirm freezer space.",
  ];
}

// The directory records an agency's town, not the address of a delivery stop.
export const orderTown = (o: Pick<Order, "partner">) => directory.get(o.partner)?.[1] ?? "";

const orderFields: SearchFields<Order> = {
  town: ["Town", (o) => [orderTown(o)]],
  item: ["Item", (o) => o.lines.map((line) => line.description)],
  status: [
    "Status",
    (o) => [o.status, groups[bucket(o)], groups[4], changedCount(o) ? groups[5] : ""],
  ],
  mode: ["Mode", (o) => [o.mode]],
  agency: ["Agency ID or type", (o) => [o.partner, directory.get(o.partner)?.[0] ?? ""]],
  date: ["Date requested", (o) => [o.date]],
  order: ["Order number", (o) => [o.id]],
};
const choicesFor = searchChoices(orderFields);
export function orderChoices(orders: readonly Order[]) {
  const choices = choicesFor(orders);
  choices.item.products ??= new Map(
    orders.flatMap((o) =>
      o.lines.map(
        (l) =>
          [
            l.description,
            productLabel(l.code, l.original, l.storage, l.description, "es"),
          ] as const,
      ),
    ),
  );
  // Empty queues are still valid filters, including after a refresh.
  for (const group of groups)
    if (!choices.status.values.includes(group)) choices.status.values.push(group);
  return choices;
}
export const matches = (o: Order, q: string) => searchMatcher(q, orderFields, matchesText)(o);

export function queueOrders(orders: readonly Order[], group: number, query: string, town = "") {
  const match = query.trim()
    ? searchMatcher(query, orderFields, matchesText)
    : (o: Order) => inGroup(o, group);
  return orders.filter((o) => (!town || orderTown(o) === town) && match(o));
}

export function townCounts(orders: readonly Order[]) {
  const counts = new Map<string, number>();
  for (const order of orders) {
    const town = orderTown(order);
    counts.set(town, (counts.get(town) ?? 0) + 1);
  }
  return counts;
}

export function selectedQueue(query: string) {
  if (!query.trim()) return 0;
  const name = selectedFilter(query, "status", groups);
  return name ? groups.indexOf(name) : 4;
}

export function changeQueue(query: string, group: number) {
  const rest = setFilter(query, "status", "", groups);
  return group === 4 && rest ? rest : setFilter(rest, "status", groups[group], groups);
}
