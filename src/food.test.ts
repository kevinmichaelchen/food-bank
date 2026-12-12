import { test } from "node:test";
import assert from "node:assert/strict";
import { Effect } from "effect";
import { fixtures } from "../scripts/fixtures.ts";
import { review } from "./ingest.ts";
import { orderChoices, matches as orderMatches, type Order } from "./queue.ts";
import { lotChoices, lotMatcher, searchState } from "./search-data.ts";
import { TODAY, foodMatches, foods, morning, transition } from "./rescue.ts";
import { categories, category, item, selection, categoryHref, itemHref } from "./food.ts";
import { must } from "./rescue-test-fixtures.ts";

const data = await fixtures();
// review() builds fresh rows, so marking them unapproved in place leaves nothing shared.
const orders = (await Effect.runPromise(review([...data.orders]))).map((o): Order =>
  Object.assign(o, { approved: false }),
);
const lots = morning(data);
const q = (href: string) => new URL(href, "http://x").searchParams.get("q") ?? "";
const codes = [...new Set(data.offers.map((o) => o.item_code))];

function assertRescue(href: string) {
  assert.match(href, /^\/rescue\?q=/);
  const state = searchState(q(href), lotChoices(lots));
  assert.equal(state.problem, "", href);
  assert.ok(lots.some(lotMatcher(state.query)), href + " matches a pallet");
}
function assertOrders(href: string, expected?: number) {
  assert.match(href, /^\/orders\?q=/);
  const state = searchState(q(href), orderChoices(orders));
  assert.equal(state.problem, "", href);
  const hits = orders.filter((o) => orderMatches(o, state.query)).length;
  assert.ok(hits > 0, href + " matches an order");
  if (expected !== undefined) assert.equal(hits, expected, href);
}

test("the URL selects one item or one category; blanks select nothing", () => {
  assert.deepEqual(selection("?item=b3001"), { kind: "item", code: "B3001" });
  assert.deepEqual(selection("?category=Dairy&item=M3000"), { kind: "item", code: "M3000" });
  assert.deepEqual(selection("?category=%20Meat%20%2F%20protein"), {
    kind: "category",
    value: "Meat / protein",
  });
  assert.deepEqual(selection("?item=%20"), { kind: "none" });
  assert.equal(selection(new URL(itemHref("P1108"), "http://x").search).kind, "item");
  assert.deepEqual(selection(new URL(categoryHref("Deli / prepared"), "http://x").search), {
    kind: "category",
    value: "Deli / prepared",
  });
});

test("unknown codes and categories return nothing instead of an empty record", () => {
  assert.equal(item(data, "ZZ999"), undefined);
  assert.equal(category(data, "Toys"), undefined);
  assert.equal(categories(data).length, 10);
  assert.equal(category(data, "produce")?.value, "Produce");
});

test("history and current requests add up to the order-line export, split at the sample day", () => {
  for (const code of codes) {
    const it = must(item(data, code), "item " + code);
    const rows = data.orders.flatMap((i) =>
      i.lines.filter((l) => l.item_code === code).map((l) => ({ date: i.order.requested_date, l })),
    );
    const total = (past: boolean, key: string) =>
      rows
        .filter((r) => r.date < TODAY === past && r.l[key] !== "")
        .reduce((sum, r) => sum + Number(r.l[key]), 0);
    for (const [key, field] of [
      ["cases_ordered", "ordered"],
      ["cases_released", "released"],
      ["cases_picked", "picked"],
    ] as const) {
      assert.equal(it.history[field].cases, total(true, key), code + " past " + key);
      assert.equal(it.current[field].cases, total(false, key), code + " current " + key);
    }
    assert.equal(it.history.lines.length + it.current.lines.length, rows.length);
    assert.ok(it.history.lines.every((l) => l.date < TODAY));
    assert.ok(it.current.lines.every((l) => l.date >= TODAY));
    // Blank stays apart from zero.
    for (const s of [it.history, it.current])
      assert.equal(s.picked.filled + s.picked.blank, s.lines.length);
  }
});

test("pallet stock and destinations use the same rules as Food rescue", () => {
  for (const code of codes) {
    const it = must(item(data, code), "item " + code);
    const pallets = data.pallets.filter((p) => p.item_code === code);
    assert.equal(it.pallets.count, pallets.length);
    assert.equal(
      it.pallets.openOrders,
      pallets.reduce((t, p) => t + Number(p.cases_on_open_orders), 0),
    );
    const expected = foods(lots.filter((l) => l.p.item_code === code)).flatMap((f) =>
      foodMatches(data, f, []).map((m) => m.partner.partner_id + "/" + m.event.date),
    );
    assert.deepEqual(
      it.destinations.map((d) => d.partner + "/" + d.date),
      expected,
      code,
    );
    assert.ok(it.destinations.every((d) => d.cases > 0));
    if (it.rescue) assertRescue(it.rescue);
    if (it.orders) assertOrders(it.orders);
    for (const d of it.destinations) {
      if (d.orders) assertOrders(d.orders, d.pastOrders);
      else assert.equal(d.pastOrders, 0);
    }
    for (const line of [...it.history.lines, ...it.current.lines].slice(0, 3))
      assertOrders("/orders?q=" + encodeURIComponent("order:" + line.order), 1);
  }
});

test("the soonest deli meal shows today's cases and P-041 as a destination", () => {
  const deli = must(category(data, "Deli / prepared"), "the Deli / prepared category");
  const first = deli.items[0];
  const it = must(item(data, first.code), "item " + first.code);
  assert.ok(it.near.today > 0);
  assert.ok(it.destinations.some((d) => d.partner === "P-041"));
  assertRescue(deli.rescue);
  // Ranking puts the most cases within 3 days first.
  const near = deli.items.map((i) => i.near);
  assert.deepEqual(
    near,
    near.toSorted((a, b) => b - a),
  );
});

test("an offer recorded in this browser holds cases; acceptance is not delivery", () => {
  const it = must(item(data, lots[0].p.item_code), "item " + lots[0].p.item_code);
  const target = it.destinations[0];
  assert.ok(target);
  const lot = must(
    lots.find((l) => l.p.item_code === it.code && l.remaining > 0),
    "a pallet with cases left for " + it.code,
  );
  const matchId = [target.partner, target.date].join("/");
  const match = foodMatches(data, foods([lot])[0], []).find((m) => m.id.startsWith(matchId));
  assert.ok(match, "a real match for " + lot.p.pallet_id);
  let offers = transition(data, [], {
    type: "approve",
    palletId: lot.p.pallet_id,
    matchId: match.id,
    cases: 1,
    text: "Draft",
    checked: true,
  });
  const pending = must(item(data, it.code, offers), "item " + it.code + " with a pending offer");
  assert.equal(pending.local.length, 1);
  assert.equal(pending.local[0].status, "pending");
  assert.equal(pending.local[0].held, 1);
  const before = it.near.today + it.near.soon + it.near.check + it.near.later;
  const after = pending.near.today + pending.near.soon + pending.near.check + pending.near.later;
  assert.equal(after, before - 1);
  // The same agency is not suggested twice for the same food.
  assert.ok(!pending.destinations.some((d) => d.partner === target.partner));
  offers = transition(data, offers, { type: "reply", id: "1", accepted: 1 });
  const accepted = must(item(data, it.code, offers), "item " + it.code + " with an accepted offer")
    .local[0];
  assert.equal(accepted.status, "accepted");
  assert.equal(accepted.accepted, 1);
  assert.equal(accepted.transport, "");
  // An unrelated item never shows the offer.
  const other = must(
    codes.find((c) => c !== it.code),
    "an item other than " + it.code,
  );
  assert.equal(must(item(data, other, offers), "item " + other).local.length, 0);
});

test("switching food language preserves offers and the selected page across reloads", async () => {
  const { foodComponent, FoodMessage } = await import("./food-view.ts");
  const { TestHost } = await import("effect/ui/testing");
  await Effect.runPromise(
    Effect.gen(function* () {
      for (const [query, en, es] of [
        ["", "Choose a category", "Elija una categoría"],
        ["?category=Dairy", "Dairy", "Lácteos"],
        ["?item=D2001", "Assorted milk, gallons", "Leche surtida en galones"],
        ["?item=UNKNOWN", "Item not found", "No se encontró el artículo"],
      ]) {
        const root = yield* TestHost.mount(foodComponent(data, query), {
          local: [],
          locked: false,
        });
        yield* TestHost.settle;
        const before = root.model();
        assert.ok(before, query + " has a model");
        assert.ok(root.text().includes(en), query);
        root.send(FoodMessage.LanguageChanged({ language: "es" }));
        yield* TestHost.settle;
        assert.deepEqual(root.model(), { ...before, language: "es" });
        assert.ok(root.text().includes(es), query);
        root.send(FoodMessage.Reload({ local: [], locked: true }));
        yield* TestHost.settle;
        assert.equal(root.model()?.language, "es");
        if (query === "?item=D2001") {
          assert.ok(root.text().includes("D2001"));
          assert.ok(root.text().includes("Las ofertas guardadas"));
        }
        root.send(FoodMessage.LanguageChanged({ language: "en" }));
        yield* TestHost.settle;
        assert.deepEqual(root.model(), { ...before, locked: true });
        assert.ok(root.text().includes(en));
      }
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
  );
});
