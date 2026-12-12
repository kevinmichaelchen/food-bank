import assert from "node:assert/strict";
import { test } from "node:test";
import { readSearch, searchPath } from "./search-history.ts";

test("links round-trip only the search field and always stay on the workflow", () => {
  const q = 'milk + rice & beans town:"The Woodlands" #1 ?next=/';
  for (const route of ["/orders", "/rescue"]) {
    const url = new URL(searchPath(route, q), "https://desk.example");
    assert.equal(url.pathname, route);
    assert.equal(url.hash, "");
    assert.deepEqual([...url.searchParams], [["q", q]]);
    assert.equal(readSearch(url.search), q);
    assert.equal(searchPath(route, "  "), route);
  }
});

test("initial search ignores unrelated parameters, duplicates and control characters", () => {
  assert.equal(readSearch("?q=milk&next=/orders&draft=hello"), "milk");
  for (const search of [
    "?q=first&q=second",
    "?q=%0D%0A",
    "?password=ignored",
    "?q=" + "a".repeat(2049),
  ])
    assert.equal(readSearch(search), "");
});
