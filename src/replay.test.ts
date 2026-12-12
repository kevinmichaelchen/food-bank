import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Schema as S } from "effect";
import { fixtures } from "../scripts/fixtures.ts";
import { exportsByFile, LineRow } from "./exports.ts";
import { available, context, latestFrame, replay } from "./replay.ts";
import { parseRows } from "./ingest.ts";
import directory from "../sample/partners.json" with { type: "json" };
const data = await fixtures();
function get(id: string) {
  const input = data.orders.find((x) => x.order.order_no === id);
  assert.ok(input);
  return input;
}
test("every Houston column has an Effect schema, including blank cells", () => {
  for (const [name, schema] of Object.entries(exportsByFile)) {
    const text = readFileSync("sample/" + name, "utf8");
    assert.deepEqual(Object.keys(schema.fields), text.split(/\r?\n/)[0].split(","), name);
  }
  const line = get("SO900464").lines[0];
  assert.throws(() => S.decodeUnknownSync(LineRow)({ ...line, cases_picked: "-1" }));
  assert.equal(data.orders.length, 325);
  assert.deepEqual(
    Object.fromEntries(data.partners.map((p) => [p.partner_id, [p.type, p.town, p.zip]])),
    directory,
  );
  assert.throws(() => parseRows("id,id\n1,2"));
});
test("release, pickup quantities and driver schedule are independent inputs", () => {
  const input = get("SO900464");
  const initial = replay(input, 0, false);
  assert.equal(initial.changed.length, 0);
  assert.doesNotMatch(initial.draft, /removed|7 AM/);
  const release = replay(input, 1, false);
  assert.deepEqual(
    release.changed.map((l) => l.code),
    ["L4001"],
  );
  assert.equal(release.changed[0].quantity, "0");
  assert.doesNotMatch(release.draft, /5 to 4/);
  const pick = replay(input, 2, false);
  assert.equal(pick.changed.length, 2);
  assert.equal(pick.flags[0].code, "awaiting_schedule");
  const sheet = replay(input, 2, true);
  assert.equal(sheet.flags.length, 0);
  assert.match(sheet.draft, /7 AM–9 AM/);
  assert.match(sheet.draft, /5 to 4 cases/);
  assert.doesNotMatch(sheet.draft, /bread|handwritten|Driver A|PID|P-041/);
  assert.equal(replay(input, 0, true).changed.length, 0);
});
test("same-day cancellation does not cancel a pickup or fabricate picks", () => {
  const input = get("SO900431");
  assert.deepEqual(available(input), [true, false, false]);
  assert.throws(() => replay(input, 1, false));
  assert.equal(context(data, input).events[0].cancelled, "yes");
  const frame = replay(input, 0, true);
  assert.equal(frame.delivery, undefined);
  assert.deepEqual(
    frame.flags.map((f) => f.code),
    ["freezer_conflict"],
  );
  assert.doesNotMatch(frame.draft, /cancel|volunteer/i);
});
test("warehouse additions appear only on release and placeholders never become promised counts", () => {
  const input = get("SO900198");
  assert.equal(replay(input, 0, false).items.length, 5);
  const released = replay(input, 1, false);
  assert.equal(released.items.length, 7);
  assert.equal(released.items.at(-1)?.quantity, "See note");
  assert.equal(released.changed.length, 2);
  assert.doesNotMatch(released.draft, /produce/i);
});
test("the sheet triggers a second review, never an automatic approval or a promised time", () => {
  assert.equal(replay(get("SO900430"), 2, true).flags.length, 2);
  assert.match(replay(get("SO900201"), 2, true).draft, /confirm when/);
});

test("replay opens on the latest available stage and schedule without inventing either", () => {
  assert.deepEqual(latestFrame(get("SO900464")), { stage: 2, sheet: true });
  assert.deepEqual(latestFrame(get("SO900431")), { stage: 0, sheet: false });
  for (const input of data.orders) {
    const { stage, sheet } = latestFrame(input);
    assert.ok(available(input)[stage]);
    assert.equal(replay(input, stage, sheet).delivery, input.delivery);
  }
});
