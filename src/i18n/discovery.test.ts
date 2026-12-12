import { test } from "node:test";
import assert from "node:assert/strict";

import { discovery as d } from "./discovery.ts";
import { productLabel, foldText, knownLabel, matchesText } from "./search.ts";
import { parseQuery, testQuery, setFilter } from "../search-query.ts";
import { searchState } from "../search-data.ts";
import { readSearch, searchPath } from "../search-history.ts";
import catalog from "../../sample/catalog.json" with { type: "json" };
import { Schema } from "effect";

const isText = Schema.is(Schema.String);

test("all entries have two nonempty strings or matching typed formatters", () => {
  for (const [key, { en, es }] of Object.entries(d)) {
    assert.match(key, /^[a-z][a-zA-Z0-9]*$/);
    if (isText(en)) {
      assert.ok(isText(es), key);
      assert.ok(en.trim() && es.trim(), key);
    } else {
      assert.ok(!isText(es), key);
      assert.equal(en.length, es.length, key);
    }
  }
});
test("quantities preserve blank versus zero and existing English even for singular", () => {
  assert.equal(d.quantity.en(0, 1), "0 cases · 1 line blank (not yet recorded)");
  assert.equal(d.quantity.es(0, 0), "0 cajas");
  assert.equal(
    d.listedCases.es(1, "0"),
    "1 caja en la lista · límite de 0 por organización asociada",
  );
  assert.equal(
    d.itemSummary.en(0, 0, 0),
    "No free cases within 3 days. No open requests in the export.",
  );
  assert.equal(
    d.itemSummary.en(1, 1, 2),
    "1 case free within 3 days of Dec 11 by label or estimate. 1 agency could take it. 2 cases requested on orders for Dec 11 or later.",
  );
  assert.equal(
    d.categorySummary.en(1, 0, 1),
    "1 item code · 0 cases free within 3 days · 1 case requested for Dec 11 or later.",
  );
  assert.equal(d.daysFrom.en(-1), "-1 days from Dec 11");
  assert.equal(
    d.stops.en(1, 1),
    "1 order had a driver-sheet stop and 1 was a pickup. A sheet row is a scheduled stop, not proof of delivery, and the pack doesn't define “Confirmed”.",
  );
  assert.equal(
    d.partnerMapSummary.en(1, "The Woodlands"),
    "Eligible · 1 agency · showing The Woodlands",
  );
  assert.equal(d.orderMapSummary.es(d.allOrders.es, 2, true), "Todos los pedidos · 2");
  assert.equal(d.townLabel.es("Porter", d.orderCount.es(1)), "Porter, 1 pedido");
});
test("unverified descriptions and mismatched storage stay literal", () => {
  const item = catalog.D2001;
  assert.equal(
    productLabel("D2001", item.original, item.storage, item.name, "es"),
    d.milkGallons.es,
  );
  for (const [code, original, storage] of [
    ["D2001", "new", item.storage],
    ["D2001", item.original, "Dry"],
    ["unknown", item.original, item.storage],
  ]) {
    assert.equal(productLabel(code, original, storage, item.name, "es"), item.name);
  }
});
test("raw text is opaque", () => {
  const raw = "P-001 · mañana  08:05 <x> / SO900143";
  for (const locale of ["en", "es"] as const) {
    for (const v of [
      d.searchScope[locale](raw),

      d.partnerItemOrders[locale](raw, 1, "M3000"),
      d.unknownCategory[locale](raw),
    ])
      assert.ok(v.includes(raw));
  }
});
test("every sample name, category and storage has a Spanish label and English match", () => {
  for (const item of Object.values(catalog))
    for (const text of [item.name, item.category, item.storage]) {
      const label = knownLabel(text);
      assert.equal(label.en, text);
      assert.notEqual(label.es, text);
      assert.ok(matchesText(text, [label]));
      assert.ok(matchesText(label.es, [label]));
    }
});
test("accented and decomposed text matches without losing ñ or changing structured filters", () => {
  assert.equal(foldText("PINGÜINO"), "pinguino");
  assert.equal(foldText("MAÑANA"), "mañana");
  assert.ok(!matchesText("panales", [d.diapers]));
  assert.ok(!matchesText("", [d.bananas]));
  for (const term of ["PLÁTANOS", "pla\u0301tanos", "platanos", "bananas"]) {
    const q = term + ' AND town:"The Woodlands"';
    const parsed = parseQuery(q, ["town"]);
    assert.ok(
      testQuery(parsed, (key, value) =>
        key ? key === "town" && value === "The Woodlands" : matchesText(value, [d.bananas]),
      ),
    );
    assert.equal(setFilter(q, "town", ""), term);
    assert.equal(readSearch(new URL(searchPath("/orders", q), "https://example.test").search), q);
  }
  assert.ok(matchesText("lacteos", [d.dairy]));
  assert.ok(matchesText("café", ["CAFE"]));
  assert.ok(!testQuery(parseQuery("plátanos OR ciudad:Porter", ["town"]), () => true));
});
test("English diagnostics agree with production parser and pending previews", () => {
  const choices = { town: { label: "Town", values: ["Porter"] } };
  for (const [q, message] of [
    ["AND", d.operatorTerms.en("AND")],
    ["Porter OR", d.operatorTerms.en("OR")],
    ['town:"Porter', d.closeQuote.en("town")],
    ['town:"Porter"x', d.quoteSpace.en],
    ["ciudad:Porter", d.unknownFilter.en("ciudad")],
    ["town:", d.addValue.en("town")],
    ["town:Otro", d.unlisted.en("Otro", "town")],
  ])
    assert.equal(searchState(q, choices).problem, message);
  assert.deepEqual(searchState("plátanos town:", choices, 14), {
    query: "plátanos",
    pending: true,
    problem: "",
  });
  assert.equal(d.unlisted.es("Otro", "town"), "“Otro” no figura en la lista del filtro town.");
});
