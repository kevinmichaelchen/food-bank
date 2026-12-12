import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtures } from "../scripts/fixtures.ts";
import { firstFood, foodMatches, foods, matches, morning } from "./rescue.ts";
import { recipient } from "./rescue-language.ts";
import { rescueFacts } from "./rescue-ai-facts.ts";
import { must, toJson } from "./rescue-test-fixtures.ts";

const data = await fixtures();
const near = morning(data).filter((lot) => lot.priority === "today" || lot.priority === "soon");
const deli = must(firstFood(data, foods(near), []), "near-date food");
const [match] = foodMatches(data, deli, []);
const input = {
  palletIds: deli.lots.map((lot) => lot.p.pallet_id),
  matchId: match.id,
  cases: deli.remaining,
  language: "en",
};

test("rebuilds only the partner template in the selected language for a filtered group", () => {
  assert.equal(match.partner.partner_id, "P-041");
  assert.equal(input.cases, 195);
  const { base } = recipient(deli.lots[0], match, input.cases);
  for (const language of ["en", "es"] as const) {
    assert.deepEqual(rescueFacts(data, { ...input, language }), {
      template: base[language].text,
      language,
    });
  }
});

test("restricts allocation to the selected pallets and distribution date", () => {
  const single = { ...input, palletIds: ["PID487706"], cases: 36 };
  assert.ok(rescueFacts(data, single));
  assert.equal(rescueFacts(data, { ...single, cases: 37 }), null);
  const later = must(
    foodMatches(data, deli, []).find((m) => m.event.date > match.event.date),
    "later match",
  );
  assert.equal(rescueFacts(data, { ...single, matchId: later.id }), null);
});

test("rejects staff text, invalid fields, unknown or mixed lots and ineligible offers", () => {
  for (const invalid of [
    null,
    [],
    {},
    { ...input, text: "staff edit" },
    { ...input, language: "fr" },
    { ...input, matchId: "P-041" },
    { ...input, matchId: null },
    ...[0, -1, 1.5, "12", 196].map((cases) => ({
      palletIds: input.palletIds,
      matchId: input.matchId,
      cases,
      language: input.language,
    })),
    ...[
      [],
      "PID487706",
      [123],
      ["PID487148"],
      [...input.palletIds, "unknown"],
      [...input.palletIds, "PID487307"],
      [...input.palletIds, input.palletIds[0]],
    ].map((palletIds) => ({
      palletIds,
      matchId: input.matchId,
      cases: 1,
      language: input.language,
    })),
  ])
    assert.equal(rescueFacts(data, invalid), null, toJson(invalid));
});

test("internal Transportation requests are excluded before reservation", () => {
  const lot = must(
    morning(data).find((l) => l.p.pallet_id === "PID487307"),
    "pallet PID487307",
  );
  const mobile = must(
    matches(data, lot).find((m) => m.event.distribution_type === "Mobile market"),
    "mobile market match",
  );
  assert.equal(
    rescueFacts(data, { ...input, palletIds: [lot.p.pallet_id], cases: 12, matchId: mobile.id }),
    null,
  );
});
