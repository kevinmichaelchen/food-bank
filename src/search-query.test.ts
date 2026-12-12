import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatDiagnostic,
  parseQuery,
  testQuery,
  selectedFilter,
  setFilter,
  type SearchDiagnostic,
} from "./search-query.ts";

const parse = (q: string) => parseQuery(q, ["town", "food", "status", "days-left"]);

test("rich field values preserve quote contents and input offsets", () => {
  const q = "  milk\tTown:\"The Woodlands\"   food:'Frozen fish'  days-left:-1 ";
  const { tokens, errors } = parse(q);
  assert.deepEqual(errors, []);
  assert.deepEqual(
    tokens.map((t) => [q.slice(t.start, t.end), t.field, t.value, t.kind]),
    [
      ["milk", "", "milk", "text"],
      ['Town:"The Woodlands"', "town", "The Woodlands", "field"],
      ["food:'Frozen fish'", "food", "Frozen fish", "field"],
      ["days-left:-1", "days-left", "-1", "field"],
    ],
  );
});

test("implicit and explicit AND bind before OR across both workflow types", () => {
  const row = new Set(["town:Conroe", "food:milk", ":P-035", "days-left:-1"]);
  const match = (field: string, value: string) => row.has(field + ":" + value);
  const check = (q: string) => testQuery(parse(q), match);
  assert.ok(check("town:Conroe AND P-035 OR days-left:3"));
  assert.ok(check("town:Willis OR days-left:-1 food:milk"));
  assert.ok(!check("town:Conroe food:fish OR days-left:-1 P-014"));
  assert.ok(check("   "));
  assert.deepEqual(
    parse("P-035 -2 or and food:OR").tokens.map((t) => t.value),
    ["P-035", "-2", "or", "and", "OR"],
  );
});

test("unknown fields, incomplete values and dangling operators cannot broaden a query", () => {
  for (const q of [
    "place:Conroe",
    "town:",
    "food:''",
    'town:"The Woodlands',
    'town:"Conroe"milk',
    "OR milk",
    "milk AND",
    "milk OR OR rice",
    "milk OR food:",
  ]) {
    const parsed = parse(q);
    assert.ok(parsed.errors.length, q);
    assert.ok(
      parsed.tokens.some((t) => t.kind === "error"),
      q,
    );
    assert.equal(
      testQuery(parsed, () => true),
      false,
      q,
    );
  }
});

test("map edits apply to each alternative without altering quoted values, text or AND", () => {
  const towns = ["Conroe", "The Woodlands"];
  const q = 'milk AND town:Conroe AND status:Picked OR food:"Frozen fish"';
  assert.equal(selectedFilter(q, "town", towns), "");
  const next = setFilter(q, "town", towns[1]);
  assert.equal(
    next,
    'milk AND status:Picked town:"The Woodlands" OR food:"Frozen fish" town:"The Woodlands"',
  );
  assert.equal(selectedFilter(next, "town", towns), towns[1]);
  assert.equal(setFilter(next, "town", ""), 'milk AND status:Picked OR food:"Frozen fish"');
  assert.equal(setFilter("town:Conroe OR town:Porter", "town", ""), "");
  assert.equal(setFilter("town:Conroe AND milk", "town", ""), "milk");
});

test("formatDiagnostic renders every diagnostic code identically in English and Spanish", () => {
  const cases: Array<[SearchDiagnostic, string, string]> = [
    [
      { code: "operatorTerms", operator: "AND" },
      "Put a search term on each side of AND.",
      "Escriba un término de búsqueda a cada lado de AND.",
    ],
    [
      { code: "operatorTerms", operator: "OR" },
      "Put a search term on each side of OR.",
      "Escriba un término de búsqueda a cada lado de OR.",
    ],
    [
      { code: "closeQuote", field: "town" },
      "Close the quote after town:",
      "Cierre las comillas después de town:",
    ],
    [
      { code: "unknownFilter", field: "place" },
      "Unknown filter “place”.",
      "Filtro desconocido “place”.",
    ],
    [
      { code: "addValue", field: "food" },
      "Add a value after food:",
      "Agregue un valor después de food:",
    ],
    [
      { code: "quoteSpace" },
      "Add a space after the closing quote.",
      "Agregue un espacio después de las comillas de cierre.",
    ],
    [
      { code: "unlisted", field: "town", value: "chicken" },
      "“chicken” isn’t a listed town.",
      "“chicken” no figura en la lista del filtro town.",
    ],
  ];
  for (const [error, en, es] of cases) {
    assert.equal(formatDiagnostic(error, "en"), en);
    assert.equal(formatDiagnostic(error, "es"), es);
  }
});
