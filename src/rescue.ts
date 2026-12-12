import { rescue as r } from "./i18n/rescue.ts";
import { rescueDraft } from "./i18n/templates.ts";
import { Result, Schema as S } from "effect";
import type { PalletRow, PartnerRow, DistributionRow, StopRow } from "./exports.ts";
import catalog from "../sample/catalog.json" with { type: "json" };

export type Pallet = typeof PalletRow.Type;
export type Partner = typeof PartnerRow.Type;
export type Distribution = typeof DistributionRow.Type;
export type Delivery = typeof StopRow.Type;
export interface Data {
  pallets: readonly Pallet[];
  partners: readonly Partner[];
  calendar: readonly Distribution[];
  deliveries: readonly Delivery[];
}

export const TODAY = "2026-12-11";
const TOMORROW = "2026-12-12";
const products = new Map(Object.entries(catalog));
export interface Lot {
  p: Pallet;
  name: string;
  free: number;
  remaining: number;
  days: number | null;
  basis: string;
  priority: "today" | "soon" | "check" | "later";
}
export interface Match {
  id: string;
  partner: Partner;
  event: Distribution;
  storageKey: "marketSpace" | "freezerListed" | "coolerListed" | "dryListed";
  availabilityKey: "nextDay" | "sameDayInterest" | "callFirst" | "sameDayUnknown";
  transportInfo: TransportInfo;
  storage: string;
  availability: string;
  transport: string;
}

const ProblemSchema = S.Union([
  S.Struct({
    code: S.Literals([
      "chooseCount",
      "chooseOnce",
      "positiveCases",
      "verifyBatch",
      "reviewPallets",
      "reviewMessages",
      "verifyOffer",
      "offerMissing",
      "alreadyRecorded",
      "wholeCount",
      "beforePrinting",
      "invalidQuantities",
      "eligiblePallets",
      "oneFood",
      "inconsistentAllocation",
      "alreadyOffered",
      "invalidFormat",
      "unexpectedId",
      "inconsistentState",
    ]),
  }),
  S.Struct({ code: S.Literal("insufficientCases"), partnerId: S.String }),
]);
type Problem = typeof ProblemSchema.Type;
export class InvalidOffer extends S.TaggedError<InvalidOffer, { readonly brand: unique symbol }>()(
  "InvalidOffer",
  {
    message: S.String,
    problem: ProblemSchema,
  },
) {}
export const isInvalidOffer = S.is(InvalidOffer);
const invalid = (code: Exclude<Problem["code"], "insufficientCases">) =>
  new InvalidOffer({ message: r[code].en, problem: { code } });

const PickSchema = S.Struct({ palletId: S.NonEmptyString, cases: S.Int });
type Pull = typeof PickSchema.Type;
export const OfferSchema = S.Struct({
  // Older browser records used only palletId. Keep it as the first pull.
  language: S.optionalKey(S.Literals(["en", "es"])),
  picks: S.optionalKey(S.Array(PickSchema)),
  id: S.NonEmptyString,
  palletId: S.NonEmptyString,
  matchId: S.NonEmptyString,
  cases: S.Int,
  text: S.NonEmptyString,
  status: S.Literals(["pending", "accepted", "declined", "ready"]),
  accepted: S.Int,
  transport: S.String,
});
const decodeOffers = S.decodeUnknownResult(S.Array(OfferSchema));
export type Offer = typeof OfferSchema.Type;
interface Request {
  matchId: string;
  cases: number;
}
export type Action =
  | {
      type: "approveBatch";
      palletIds: readonly string[];
      requests: readonly (Request & { text: string; language?: "en" | "es" })[];
      checked: boolean;
    }
  | {
      type: "approve";
      palletId: string;
      matchId: string;
      cases: number;
      text: string;
      checked: boolean;
    }
  | { type: "reply"; id: string; accepted: number }
  | { type: "handoff"; id: string; transport: string; checked: boolean };

// The date is a prioritization signal. A donation date can survive sorting,
// so it cannot tell us how long the newly made product will last.
function dateSignal(p: Pallet): Pick<Lot, "days" | "basis" | "priority"> {
  let days: number | null = null;
  let basis = "No label or estimate · staff review";
  if (p.date_on_label) {
    const date = Date.parse(p.date_on_label);
    if (Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === p.date_on_label) {
      days = (date - Date.parse(TODAY)) / 86400000;
      basis = "Label · " + p.date_on_label;
    } else basis = "Unrecognized label date · staff review";
  } else if (
    p.est_basis === "category shelf life (our estimate)" &&
    /^-?\d+$/.test(p.est_days_left)
  ) {
    days = Number(p.est_days_left);
    basis = "Category estimate · verify label";
  }
  const priority =
    days === null || days < 0 ? "check" : days <= 1 ? "today" : days <= 3 ? "soon" : "later";
  return { days, basis, priority };
}
const priorityOrder = { today: 0, soon: 1, check: 2, later: 3 };
export function morning(data: Data, offers: readonly Offer[] = []): Lot[] {
  const reserved = new Map<string, number>();
  for (const o of offers) {
    for (const { palletId, cases } of heldPicks(o)) {
      reserved.set(palletId, (reserved.get(palletId) ?? 0) + cases);
    }
  }
  const lots: Lot[] = [];
  for (const p of data.pallets) {
    const free = Number(p.cases_on_hand) - Number(p.cases_on_open_orders);
    if (!Number.isSafeInteger(free) || free <= 0) continue;
    const product = products.get(p.item_code);
    const name =
      product?.original === p.item_description && product.storage === p.storage
        ? product.name
        : p.item_description;
    lots.push({
      p,
      name,
      free,
      remaining: free - (reserved.get(p.pallet_id) ?? 0),
      ...dateSignal(p),
    });
  }
  return lots.toSorted(
    (a, b) =>
      priorityOrder[a.priority] - priorityOrder[b.priority] ||
      (a.days ?? Infinity) - (b.days ?? Infinity) ||
      Number(!a.p.date_on_label) - Number(!b.p.date_on_label) ||
      b.free - a.free ||
      a.p.pallet_id.localeCompare(b.p.pallet_id),
  );
}

type TransportInfo =
  | { code: "plannedDrop"; time: string }
  | { code: "deliveryWindow"; window: string; driverNote: boolean }
  | { code: "dockPickup" | "noDeliverySheet" };
export function transportNote(info: TransportInfo, language: "en" | "es"): string {
  switch (info.code) {
    case "plannedDrop":
      return r.plannedDrop[language](info.time);
    case "deliveryWindow":
      return r.deliveryWindow[language](info.window, info.driverNote);
    case "dockPickup":
      return r.dockPickup[language];
    case "noDeliverySheet":
      return r.noDeliverySheet[language];
    default: {
      const _: never = info;
      return _;
    }
  }
}
interface DataIndex {
  partners: Map<string, Partner>;
  deliveries: Map<string, Delivery[]>;
  pallets: Map<string, Pallet>;
  activeEvents: Distribution[];
  matches: Map<string, readonly Match[]>;
  matchIds: Map<string, ReadonlySet<string>>;
}
const dataIndex = new WeakMap<Data, DataIndex>();
const EMPTY_MATCHES: readonly Match[] = Object.freeze([]);
const EMPTY_DELIVERIES: readonly Delivery[] = Object.freeze([]);

function indexFor(data: Data): DataIndex {
  let idx = dataIndex.get(data);
  if (idx) return idx;
  const partners = new Map<string, Partner>();
  for (const p of data.partners) partners.set(p.partner_id, p);
  const deliveries = new Map<string, Delivery[]>();
  for (const d of data.deliveries) {
    if (d.stop_type !== "Delivery") continue;
    const k = d.who + "\0" + d.date;
    let list = deliveries.get(k);
    if (!list) {
      list = [];
      deliveries.set(k, list);
    }
    list.push(d);
  }
  const pallets = new Map<string, Pallet>();
  for (const p of data.pallets) {
    if (!pallets.has(p.pallet_id)) pallets.set(p.pallet_id, p);
  }
  const activeEvents = data.calendar.filter(
    (event) => event.cancelled !== "yes" && (event.date === TODAY || event.date === TOMORROW),
  );
  idx = {
    partners,
    deliveries,
    pallets,
    activeEvents,
    matches: new Map(),
    matchIds: new Map(),
  };
  dataIndex.set(data, idx);
  return idx;
}

function transportDetails(idx: DataIndex, partner: Partner, event: Distribution): TransportInfo {
  if (event.distribution_type === "Mobile market")
    return { code: "plannedDrop", time: event.food_drop_time };
  const stops = idx.deliveries.get(partner.partner_id + "\0" + event.date) ?? EMPTY_DELIVERIES;
  if (stops.length)
    return {
      code: "deliveryWindow",
      window: stops.map((d) => d.window_given).join(", "),
      driverNote: stops.some((d) => !!d.handwritten_note),
    };
  return {
    code: partner.gets_food_by === "Pickup at MCFB dock" ? "dockPickup" : "noDeliverySheet",
  };
}
const eventKey = (event: Distribution) =>
  [event.partner_id, event.date, event.start_time].join("/");

// Follow-ups are ordered by the planned drop or distribution, never by an
// assumed delivery time. Closed records stay available below the open work.
export function offerQueue(data: Data, offers: readonly Offer[]) {
  if (!offers.length) return { transport: [], reply: [], history: [] };
  const slots = new Map(
    data.calendar.map((event) => [
      eventKey(event),
      event.date + " " + (event.food_drop_time || event.start_time),
    ]),
  );
  // Every stored offer was validated against this calendar; "" only guards a missing slot.
  const slot = (o: Offer) => slots.get(o.matchId) ?? "";
  const upcoming = (status: "accepted" | "pending") =>
    offers.filter((o) => o.status === status).toSorted((a, b) => slot(a).localeCompare(slot(b)));
  const transport = upcoming("accepted");
  const reply = upcoming("pending");
  const closed = offers.filter((o) => o.status === "ready" || o.status === "declined").toReversed();
  return { transport, reply, history: [...transport, ...reply, ...closed] };
}

const matchCacheKey = (lot: Lot) => `${lot.p.storage}\0${lot.days === 0 ? 1 : 0}`;

function cachedMatches(data: Data, lot: Lot): readonly Match[] {
  if (lot.priority === "check") return EMPTY_MATCHES;
  const idx = indexFor(data);
  const key = matchCacheKey(lot);
  const cached = idx.matches.get(key);
  if (cached) return cached;
  const storage = lot.p.storage;
  const sameDayOnly = lot.days === 0;
  const cold = storage !== "Dry";
  const list: Match[] = [];
  for (const event of idx.activeEvents) {
    const today = event.date === TODAY;
    if (!today && sameDayOnly) continue;
    const partner = idx.partners.get(event.partner_id);
    if (!partner) continue;
    const mobile = event.distribution_type === "Mobile market";
    const signal = partner.can_take_same_day_offer;
    if (today && signal === "no") continue;
    if (storage === "Refrigerated" && partner.has_cooler !== "yes") continue;
    if (storage === "Frozen" && partner.has_freezer !== "yes") continue;
    if (
      cold
        ? Number(partner.cold_storage_pallets) <= 0
        : !mobile && Number(partner.dry_storage_pallets) <= 0
    )
      continue;
    const storageKey = mobile
      ? "marketSpace"
      : storage === "Frozen"
        ? "freezerListed"
        : cold
          ? "coolerListed"
          : "dryListed";
    const availabilityKey = !today
      ? "nextDay"
      : signal === "yes"
        ? "sameDayInterest"
        : signal === "call first"
          ? "callFirst"
          : "sameDayUnknown";
    const transportInfo = transportDetails(idx, partner, event);
    list.push({
      id: eventKey(event),
      event,
      partner,
      storageKey,
      availabilityKey,
      transportInfo,
      storage: r[storageKey].en,
      availability: r[availabilityKey].en,
      transport: transportNote(transportInfo, "en"),
    });
  }
  // Prefer today's distributions, positive sample signals, then a longer
  // coordination window. Household counts are not a capacity conversion.
  const sorted = Object.freeze(
    list.toSorted(
      (a, b) =>
        a.event.date.localeCompare(b.event.date) ||
        (a.event.date === TODAY
          ? Number(b.partner.can_take_same_day_offer === "yes") -
            Number(a.partner.can_take_same_day_offer === "yes")
          : 0) ||
        (b.event.food_drop_time || b.event.start_time).localeCompare(
          a.event.food_drop_time || a.event.start_time,
        ) ||
        Number(b.event.expected_households) - Number(a.event.expected_households) ||
        a.id.localeCompare(b.id),
    ),
  );
  idx.matches.set(key, sorted);
  idx.matchIds.set(key, new Set(sorted.map((m) => m.id)));
  return sorted;
}

function hasMatchId(data: Data, lot: Lot, matchId: string): boolean {
  if (lot.priority === "check") return false;
  cachedMatches(data, lot);
  return indexFor(data).matchIds.get(matchCacheKey(lot))?.has(matchId) ?? false;
}

export function matches(data: Data, lot: Lot): Match[] {
  return [...cachedMatches(data, lot)];
}

// A reply keeps the earliest pulls and releases the remainder to the same racks.
// Never redistribute stored picks when an earlier offer is declined.
export function heldPicks(offer: Offer): Pull[] {
  let left = offer.status === "pending" ? offer.cases : offer.accepted;
  const held: Pull[] = [];
  for (const { palletId, cases } of offer.picks ?? [offer]) {
    if (!left) break;
    const keep = Math.min(cases, left);
    held.push({ palletId, cases: keep });
    left -= keep;
  }
  return held;
}

export interface Food {
  id: string;
  name: string;
  lots: Lot[];
  remaining: number;
  review: number;
  dates: { basis: string; days: number | null; remaining: number }[];
}

const foodKey = (p: Pallet) => [p.item_code, p.storage, p.item_description].join("/");
const offerable = (l: Lot) => l.priority !== "check" && l.remaining > 0;
const earliest = (a: Lot, b: Lot) =>
  Number(!offerable(a)) - Number(!offerable(b)) ||
  (a.days ?? Infinity) - (b.days ?? Infinity) ||
  Number(!a.p.date_on_label) - Number(!b.p.date_on_label) ||
  b.free - a.free ||
  a.p.pallet_id.localeCompare(b.p.pallet_id);

// Call after search and date filtering so a batch cannot silently consume
// unseen pallets. Keep unverified and past dates separate from available stock.
export function foods(lots: readonly Lot[]): Food[] {
  const groups = new Map<string, Food>();
  for (const lot of lots) {
    if (!lot.remaining) continue;
    const id = foodKey(lot.p);
    let food = groups.get(id);
    if (!food) {
      food = { id, name: lot.name, lots: [], remaining: 0, review: 0, dates: [] };
      groups.set(id, food);
    }
    food.lots.push(lot);
    if (offerable(lot)) food.remaining += lot.remaining;
    else food.review += lot.remaining;
  }
  for (const food of groups.values()) {
    food.lots.sort(earliest);
    for (const { basis, days, remaining } of food.lots) {
      const bucket = food.dates.find((d) => d.basis === basis && d.days === days);
      if (bucket) bucket.remaining += remaining;
      else food.dates.push({ basis, days, remaining });
    }
  }
  return [...groups.values()];
}

const canReach = (lot: Lot, match: Match) =>
  offerable(lot) &&
  (match.event.date === TODAY ||
    (match.event.date === TOMORROW && lot.days !== null && lot.days >= 1));

export function availableFor(food: Food, match: Match) {
  return food.lots.reduce((total, lot) => total + (canReach(lot, match) ? lot.remaining : 0), 0);
}

function foodMatchesFrom(
  data: Data,
  food: Food,
  alreadyContacted: ReadonlySet<string> | undefined,
): Match[] {
  const latest = food.lots.findLast(offerable);
  if (!latest) return [];
  const contacted = new Set(alreadyContacted);
  return cachedMatches(data, latest).filter((m) => {
    const id = m.partner.partner_id;
    if (contacted.has(id)) return false;
    contacted.add(id);
    return true;
  });
}

// All the lots in a group have the same storage requirements. The latest
// eligible date covers every possible distribution, but quantities still
// depend on the date of each individual pallet.
export function foodMatches(data: Data, food: Food, offers: readonly Offer[]): Match[] {
  const latest = food.lots.findLast(offerable);
  if (!latest) return [];
  const contacted = new Set<string>();
  const { pallets } = indexFor(data);
  for (const offer of offers) {
    const p = pallets.get(offer.palletId);
    if (p && foodKey(p) === food.id) contacted.add(offer.matchId.split("/")[0]);
  }
  return cachedMatches(data, latest).filter((m) => {
    const id = m.partner.partner_id;
    if (contacted.has(id)) return false;
    contacted.add(id);
    return true;
  });
}

export function firstFood(data: Data, groups: readonly Food[], offers: readonly Offer[]) {
  return groups.find(
    (food) =>
      food.lots.some((l) => l.priority === "today" || l.priority === "soon") &&
      foodMatches(data, food, offers).length > 0,
  );
}

export interface Suggestion {
  food: Food;
  match: Match;
  cases: number;
  /** The pallets that hold the suggested cases, in pull order. */
  lots: Lot[];
}

// One minimal next offer for the first screen: the first food with near-date
// stock and an eligible agency (`firstFood`), its top-ranked agency
// (`foodMatches`), and only the cases from the earliest date that agency can
// still receive. `allocate` pulls those same pallets first. Staff review,
// split or change it; nothing here approves or sends anything.
export function suggestOffer(
  data: Data,
  groups: readonly Food[],
  offers: readonly Offer[],
  accept: (match: Match) => boolean = () => true,
): Suggestion | undefined {
  for (const food of groups) {
    if (!food.lots.some((l) => l.priority === "today" || l.priority === "soon")) continue;
    const s = suggestForFood(data, food, offers, accept);
    if (s) return s;
  }
  return undefined;
}

// The same minimal offer for one food staff picked, whatever its date
// priority. The case count is the free stock on the earliest date that agency
// can receive. It is not the agency's capacity; staff confirm space.
export function suggestForFood(
  data: Data,
  food: Food,
  offers: readonly Offer[],
  accept: (match: Match) => boolean = () => true,
): Suggestion | undefined {
  if (!food.remaining) return undefined;
  const match = foodMatches(data, food, offers).find(accept);
  if (!match) return undefined;
  const reachable = food.lots.filter((l) => canReach(l, match));
  const [first] = reachable;
  if (!first) return undefined;
  const lots = reachable.filter((l) => l.days === first.days && l.basis === first.basis);
  return { food, match, cases: lots.reduce((n, l) => n + l.remaining, 0), lots };
}

export interface FoodCard {
  /** Priority of the earliest offerable date, or "check" when nothing is offerable. */
  priority: Lot["priority"];
  /** The earliest date bucket, with its basis (label, estimate or staff review). */
  first: Food["dates"][number];
  cases: number;
  review: number;
  pallets: number;
  /** Agencies with an eligible distribution, after any town filter. */
  agencies: number;
}

// Everything a grid card shows comes from the records: the earliest date and
// its basis, free and review-only cases, pallets, and eligible agencies.
export function foodCard(
  data: Data,
  food: Food,
  offers: readonly Offer[],
  accept: (match: Match) => boolean = () => true,
): FoodCard {
  const [lot] = food.lots;
  return {
    priority: food.remaining ? lot.priority : "check",
    first: food.dates[0],
    cases: food.remaining,
    review: food.review,
    pallets: food.lots.length,
    agencies: food.remaining ? foodMatches(data, food, offers).filter(accept).length : 0,
  };
}

export function allocate(
  data: Data,
  food: Food,
  offers: readonly Offer[],
  requests: readonly Request[],
) {
  if (!requests.length) throw invalid("chooseCount");
  const choices = foodMatches(data, food, offers);
  const seen = new Set<string>();
  const left = food.lots.map((l) => l.remaining);
  return requests.map(({ matchId, cases }) => {
    const match = choices.find((m) => m.id === matchId);
    if (!match || seen.has(match.partner.partner_id)) throw invalid("chooseOnce");
    seen.add(match.partner.partner_id);
    if (!Number.isSafeInteger(cases) || cases < 1) throw invalid("positiveCases");
    const picks: Pull[] = [];
    let need = cases;
    for (const [i, lot] of food.lots.entries()) {
      if (!need) break;
      if (!left[i] || !canReach(lot, match)) continue;
      const take = Math.min(need, left[i]);
      picks.push({ palletId: lot.p.pallet_id, cases: take });
      left[i] -= take;
      need -= take;
    }
    if (need)
      throw new InvalidOffer({
        message: r.insufficientCases.en(match.partner.partner_id),
        problem: { code: "insufficientCases", partnerId: match.partner.partner_id },
      });
    return { match, cases, picks };
  });
}

export function draft(lot: Lot, match: Match, cases: number): string {
  return rescueDraft({ lot, match, cases, today: TODAY }, "en").text;
}
export function transition(data: Data, offers: readonly Offer[], action: Action): Offer[] {
  if (action.type === "approveBatch") {
    if (!action.checked) throw invalid("verifyBatch");
    const ids = new Set(action.palletIds);
    const lots = morning(data, offers).filter((l) => ids.has(l.p.pallet_id) && l.remaining > 0);
    const groups = foods(lots);
    if (lots.length !== action.palletIds.length || groups.length !== 1)
      throw invalid("reviewPallets");
    const plans = allocate(data, groups[0], offers, action.requests);
    const rows: Offer[] = [];
    for (const [i, { match, cases, picks }] of plans.entries()) {
      const { language } = action.requests[i];
      const text = action.requests[i].text.trim();
      if (!text) throw invalid("reviewMessages");
      rows.push({
        id: String(offers.length + i + 1),
        palletId: picks[0].palletId,
        picks,
        ...(language ? { language } : {}),
        matchId: match.id,
        cases,
        text,
        accepted: 0,
        status: "pending",
        transport: "",
      });
    }
    return [...offers, ...rows];
  }
  if (action.type === "approve") {
    if (!action.checked) throw invalid("verifyOffer");
    const row: Offer = {
      id: String(offers.length + 1),
      palletId: action.palletId,
      matchId: action.matchId,
      cases: action.cases,
      text: action.text.trim(),
      status: "pending",
      accepted: 0,
      transport: "",
    };
    validateReservation(data, offers, row);
    return [...offers, row];
  }
  const o = offers.find((candidate) => candidate.id === action.id);
  if (!o) throw invalid("offerMissing");
  let next: Offer;
  if (action.type === "reply") {
    if (o.status !== "pending") throw invalid("alreadyRecorded");
    if (!Number.isSafeInteger(action.accepted) || action.accepted < 0 || action.accepted > o.cases)
      throw invalid("wholeCount");
    next = { ...o, status: action.accepted ? "accepted" : "declined", accepted: action.accepted };
  } else {
    if (o.status !== "accepted" || !action.checked || !action.transport.trim())
      throw invalid("beforePrinting");
    next = { ...o, status: "ready", transport: action.transport.trim() };
  }
  return offers.map((x) => (x === o ? next : x));
}

interface RestoreContext {
  lotById: Map<string, Lot>;
  reserved: Map<string, number>;
  contactedByFood: Map<string, Set<string>>;
  legacyOffered: Set<string>;
}

// During restore, remaining stock is the lot minus earlier restored reservations.
const restoredLot =
  (ctx: RestoreContext) =>
  (palletId: string): Lot | undefined => {
    const base = ctx.lotById.get(palletId);
    return base && { ...base, remaining: base.free - (ctx.reserved.get(palletId) ?? 0) };
  };
const currentLot = (data: Data, offers: readonly Offer[]) => {
  const byId = new Map(morning(data, offers).map((l) => [l.p.pallet_id, l]));
  return (palletId: string): Lot | undefined => byId.get(palletId);
};

// Validate the exact stored split. A previous offer may have released stock
// since this one was created, so rerunning the planner could move its racks.
function validateReservation(
  data: Data,
  offers: readonly Offer[],
  row: Offer,
  ctx?: RestoreContext,
) {
  const picks = row.picks ?? [row];
  if (
    !row.text.trim() ||
    picks[0]?.palletId !== row.palletId ||
    !Number.isSafeInteger(row.cases) ||
    new Set(picks.map((p) => p.palletId)).size !== picks.length ||
    picks.reduce((sum, p) => sum + p.cases, 0) !== row.cases
  )
    throw invalid("invalidQuantities");
  const lookup = ctx ? restoredLot(ctx) : currentLot(data, offers);
  const lots = picks.map(({ palletId, cases }) => {
    const lot = lookup(palletId);
    if (
      !lot ||
      !Number.isSafeInteger(cases) ||
      cases <= 0 ||
      cases > lot.remaining ||
      !hasMatchId(data, lot, row.matchId)
    )
      throw invalid("eligiblePallets");
    return lot;
  });
  const grouped = foods(lots);
  if (grouped.length !== 1) throw invalid("oneFood");
  // Preserve legitimate legacy offers for different pallets at the same event.
  if (row.picks) {
    const choices = ctx
      ? foodMatchesFrom(data, grouped[0], ctx.contactedByFood.get(grouped[0].id))
      : foodMatches(data, grouped[0], offers);
    if (
      !choices.some((m) => m.id === row.matchId) ||
      lots.some((lot, i) => lot !== grouped[0].lots[i])
    )
      throw invalid("inconsistentAllocation");
  } else if (
    ctx
      ? ctx.legacyOffered.has(row.matchId + "\0" + row.palletId)
      : offers.some(
          (o) =>
            o.matchId === row.matchId && (o.picks ?? [o]).some((p) => p.palletId === row.palletId),
        )
  ) {
    throw invalid("alreadyOffered");
  }
}

// Replay the same invariants over persisted browser state, including quantity
// limits, eligible matches and valid statuses. Fail closed on stale storage.
export function restore(data: Data, raw: unknown): Offer[] {
  const rows = decodeOffers(raw);
  if (Result.isFailure(rows)) throw invalid("invalidFormat");
  if (!rows.success.length) return [];
  const ctx: RestoreContext = {
    lotById: new Map(morning(data).map((l) => [l.p.pallet_id, l])),
    reserved: new Map(),
    contactedByFood: new Map(),
    legacyOffered: new Set(),
  };
  const { pallets } = indexFor(data);
  const offers: Offer[] = [];
  for (const row of rows.success) {
    const { id, accepted, transport, status } = row;
    if (id !== String(offers.length + 1)) throw invalid("unexpectedId");
    validateReservation(data, offers, row, ctx);
    let actual: Offer = { ...row, status: "pending", transport: "", accepted: 0 };
    if (status !== "pending")
      [actual] = transition(data, [actual], { type: "reply", id, accepted });
    if (status === "ready")
      [actual] = transition(data, [actual], { type: "handoff", id, transport, checked: true });
    if (actual.status !== status || actual.accepted !== accepted || actual.transport !== transport)
      throw invalid("inconsistentState");
    offers.push(actual);
    for (const { palletId, cases } of heldPicks(actual)) {
      ctx.reserved.set(palletId, (ctx.reserved.get(palletId) ?? 0) + cases);
    }
    const p = pallets.get(actual.palletId);
    if (p) {
      const fk = foodKey(p);
      let contacted = ctx.contactedByFood.get(fk);
      if (!contacted) {
        contacted = new Set();
        ctx.contactedByFood.set(fk, contacted);
      }
      contacted.add(actual.matchId.split("/")[0]);
    }
    for (const pick of actual.picks ?? [actual]) {
      ctx.legacyOffered.add(actual.matchId + "\0" + pick.palletId);
    }
  }
  return offers;
}
