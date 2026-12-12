// Regression tests for /rescue view performance & exhaustiveness (P6):
// caret-only no-op updates, single current()/searchFor() per view, redundant
// match cache removal, selection preservation on Sync/reload, and exhaustive transportNote.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { Effect, type Scope } from "effect";
import { TestHost } from "effect/ui/testing";
import { fixtures } from "../scripts/fixtures.ts";
import { rescue as r } from "./i18n/rescue.ts";
import { productLabel } from "./i18n/search.ts";
import { foodMatches, foods, morning, transition, transportNote } from "./rescue.ts";
import { must } from "./rescue-test-fixtures.ts";

const data = await fixtures();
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

const allLots = morning(data);
const allFoods = foods(allLots);
const urgentFoods = foods(allLots.filter((l) => l.priority === "today" || l.priority === "soon"));
const deli = urgentFoods[0];
const produce = must(
  urgentFoods.find((f) => f.name === "Mixed produce box"),
  "an urgent mixed produce box in the sample data",
);
const props = { language: "en" as const, query: "", offers: [], locked: false };
const run = <E>(body: Effect.Effect<void, E, TestHost.TestHost | Scope.Scope>) =>
  Effect.runPromise(body.pipe(Effect.scoped, Effect.provide(TestHost.layer())));

test("caret-only Search on valid or empty queries keeps identical model identity and skips re-render", async () => {
  await run(
    Effect.gen(function* () {
      const { host } = yield* TestHost.TestHost;
      const root = yield* TestHost.mount(Rescue, props);
      yield* TestHost.settle;

      // Empty query: caret moves 0 <-> -1 return the exact same model object with 0 commits.
      const prevEmpty = must(root.model(), "mounted model");
      const commitsEmpty = host.commits();
      root.send(M.Search({ query: "", caret: 0 }));
      yield* TestHost.settle;
      assert.strictEqual(root.model(), prevEmpty);
      assert.equal(host.commits(), commitsEmpty);

      root.send(M.Search({ query: "", caret: -1 }));
      yield* TestHost.settle;
      assert.strictEqual(root.model(), prevEmpty);
      assert.equal(host.commits(), commitsEmpty);

      // Valid query: caret moves within/out of "priority:all" return the exact same model and 0 commits.
      root.send(M.Search({ query: "priority:all", caret: 12 }));
      yield* TestHost.settle;
      const prevValid = must(root.model(), "model after valid query");
      const commitsValid = host.commits();
      for (const caret of [11, 5, 0, -1, 12]) {
        root.send(M.Search({ query: "priority:all", caret }));
        yield* TestHost.settle;
        assert.strictEqual(root.model(), prevValid, `caret=${caret} should keep model identity`);
        assert.equal(host.commits(), commitsValid, `caret=${caret} should not re-render`);
      }
    }),
  );
});

test("caret move updates model and display when crossing an invalid/pending token boundary", async () => {
  await run(
    Effect.gen(function* () {
      const { host } = yield* TestHost.TestHost;
      const root = yield* TestHost.mount(Rescue, props);
      yield* TestHost.settle;

      // Typing inside an invalid filter token suppresses the error while pending.
      const q = "apple priority:nope";
      root.send(M.Search({ query: q, caret: q.length }));
      yield* TestHost.settle;
      const inside = must(root.model(), "model with caret inside invalid token");
      const commitsInside = host.commits();
      assert.ok(!root.text().includes("nope"), "error hidden while caret is inside invalid token");

      // Moving caret within the same invalid token is a no-op.
      root.send(M.Search({ query: q, caret: q.length - 2 }));
      yield* TestHost.settle;
      assert.strictEqual(root.model(), inside);
      assert.equal(host.commits(), commitsInside);

      // Moving caret outside the invalid token (blur or arrow into 'apple') reveals the diagnostic.
      root.send(M.Search({ query: q, caret: 2 }));
      yield* TestHost.settle;
      const outside = must(root.model(), "model with caret outside invalid token");
      assert.notStrictEqual(outside, inside);
      assert.equal(outside.caret, 2);
      assert.ok(host.commits() > commitsInside);
      assert.ok(root.text().includes("nope"), "diagnostic renders once caret leaves invalid token");

      // Moving caret to another position still outside the invalid token is a no-op.
      const commitsOutside = host.commits();
      root.send(M.Search({ query: q, caret: -1 }));
      yield* TestHost.settle;
      assert.strictEqual(root.model(), outside);
      assert.equal(host.commits(), commitsOutside);

      // Moving caret back into the invalid token clears the error again.
      root.send(M.Search({ query: q, caret: q.length - 1 }));
      yield* TestHost.settle;
      const backInside = must(root.model(), "model with caret back inside invalid token");
      assert.notStrictEqual(backInside, outside);
      assert.ok(!root.text().includes("nope"), "error clears when caret re-enters invalid token");
    }),
  );
});

test("focused food view updates when caret leaves a pending invalid token and restores when it re-enters", async () => {
  await run(
    Effect.gen(function* () {
      const root = yield* TestHost.mount(Rescue, props);
      yield* TestHost.settle;
      root.send(M.Pick({ pid: deli.id }));
      yield* TestHost.settle;
      assert.equal(must(root.model(), "model after pick").focus, true);

      const q = "priority:nope";
      root.send(M.Search({ query: q, caret: q.length }));
      yield* TestHost.settle;
      assert.equal(
        must(root.model(), "model while typing").focus,
        true,
        "preview keeps focused food open while typing",
      );
      assert.ok(root.text().includes(r.backToFoods.en));

      // Blurring commits the invalid token: focused food falls back to the grid with diagnostic.
      const beforeBlur = must(root.model(), "model before blur");
      root.send(M.Search({ query: q, caret: -1 }));
      yield* TestHost.settle;
      assert.notStrictEqual(root.model(), beforeBlur);
      assert.ok(root.text().includes(r.noMatchingFoods.en));
      assert.ok(root.text().includes("nope"));

      // Re-entering the invalid token restores the focused food panel.
      root.send(M.Search({ query: q, caret: q.length }));
      yield* TestHost.settle;
      assert.ok(root.text().includes(r.backToFoods.en));
    }),
  );
});

test("view output for default grid and priority:all matches expected content in en and es", async () => {
  await run(
    Effect.gen(function* () {
      const root = yield* TestHost.mount(Rescue, props);
      yield* TestHost.settle;

      for (const lang of ["en", "es"] as const) {
        root.send(M.Language({ language: lang }));
        root.send(M.Search({ query: "", caret: -1 }));
        yield* TestHost.settle;

        const defaultText = root.text();
        assert.ok(defaultText.includes(r.morningRescue[lang]));
        assert.ok(defaultText.includes(r.foodsHeading[lang](urgentFoods.length)));
        assert.ok(defaultText.includes(r.suggestedFirst[lang]));
        for (const f of urgentFoods) {
          const lot = f.lots[0];
          const name = productLabel(
            lot.p.item_code,
            lot.p.item_description,
            lot.p.storage,
            lot.name,
            lang,
          );
          assert.ok(defaultText.includes(name), `default grid (${lang}) missing ${name}`);
        }

        root.send(M.Search({ query: "priority:all", caret: -1 }));
        yield* TestHost.settle;

        const allText = root.text();
        assert.ok(allText.includes(r.foodsHeading[lang](allFoods.length)));
        assert.ok(!allText.includes(r.suggestedFirst[lang]), "priority:all has no first badge");
        for (const f of allFoods) {
          const lot = f.lots[0];
          const name = productLabel(
            lot.p.item_code,
            lot.p.item_description,
            lot.p.storage,
            lot.name,
            lang,
          );
          assert.ok(allText.includes(name), `priority:all (${lang}) missing ${name}`);
        }
      }
    }),
  );
});

test("selection and offer views stay intact across Sync, reload, history and pull sheet", async () => {
  const [matchA] = foodMatches(data, deli, []);
  const [matchB] = foodMatches(data, produce, []);

  let offers = transition(data, [], {
    type: "approveBatch",
    palletIds: deli.lots.map((l) => l.p.pallet_id),
    requests: [{ matchId: matchA.id, cases: 10, text: "Can you take 10 cases?" }],
    checked: true,
  });
  offers = transition(data, offers, { type: "reply", id: "1", accepted: 10 });
  offers = transition(data, offers, {
    type: "handoff",
    id: "1",
    transport: "Dock pickup 2:00 PM",
    checked: true,
  });
  const offersWithSecond = transition(data, offers, {
    type: "approveBatch",
    palletIds: produce.lots.map((l) => l.p.pallet_id),
    requests: [{ matchId: matchB.id, cases: 5, text: "Can you take 5 cases?" }],
    checked: true,
  });

  await run(
    Effect.gen(function* () {
      const root = yield* TestHost.mount(Rescue, { ...props, offers });
      yield* TestHost.settle;

      // Inspecting an offer in history and viewing the pull sheet uses matches() directly.
      root.send(M.Inspect({ offerId: "1" }));
      yield* TestHost.settle;
      const inspected = must(root.model(), "model after inspect");
      assert.equal(inspected.view, "history");
      assert.equal(inspected.offerId, "1");
      assert.ok(root.text().includes(matchA.partner.partner_id));
      assert.ok(root.text().includes("Dock pickup 2:00 PM"));

      // Sync from another tab keeps the selected offerId and history view intact.
      root.send(M.Sync({ offers: offersWithSecond }));
      yield* TestHost.settle;
      const synced = must(root.model(), "model after sync");
      assert.equal(synced.view, "history");
      assert.equal(synced.offerId, "1");
      assert.ok(root.text().includes(r.offersChanged.en));
      assert.ok(root.text().includes(matchA.partner.partner_id));

      // Pull sheet renders the ready offer's partner, pallet and transport details.
      root.send(M.Open({ view: "sheet" }));
      yield* TestHost.settle;
      assert.equal(must(root.model(), "model after opening sheet").view, "sheet");
      assert.ok(root.text().includes(r.warehouseSheet.en));
      assert.ok(root.text().includes(matchA.partner.partner_id));
      assert.ok(root.text().includes("Dock pickup 2:00 PM"));
    }),
  );

  // Reloading with focus pid restores that food selection.
  await run(
    Effect.gen(function* () {
      const reloaded = yield* TestHost.mount(Rescue, {
        ...props,
        offers: offersWithSecond,
        focus: produce.id,
      });
      yield* TestHost.settle;
      const restored = must(reloaded.model(), "reloaded model");
      assert.equal(restored.focus, true);
      assert.equal(restored.pid, produce.id);
      assert.ok(reloaded.text().includes("Mixed produce box"));
    }),
  );
});

test("transportNote handles every TransportInfo union member identically in en and es", () => {
  for (const lang of ["en", "es"] as const) {
    assert.equal(
      transportNote({ code: "plannedDrop", time: "9:00 AM" }, lang),
      r.plannedDrop[lang]("9:00 AM"),
    );
    assert.equal(
      transportNote({ code: "deliveryWindow", window: "10–11 AM", driverNote: false }, lang),
      r.deliveryWindow[lang]("10–11 AM", false),
    );
    assert.equal(
      transportNote({ code: "deliveryWindow", window: "10–11 AM", driverNote: true }, lang),
      r.deliveryWindow[lang]("10–11 AM", true),
    );
    assert.equal(transportNote({ code: "dockPickup" }, lang), r.dockPickup[lang]);
    assert.equal(transportNote({ code: "noDeliverySheet" }, lang), r.noDeliverySheet[lang]);
  }
});
