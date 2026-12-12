import assert from "node:assert/strict";
import { test } from "node:test";
import { parseQuery, testQuery, selectedFilter, setFilter } from "./search-query.ts";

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
  const row = ["town:Conroe", "food:milk", ":P-035", "days-left:-1"];
  const match = (field: string, value: string) => row.includes(field + ":" + value);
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
