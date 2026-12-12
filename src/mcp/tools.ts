// The explicit read-only allowlist behind both the MCP server and the in-app
// chat adapter. Every input is a closed Effect Schema with bounded values, and
// every result is IDs, codes and case totals. No writes, sends or approvals.
import { Match, Schema as S } from "effect";
import { bucket, compareAttention, orderTown, pickedConflict, type Order } from "../queue.ts";
import { foodMatches, foods, morning, type Match as FoodMatch } from "../rescue.ts";
import { clip, type DeskDataset, type DeskOrder } from "./data.ts";

const query = S.optionalKey(S.String.check(S.isMaxLength(64), S.isPattern(/^[A-Za-z0-9 ._-]*$/)));
const town = S.optionalKey(S.String.check(S.isMaxLength(64), S.isPattern(/^[A-Za-z .'-]+$/)));
const limit = S.optionalKey(S.Int.check(S.isBetween({ minimum: 1, maximum: 20 })));
const storage = S.optionalKey(S.Literals(["Frozen", "Refrigerated", "Dry"]));

export const deskGroups = ["on_hold", "awaiting_schedule", "ready_to_approve", "all"] as const;
const group = S.optionalKey(S.Literals(deskGroups));
const itemCode = S.String.check(S.isPattern(/^[A-Z]\d{4}$/));

export const OrdersSearchInput = S.Struct({ query, town, group, limit });
export const OrdersByTownInput = S.Struct({
  limit: S.optionalKey(S.Int.check(S.isBetween({ minimum: 1, maximum: 30 }))),
});
export const FoodInventoryInput = S.Struct({ storage, limit });
export const FoodDestinationsInput = S.Struct({ itemCode, storage, limit });

export const OrdersSearchResult = S.Struct({
  revision: S.String,
  asOf: S.String,
  totalMatching: S.Int,
  returned: S.Int,
  truncated: S.Boolean,
  orders: S.Array(
    S.Struct({
      id: S.String,
      partnerId: S.String,
      town: S.String,
      date: S.String,
      mode: S.String,
      exportStatus: S.String,
      queueGroup: S.String,
      holdCodes: S.Array(S.String),
      holdCodesTruncated: S.Boolean,
      pickedFrozenCases: S.Int,
    }),
  ),
  notice: S.String,
});
export type OrdersSearch = typeof OrdersSearchResult.Type;

export const OrdersByTownResult = S.Struct({
  revision: S.String,
  asOf: S.String,
  totalOrders: S.Int,
  townCount: S.Int,
  totals: S.Struct({
    onHold: S.Int,
    awaitingSchedule: S.Int,
    readyToApprove: S.Int,
  }),
  towns: S.Array(
    S.Struct({
      town: S.String,
      orders: S.Int,
      onHold: S.Int,
      awaitingSchedule: S.Int,
      readyToApprove: S.Int,
    }),
  ),
  truncated: S.Boolean,
  notice: S.String,
});
export type OrdersByTown = typeof OrdersByTownResult.Type;

export const FoodInventoryResult = S.Struct({
  revision: S.String,
  asOf: S.String,
  groups: S.Int,
  offerableCases: S.Int,
  reviewCases: S.Int,
  foods: S.Array(
    S.Struct({
      itemCode: S.String,
      description: S.String,
      storage: S.String,
      lotCount: S.Int,
      offerableCases: S.Int,
      reviewCases: S.Int,
      dateBasesTruncated: S.Boolean,
      dateBases: S.Array(S.Struct({ basis: S.String, days: S.NullOr(S.Int), cases: S.Int })),
    }),
  ),
  truncated: S.Boolean,
  notice: S.String,
});
export type FoodInventory = typeof FoodInventoryResult.Type;

export const FoodDestinationsResult = S.Struct({
  revision: S.String,
  asOf: S.String,
  found: S.Boolean,
  itemCode: S.String,
  storage: S.NullOr(S.String),
  total: S.Int,
  returned: S.Int,
  truncated: S.Boolean,
  offersVisible: S.Boolean,
  destinations: S.Array(
    S.Struct({
      matchId: S.String,
      partnerId: S.String,
      town: S.String,
      date: S.String,
      distributionType: S.String,
      startTime: S.String,
      availability: S.String,
      storage: S.String,
      transport: S.String,
      review: S.String,
    }),
  ),
  notice: S.String,
});
export type FoodDestinations = typeof FoodDestinationsResult.Type;

const groupLabel = Match.type<number>().pipe(
  Match.when(0, () => "On hold"),
  Match.when(1, () => "Awaiting schedule"),
  Match.when(2, () => "Ready to approve"),
  Match.orElse(() => "Approved"),
);

const groupKey = Match.type<number>().pipe(
  Match.when(0, () => "on_hold"),
  Match.when(1, () => "awaiting_schedule"),
  Match.when(2, () => "ready_to_approve"),
  Match.orElse(() => "all"),
);

const asQueueOrder = (order: DeskOrder): Order => ({
  id: order.id,
  partner: order.partnerId,
  date: order.date,
  status: order.status,
  mode: order.mode,
  time: "",
  window: "",
  comment: "",
  approved: false,
  flags: order.holdCodes.map((code) => ({ code, reason: "", action: "" })),
  lines: order.lines.map((line) => ({
    code: line.itemCode,
    description: line.description,
    original: "",
    storage: line.storage,
    pack: "",
    quantity: line.quantity,
    ordered: line.ordered,
    stage: line.stage,
    contentsUnknown: false,
    overLimit: "",
  })),
});

const orderBucket = (order: DeskOrder) => bucket(asQueueOrder(order));
const orderTownName = (order: DeskOrder) => orderTown(asQueueOrder(order)) || "Unknown";

const matchesQuery = (order: DeskOrder, words: readonly string[]) => {
  const text = [
    order.id,
    order.partnerId,
    orderTownName(order),
    order.date,
    order.mode,
    order.status,
    groupLabel(orderBucket(order)),
    ...order.holdCodes,
  ]
    .join(" ")
    .toLowerCase();
  return words.every((word) => text.includes(word));
};

export function runOrdersSearch(
  data: DeskDataset,
  input: typeof OrdersSearchInput.Type,
): OrdersSearch {
  const words = (input.query ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const townFilter = input.town?.trim().toLowerCase();
  const matching = data.orders.filter((order) => {
    if (input.group && input.group !== "all" && groupKey(orderBucket(order)) !== input.group)
      return false;
    if (townFilter && orderTownName(order).toLowerCase() !== townFilter) return false;
    return matchesQuery(order, words);
  });
  const ranked = matching.toSorted((a, b) => compareAttention(asQueueOrder(a), asQueueOrder(b)));
  const rows = ranked.slice(0, input.limit ?? 10);
  return {
    revision: clip(data.revision),
    asOf: clip(data.asOf, 32),
    totalMatching: matching.length,
    returned: rows.length,
    truncated: rows.length < matching.length,
    orders: rows.map((order) => ({
      id: clip(order.id, 40),
      partnerId: clip(order.partnerId, 40),
      town: clip(orderTownName(order), 40),
      date: clip(order.date, 20),
      mode: clip(order.mode, 20),
      exportStatus: clip(order.status, 20),
      queueGroup: groupLabel(orderBucket(order)),
      holdCodesTruncated: order.holdCodes.length > 20,
      holdCodes: order.holdCodes.slice(0, 20).map((code) => clip(code, 40)),
      pickedFrozenCases: pickedConflict(asQueueOrder(order)),
    })),
    notice:
      "Read-only export view. Queue groups come from hold codes; staff confirm holds, quantities and next steps. Nothing was sent or approved.",
  };
}

export function runOrdersByTown(
  data: DeskDataset,
  input: typeof OrdersByTownInput.Type,
): OrdersByTown {
  const towns = new Map<
    string,
    { orders: number; onHold: number; awaitingSchedule: number; readyToApprove: number }
  >();
  const total = { onHold: 0, awaitingSchedule: 0, readyToApprove: 0 };
  for (const order of data.orders) {
    const name = orderTownName(order);
    const value = towns.get(name) ?? {
      orders: 0,
      onHold: 0,
      awaitingSchedule: 0,
      readyToApprove: 0,
    };
    value.orders += 1;
    const bucketValue = orderBucket(order);
    if (bucketValue === 0) {
      value.onHold += 1;
      total.onHold += 1;
    } else if (bucketValue === 1) {
      value.awaitingSchedule += 1;
      total.awaitingSchedule += 1;
    } else if (bucketValue === 2) {
      value.readyToApprove += 1;
      total.readyToApprove += 1;
    }
    towns.set(name, value);
  }
  const rows = [...towns.entries()]
    .toSorted((a, b) => b[1].orders - a[1].orders || a[0].localeCompare(b[0]))
    .slice(0, input.limit ?? 10)
    .map(([name, value]) => ({
      town: clip(name, 40),
      orders: value.orders,
      onHold: value.onHold,
      awaitingSchedule: value.awaitingSchedule,
      readyToApprove: value.readyToApprove,
    }));
  return {
    revision: clip(data.revision),
    asOf: clip(data.asOf, 32),
    totalOrders: data.orders.length,
    townCount: towns.size,
    totals: total,
    towns: rows,
    truncated: rows.length < towns.size,
    notice:
      "Town comes from the partner directory, not a delivery address. Counts show export hold codes; they do not record staff approval.",
  };
}

export function runFoodInventory(
  data: DeskDataset,
  input: typeof FoodInventoryInput.Type,
): FoodInventory {
  const groups = foods(morning(data));
  const filtered = input.storage
    ? groups.filter((food) => food.lots[0]?.p.storage === input.storage)
    : groups;
  const offerableCases = filtered.reduce((sum, food) => sum + food.remaining, 0);
  const reviewCases = filtered.reduce((sum, food) => sum + food.review, 0);
  const rows = filtered
    .toSorted(
      (a, b) =>
        b.remaining - a.remaining ||
        (a.lots[0]?.p.item_code ?? "").localeCompare(b.lots[0]?.p.item_code ?? ""),
    )
    .slice(0, input.limit ?? 10)
    .map((food) => {
      const lot = food.lots[0];
      return {
        itemCode: clip(lot.p.item_code, 20),
        description: clip(lot.name, 96),
        storage: clip(lot.p.storage, 20),
        lotCount: food.lots.length,
        offerableCases: food.remaining,
        reviewCases: food.review,
        dateBasesTruncated: food.dates.length > 20,
        dateBases: food.dates.slice(0, 20).map((date) => ({
          basis: clip(date.basis, 96),
          days: date.days,
          cases: date.remaining,
        })),
      };
    });
  return {
    revision: clip(data.revision),
    asOf: clip(data.asOf, 32),
    groups: filtered.length,
    offerableCases,
    reviewCases,
    foods: rows,
    truncated: rows.length < filtered.length,
    notice:
      "Quantities are free cases from the pallet export. Review cases have no usable label date or a past date; that is not a food-safety decision.",
  };
}

const transportPlan = (data: DeskDataset, match: FoodMatch) => {
  if (match.event.distribution_type === "Mobile market")
    return "Confirm drop time and truck space with Transportation.";
  const sheet = data.deliveries.some(
    (stop) =>
      stop.who === match.partner.partner_id &&
      stop.date === match.event.date &&
      stop.stop_type === "Delivery",
  );
  if (sheet) return "Delivery sheet on file. Confirm the arrival window and truck space.";
  if (match.partner.gets_food_by === "Pickup at MCFB dock")
    return "Usually picks up at the dock. Confirm the pickup time.";
  return "No matching delivery sheet. Arrange transport.";
};

export function runFoodDestinations(
  data: DeskDataset,
  input: typeof FoodDestinationsInput.Type,
): FoodDestinations {
  const groups = foods(morning(data)).filter(
    (food) =>
      food.lots[0]?.p.item_code === input.itemCode &&
      (!input.storage || food.lots[0]?.p.storage === input.storage),
  );
  const seen = new Set<string>();
  const destinations: Array<FoodDestinations["destinations"][number]> = [];
  for (const food of groups) {
    for (const match of foodMatches(data, food, [])) {
      const key = match.id + "/" + match.storage;
      if (seen.has(key)) continue;
      seen.add(key);
      destinations.push({
        matchId: clip(match.id, 80),
        partnerId: clip(match.partner.partner_id, 40),
        town: clip(match.partner.town, 40),
        date: clip(match.event.date, 20),
        distributionType: clip(match.event.distribution_type, 40),
        startTime: clip(match.event.start_time, 20),
        availability: clip(match.availability, 96),
        storage: clip(match.storage, 96),
        transport: transportPlan(data, match),
        review: "Staff confirm quantity, food safety and transport.",
      });
    }
  }
  // Keep the shared rescue ranking, including same-day interest and drop time.
  const ranked = destinations;
  const rows = ranked.slice(0, input.limit ?? 10);
  return {
    revision: clip(data.revision),
    asOf: clip(data.asOf, 32),
    found: ranked.length > 0,
    itemCode: input.itemCode,
    storage: input.storage ?? null,
    total: ranked.length,
    returned: rows.length,
    truncated: rows.length < ranked.length,
    offersVisible: false,
    destinations: rows,
    notice:
      "Candidate destinations from the export and calendar for staff review. No offer was created, reserved or sent. Browser-local offers are not visible to this read-only server.",
  };
}

export const deskToolCatalog = [
  {
    name: "desk_orders_search",
    description:
      "Search open order records by order ID, partner ID, town, date, mode, export status or hold code. Returns at most 20 bounded order summaries.",
    arguments: ["query", "town", "group", "limit"],
  },
  {
    name: "desk_orders_by_town",
    description:
      "Count orders and queue groups by partner-directory town. Returns totals and at most 30 towns.",
    arguments: ["limit"],
  },
  {
    name: "desk_food_inventory",
    description:
      "Summarize free pallet cases as food groups, with offerable and review case totals and date bases. Returns at most 20 groups.",
    arguments: ["storage", "limit"],
  },
  {
    name: "desk_food_destinations",
    description:
      "List candidate partner destinations for one item code using the shared eligibility rules. Advisory only; no offer is created or sent.",
    arguments: ["itemCode", "storage", "limit"],
  },
] as const;

export type DeskToolName = (typeof deskToolCatalog)[number]["name"];
