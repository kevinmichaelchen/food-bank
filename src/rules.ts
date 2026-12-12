// Deterministic order-review rules for p3 (orders, order_lines, delivery_sheets).
// Every rule fails closed: if data needed to decide is missing or malformed,
// it emits a flag for human review instead of passing silently.
import type { Flag, Input, Row } from "./model.ts";

type FreezerStatement = "none" | "no_freezer" | "unclear";

const CONSTRAINT_PATTERNS: RegExp[] = [
  /\b(no|dont|don't|do not|have no|without)\b[^.!?]*\bfreezer\s+(space|room)\b/,
  /\bno\s+(room|space)\s+in\s+(our|the)\s+freezer\b/,
  /\bfreezers?\s+(is|are|'s)\s+(full|packed|broken|down|out)\b/,
  /\b(nothing|no)\s+frozen\b/,
];

// Cues that negate, qualify or question a constraint ("not full anymore",
// "no problem with freezer space", "no freezer space?"). Any of these makes
// the statement unclear rather than a clean constraint.
const OVERRIDE_CUES =
  /\b(not|isn't|isnt|no longer|anymore|any more|again|fixed|repaired|cleared|now have|problem|issue|except|unless|but)\b|\?/;

/** Classify what the free-text comment says about the partner's freezer. */
export function freezerStatement(comment: string | undefined): FreezerStatement {
  const text = (comment ?? "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!/\b(freez|frozen|congelad|congelador)/.test(text)) return "none";
  const constraint = CONSTRAINT_PATTERNS.some((p) => p.test(text));
  if (constraint && !OVERRIDE_CUES.test(text)) return "no_freezer";
  return "unclear";
}

const blank = (v: string | undefined): boolean => v === undefined || v.trim() === "";

function parseCases(v: string | undefined): number | undefined {
  if (blank(v)) return undefined;
  const s = (v as string).trim();
  const number = Number(s);
  return /^\d+$/.test(s) && Number.isSafeInteger(number) ? number : Number.NaN;
}

type FrozenTally = { cases: number; detail: string[]; problems: string[] };

/**
 * Effective quantity per frozen line: picked, else released, else ordered.
 * Zero is meaningful (a picked 0 means nothing frozen is going out).
 */
function tallyFrozen(lines: Row[]): FrozenTally {
  const out: FrozenTally = { cases: 0, detail: [], problems: [] };
  if (lines.length === 0) {
    out.problems.push("order has no lines");
    return out;
  }
  for (const line of lines) {
    const item = blank(line.item_code) ? "(no item code)" : line.item_code;
    if (blank(line.storage)) {
      out.problems.push(`${item}: storage missing`);
      continue;
    }
    if (line.storage.trim().toLowerCase() !== "frozen") continue;
    const stages: Array<[string, string]> = [
      ["picked", "cases_picked"],
      ["released", "cases_released"],
      ["ordered", "cases_ordered"],
    ];
    let found = false;
    for (const [label, field] of stages) {
      const n = parseCases(line[field]);
      if (n === undefined) continue;
      found = true;
      if (Number.isNaN(n)) {
        out.problems.push(`${item}: ${field} is not a whole number ("${line[field]}")`);
      } else if (n > 0) {
        if (!Number.isSafeInteger(out.cases + n)) {
          out.problems.push(`${item}: frozen total exceeds safe whole-number range`);
        } else {
          out.cases += n;
          out.detail.push(`${item} ${n} ${label}`);
        }
      }
      break;
    }
    if (!found) out.problems.push(`${item}: no picked, released or ordered quantity`);
  }
  return out;
}

const PRE_PICK = new Set(["entered", "reviewed"]);

function freezerAction(order: Row): string {
  const status = (order.status ?? "").trim().toLowerCase();
  if (PRE_PICK.has(status))
    return "Remove or swap frozen lines before picking; confirm with partner";
  if (status === "released") return "Stop frozen lines before pick; confirm with partner";
  if (status === "confirmed") return "Check handoff status and confirm with partner";
  if (status === "picked")
    return "Frozen already picked: pull from staging and call partner before truck";
  return "Review frozen lines with partner before release";
}

function missing(order: Row, reason: string): Flag {
  return {
    code: "missing_data",
    reason: `${order.order_no || "(no order_no)"}: ${reason}`,
    action: "Hold for review; fill in missing data before deciding",
  };
}

function conflictFlag(code: string, input: Input, why: string): Flag | undefined {
  const tally = tallyFrozen(input.lines);
  if (tally.problems.length > 0) {
    return missing(
      input.order,
      `${why}, but frozen quantities can't be determined (${tally.problems.join("; ")})`,
    );
  }
  if (tally.cases === 0) {
    const pallets = parseCases(input.delivery?.pallets_frozen);
    if (input.delivery && (pallets === undefined || Number.isNaN(pallets)))
      return missing(input.order, "dispatch frozen pallet count is missing or invalid");
    if (pallets !== undefined && pallets > 0)
      return {
        code,
        reason: why + ", but dispatch lists frozen pallets",
        action: "Verify the load with dispatch",
      };
    return undefined;
  }
  return {
    code,
    reason: `${why}, but ${tally.cases} frozen case(s) are on the order (${tally.detail.join(", ")})`,
    action: freezerAction(input.order),
  };
}

/** Extra check for a no-freezer constraint detected elsewhere, independent of the comment. */
export function freezerConflict(input: Input): Flag | undefined {
  return conflictFlag(
    "freezer_conflict_model",
    input,
    "Partner has no freezer space (detected constraint)",
  );
}

function toMinutes(t: string | undefined): number | undefined {
  const m = /^(\d{1,2}):(\d{2})$/.exec((t ?? "").trim());
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : undefined;
}

const TIME_CHANGE =
  /\b(moved?|resched\w*|changed?|postponed?|push(ed)?|later|earlier|come back at|instead)\b|\b\d{1,2}(:\d{2})?\s*(am|pm)\b|\b\d{1,2}:\d{2}\b/i;

function deliveryChecks(input: Input, flags: Flag[]): void {
  const { order, delivery } = input;
  if (delivery === undefined) {
    flags.push({
      code: "awaiting_schedule",
      reason: `${order.order_no}: delivery order has no delivery sheet row yet`,
      action: "Hold; recheck once the delivery schedule is published",
    });
    return;
  }
  if (!blank(delivery.order_no) && delivery.order_no.trim() !== order.order_no.trim()) {
    flags.push(missing(order, `delivery row is for ${delivery.order_no}`));
    return;
  }
  const chosen = toMinutes(order.time_partner_chose);
  const win = /^\s*(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})\s*$/.exec(delivery.window_given ?? "");
  const start = win ? toMinutes(win[1]) : undefined;
  const end = win ? toMinutes(win[2]) : undefined;
  if (chosen === undefined) {
    flags.push(
      missing(
        order,
        `time partner chose is missing or malformed ("${order.time_partner_chose ?? ""}")`,
      ),
    );
  } else if (start === undefined || end === undefined || start > end) {
    flags.push(
      missing(order, `driver window is missing or malformed ("${delivery.window_given ?? ""}")`),
    );
  } else if (chosen < start || chosen > end) {
    flags.push({
      code: "time_outside_window",
      reason: `Partner chose ${order.time_partner_chose.trim()} but driver window is ${delivery.window_given.trim()}`,
      action: "Call partner to confirm a time inside the window, or adjust the route",
    });
  }
  const note = (delivery.handwritten_note ?? "").trim();
  if (note !== "" && TIME_CHANGE.test(note)) {
    flags.push({
      code: "handwritten_time_change",
      reason: `Driver sheet note changes the time: "${note}"`,
      action: "Confirm the new time with partner and update the schedule",
    });
  }
}

/** Run every rule for one order. Order of flags is stable. */
export function check(input: Input): Flag[] {
  const { order } = input;
  const flags: Flag[] = [];
  if (blank(order.order_no)) flags.push(missing(order, "order_no missing"));

  const statement = freezerStatement(order.comment_box);
  if (statement === "no_freezer") {
    const f = conflictFlag(
      "freezer_conflict",
      input,
      `Comment says no freezer space ("${order.comment_box.trim()}")`,
    );
    if (f) flags.push(f);
  } else if (statement === "unclear") {
    flags.push({
      code: "freezer_statement_unclear",
      reason: `Comment mentions the freezer but its meaning is unclear: "${order.comment_box.trim()}"`,
      action: "Ask partner whether they can take frozen product",
    });
  }

  const mode = (order.delivery_or_pickup ?? "").trim().toLowerCase();
  if (mode === "delivery") deliveryChecks(input, flags);
  else if (mode !== "pickup") {
    flags.push(
      missing(
        order,
        `delivery_or_pickup is missing or unknown ("${order.delivery_or_pickup ?? ""}")`,
      ),
    );
  }
  return flags;
}
