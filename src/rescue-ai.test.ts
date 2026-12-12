import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { fixtures } from "../scripts/fixtures.ts";
import { protect } from "./access.ts";
import { foodMatches, firstFood, foods, morning } from "./rescue.ts";
import { budgetTable, reserveAttempt, rescueGateway, suggestRescue } from "./rescue-ai.ts";

test("a session and explicit configuration are required, with separate public consent", () => {
  assert.equal(protect("/api/rescue-ai", false)?.status, 401);
  const enabled = { RESCUE_CLAUDE: "1", RESCUE_AI_GATEWAY: "rescue" };
  assert.equal(rescueGateway({}, true), "");
  assert.equal(rescueGateway({ RESCUE_CLAUDE: "1" }, true), "");
  assert.equal(rescueGateway({ ...enabled, RESCUE_AI_GATEWAY: "https://example.com" }, true), "");
  assert.equal(rescueGateway(enabled, true), "rescue");
  assert.equal(rescueGateway(enabled, false), "");
  const configured = { ...enabled, RESCUE_CLAUDE_PUBLIC: "1" };
  assert.equal(rescueGateway(configured, false), "rescue");
  assert.equal(rescueGateway({ ...configured, DESK_SYNTHETIC_DEMO: "1" }, false), "");
});

test("shared SQL limit allows one attempt per ten seconds and thirty per UTC day", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(budgetTable);
    const statement = db.prepare(reserveAttempt);
    const reserve = (now: number) => !!statement.get(Math.floor(now / 86400000), now);
    assert.ok(reserve(0));
    assert.ok(!reserve(9999));
    for (let i = 1; i < 30; i++) assert.ok(reserve(i * 10000));
    assert.ok(!reserve(300000));
    assert.ok(reserve(86400000));
    assert.ok(!reserve(86400000));
  } finally {
    db.close();
  }
});

test("only valid, budgeted selections can invoke the binding", async () => {
  const data = await fixtures();
  const food = firstFood(data, foods(morning(data)), [])!;
  const [match] = foodMatches(data, food, []);
  const input = {
    palletIds: food.lots.map((l) => l.p.pallet_id),
    matchId: match.id,
    cases: 12,
    language: "es",
  };
  let reservations = 0;
  let calls = 0;
  const binding = {
    run: async () => {
      calls++;
      return { stop_reason: "end_turn", content: [{ type: "text", text: "WARM" }] };
    },
  };
  const reserve = async () => ++reservations > 1;
  assert.equal((await suggestRescue(data, input, "", reserve, binding)).status, 503);
  assert.equal(
    (await suggestRescue(data, { ...input, prompt: "test" }, "rescue", reserve, binding)).status,
    400,
  );
  assert.equal(reservations, 0);
  assert.equal((await suggestRescue(data, input, "rescue", reserve, binding)).status, 429);
  assert.equal(calls, 0);
  const result = await suggestRescue(data, input, "rescue", reserve, binding);
  assert.equal(result.status, 200);
  assert.match(result.text!, /12 cajas/);
  assert.equal(calls, 1);
});
