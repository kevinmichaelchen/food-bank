// The /rescue view: the food grid, the focused food and the optional Claude
// wording panel. Model replies are simulated here; nothing calls a model.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { Effect, Predicate, Schema, type Scope } from "effect";
import { TestHost } from "effect/ui/testing";
import { fixtures } from "../scripts/fixtures.ts";
import { rescue as r } from "./i18n/rescue.ts";
import { foodMatches, foods, morning, transition } from "./rescue.ts";
import { refineRescueDraft } from "./rescue-ai-client.ts";
import { modelOf, must } from "./rescue-test-fixtures.ts";

const data = await fixtures();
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

// The fetch stub reads and writes JSON bodies through Schema.
const Json = Schema.fromJsonString(Schema.Unknown);
const urgent = foods(morning(data).filter((l) => l.priority === "today" || l.priority === "soon"));
const deli = urgent[0];
const produce = must(
  urgent.find((f) => f.name === "Mixed produce box"),
  "Mixed produce box is urgent",
);
const [a, b] = foodMatches(data, deli, []);
const props = { language: "en" as const, query: "", offers: [], locked: false };
const run = <E>(body: Effect.Effect<void, E, TestHost.TestHost | Scope.Scope>) =>
  Effect.runPromise(body.pipe(Effect.scoped, Effect.provide(TestHost.layer())));

test("the desk opens on a grid of food cards and a card opens one focused food", async () => {
  await run(
    Effect.gen(function* () {
      const root = yield* TestHost.mount(Rescue, props);
      yield* TestHost.settle;
      const grid = root.text();
      assert.equal(modelOf(root).focus, false);
      for (const part of [
        r.foodsHeading.en(urgent.length),
        "Assorted deli meals",
        r.suggestedFirst.en,
        r.urgencyToday.en,
        // Earliest date and basis, and its share of the free stock.
        "Label today · 36 cases",
        "195",
        r.statCases.en(195),
        r.cardSuggest.en,
        "Mixed produce box",
        "Est. today · verify label",
      ])
        assert.ok(grid.includes(part), part);
      // No split, draft or suggestion until a food is open.
      assert.ok(!grid.includes(r.casesByAgency.en(1).split(" (")[0]));
      assert.ok(!grid.includes(r.suggestedOffer.en));

      root.send(M.Pick({ pid: deli.id }));
      yield* TestHost.settle;
      assert.equal(modelOf(root).focus, true);
      assert.equal(modelOf(root).pid, deli.id);
      assert.equal(root.emitted.at(-1)?._tag, "Focus");
      const open = root.text();
      for (const part of [
        r.backToFoods.en,
        r.suggestedOffer.en,
        "Offer 36 cases of Assorted deli meals to Community pantry in Magnolia (P-041) for Fri, Dec 11, 5:30 PM",
        "Label today · Dec 11 · earliest date this agency can receive · Cooler listed · Same-day interest",
        // Never a capacity claim: P-041 lists half a cold pallet.
        "Listed cold storage: 0.5 pallets. The case count is free stock, not what the agency can hold. Confirm space.",
        r.splitInstead.en,
        "Cases by agency",
      ])
        assert.ok(open.includes(part), part);
      assert.ok(!open.includes(r.foodsHeading.en(urgent.length)), "the grid is replaced");

      // Back returns to the grid and names the card to refocus.
      root.send(M.Back());
      yield* TestHost.settle;
      assert.equal(modelOf(root).focus, false);
      const back = root.emitted.at(-1);
      assert.ok(Predicate.isTagged(back, "Back"), "Back emits Back");
      assert.deepEqual(Object.keys(back).toSorted(), ["_tag", "pid"]);
      assert.equal(back.pid, deli.id);
      assert.ok(root.text().includes(r.foodsHeading.en(urgent.length)));

      // A later food shows its own suggestion when picked.
      root.send(M.Pick({ pid: produce.id }));
      yield* TestHost.settle;
      assert.match(root.text(), /Offer 19 cases of Mixed produce box/);

      root.send(M.Language({ language: "es" }));
      yield* TestHost.settle;
      assert.ok(root.text().includes(r.backToFoods.es));
      assert.ok(root.text().includes("Ofrezca 19 cajas de"));
    }),
  );
});

test("the split survives search, the map's town filter, Back and reopening the food", async () => {
  await run(
    Effect.gen(function* () {
      const root = yield* TestHost.mount(Rescue, props);
      yield* TestHost.settle;
      root.send(M.Pick({ pid: deli.id }));
      root.send(M.Assign({ match: a.id, amount: "5" }));
      root.send(M.Assign({ match: b.id, amount: "4" }));
      yield* TestHost.settle;
      // Entered amounts replace the suggestion with the split's own Review button.
      assert.ok(!root.text().includes(r.suggestedOffer.en));
      root.send(M.Search({ query: "town:" + b.partner.town, caret: -1 }));
      yield* TestHost.settle;
      assert.equal(modelOf(root).focus, true, "the map's town filter keeps the food open");
      assert.deepEqual(modelOf(root).amounts, { [a.id]: "5", [b.id]: "4" });
      root.send(M.Search({ query: "", caret: -1 }));
      root.send(M.Back());
      yield* TestHost.settle;
      assert.deepEqual(modelOf(root).amounts, { [a.id]: "5", [b.id]: "4" });
      root.send(M.Pick({ pid: deli.id }));
      yield* TestHost.settle;
      assert.deepEqual(modelOf(root).amounts, { [a.id]: "5", [b.id]: "4" });
      root.send(M.Open({ view: "draft" }));
      root.send(M.Edit({ match: a.id, note: "Staff wording 5" }));
      root.send(M.Check());
      yield* TestHost.settle;
      assert.ok(root.text().includes(r.approveOffers.en(2)));
      // Changing a quantity needs a fresh check, as before.
      root.send(M.Open({ view: "list" }));
      yield* TestHost.settle;
      assert.equal(modelOf(root).focus, true, "back from review shows the split");
      root.send(M.Assign({ match: b.id, amount: "3" }));
      yield* TestHost.settle;
      assert.equal(modelOf(root).checked, false);
      assert.equal(modelOf(root).notes[a.id].edits.en, "Staff wording 5");

      // A search that hides the open food falls back to the grid.
      root.send(M.Search({ query: "priority:check", caret: -1 }));
      yield* TestHost.settle;
      assert.equal(modelOf(root).focus, false);
      assert.ok(root.text().includes(r.urgencyCheck.en));
      assert.ok(root.text().includes(r.cardCheck.en));
    }),
  );
});

test("a single-food link or a reload reopens that food; a locked desk still shows the grid", async () => {
  await run(
    Effect.gen(function* () {
      const linked = yield* TestHost.mount(Rescue, {
        ...props,
        query: 'food:"Assorted deli meals"',
      });
      yield* TestHost.settle;
      assert.equal(modelOf(linked).focus, true);
      assert.equal(modelOf(linked).pid, deli.id);
    }),
  );
  await run(
    Effect.gen(function* () {
      const reloaded = yield* TestHost.mount(Rescue, { ...props, focus: produce.id });
      yield* TestHost.settle;
      assert.equal(modelOf(reloaded).pid, produce.id);
      assert.equal(modelOf(reloaded).focus, true);
    }),
  );
  await run(
    Effect.gen(function* () {
      const gone = yield* TestHost.mount(Rescue, { ...props, focus: "no such food" });
      yield* TestHost.settle;
      assert.equal(modelOf(gone).focus, false);
    }),
  );
  await run(
    Effect.gen(function* () {
      const locked = yield* TestHost.mount(Rescue, { ...props, locked: true });
      yield* TestHost.settle;
      assert.ok(locked.text().includes(r.foodsHeading.en(urgent.length)));
      locked.send(M.Pick({ pid: deli.id }));
      yield* TestHost.settle;
      assert.ok(!locked.text().includes(r.suggestedOffer.en), "nothing to act on while locked");
      assert.ok(locked.text().includes(r.readOnly.en));
    }),
  );
});

test("a sync from another tab keeps the open food while it still has stock", async () => {
  await run(
    Effect.gen(function* () {
      const root = yield* TestHost.mount(Rescue, props);
      root.send(M.Pick({ pid: deli.id }));
      yield* TestHost.settle;
      const offers = transition(data, [], {
        type: "approveBatch",
        palletIds: produce.lots.map((l) => l.p.pallet_id),
        requests: [{ matchId: foodMatches(data, produce, [])[0].id, cases: 1, text: "Other tab" }],
        checked: true,
      });
      root.send(M.Sync({ offers }));
      yield* TestHost.settle;
      assert.equal(modelOf(root).focus, true);
      assert.equal(modelOf(root).pid, deli.id);
      assert.ok(root.text().includes(r.offersChanged.en));
    }),
  );
});

test("Claude wording is optional, stays a suggestion and never replaces staff edits (simulated)", async () => {
  const realFetch = globalThis.fetch;
  try {
    await run(
      Effect.gen(function* () {
        const root = yield* TestHost.mount(Rescue, props);
        root.send(M.Pick({ pid: deli.id }));
        root.send(M.Suggest());
        yield* TestHost.settle;
        const review = modelOf(root);
        assert.equal(review.view, "draft");
        assert.equal(review.assignedFood, deli.lots.map((l) => l.p.pallet_id).join(","));
        assert.deepEqual(review.amounts, { [a.id]: "36" });
        assert.equal(review.checked, false);
        assert.ok(root.text().includes(r.approveOffers.en(1)));
        assert.ok(root.text().includes(r.verifyOffers.en));
        // Absent until the server says the feature is configured.
        assert.ok(!root.text().includes(r.aiSuggest.en));
        root.send(M.AiReady({ available: true }));
        yield* TestHost.settle;
        assert.ok(root.text().includes(r.aiSuggest.en));

        // The request carries only IDs, cases and the draft language.
        root.send(M.Refine({ match: a.id }));
        yield* TestHost.settle;
        const asked = modelOf(root).ai[a.id];
        assert.equal(asked.status, "loading");
        const event = root.emitted.at(-1);
        assert.ok(Predicate.isTagged(event, "Refine"), "Refine emits Refine");
        assert.deepEqual(
          event.palletIds,
          deli.lots.map((l) => l.p.pallet_id),
        );
        assert.equal(event.cases, 36);
        assert.equal(event.language, "en");

        // Simulated endpoint: the client posts the selection and returns text.
        let posted: unknown;
        const stub = async (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
          posted = await Schema.decodePromise(Json)(await new Response(init?.body).text());
          return new Response(
            Schema.encodeSync(Json)({
              text: "Hello P-041, 36 cases?",
              source: "claude",
              model: "anthropic/claude-haiku-5.5",
            }),
          );
        };
        globalThis.fetch = stub;
        const text = yield* Effect.promise(() =>
          refineRescueDraft({
            palletIds: event.palletIds,
            matchId: event.match,
            cases: event.cases,
            language: event.language,
          }),
        );
        assert.deepEqual(posted, {
          palletIds: event.palletIds,
          matchId: a.id,
          cases: 36,
          language: "en",
        });
        // A reply for other facts is ignored.
        root.send(M.Refined({ match: a.id, key: "stale", text: "Old" }));
        yield* TestHost.settle;
        assert.equal(modelOf(root).ai[a.id].status, "loading");
        root.send(M.Refined({ match: a.id, key: event.key, text: text ?? "" }));
        yield* TestHost.settle;
        assert.ok(root.text().includes(r.aiSource.en));
        assert.ok(root.text().includes(r.aiUse.en) && root.text().includes(r.aiKeep.en));
        assert.equal(modelOf(root).notes[a.id], undefined, "never applied silently");

        // Keep mine drops the suggestion and leaves the draft alone.
        root.send(M.KeepDraft({ match: a.id }));
        yield* TestHost.settle;
        assert.equal(modelOf(root).ai[a.id], undefined);
        assert.equal(modelOf(root).notes[a.id], undefined);

        // Staff edit, then ask again and use the suggestion: Restore brings the edit back.
        root.send(M.Edit({ match: a.id, note: "Staff wording 36" }));
        root.send(M.Refine({ match: a.id }));
        yield* TestHost.settle;
        const again = modelOf(root).ai[a.id].key;
        root.send(M.Refined({ match: a.id, key: again, text: "Hello P-041, 36 cases?" }));
        root.send(M.Check());
        root.send(M.UseRefined({ match: a.id }));
        yield* TestHost.settle;
        assert.equal(modelOf(root).notes[a.id].edits.en, "Hello P-041, 36 cases?");
        assert.equal(modelOf(root).checked, false, "a new text needs a fresh check");
        assert.ok(root.text().includes(r.aiRestore.en));
        root.send(M.RestoreDraft({ match: a.id }));
        yield* TestHost.settle;
        assert.equal(modelOf(root).notes[a.id].edits.en, "Staff wording 36");

        // After Use, a later staff edit hides Restore so it can't be overwritten.
        root.send(M.Refine({ match: a.id }));
        yield* TestHost.settle;
        const third = modelOf(root).ai[a.id].key;
        root.send(M.Refined({ match: a.id, key: third, text: "Warm hello, 36 cases?" }));
        root.send(M.UseRefined({ match: a.id }));
        root.send(M.Edit({ match: a.id, note: "Warm hello, 36 cases? Staff tweak" }));
        yield* TestHost.settle;
        assert.ok(!root.text().includes(r.aiRestore.en));
        assert.ok(!root.text().includes(r.aiSource.en));
        root.send(M.RestoreDraft({ match: a.id }));
        yield* TestHost.settle;
        assert.equal(modelOf(root).notes[a.id].edits.en, "Warm hello, 36 cases? Staff tweak");

        // A language or quantity change while waiting makes the reply stale.
        root.send(M.KeepDraft({ match: a.id }));
        root.send(M.Refine({ match: a.id }));
        yield* TestHost.settle;
        const waiting = modelOf(root).ai[a.id].key;
        root.send(M.Open({ view: "list" }));
        root.send(M.Assign({ match: a.id, amount: "30" }));
        root.send(M.Open({ view: "draft" }));
        root.send(M.Refined({ match: a.id, key: waiting, text: "Tardío zzz" }));
        yield* TestHost.settle;
        assert.ok(!root.text().includes("Tardío zzz"));
        // Edited text for 36 cases must be rechecked before anything else.
        assert.ok(root.text().includes(r.stale.en));
        assert.ok(!root.text().includes(r.aiSuggest.en));
        root.send(M.Stale({ match: a.id, choice: "replace" }));
        yield* TestHost.settle;
        assert.ok(root.text().includes(r.aiSuggest.en), "the changed draft can ask again");

        // The reviewed suggestion stays while moving between the grid and the food.
        root.send(M.Back());
        root.send(M.Pick({ pid: deli.id }));
        yield* TestHost.settle;
        assert.equal(modelOf(root).amounts[a.id], "30");
        assert.ok(modelOf(root).notes[a.id]);
      }),
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("an unavailable endpoint keeps the panel absent (simulated)", async () => {
  await run(
    Effect.gen(function* () {
      const root = yield* TestHost.mount(Rescue, props);
      root.send(M.Pick({ pid: deli.id }));
      root.send(M.Suggest());
      root.send(M.AiReady({ available: false }));
      yield* TestHost.settle;
      assert.ok(!root.text().includes(r.aiSuggest.en));
      root.send(M.Refine({ match: a.id }));
      yield* TestHost.settle;
      assert.deepEqual(modelOf(root).ai, {}, "no request without the endpoint");
    }),
  );
});
