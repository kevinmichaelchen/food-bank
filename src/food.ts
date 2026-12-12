// Food detail: one item code or one category, read only from the sample
// exports and the offers this browser recorded in /rescue. Every figure says
// which export it counts. Nothing here invents demand, history or delivery.
import catalog from "../sample/catalog.json" with { type: "json" };
import type { OfferRow } from "./exports.ts";
import type { Input, Row } from "./model.ts";
import { describe } from "./catalog.ts";
import {
  TODAY,
  availableFor,
  foodMatches,
  foods,
  heldPicks,
  morning,
  type Data as RescueData,
  type Lot,
  type Match,
  type Offer,
  type Pallet,
} from "./rescue.ts";

export type Listing = typeof OfferRow.Type;
export interface FoodData extends RescueData {
  orders: readonly Input[];
  /** The Dec 11 Available Food List (`p3_available_food_list.csv`). */
  offers: readonly Listing[];
}

export type Selection =
  | { kind: "item"; code: string }
  | { kind: "category"; value: string }
  | { kind: "none" };

const products = new Map(Object.entries(catalog));

/** `?item=` wins over `?category=`; blank values mean no selection. */
export function selection(search: string): Selection {
  const params = new URLSearchParams(search);
  const code = params.get("item")?.trim();
  if (code) return { kind: "item", code: code.toUpperCase() };
  const value = params.get("category")?.trim();
  return value ? { kind: "category", value } : { kind: "none" };
}

export const itemHref = (code: string) => "/food?item=" + encodeURIComponent(code);
export const categoryHref = (value: string) => "/food?category=" + encodeURIComponent(value);

// Mirror the search syntax of /rescue and /orders (src/search-query.ts).
function term(field: string, value: string) {
  if (/^[^\s"']+$/.test(value)) return field + ":" + value;
  if (!value.includes('"')) return field + ':"' + value + '"';
  if (!value.includes("'")) return field + ":'" + value + "'";
  return "";
}
const search = (path: string, ...terms: string[]) =>
  terms.every(Boolean) ? path + "?q=" + encodeURIComponent(terms.join(" ")) : "";
export const rescueSearch = (field: string, value: string) => search("/rescue", term(field, value));
export const ordersSearch = (...pairs: [string, string][]) =>
  search("/orders", ...pairs.map(([field, value]) => term(field, value)));

/** Counts one quantity column, keeping blank cells apart from zero. */
export interface Column {
  cases: number;
  filled: number;
  blank: number;
}
const column = (rows: readonly Row[], key: string): Column => {
  let cases = 0,
    filled = 0;
  for (const row of rows)
    if (/^\d+$/.test(row[key] ?? "")) {
      cases += Number(row[key]);
      filled += 1;
    }
  return { cases, filled, blank: rows.length - filled };
};

export interface OrderLine {
  order: string;
  partner: string;
  date: string;
  status: string;
  mode: string;
  scheduled: boolean;
  ordered: string;
  released: string;
  picked: string;
  result: string;
  reason: string;
  stage: string;
}
export interface LineSummary {
  lines: OrderLine[];
  orders: number;
  agencies: number;
  ordered: Column;
  released: Column;
  picked: Column;
  statuses: [string, number][];
  results: [string, number][];
  scheduled: number;
  pickups: number;
}
function tally(values: string[]) {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts];
}
function summarize(rows: { input: Input; line: Row }[]): LineSummary {
  const lines = rows
    .map(({ input: { order, delivery }, line }): OrderLine => ({
      order: order.order_no,
      partner: order.partner_id,
      date: order.requested_date,
      status: order.status,
      mode: order.delivery_or_pickup,
      scheduled: Boolean(delivery),
      ordered: line.cases_ordered,
      released: line.cases_released,
      picked: line.cases_picked,
      result: line.line_result,
      reason: line.removal_reason,
      stage: describe(line).stage,
    }))
    .toSorted((a, b) => a.date.localeCompare(b.date) || a.order.localeCompare(b.order));
  const raw = rows.map((r) => r.line);
  const orders = new Map(rows.map(({ input }) => [input.order.order_no, input]));
  return {
    lines,
    orders: orders.size,
    agencies: new Set(rows.map(({ input }) => input.order.partner_id)).size,
    ordered: column(raw, "cases_ordered"),
    released: column(raw, "cases_released"),
    picked: column(raw, "cases_picked"),
    statuses: tally([...orders.values()].map((i) => i.order.status)),
    results: tally(raw.flatMap((l) => (l.line_result ? [l.line_result] : []))),
    scheduled: [...orders.values()].filter((i) => i.delivery).length,
    pickups: [...orders.values()].filter((i) => i.order.delivery_or_pickup === "Pickup").length,
  };
}

export interface LocalOffer {
  id: string;
  partner: string;
  date: string;
  status: Offer["status"];
  cases: number;
  accepted: number;
  held: number;
  transport: string;
}
export interface Destination extends Pick<
  Match,
  "storageKey" | "availabilityKey" | "transportInfo"
> {
  partner: string;
  type: string;
  town: string;
  date: string;
  time: string;
  event: string;
  storage: string;
  availability: string;
  transport: string;
  cases: number;
  pastOrders: number;
  orders: string;
}
export interface Item {
  code: string;
  name: string;
  original: string;
  category: string;
  storage: string;
  pack: string;
  listing: Listing | undefined;
  pallets: { lots: Lot[]; onHand: number; openOrders: number; free: number; count: number };
  /** Free pallet cases after this browser's offer holds, by date priority. */
  near: { today: number; soon: number; check: number; later: number };
  history: LineSummary;
  current: LineSummary;
  local: LocalOffer[];
  destinations: Destination[];
  review: number;
  rescue: string;
  orders: string;
}

const priorities = ["today", "soon", "check", "later"] as const;

interface FoodIndex {
  listingByCode: Map<string, Listing>;
  palletsByCode: Map<string, Pallet[]>;
  palletItemCode: Map<string, string>;
  rowsByCode: Map<string, { input: Input; line: Row }[]>;
  baseLots?: { all: readonly Lot[]; byCode: Map<string, Lot[]> };
}
const foodIndex = new WeakMap<FoodData, FoodIndex>();
const EMPTY_PALLETS: readonly Pallet[] = [];
const EMPTY_ROWS: readonly { input: Input; line: Row }[] = [];
const EMPTY_LOTS: readonly Lot[] = [];

function groupLotsByCode(all: readonly Lot[]): Map<string, Lot[]> {
  const byCode = new Map<string, Lot[]>();
  for (const lot of all) {
    let list = byCode.get(lot.p.item_code);
    if (!list) {
      list = [];
      byCode.set(lot.p.item_code, list);
    }
    list.push(lot);
  }
  return byCode;
}

function indexFor(data: FoodData): FoodIndex {
  let idx = foodIndex.get(data);
  if (idx) return idx;
  const listingByCode = new Map<string, Listing>();
  for (const o of data.offers) {
    if (!listingByCode.has(o.item_code)) listingByCode.set(o.item_code, o);
  }
  const palletsByCode = new Map<string, Pallet[]>();
  const palletItemCode = new Map<string, string>();
  for (const p of data.pallets) {
    palletItemCode.set(p.pallet_id, p.item_code);
    let list = palletsByCode.get(p.item_code);
    if (!list) {
      list = [];
      palletsByCode.set(p.item_code, list);
    }
    list.push(p);
  }
  const rowsByCode = new Map<string, { input: Input; line: Row }[]>();
  for (const input of data.orders) {
    for (const line of input.lines) {
      let list = rowsByCode.get(line.item_code);
      if (!list) {
        list = [];
        rowsByCode.set(line.item_code, list);
      }
      list.push({ input, line });
    }
  }
  idx = { listingByCode, palletsByCode, palletItemCode, rowsByCode };
  foodIndex.set(data, idx);
  return idx;
}

function baseLotsFor(data: FoodData, idx: FoodIndex) {
  if (!idx.baseLots) {
    const all = morning(data);
    idx.baseLots = { all, byCode: groupLotsByCode(all) };
  }
  return idx.baseLots;
}

function offersFor(idx: FoodIndex, code: string, local: readonly Offer[]): LocalOffer[] {
  if (!local.length) return [];
  const items = idx.palletItemCode;
  return local.flatMap((o) => {
    if (!(o.picks ?? [o]).some((pick) => items.get(pick.palletId) === code)) return [];
    const [partner, date] = o.matchId.split("/");
    return [
      {
        id: o.id,
        partner,
        date,
        status: o.status,
        cases: o.cases,
        accepted: o.accepted,
        held: heldPicks(o).reduce((sum, pick) => sum + pick.cases, 0),
        transport: o.transport,
      },
    ];
  });
}

const isPast = (input: Input) => input.order.requested_date < TODAY;

function buildItem(
  data: FoodData,
  idx: FoodIndex,
  code: string,
  local: readonly Offer[],
  precomputedLots?: readonly Lot[],
): Item | undefined {
  const listing = idx.listingByCode.get(code);
  const pallets = idx.palletsByCode.get(code) ?? EMPTY_PALLETS;
  const rows = idx.rowsByCode.get(code) ?? EMPTY_ROWS;
  const first = listing ?? pallets[0];
  if (!first && !rows.length) return;
  const original = listing?.description ?? pallets[0]?.item_description ?? rows[0].line.description;
  const storage = listing?.storage ?? pallets[0]?.storage ?? rows[0].line.storage;
  const product = products.get(code);
  const known = product && product.original === original && product.storage === storage;
  const group = listing?.category ?? pallets[0]?.category ?? (known ? product.category : "");
  const lots = precomputedLots
    ? [...precomputedLots]
    : local.length
      ? morning(data, local).filter((l) => l.p.item_code === code)
      : [...(baseLotsFor(data, idx).byCode.get(code) ?? EMPTY_LOTS)];
  const near = { today: 0, soon: 0, check: 0, later: 0 };
  for (const lot of lots) near[lot.priority] += lot.remaining;
  const groups = foods(lots);
  const ordered = new Map<string, Set<string>>();
  for (const { input } of rows)
    ordered.set(
      input.order.partner_id,
      (ordered.get(input.order.partner_id) ?? new Set()).add(input.order.order_no),
    );
  const destinations = groups.flatMap((food) =>
    foodMatches(data, food, local).map((m): Destination => {
      const past = ordered.get(m.partner.partner_id)?.size ?? 0;
      return {
        partner: m.partner.partner_id,
        type: m.partner.type,
        town: m.partner.town,
        date: m.event.date,
        time: m.event.food_drop_time || m.event.start_time,
        event: m.event.distribution_type,
        storageKey: m.storageKey,
        availabilityKey: m.availabilityKey,
        transportInfo: m.transportInfo,
        storage: m.storage,
        availability: m.availability,
        transport: m.transport,
        cases: availableFor(food, m),
        pastOrders: past,
        orders: past
          ? ordersSearch(["agency", m.partner.partner_id], ["item", lineName(rows)])
          : "",
      };
    }),
  );
  const sum = (key: "cases_on_hand" | "cases_on_open_orders") =>
    pallets.reduce((total, p) => total + Number(p[key]), 0);
  return {
    code,
    name: known ? product.name : original,
    original,
    category: group,
    storage,
    pack: listing?.packing ?? "",
    listing,
    pallets: {
      lots,
      count: pallets.length,
      onHand: sum("cases_on_hand"),
      openOrders: sum("cases_on_open_orders"),
      free: lots.reduce((total, l) => total + l.free, 0),
    },
    near,
    history: summarize(rows.filter((r) => isPast(r.input))),
    current: summarize(rows.filter((r) => !isPast(r.input))),
    local: offersFor(idx, code, local),
    destinations,
    review: groups.reduce((total, food) => total + food.review, 0),
    rescue: lots.length ? rescueSearch("food", lots[0].name) : "",
    orders: rows.length ? ordersSearch(["item", lineName(rows)]) : "",
  };
}

/** Returns undefined when no export mentions the code. */
export function item(data: FoodData, code: string, local: readonly Offer[] = []): Item | undefined {
  return buildItem(data, indexFor(data), code, local);
}
// /orders searches the displayed line name, which comes from the same catalog check.
const lineName = (rows: readonly { line: Row }[]) => describe(rows[0].line).description;

export interface CategoryRow {
  original: string;
  code: string;
  name: string;
  storage: string;
  listed: string;
  free: number;
  near: number;
  review: number;
  open: number;
  picked: number;
  destinations: number;
  offers: number;
}
export interface Category {
  value: string;
  items: CategoryRow[];
  rescue: string;
}

export function categories(data: FoodData) {
  const counts = new Map<string, Set<string>>();
  for (const row of [...data.offers, ...data.pallets])
    counts.set(row.category, (counts.get(row.category) ?? new Set()).add(row.item_code));
  return [...counts]
    .map(([value, codes]) => ({ value, items: codes.size }))
    .toSorted((a, b) => a.value.localeCompare(b.value));
}

/** Ranks items by cases that need a decision soonest, then by open requests. */
export function category(
  data: FoodData,
  value: string,
  local: readonly Offer[] = [],
): Category | undefined {
  const wanted = value.toLowerCase();
  const codes = new Set<string>();
  let canonical = "";
  for (const o of data.offers) {
    if (o.category.toLowerCase() === wanted) {
      if (!canonical) canonical = o.category;
      codes.add(o.item_code);
    }
  }
  for (const p of data.pallets) {
    if (p.category.toLowerCase() === wanted) {
      if (!canonical) canonical = p.category;
      codes.add(p.item_code);
    }
  }
  if (!codes.size) return;
  const idx = indexFor(data);
  const allLots = local.length ? morning(data, local) : baseLotsFor(data, idx).all;
  const lotsByCode = local.length ? groupLotsByCode(allLots) : baseLotsFor(data, idx).byCode;
  const items = [...codes]
    .flatMap((code) => {
      const it = buildItem(data, idx, code, local, lotsByCode.get(code) ?? EMPTY_LOTS);
      if (!it) return [];
      return [
        {
          code,
          name: it.name,
          original: it.original,
          storage: it.storage,
          listed: it.listing?.cases_available ?? "",
          free: it.pallets.free,
          near: it.near.today + it.near.soon,
          review: it.review,
          open: it.current.ordered.cases,
          picked: it.history.picked.cases,
          destinations: new Set(it.destinations.map((d) => d.partner)).size,
          offers: it.local.length,
        },
      ];
    })
    .toSorted(
      (a, b) =>
        b.near - a.near ||
        b.open - a.open ||
        b.free - a.free ||
        a.name.localeCompare(b.name) ||
        a.code.localeCompare(b.code),
    );
  const rescue = allLots.some((l) => l.remaining > 0 && l.p.category.toLowerCase() === wanted)
    ? rescueSearch("category", canonical)
    : "";
  return { value: canonical, items, rescue };
}

export const priorityLabel: Record<(typeof priorities)[number], string> = {
  today: "Today or tomorrow",
  soon: "Within 3 days",
  check: "Date needs staff review",
  later: "Later",
};
export { priorities, TODAY };
