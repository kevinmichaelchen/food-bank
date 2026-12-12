import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { fixtures } from "../scripts/fixtures.ts";
import { protect } from "./access.ts";
import { foodMatches, firstFood, foods, morning } from "./rescue.ts";
import {
  addTotal,
  budgetTable,
  reserveAttempt,
  rescueGateway,
  suggestRescue,
} from "./rescue-ai.ts";
import { must } from "./rescue-test-fixtures.ts";

/** Integers from `start` up to, but not including, `end`. */
const range = (start: number, end: number) =>
  Array.from({ length: end - start }, (_, offset) => start + offset);

test("a session and explicit configuration are required, with separate public consent", () => {
  assert.equal(protect("/api/rescue-ai", false)?.status, 401);
  const enabled = { RESCUE_CLAUDE: "1", RESCUE_AI_GATEWAY: "rescue" };
  assert.equal(rescueGateway({}, true), "");
  assert.equal(rescueGateway({ RESCUE_CLAUDE: "1" }, true), "");
  assert.equal(rescueGateway({ ...enabled, RESCUE_AI_GATEWAY: "https://example.com" }, true), "");
  assert.equal(rescueGateway(enabled, true), "rescue");
  assert.equal(rescueGateway(enabled, false), "");
  const configured = { ...enabled, RESCUE_CLAUDE_PUBLIC: "1" };
  assert.equal(rescueGateway(configured, false), "");
  const dedicated = { ...configured, RESCUE_AI_GATEWAY: "pantree-rescue" };
  assert.equal(rescueGateway(dedicated, true), "");
  assert.equal(rescueGateway(dedicated, false), "pantree-rescue");
  assert.equal(rescueGateway({ ...dedicated, DESK_SYNTHETIC_DEMO: "1" }, false), "");
  const demo = { ...configured, DESK_SYNTHETIC_DEMO: "1", RESCUE_CLAUDE_DEMO: "1" };
  assert.equal(rescueGateway(demo, false), "");
  assert.equal(
    rescueGateway({ ...demo, RESCUE_AI_GATEWAY: "pantree-rescue" }, false),
    "pantree-rescue",
  );
  assert.equal(rescueGateway({ ...configured, DESK_SYNTHETIC_DEMO: "1" }, false), "");
});

test("shared SQL limit allows one attempt per ten seconds and thirty per UTC day", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(budgetTable);
    db.exec(addTotal);
    const statement = db.prepare(reserveAttempt);
    const reserve = (now: number) => !!statement.get(Math.floor(now / 86400000), now);
    assert.ok(reserve(0));
    assert.ok(!reserve(9999));
    for (const i of range(1, 30)) assert.ok(reserve(i * 10000));
    assert.ok(!reserve(300000));
    assert.ok(reserve(86400000));
    assert.ok(!reserve(86400000));
    for (const i of range(1, 30)) assert.ok(reserve(86400000 + i * 10000));
    for (const i of range(60, 1000))
      assert.ok(reserve(Math.floor(i / 30) * 86400000 + (i % 30) * 10000));
    assert.ok(!reserve(34 * 86400000));
    assert.ok(!reserve(365 * 86400000));
  } finally {
    db.close();
  }
});

test("only valid, budgeted selections can invoke the binding", async () => {
  const data = await fixtures();
  const food = must(firstFood(data, foods(morning(data)), []), "first food");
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
      calls += 1;
      return {
        type: "message",
        role: "assistant",
        model: "claude-haiku-5-5",
        stop_reason: "end_turn",
        content: [{ type: "text", text: "¿Les gustaría recibir estos alimentos?" }],
      };
    },
  };
  const reserve = async () => {
    reservations += 1;
    return reservations > 1;
  };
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
  assert.equal(result.source, "claude");
  assert.equal(result.model, "anthropic/claude-haiku-5.5");
  const text = must(result.text, "draft text");
  assert.match(text, /12 cajas/);
  assert.ok(text.includes("¿Les gustaría recibir estos alimentos?"));
  assert.equal(calls, 1);
});

test("legacy budget carries attempts forward across midnight and competing reservations", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(budgetTable);
    db.exec("INSERT INTO rescue_budget VALUES (1,0,29,86399000)");
    db.exec(addTotal);
    const reserve = db.prepare(reserveAttempt);
    assert.equal(reserve.get(1, 86400000), undefined);
    const contenders = await Promise.all(
      Array.from({ length: 8 }, async () => reserve.get(1, 86410000)),
    );
    assert.equal(contenders.filter(Boolean).length, 1);
    assert.equal(db.prepare("SELECT total FROM rescue_budget").get()?.total, 30);
  } finally {
    db.close();
  }
});
