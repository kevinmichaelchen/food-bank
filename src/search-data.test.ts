import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtures } from "../scripts/fixtures.ts";
import { evaluate, source } from "../scripts/snapshot.ts";
import { morning } from "./rescue.ts";
import {
  queueOrders,
  orderChoices,
  townCounts,
  groups,
  inGroup,
  changeQueue,
  selectedQueue,
} from "./queue.ts";
import {
  suggestion,
  lotChoices,
  lotMatcher,
  searchState,
  rescueSearch,
  rescueChoices,
  changePriority,
  priorities,
} from "./search-data.ts";

const orders = (await evaluate(source("sample"))).map((o) =>
  Object.assign({}, o, { approved: false }),
);
const choices = orderChoices(orders);

test("quoted directory towns combine with free text and scope the map", () => {
  const query = 'milk town:"The Woodlands"';
  assert.deepEqual(Object.fromEntries(townCounts(queueOrders(orders, 0, query))), {
    "The Woodlands": 32,
  });
  assert.equal(queueOrders(orders, 0, query, "Conroe").length, 0);
  const q =
    'order:SO900464 agency:P-041 item:"Assorted milk, gallons" mode:Delivery date:2026-12-07';
  assert.deepEqual(
    queueOrders(orders, 0, q).map((o) => o.id),
    ["SO900464"],
  );
});

test("preview the completed terms while typing and reject committed invalid filters across OR branches", () => {
  for (const q of ["milk town:", "milk town:woo", "milk AND town:wo"]) {
    const preview = searchState(q, choices, q.length);
    assert.deepEqual(preview, { query: "milk", problem: "", pending: true });
    assert.equal(queueOrders(orders, 0, preview.query).length, 139);
  }
  assert.equal(searchState("milk town:bad mode:Delivery", choices, 12).query, "milk mode:Delivery");
  assert.match(searchState("milk OR town:bad ", choices, 17).problem, /listed town/);
  assert.equal(searchState("town:Conroe", choices, 11).pending, false);
});

test("pallet filters combine actual source labels and reference dates", async () => {
  const lots = morning(await fixtures());
  const q = 'food:"Assorted deli meals" storage:Refrigerated date:2026-12-11 pallet:PID487706';
  assert.equal(searchState(q, lotChoices(lots)).problem, "");
  assert.deepEqual(
    lots.filter(lotMatcher(q)).map((l) => l.p.pallet_id),
    ["PID487706"],
  );
});

test("order controls round-trip every queue including empty queues and changed lines", () => {
  for (const i of groups.keys()) {
    const q = changeQueue("", i);
    assert.equal(selectedQueue(q), i);
    assert.equal(searchState(q, choices).problem, "");
    assert.deepEqual(
      queueOrders(orders, 0, q),
      orders.filter((o) => inGroup(o, i)),
    );
  }
  const rest = 'milk status:Picked town:"The Woodlands"';
  const scoped = changeQueue(rest, 0);
  assert.equal(selectedQueue(scoped), 0);
  assert.equal(changeQueue(scoped, 4), rest);
  assert.equal(selectedQueue('STATUS:"changed items"'), 5);
  assert.equal(selectedQueue(""), 0);
});

test("destination towns leave the morning inventory and selected priority intact", async () => {
  const data = await fixtures();
  const lots = morning(data);
  const options = rescueChoices(lots, data.partners);
  const town = 'town:"the woodlands"';
  const initial = rescueSearch(town, options);
  assert.equal(initial.town, "The Woodlands");
  assert.equal(initial.inventory, "");
  assert.equal(initial.priority, "urgent");
  const query = "storage:Refrigerated " + town;
  for (const priority of Object.keys(priorities)) {
    const q = changePriority(query, priority);
    const active = rescueSearch(q, options);
    assert.equal(active.problem, "");
    assert.equal(active.priority, priority);
    assert.equal(active.town, initial.town);
    assert.deepEqual(
      lots.filter(lotMatcher(active.inventory)),
      lots.filter(
        (l) =>
          l.p.storage === "Refrigerated" &&
          (priority === "all" ||
            (priority === "urgent"
              ? ["today", "soon"].includes(l.priority)
              : l.priority === priority)),
      ),
    );
  }
  assert.equal(rescueSearch(changePriority(town, "all"), options).priority, "all");
  const q = "town:Conroe OR town:Porter";
  assert.equal(rescueSearch(q, options).inventory, "");
  assert.ok(lotMatcher(q, "Porter")(lots[0]));
  assert.ok(!lotMatcher(q, "Magnolia")(lots[0]));
});

test("bilingual autocomplete and free text leave canonical filters and shared choices alone", async () => {
  const lots = morning(await fixtures());
  const catalog = lotChoices(lots);
  const names = [...choices.item.values];
  for (const term of ["PLÁTANOS", "pla\u0301tanos", "platanos", "bananas"]) {
    const results = queueOrders(orders, 0, term);
    assert.ok(results.length);
    assert.deepEqual(results, queueOrders(orders, 0, "bananas"));
    const hits = lots.filter(lotMatcher(term));
    assert.ok(hits.length);
    assert.deepEqual(hits, lots.filter(lotMatcher("bananas")));
  }
  for (const [field, options] of [
    ["food", catalog],
    ["item", choices],
  ] as const) {
    assert.deepEqual(suggestion(field, "Bananas", options[field], "es"), {
      display: "Plátanos",
      alias: "platanos",
    });
    assert.equal(suggestion(field, "Bananas", options[field], "en").display, "Bananas");
    assert.equal(searchState(field + ":Bananas", options, -1, "es").problem, "");
    assert.ok(searchState(field + ":Plátanos", options, -1, "es").problem);
  }
  assert.deepEqual(choices.item.values, names);
  assert.equal(orderChoices(orders), choices);
  assert.equal(lotChoices(lots), catalog);
});

test("Spanish diagnostics preserve the term, reject invalid alternatives and preview partial input", () => {
  for (const [query, expected] of [
    ["leche AND", "Escriba un término de búsqueda a cada lado de AND."],
    ['town:"Porter', "Cierre las comillas después de town:"],
    ['town:"Porter"x', "Agregue un espacio después de las comillas de cierre."],
    ["leche OR ciudad:Porter", "Filtro desconocido “ciudad”."],
    ["town:", "Agregue un valor después de town:"],
    ["leche OR town:Árbol", "“Árbol” no figura en la lista del filtro town."],
  ])
    assert.deepEqual(searchState(query, choices, -1, "es"), {
      query: "",
      pending: false,
      problem: expected,
    });
  const query = 'plátanos AND town:"The';
  assert.deepEqual(searchState(query, choices, query.length, "es"), {
    query: "plátanos",
    pending: true,
    problem: "",
  });
});
