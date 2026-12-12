import assert from "node:assert/strict";

import { test } from "node:test";
import { fixtures } from "../scripts/fixtures.ts";
import { matches, morning } from "./rescue.ts";
import { rescue as r } from "./i18n/rescue.ts";

type Signature<T> = T extends (...args: infer A) => string ? A : string;
type Mismatch = {
  [K in keyof typeof r]: Signature<(typeof r)[K]["en"]> extends Signature<(typeof r)[K]["es"]>
    ? Signature<(typeof r)[K]["es"]> extends Signature<(typeof r)[K]["en"]>
      ? never
      : K
    : K;
}[keyof typeof r];
// Compiles only when every English and Spanish entry has the same signature.
const parity: [Mismatch] extends [never] ? true : Mismatch = true;
const isText = Schema.is(Schema.String);
const entries = Object.values(r);
const english = new Set<string>(entries.map(({ en }) => en).filter(isText));
test("matching bilingual signatures and nonempty text", () => {
  assert.equal(parity, true);
  for (const [key, { en, es }] of Object.entries(r)) {
    assert.match(key, /^[a-z][A-Za-z0-9]+$/);
    assert.equal(isText(en), isText(es));
    if (isText(es)) {
      assert.ok(es.trim());
    } else assert.equal(en.length, es.length);
  }
});

test("sample ranking, storage and transport reasons match English exactly", async () => {
  const data = await fixtures();
  for (const p of data.partners) assert.ok(english.has(p.type), p.type);
  for (const p of data.pallets) {
    assert.ok(english.has(p.storage), p.storage);
    if (p.category) assert.ok(english.has(p.category), p.category);
  }
  const candidates = morning(data).flatMap((lot) => matches(data, lot));
  assert.ok(candidates.length);
  for (const c of candidates) {
    assert.ok(english.has(c.storage), c.storage);
    assert.ok(english.has(c.availability), c.availability);
    const stops = data.deliveries.filter(
      (d) =>
        d.date === c.event.date && d.who === c.partner.partner_id && d.stop_type === "Delivery",
    );
    assert.equal(
      c.transport,
      c.event.distribution_type === "Mobile market"
        ? r.plannedDrop.en(c.event.food_drop_time)
        : stops.length
          ? r.deliveryWindow.en(
              stops.map((d) => d.window_given).join(", "),
              stops.some((d) => !!d.handwritten_note),
            )
          : c.partner.gets_food_by === "Pickup at MCFB dock"
            ? r.dockPickup.en
            : r.noDeliverySheet.en,
    );
  }
});

test("English phrasing, date basis, quantities and accessible names", () => {
  assert.equal(r.stockEquation.en("20", "3", 0, 17), "20 on hand − 3 ordered = 17");
  assert.equal(r.stockEquation.en("20", "3", 2, 15), "20 on hand − 3 ordered − 2 held = 15");
  assert.equal(r.cases.en(0), "0 cases");
  assert.equal(r.cases.es(1), "1 caja");
  assert.equal(r.pallets.es(2), "2 tarimas");
  assert.equal(r.estimateDays.en(1), "Est. 1 day");
  assert.equal(r.sheetLabelToday.en("Dec 11"), "Label today · Dec 11");
  assert.equal(
    r.selectGroup.en("Deli", r.checkQuantity.en(r.cases.en(3))),
    "Select Deli · 3 cases to check",
  );
  assert.equal(r.reviewOffers.en(0), "Review offer");
  assert.equal(r.approveOffers.en(2), "Approve 2 offers");
  assert.equal(
    r.approvedLocally.en(1),
    "Offer approved locally. Nothing sent or updated in inventory.",
  );
  assert.equal(
    r.insufficientCases.en("P-041"),
    "Not enough cases for P-041 by its distribution date.",
  );
});

test("retain literal IDs, times, notes and counts even when they resemble tokens", () => {
  const note = " P-041 · PID487307 · town:Conroe\n6:30 AM & <dock>  ";
  for (const lang of ["en", "es"] as const) {
    assert.ok(r.sheetTransport[lang](note).endsWith(note));
    assert.ok(r.confirmed[lang](36, note).endsWith(note));
    assert.ok(r.plannedDrop[lang]("16:00").includes("16:00"));
    assert.ok(r.deliveryWindow[lang]("08:00–09:00", true).includes("08:00–09:00"));
    assert.ok(
      r.inspectOffer[lang]("M3000", "P-041", r.cases[lang](36)).includes("M3000 · P-041 · 36"),
    );
    assert.ok(r.households[lang]("06").includes("06"));
    assert.equal(r.sheetSignoff[lang].match(/□/g)?.length, 2);
  }
});

import { Effect, Schema } from "effect";
import { TestHost } from "effect/ui/testing";
import { must } from "./rescue-test-fixtures.ts";
import { registerHooks } from "node:module";
import {
  firstFood,
  foods,
  foodMatches,
  transition,
  restore,
  allocate,
  heldPicks,
} from "./rescue.ts";
import { recipient, remember, failure } from "./rescue-language.ts";
import { approve, edit, choose, resolve, settleStale, text } from "./i18n/recipient-language.ts";

const data = await fixtures();
const food = must(
  firstFood(
    data,
    foods(morning(data).filter((l) => l.priority === "today" || l.priority === "soon")),
    [],
  ),
  "a food due today or soon in the sample data",
);
const [a, b] = foodMatches(data, food, []);
const lot = food.lots[0];

test("draft edits stay with the recipient and need fresh review after quantity changes", () => {
  const original = edit(recipient(lot, a, 5), "  Staff note · 5  ");
  const switching = choose(original, "es");
  assert.equal(approve(switching).ok, false);
  const spanish = resolve(switching, "keep");
  assert.equal(recipient(lot, b, 5).lang, "en");
  assert.match(text(spanish), /5 cajas/);
  const changed = recipient(lot, a, 6, remember(spanish, 5));
  assert.match(text(changed), /6 cajas/);
  const stale = choose(changed, "en");
  assert.equal(text(stale), "  Staff note · 5  ");
  assert.equal(approve(stale).ok, false);
  assert.equal(approve(settleStale(stale, "keep")).ok, true);
  assert.match(text(settleStale(stale, "replace")), /6 cases/);
});

test("mixed-language batches preserve approved text, pulls, errors and transport through restore", () => {
  const requests = [a, b].map((c, i) => {
    const language = i ? ("en" as const) : ("es" as const);
    return {
      matchId: c.id,
      cases: 3,
      language,
      text: text(choose(recipient(lot, c, 3), language)),
    };
  });
  const offers = transition(data, [], {
    type: "approveBatch",
    palletIds: food.lots.map((l) => l.p.pallet_id),
    requests,
    checked: true,
  });
  const accepted = transition(data, offers, { type: "reply", id: "1", accepted: 2 });
  const ready = transition(data, accepted, {
    type: "handoff",
    id: "1",
    transport: "Puerta B · 9:00",
    checked: true,
  });
  const Json = Schema.fromJsonString(Schema.Unknown);
  assert.deepEqual(restore(data, Schema.decodeSync(Json)(Schema.encodeSync(Json)(ready))), ready);
  assert.deepEqual(
    ready.map((o) => o.language),
    ["es", "en"],
  );
  assert.deepEqual(
    ready.map((o) => o.text),
    requests.map((o) => o.text),
  );
  assert.deepEqual(heldPicks(ready[0]), [{ palletId: offers[0].palletId, cases: 2 }]);
  assert.throws(
    () => allocate(data, food, [], [{ matchId: a.id, cases: 9999 }]),
    (e) => failure(e).es === r.insufficientCases.es(a.partner.partner_id),
  );
});

test("the mounted desk changes only staff language during edits, pending saves and print", async () => {
  // Skip browser-only registration of the custom element. TestHost renders its host node.
  const hook = registerHooks({
    resolve(specifier, ctx, next) {
      return specifier === "rich-input"
        ? { url: "data:text/javascript,export{}", shortCircuit: true }
        : next(specifier, ctx);
    },
  });
  Object.assign(globalThis, { HOUSTON: data });
  const { Rescue, M } = await import("./rescue-view.ts").finally(() => {
    hook.deregister();
    Reflect.deleteProperty(globalThis, "HOUSTON");
  });
  await Effect.runPromise(
    Effect.gen(function* () {
      const root = yield* TestHost.mount(Rescue, {
        language: "en",
        query: "",
        offers: [],
        locked: false,
      });
      yield* TestHost.settle;
      const match = a.id;
      root.send(M.Assign({ match, amount: "5" }));
      root.send(M.Search({ query: "to", caret: 2 }));
      yield* TestHost.settle;
      const partial = must(root.model(), "model after search");
      root.send(M.Language({ language: "es" }));
      yield* TestHost.settle;
      assert.deepEqual(root.model(), { ...partial, language: "es" });
      root.send(M.Search({ query: "town:" + b.partner.town, caret: -1 }));
      root.send(M.Language({ language: "en" }));
      yield* TestHost.settle;
      assert.equal(must(root.model(), "model after language switch").amounts[match], "5");
      root.send(M.Search({ query: "", caret: -1 }));
      root.send(M.Open({ view: "draft" }));
      root.send(M.DraftLanguage({ match, language: "es" }));
      root.send(M.Edit({ match, note: "Mensaje manual 5" }));
      root.send(M.Check());
      yield* TestHost.settle;
      const before = must(root.model(), "model after check");
      assert.equal(before.checked, true);
      assert.equal(before.notes[match].edits.es, "Mensaje manual 5");
      root.send(M.Language({ language: "es" }));
      yield* TestHost.settle;
      assert.deepEqual(root.model(), { ...before, language: "es" });
      assert.match(root.text(), /Idioma del borrador/);
      root.send(M.Save());
      yield* TestHost.settle;
      const saving = must(root.model(), "model while saving");
      assert.equal(saving.busy, true);
      root.send(M.Language({ language: "en" }));
      yield* TestHost.settle;
      assert.deepEqual(root.model(), { ...saving, language: "en" });
      const offers = transition(data, [], {
        type: "approveBatch",
        palletIds: food.lots.map((l) => l.p.pallet_id),
        requests: [{ matchId: match, cases: 5, language: "es", text: "Mensaje manual 5" }],
        checked: true,
      });
      root.send(M.Reload({ offers, offerId: "1", notice: r.copied }));
      root.send(M.Quantity({ amount: "2" }));
      root.send(M.Language({ language: "es" }));
      yield* TestHost.settle;
      assert.equal(must(root.model(), "model after reload").amount, "2");
      assert.ok(root.text().includes("Mensaje manual 5"));
      assert.ok(root.text().includes(r.copied.es));
      const accepted = transition(data, offers, { type: "reply", id: "1", accepted: 2 });
      const transport = "Dock B · 09:00";
      root.send(M.Reload({ offers: accepted, offerId: "1", notice: r.replyRecorded }));
      root.send(M.Transport({ transport }));
      root.send(M.Check());
      root.send(M.Language({ language: "en" }));
      yield* TestHost.settle;
      const handoff = must(root.model(), "model after transport");
      assert.equal(handoff.checked, true);
      assert.equal(handoff.transport, transport);
      root.send(M.Sync({ offers: accepted }));
      root.send(M.Language({ language: "es" }));
      yield* TestHost.settle;
      const synced = must(root.model(), "model after sync");
      assert.equal(synced.transport, transport);
      assert.equal(synced.offerId, "1");
      assert.ok(root.text().includes(r.offersChanged.es));
      root.send(M.Language({ language: "en" }));
      const ready = transition(data, accepted, {
        type: "handoff",
        id: "1",
        transport,
        checked: true,
      });
      root.send(M.Reload({ offers: ready, offerId: "1", notice: r.sheetAdded }));
      root.send(M.Open({ view: "sheet" }));
      yield* TestHost.settle;
      assert.ok(root.text().includes(r.warehouseSheet.en));
      root.send(M.Language({ language: "es" }));
      yield* TestHost.settle;
      for (const part of [
        r.warehouseSheet.es,
        ready[0].palletId,
        transport,
        "2 cajas",
        r.sheetSignoff.es,
      ])
        assert.ok(root.text().includes(part), part);
      root.send(M.Blocked());
      root.send(M.Open({ view: "sheet" }));
      root.send(M.Language({ language: "en" }));
      yield* TestHost.settle;
      assert.ok(must(root.model(), "model after block").locked);
      assert.ok(root.text().includes(r.readOnly.en));
      assert.ok(!root.text().includes(r.sheetSignoff.en));
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
  );
});
