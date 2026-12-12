import { describeAttention, readAttention } from "./order-attention.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { rescueAttention } from "./attention.ts";

test("homepage shows transport before replies and never reuses an opening stock count after activity", () => {
  const opening = "36 cases to review.";
  const row = { id: "1", palletId: "PID487706", cases: 12, status: "pending", accepted: 0 };
  assert.equal(rescueAttention([], opening), opening);
  assert.match(rescueAttention([row], opening)!, /1 offer awaiting a reply/);
  const yes = { ...row, id: "2", status: "accepted", accepted: 7 };
  assert.equal(
    rescueAttention([row, yes], opening),
    "Arrange transport for 1 accepted offer. 1 awaiting reply.",
  );
  assert.match(rescueAttention([{ ...yes, status: "ready" }], opening)!, /pull sheet/);
  assert.match(rescueAttention([{ ...row, status: "declined" }], opening)!, /another partner/);
  for (const raw of [{}, null, [{}], [{ ...yes, accepted: 13 }], [{ ...row, status: "other" }]])
    assert.equal(rescueAttention(raw, opening), undefined);
});

test("home uses only structured tasks and rejects invalid quantities and legacy summaries", () => {
  for (const payload of [
    null,
    {},
    { summary: "English text" },
    { status: "held", count: 2, task: "pickedNoSpace" },
    { status: "held", count: 1, task: "pickedNoFrozen", cases: -1 },
    { status: "held", count: 1, task: "__proto__" },
    { status: "ready", count: 1.5 },
    { status: "none", count: 2 },
  ])
    assert.equal(readAttention(payload), undefined);
  const task = readAttention({ status: "held", count: 28, task: "pickedNoSpace", cases: 1 });
  assert.ok(task);
  assert.equal(
    describeAttention(task, "en"),
    "28 orders on hold. 1 frozen case picked despite no freezer space.",
  );
  assert.match(describeAttention(task, "es"), /28 pedidos retenidos\. Se preparó 1 caja/);
  assert.equal(
    describeAttention({ status: "held", count: 1, task: "confirmChange" }, "es"),
    "1 pedido retenido. Confirme el cambio de hora.",
  );
  assert.match(describeAttention({ status: "ready", count: 1 }, "es"), /1 pedido listo/);
  assert.match(describeAttention({ status: "awaitingSchedule", count: 2 }, "es"), /2 pedidos/);
  assert.match(describeAttention({ status: "none", count: 0 }, "es"), /No hay pedidos/);
});

test("Spanish transport takes priority and malformed storage suppresses opening stock", () => {
  const row = { id: "1", palletId: "A", cases: 10, accepted: 0, status: "pending" };
  assert.equal(
    rescueAttention([row, { ...row, id: "2", status: "accepted", accepted: 3 }], "opening", "es"),
    "Organice el transporte para 1 oferta aceptada. 1 sin respuesta.",
  );
  assert.equal(rescueAttention([{ ...row, cases: 0 }], "opening", "es"), undefined);
});
