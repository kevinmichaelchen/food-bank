import { test } from "node:test";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import assert from "node:assert/strict";

test("review page script parses before deployment", () => {
  const page = readFileSync("public/index.html", "utf8");
  const script = page.match(/<script>([\s\S]+?)<\/script>/)?.[1];
  assert.ok(script);
  new Script(script);
});
