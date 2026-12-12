// Reads sample/ through the app's own fixtures. Writes nothing. No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Effect } from "effect";
import { fixtures } from "../scripts/fixtures.ts";
import { review } from "./ingest.ts";
import { template } from "./template.ts";
import { morning, matches, draft as rescueEn, TODAY } from "./rescue.ts";
import {
  orderDraft,
  rescueDraft,
  missingFacts,
  junk,
  lint,
  dateEs,
  clockEs,
  type OrderInput,
  type Lang,
} from "./i18n/templates.ts";
import { glossary } from "./i18n/glossary.ts";
import * as R from "./i18n/recipient-language.ts";
import { defined } from "./test-fixture-assert.ts";

const data = await fixtures();
const orders = await Effect.runPromise(review([...data.orders]));
const byId = (id: string) =>
  defined(
    orders.find((o) => o.id === id),
    id,
  );
const lots = morning(data);
const pairs = lots.flatMap((lot) => matches(data, lot).map((match) => ({ lot, match })));
const langs: Lang[] = ["en", "es"];
const ids = (s: string) => (s.match(/\b(SO\d+|P-\d{3}|PID\d+)\b/g) ?? []).toSorted();
const digits = (s: string) => (s.match(/\d+/g) ?? []).toSorted();

// ---------- Parity: English stays exactly what the app produces today ----------

test("English order drafts match src/template.ts for every sample order", () => {
  assert.ok(orders.length > 100);
  for (const o of orders) assert.equal(orderDraft(o, "en").text, template(o).text, o.id);
});

test("English rescue drafts match src/rescue.ts for every eligible pallet × agency", () => {
  assert.ok(pairs.length > 50, String(pairs.length));
  for (const { lot, match } of pairs)
    for (const cases of [1, 12])
      assert.equal(
        rescueDraft({ lot, match, cases, today: TODAY }, "en").text,
        rescueEn(lot, match, cases),
        lot.p.pallet_id + " " + match.id,
      );
});

// ---------- Fidelity across languages ----------

test("Spanish order drafts keep every ID, number and fact of the English draft", () => {
  for (const o of orders) {
    const en = orderDraft(o, "en", { quoteNote: true, listUnconfirmed: true });
    const es = orderDraft(o, "es", { quoteNote: true, listUnconfirmed: true });
    assert.deepEqual(ids(es.text), ids(en.text), o.id);
    // Spanish adds only the day of month from the requested date (and the ISO date stays).
    const extra = digits(es.text);
    for (const d of digits(en.text)) {
      const i = extra.indexOf(d);
      assert.ok(i >= 0, o.id + " lost number " + d);
      extra.splice(i, 1);
    }
    assert.ok(extra.length <= 1, o.id + " extra numbers " + extra);
    for (const d of [en, es]) {
      assert.deepEqual(missingFacts(d.text, d.facts), [], o.id + " " + d.lang);
      assert.deepEqual(junk(d.text), [], o.id);
      assert.deepEqual(lint(orderDraft(o, d.lang).text), [], o.id + " template text is clean");
    }
    assert.equal(en.facts.length, es.facts.length, o.id);
  }
});

test("Spanish rescue drafts keep partner ID, cases, time and storage", () => {
  for (const { lot, match } of pairs) {
    const en = rescueDraft({ lot, match, cases: 7, today: TODAY }, "en");
    const es = rescueDraft({ lot, match, cases: 7, today: TODAY }, "es");
    assert.deepEqual(ids(es.text), ids(en.text));
    assert.match(es.text, /\b7 cajas\b/);
    // The export label always stays. A Spanish name appears only from the catalog.
    const named = es.text.includes("; etiqueta: " + lot.p.item_description + ")");
    assert.ok(named || es.text.includes(lot.name.toLowerCase()), "label or verbatim name");
    assert.equal(
      named,
      es.review.notes.some((n) =>
        n.includes("Spanish product name from the app catalog (" + lot.p.item_code + ")"),
      ),
    );
    assert.deepEqual(missingFacts(es.text, es.facts), []);
    assert.deepEqual([...junk(es.text), ...lint(es.text)], []);
    assert.equal(en.facts.length, es.facts.length);
  }
  const one = rescueDraft({ ...pairs[0], cases: 1, today: TODAY }, "es");
  assert.match(one.text, /\b1 caja\b/);
  assert.doesNotMatch(one.text, /1 cajas/);
});

test("Dates and times render in plain US Spanish with the ISO date kept", () => {
  assert.equal(dateEs("2026-12-07"), "lunes 7 de diciembre (2026-12-07)");
  assert.equal(dateEs("2026-12-13"), "domingo 13 de diciembre (2026-12-13)");
  assert.equal(dateEs("12/7"), "12/7", "unreadable dates pass through untouched");
  assert.equal(clockEs("08:30"), "8:30 a.m.");
  assert.equal(clockEs("12:00"), "12 p.m.");
  assert.equal(clockEs("00:15"), "12:15 a.m.");
  assert.equal(clockEs("16:00"), "4 p.m.");
  assert.equal(clockEs("9ish"), "9ish");
  assert.equal(clockEs("25:60"), "25:60");
  assert.equal(dateEs("2026-02-30"), "2026-02-30");
  const today = defined(
    pairs.find(
      (p) => p.match.event.date === TODAY && p.match.event.distribution_type !== "Mobile market",
    ),
    "a non-mobile event today",
  );
  const es = rescueDraft({ ...today, cases: 3, today: TODAY }, "es").text;
  assert.match(es, /hoy, viernes 11 de diciembre/);
});

// ---------- Real story orders ----------

test("SO900430 freezer and time holds carry over to Spanish", () => {
  const o = byId("SO900430");
  const es = orderDraft(o, "es").text;
  const en = orderDraft(o, "en").text;
  if (en.includes("frozen items")) assert.match(es, /congelados/);
  if (en.includes("You requested")) assert.match(es, /Usted pidió las \d/);
  assert.ok(es.includes("SO900430"));
});

test("Order line changes keep both quantities in Spanish", () => {
  const withChanges = orders.filter((o) =>
    orderDraft(o, "en").text.includes("Changes to your order"),
  );
  assert.ok(withChanges.length > 0);
  for (const o of withChanges) {
    const es = orderDraft(o, "es").text;
    assert.match(es, /Cambios en su pedido:/);
    for (const l of o.lines)
      if (es.includes(l.description + " — cambió de "))
        assert.ok(es.includes(" de " + l.ordered + " a " + l.quantity + " caja"));
  }
});

// ---------- Blanks ----------

const blank: OrderInput = {
  id: "SO000001",
  date: "",
  mode: "",
  time: "",
  window: "",
  comment: "",
  flags: [],
  lines: [],
};

test("Blank source values never render as junk in either language", () => {
  for (const lang of langs) {
    const d = orderDraft(blank, lang, { quoteNote: true, listUnconfirmed: true });
    assert.deepEqual(junk(d.text), [], lang + ": " + d.text);
    assert.ok(d.text.includes("SO000001"));
    assert.ok(d.blanks.includes("requested_date"));
    assert.ok(d.blanks.includes("delivery_or_pickup"));
    const pickup = orderDraft({ ...blank, mode: "Pickup", date: "2026-12-12" }, lang);
    assert.ok(pickup.blanks.includes("time_partner_chose"));
    assert.deepEqual(junk(pickup.text), []);
  }
  const mm = pairs.find((p) => p.match.event.distribution_type === "Mobile market");
  const pantry = defined(
    pairs.find((p) => p.match.event.distribution_type !== "Mobile market"),
    "a pantry event",
  );
  for (const lang of langs) {
    const noTime = rescueDraft(
      {
        ...pantry,
        match: { ...pantry.match, event: { ...pantry.match.event, start_time: "" } },
        cases: 2,
        today: TODAY,
      },
      lang,
    );
    assert.doesNotMatch(noTime.text, /12 AM|12 a\.m\./, "blank time must not become midnight");
    assert.ok(noTime.blanks.includes("start_time"));
    assert.deepEqual(junk(noTime.text), []);
    if (mm) {
      const d = rescueDraft(
        {
          ...mm,
          match: { ...mm.match, partner: { ...mm.match.partner, town: "" } },
          cases: 2,
          today: TODAY,
        },
        lang,
      );
      assert.deepEqual(junk(d.text), [], d.text);
      assert.ok(d.blanks.includes("partner town"));
    }
  }
});

test("Lines with no numeric quantity are reported, and listed only when asked", () => {
  const o = {
    ...blank,
    date: "2026-12-12",
    mode: "Delivery",
    lines: [{ description: "BREAD ASST", ordered: "3", quantity: "See note", stage: "ordered" }],
  };
  for (const lang of langs) {
    assert.ok(orderDraft(o, lang).blanks.some((b) => b.includes("BREAD ASST")));
    assert.ok(!orderDraft(o, lang).text.includes("BREAD ASST"));
    assert.ok(orderDraft(o, lang, { listUnconfirmed: true }).text.includes("BREAD ASST"));
    assert.ok(orderDraft(o, lang).review.notes.some((n) => n.includes("not mentioned")));
  }
});

// ---------- Original notes ----------

test("Partner comments are quoted verbatim and never translated", () => {
  const noted = orders.filter((o) => o.comment.trim());
  assert.ok(noted.length > 10);
  for (const o of noted)
    for (const lang of langs) {
      const d = orderDraft(o, lang, { quoteNote: true });
      assert.ok(d.text.includes("“" + o.comment + "”"), o.id);
      assert.ok(d.facts.some((f) => f.kind === "note" && f.value === o.comment));
      assert.ok(
        !orderDraft(o, lang).text.includes(o.comment) || template(o).text.includes(o.comment),
        "off by default",
      );
    }
  const tricky = {
    ...blank,
    date: "2026-12-12",
    comment: "No  freezer space!! ¿ok? <b>x</b> SO123 —5 cs",
  };
  const quoted = R.start(
    {
      en: orderDraft(tricky, "en", { quoteNote: true }),
      es: orderDraft(tricky, "es", { quoteNote: true }),
    },
    "es",
  );
  assert.ok(R.text(quoted).includes("“" + tricky.comment + "”"));
  assert.ok(R.approve(quoted).ok, "a messy verbatim note does not block approval");
});

test("Driver handwritten notes never reach the partner text", () => {
  const notes = data.deliveries.map((d) => d.handwritten_note).filter((n) => n.trim().length > 3);
  for (const o of orders)
    for (const lang of langs) {
      const t = orderDraft(o, lang, { quoteNote: true, listUnconfirmed: true }).text;
      for (const n of notes)
        if (!o.comment.includes(n)) assert.ok(!t.includes(n), o.id + " leaked driver note");
    }
});

// ---------- Staff review ----------

test("Every draft is unsent, needs review, and Spanish asks for a Spanish reader", () => {
  for (const lang of langs) {
    const d = orderDraft(orders[0], lang);
    assert.equal(d.review.required, true);
    assert.equal(d.review.sent, false);
    assert.equal(d.source, "Template");
    assert.equal(
      lang === "es",
      d.review.notes.some((n) => n.includes("Spanish reader")),
    );
  }
});

test("Edited text that drops a fact is flagged, not blocked", () => {
  const o = byId("SO900581");
  const base = { en: orderDraft(o, "en"), es: orderDraft(o, "es") };
  let r = R.start(base, "es");
  r = R.edit(r, R.text(r).replace("SO900581", "su pedido"));
  const a = R.approve(r);
  assert.ok(a.ok);
  if (a.ok) {
    assert.equal(a.edited, true);
    assert.equal(a.lang, "es");
    assert.equal(a.sent, false);
    assert.ok(a.missing.some((f) => f.value === "SO900581"));
  }
});

// ---------- Recipient language and unsaved edits ----------

const pantries = pairs.filter((p) => p.match.event.distribution_type !== "Mobile market");
const drafts = (i: number, cases: number) => ({
  en: rescueDraft({ ...pantries[i], cases, today: TODAY }, "en"),
  es: rescueDraft({ ...pantries[i], cases, today: TODAY }, "es"),
});

test("Each recipient keeps its own language", () => {
  let b: R.Batch = { a: R.start(drafts(0, 5)), b: R.start(drafts(1, 5)) };
  b = R.update(b, "b", (r) => R.choose(r, "es"));
  assert.equal(b.a.lang, "en");
  assert.equal(b.b.lang, "es");
  assert.match(R.text(b.b), /cajas/);
});

test("Switching language with an unsaved edit waits for an explicit choice", () => {
  let r = R.edit(R.start(drafts(0, 5)), "Hi team, 5 cases today? Reply YES or NO.");
  r = R.choose(r, "es");
  assert.equal(r.lang, "en", "no silent switch");
  assert.deepEqual(r.pending, { to: "es" });
  assert.equal(R.approve(r).ok, false, "pending switch blocks approval");

  const cancelled = R.resolve(r, "cancel");
  assert.equal(cancelled.lang, "en");
  assert.equal(R.text(cancelled), "Hi team, 5 cases today? Reply YES or NO.");

  const kept = R.resolve(r, "keep");
  assert.equal(kept.lang, "es");
  assert.equal(R.text(kept), kept.base.es.text, "edit is not carried into Spanish");
  assert.equal(kept.edits.en, "Hi team, 5 cases today? Reply YES or NO.");
  const a = R.approve(kept);
  assert.ok(a.ok && a.unusedEdits.includes("en"), "approval reports the unused English edit");
  assert.equal(
    R.text(R.choose(kept, "en")),
    "Hi team, 5 cases today? Reply YES or NO.",
    "edit restored on switching back",
  );

  const discarded = R.resolve(r, "discard");
  assert.equal(discarded.lang, "es");
  assert.equal(discarded.edits.en, undefined);
});

test("Switching with no edit is immediate; typing back the template clears the edit", () => {
  const base = drafts(0, 5);
  const r = R.start(base);
  assert.equal(R.choose(r, "es").lang, "es");
  const undone = R.edit(R.edit(r, "x"), base.en.text);
  assert.equal(R.edited(undone), false);
  assert.equal(R.choose(undone, "es").pending, undefined);
});

test("Changing cases marks the edit stale instead of dropping it", () => {
  let r = R.edit(R.start(drafts(0, 5)), "Hi team, can you take 5 cases?");
  r = R.refresh(r, drafts(0, 9));
  assert.equal(R.text(r), "Hi team, can you take 5 cases?", "edit kept");
  assert.deepEqual(r.stale, ["en"]);
  const blocked = R.approve(r);
  assert.ok(!blocked.ok && blocked.reason.includes("changed"));
  const replaced = R.settleStale(r, "replace");
  assert.match(R.text(replaced), /9 cases/);
  const keptStale = R.settleStale(r, "keep");
  const a = R.approve(keptStale);
  assert.ok(
    a.ok && a.missing.some((f) => f.value === "9"),
    "kept edit warns the new count is missing",
  );
  // A refresh with no text change does not mark anything stale.
  assert.deepEqual(R.refresh(R.edit(R.start(drafts(0, 5)), "x"), drafts(0, 5)).stale, []);
});

test("Empty or junk final text is blocked", () => {
  assert.equal(R.approve(R.edit(R.start(drafts(0, 5)), "   ")).ok, false);
  assert.equal(R.approve(R.edit(R.start(drafts(0, 5)), "Hola undefined")).ok, false);
});

test("Glossary covers the words the Spanish templates use", () => {
  const all = [
    ...orders.map((o) => orderDraft(o, "es").text),
    ...pantries.map((p) => rescueDraft({ ...p, cases: 2, today: TODAY }, "es").text),
  ].join("\n");
  for (const k of ["case", "order", "driver", "frozen", "yes", "questions", "thanks"] as const)
    assert.ok(all.toLowerCase().includes(glossary[k].es.toLowerCase().replace(/[¡!]/g, "")), k);
  for (const avoid of ["orden", "frízer", "pick-up", "ventana"])
    assert.ok(!all.toLowerCase().includes(avoid), avoid);
});

test("Spanish product names require an exact catalog match", () => {
  const { lot, match } = defined(
    pairs.find((pair) => pair.lot.p.pallet_id === "PID487706"),
    "PID487706",
  );
  const draft = (candidate: typeof lot) =>
    rescueDraft({ lot: candidate, match, cases: 12, today: TODAY }, "es").text;
  assert.match(draft(lot), /comidas preparadas surtidas .*etiqueta: DELI MEALS ASST/);
  for (const candidate of [
    { ...lot, name: "Unlisted food" },
    { ...lot, p: { ...lot.p, item_description: "OTHER" } },
    { ...lot, p: { ...lot.p, item_code: "UNKNOWN" } },
    { ...lot, p: { ...lot.p, storage: "Frozen" as const } },
  ]) {
    assert.doesNotMatch(draft(candidate), /comidas preparadas surtidas|; etiqueta:/);
    assert.ok(draft(candidate).includes(candidate.name.toLowerCase()));
  }
});
