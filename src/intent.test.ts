import { test } from "node:test";
import assert from "node:assert/strict";
import { intents, classifyIntent } from "./intent.ts";
test("Clef-2 binding returns nested probabilities", () => {
  const answers = Object.fromEntries(
    Object.keys(intents).map((k) => [k, { type: "noul", noul: k === "freezer" ? 0.9893 : 0.04 }]),
  );
  assert.deepEqual(classifyIntent({ answers }), ["No freezer space"]);
  assert.throws(() => classifyIntent({ answers: { ...answers, call: { noul: 2 } } }));
  assert.throws(() => classifyIntent({ answers: {} }));
});
