// Per-recipient draft language with explicit handling of unsaved edits.
// Pure state, no DOM. Used for both /orders (one recipient per order)
// and /rescue (one recipient per agency in a batch).
//
// Invariants:
// 1. Each recipient has its own language. Changing one never changes another,
//    and the staff UI language is a separate setting.
// 2. Staff edits are never dropped silently. Switching language or changing
//    the facts (cases, date) with an unsaved edit needs an explicit choice.
// 3. An edit made against old facts is "stale" and blocks approval until staff
//    keep it on purpose or replace it with the fresh template.
// 4. Approval records the language, whether the text was edited, and any fact
//    the final text no longer contains. Nothing here sends anything.
import { languages, missingFacts, junk, type Draft, type Fact, type Lang } from "./templates.ts";

export type Recipient = {
  readonly lang: Lang;
  /** Fresh template output for each language, regenerated when facts change. */
  readonly base: Readonly<Record<Lang, Draft>>;
  /** Unsaved staff edits per language. Absent = template text. */
  readonly edits: Readonly<Partial<Record<Lang, string>>>;
  /** Languages whose edit was written against older facts. */
  readonly stale: readonly Lang[];
  /** A language switch waiting for staff to decide about an unsaved edit. */
  readonly pending?: { readonly to: Lang } | undefined;
};

export type Choice = "keep" | "discard" | "cancel";

export const start = (base: Record<Lang, Draft>, lang: Lang = "en"): Recipient => ({
  lang,
  base,
  edits: {},
  stale: [],
});

export const text = (r: Recipient) => r.edits[r.lang] ?? r.base[r.lang].text;
export const edited = (r: Recipient, lang: Lang = r.lang) => r.edits[lang] !== undefined;

export function edit(r: Recipient, value: string): Recipient {
  const edits = { ...r.edits };
  if (value === r.base[r.lang].text) delete edits[r.lang];
  else edits[r.lang] = value;
  return {
    ...r,
    edits,
    stale: value === r.base[r.lang].text ? r.stale.filter((l) => l !== r.lang) : r.stale,
  };
}

/** Ask to switch. With an unsaved edit in the current language, the switch waits for `resolve`. */
export function choose(r: Recipient, to: Lang): Recipient {
  if (to === r.lang) return { ...r, pending: undefined };
  if (edited(r)) return { ...r, pending: { to } };
  return { ...r, lang: to, pending: undefined };
}

/**
 * keep:    switch; the edit stays saved under its language (not carried into the other).
 * discard: drop the current-language edit, then switch.
 * cancel:  stay; nothing changes.
 */
export function resolve(r: Recipient, choice: Choice): Recipient {
  if (!r.pending) return r;
  if (choice === "cancel") return { ...r, pending: undefined };
  const edits = { ...r.edits };
  let stale = r.stale;
  if (choice === "discard") {
    delete edits[r.lang];
    stale = stale.filter((l) => l !== r.lang);
  }
  return { ...r, lang: r.pending.to, edits, stale, pending: undefined };
}

/** Facts changed (cases, date…). Regenerate templates; never overwrite an edit, mark it stale. */
export function refresh(r: Recipient, base: Record<Lang, Draft>): Recipient {
  const changed = languages.filter((l) => base[l].text !== r.base[l].text);
  const stale = [...new Set([...r.stale, ...changed.filter((l) => r.edits[l] !== undefined)])];
  return { ...r, base, stale };
}

/** Staff choose to keep a stale edit (they fixed the numbers themselves) or take the fresh template. */
export function settleStale(
  r: Recipient,
  choice: "keep" | "replace",
  lang: Lang = r.lang,
): Recipient {
  const edits = { ...r.edits };
  if (choice === "replace") delete edits[lang];
  return { ...r, edits, stale: r.stale.filter((l) => l !== lang) };
}

export type Approval =
  | {
      readonly ok: true;
      readonly lang: Lang;
      readonly text: string;
      readonly edited: boolean;
      readonly sent: false;
      /** Facts missing from the final text. Shown as a warning; staff decide. */
      readonly missing: readonly Fact[];
      /** Unsaved edits in the other language that will not be used. */
      readonly unusedEdits: readonly Lang[];
    }
  | { readonly ok: false; readonly reason: string };

/** Check before the staff approval checkbox counts. Blocks only on unresolved state or empty/junk text. */
export function approve(r: Recipient): Approval {
  if (r.pending)
    return {
      ok: false,
      reason: "Choose what to do with your unsaved edit before switching language.",
    };
  if (r.stale.includes(r.lang))
    return {
      ok: false,
      reason:
        "The cases or date changed after you edited this message. Keep your edit or use the new text.",
    };
  const final = text(r).trim();
  if (!final) return { ok: false, reason: "Review each offer message first." };
  const bad = junk(final);
  if (bad.length) return { ok: false, reason: "Fix the message text: " + bad.join(", ") + "." };
  return {
    ok: true,
    lang: r.lang,
    text: final,
    edited: edited(r),
    sent: false,
    missing: missingFacts(final, r.base[r.lang].facts),
    unusedEdits: languages.filter((l) => l !== r.lang && Object.hasOwn(r.edits, l)),
  };
}

/** A batch: recipient language is independent per key (order ID or match ID). */
export type Batch = Readonly<Record<string, Recipient>>;
export const update = (b: Batch, key: string, f: (r: Recipient) => Recipient) =>
  ({ ...b, [key]: f(b[key]) }) satisfies Batch;
