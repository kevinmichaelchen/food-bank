// Staff-facing display adapters for /orders. Pure, so tests can run them
// without a DOM. English output matches the original queue.ts and review.ts
// strings. Source values (IDs, notes, item names, raw quantities and unknown
// rule text) pass through unchanged. Machine codes, queue names used in search
// tokens and the CSV stay English.
import agencies from "../sample/partners.json" with { type: "json" };
import { orders as copy } from "./i18n/orders.ts";
import { day as formatDay, type Language } from "./i18n/language.ts";
import { clockEs } from "./i18n/templates.ts";
import { change } from "./changes.ts";
import {
  bucket,
  changedCount,
  clock,
  frozenLines,
  groups,
  pickedConflict,
  windowTime,
  type Order,
} from "./queue.ts";

export type { Language };
type Copy = typeof copy;
type Key = keyof Copy;
type TextKey = { [K in Key]: Copy[K]["en"] extends string ? K : never }[Key];

/** Plain catalog string. */
export const say = (lang: Language, key: TextKey): string => copy[key][lang];
export const t = copy;

// Exact English source strings that have a reviewed counterpart. Anything else
// is shown verbatim, never guessed.
function exact(lang: Language, text: string, keys: readonly TextKey[]) {
  if (lang === "en") return text;
  for (const key of keys) if (copy[key].en === text) return copy[key][lang];
  return text;
}

const groupKeys = [
  "onHold",
  "awaitingSchedule",
  "readyToApprove",
  "approved",
  "allOrders",
  "changedItems",
] as const satisfies readonly TextKey[];
/** Queue name by index. The English value stays the search token. */
export const groupLabel = (lang: Language, i: number) =>
  groupKeys[i] ? copy[groupKeys[i]][lang] : (groups[i] ?? "");
/** One order's badge: singular agreement for ready/approved. */
const badgeKeys = new Map<number, "readyBadge" | "approvedBadge">([
  [2, "readyBadge"],
  [3, "approvedBadge"],
]);
export const badgeLabel = (lang: Language, i: number) => {
  const key = badgeKeys.get(i);
  return key ? copy[key][lang] : groupLabel(lang, i);
};

const directory = new Map<string, string[]>(Object.entries(agencies));
const typeKeys = [
  "shelter",
  "marketHost",
  "communityPantry",
  "schoolPantry",
  "seniorHousing",
  "mealSite",
  "churchPantry",
] as const satisfies readonly TextKey[];
export function agencyText(lang: Language, id: string) {
  const entry = directory.get(id);
  return entry
    ? copy.agencyTown[lang](exact(lang, entry[0], typeKeys), entry[1])
    : copy.agencyFallback[lang](id);
}

export const modeText = (lang: Language, mode: string) => exact(lang, mode, ["delivery", "pickup"]);
export const statusText = (lang: Language, status: string) =>
  exact(lang, status, ["entered", "reviewed", "confirmed", "released", "picked"]);
export const storageText = (lang: Language, storage: string) =>
  exact(lang, storage, ["frozen", "dry", "refrigerated"]);

/** Same rule as review.ts: non-ISO text is returned unchanged. */
export const dayText = (lang: Language, iso: string, weekday = false) =>
  formatDay(lang, iso, weekday ? "weekday" : "year");
export const clockText = (lang: Language, s: string) => (lang === "es" ? clockEs(s) : clock(s));
export function windowText(lang: Language, o: Order) {
  if (lang === "en") return windowTime(o);
  return o.window
    .split("-")
    .map(clockEs)
    .join("–")
    .replace(/ (a\.m\.|p\.m\.)–(?=.*\1)/, "–");
}

/** Whole-number quantities get a unit; anything else (a note, blank) stays verbatim. */
export const casesText = (lang: Language, n: string) =>
  /^\d+$/.test(n) ? copy.cases[lang](String(Number(n))) : n;

type StageKey =
  | "added"
  | "orderedStage"
  | "releasedStage"
  | "pickedStage"
  | "addedSingle"
  | "orderedSingle"
  | "releasedSingle"
  | "pickedSingle";
const stagePlural = new Map<string, StageKey>([
  ["added", "added"],
  ["ordered", "orderedStage"],
  ["released", "releasedStage"],
  ["picked", "pickedStage"],
]);
const stageSingle = new Map<string, StageKey>([
  ["added", "addedSingle"],
  ["ordered", "orderedSingle"],
  ["released", "releasedSingle"],
  ["picked", "pickedSingle"],
]);
/** Stage word next to a quantity. Unknown stages stay verbatim. */
export function stageText(lang: Language, stage: string, quantity: string) {
  const key = (Number(quantity) === 1 ? stageSingle : stagePlural).get(stage);
  return key ? copy[key][lang] : stage;
}

/** The small change label on one item. */
export function changeText(lang: Language, l: Order["lines"][number]) {
  const kind = change(l);
  if (kind === "Removed") return copy.removedRequested[lang](casesText(lang, l.ordered));
  if (kind === "Reduced") return copy.reducedFrom[lang](casesText(lang, l.ordered));
  if (kind === "Increased") return copy.increasedFrom[lang](casesText(lang, l.ordered));
  if (kind === "Added from note") return copy.addedFromNote[lang];
  return "";
}

export function headingText(lang: Language, o: Order, code: string) {
  switch (code) {
    case "freezer_conflict":
    case "freezer_conflict_model": {
      const n = frozenLines(o).reduce((sum, l) => sum + Number(l.quantity), 0);
      return n ? copy.holdFrozen[lang](n) : copy.verifyPallets[lang];
    }
    case "time_outside_window":
      return copy.confirmDelivery[lang];
    case "handwritten_time_change":
      return copy.confirmChange[lang];
    case "awaiting_schedule":
      return copy.waitingSheet[lang];
    case "freezer_statement_unclear":
    case "uncertain":
      return copy.confirmSpace[lang];
    default:
      return copy.checkData[lang];
  }
}

export function pickedReasonText(lang: Language, o: Order) {
  const count = pickedConflict(o);
  if (!count) return "";
  if (o.flags.some((f) => f.code === "freezer_conflict_model"))
    return copy.pickedVerify[lang](count);
  return /freezer/i.test(o.comment)
    ? copy.pickedNoSpace[lang](count)
    : copy.pickedNoFrozen[lang](count);
}

export function frozenStepsText(lang: Language, o: Order) {
  const count = pickedConflict(o);
  if (!count) return [];
  return [
    o.mode === "Delivery" ? copy.deliveryStep[lang](count) : copy.pickupStep[lang](count),
    copy.callSpace[lang],
  ];
}

const actionKeys = [
  "beforePicking",
  "stopFrozen",
  "checkHandoff",
  "checkPickup",
  "pickedDelivery",
  "reviewFrozen",
  "missingAction",
  "verifyLoad",
  "scheduleAction",
  "outsideAction",
  "noteAction",
  "askFrozen",
  "uncertainAction",
] as const satisfies readonly TextKey[];
/** Rule action. Known exact rule strings only; anything else stays verbatim. */
export const actionText = (lang: Language, action: string) => exact(lang, action, actionKeys);

// Problems inside "frozen quantities can't be determined (...)", joined by "; ".
function problemText(lang: Language, p: string) {
  if (p === copy.noLines.en) return copy.noLines[lang];
  let m = /^(.*): storage missing$/s.exec(p);
  if (m) return copy.missingStorage[lang](itemText(lang, m[1]));
  m = /^(.*): (cases_picked|cases_released|cases_ordered) is not a whole number \("(.*)"\)$/s.exec(
    p,
  );
  if (m) return copy.invalidQuantity[lang](itemText(lang, m[1]), m[2], m[3]);
  m = /^(.*): no picked, released or ordered quantity$/s.exec(p);
  if (m) return copy.missingQuantity[lang](itemText(lang, m[1]));
  return p;
}
const itemText = (lang: Language, item: string) =>
  item === copy.noItemCode.en ? copy.noItemCode[lang] : item;
function whyText(lang: Language, why: string) {
  if (why === copy.modelConstraint.en) return copy.modelConstraint[lang];
  const m = /^Comment says no freezer space \("(.*)"\)$/s.exec(why);
  return m ? copy.commentConstraint[lang](m[1]) : why;
}

/**
 * Rule reason with the order ID prefix already removed. Recognizes the formats
 * rules.ts and ingest.ts produce and keeps quoted source text byte for byte.
 * An unrecognized reason is returned unchanged.
 */
export function reasonText(lang: Language, reason: string) {
  if (lang === "en") return reason;
  if (reason === copy.missingOrder.en) return copy.missingOrder[lang];
  if (reason === copy.uncertainReason.en) return copy.uncertainReason[lang];
  let m = /^delivery row is for (.*)$/s.exec(reason);
  if (m) return copy.wrongDelivery[lang](m[1]);
  m = /^time partner chose is missing or malformed \("(.*)"\)$/s.exec(reason);
  if (m) return copy.invalidTime[lang](m[1]);
  m = /^driver window is missing or malformed \("(.*)"\)$/s.exec(reason);
  if (m) return copy.invalidWindow[lang](m[1]);
  m = /^delivery_or_pickup is missing or unknown \("(.*)"\)$/s.exec(reason);
  if (m) return copy.unknownMode[lang](m[1]);
  m = /^(.*), but frozen quantities can't be determined \((.*)\)$/s.exec(reason);
  if (m)
    return copy.unknownFrozen[lang](
      whyText(lang, m[1]),
      m[2]
        .split("; ")
        .map((p) => problemText(lang, p))
        .join("; "),
    );
  m = /^(.*), but dispatch lists frozen pallets$/s.exec(reason);
  if (m) return copy.dispatchFrozen[lang](whyText(lang, m[1]));
  m = /^(.*), but (\d+) frozen case\(s\) are on the order \((.*)\)$/s.exec(reason);
  if (m)
    return copy.frozenConflict[lang](
      whyText(lang, m[1]),
      Number(m[2]),
      m[3]
        .split(", ")
        .map((part) => {
          const tally = /^(.*) (\d+) (picked|released|ordered)$/s.exec(part);
          return tally
            ? copy.tallyLine[lang](
                itemText(lang, tally[1]),
                Number(tally[2]),
                stageText(lang, tally[3], tally[2]),
              )
            : part;
        })
        .join(", "),
    );
  m = /^Partner chose (.*) but driver window is (.*)$/s.exec(reason);
  if (m) return copy.outsideWindow[lang](m[1], m[2]);
  m = /^Driver sheet note changes the time: "(.*)"$/s.exec(reason);
  if (m) return copy.noteTime[lang](m[1]);
  m = /^Comment mentions the freezer but its meaning is unclear: "(.*)"$/s.exec(reason);
  if (m) return copy.unclearComment[lang](m[1]);
  m = /^(.*): delivery order has no delivery sheet row yet$/s.exec(reason);
  if (m) return copy.noSheetRow[lang](m[1]);
  return reason;
}

/** The expanded over-limit advisory, from limitComparison's numbers. */
export function limitText(lang: Language, requested: number, limit: number, extra: number) {
  return {
    summary: copy.limitExceeded[lang](extra, limit),
    detail: copy.limitComparison[lang](requested, limit),
    advice: copy.limitAdvice[lang],
  };
}
/** An over-limit string that limitComparison did not expand. */
export function limitAlertText(lang: Language, text: string) {
  if (lang === "en") return text;
  const m = /^Requested (\d+) · Dec 11 limit (\d+)\. Verify applicable limit\.$/.exec(text);
  return m ? copy.limitAlert[lang](m[1], m[2]) : text;
}

const intentKeys = [
  "noFreezer",
  "deadline",
  "callBefore",
  "removeItem",
  "swapItems",
  "checkSize",
  "extraFood",
] as const satisfies readonly TextKey[];
/** Suggestion labels are stored joined; map each known label separately. */
export const suggestionText = (lang: Language, joined: string) =>
  joined
    .split(" · ")
    .map((label) => exact(lang, label, intentKeys))
    .join(" · ");

/** Row reason in the queue list. */
export function rowReason(lang: Language, o: Order) {
  if (o.flags.length)
    return (
      headingText(lang, o, o.flags[0].code) +
      (o.flags.length > 1 ? copy.issueCount[lang](o.flags.length) : "")
    );
  const n = changedCount(o);
  return n ? copy.itemsChanged[lang](n) : groupLabel(lang, bucket(o));
}

// Notices stay typed so a late async result renders in the current language.
export type Notice = { readonly kind: string; readonly id: string; readonly group: number };
export const noNotice: Notice = { kind: "", id: "", group: 0 };
export function noticeText(lang: Language, n: Notice) {
  if (n.kind === "approved") return copy.approvedNotice[lang](n.id);
  if (n.kind === "moved") return copy.moved[lang](n.id, groupLabel(lang, n.group));
  return "";
}

const errorKeys = [
  "offline",
  "genericError",
  "reconnecting",
  "notFound",
  "missingRevision",
  "snapshotChanged",
  "resolveHolds",
  "waitingExport",
  "unavailable",
  "noStage",
] as const satisfies readonly TextKey[];
/**
 * The model keeps the canonical English error. Known messages and the two
 * numeric formats are localized; a server message we don't know stays verbatim.
 */
export function errorText(lang: Language, error: string) {
  if (lang === "en") return error;
  let m = /^The server didn’t answer in (\d+) seconds\. Check your connection, then retry\.$/.exec(
    error,
  );
  if (m) return copy.timeout[lang](Number(m[1]));
  m = /^Orders didn’t load \(error (\d+)\)\. Retry shortly\.$/.exec(error);
  if (m) return copy.loadError[lang](Number(m[1]));
  return exact(lang, error, errorKeys);
}

/** Print sheet and export dialog. */
export const printStamp = (lang: Language, date: Date) =>
  copy.printMeta[lang](date.toLocaleString(lang === "es" ? "es-US" : "en-US"));
