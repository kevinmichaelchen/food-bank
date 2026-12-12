import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate, source } from "../scripts/snapshot.ts";
import {
  agency,
  bucket,
  changedCount,
  frozenSteps,
  groups,
  heading,
  pickedReason,
  windowTime,
} from "./queue.ts";
import { change } from "./changes.ts";
import { template } from "./template.ts";
import { orders as copy } from "./i18n/orders.ts";
import { orderDraft } from "./i18n/templates.ts";
import {
  approve,
  choose,
  edit,
  refresh,
  resolve,
  settleStale,
  start,
  text,
} from "./i18n/recipient-language.ts";
import {
  actionText,
  agencyText,
  badgeLabel,
  casesText,
  changeText,
  dayText,
  errorText,
  frozenStepsText,
  groupLabel,
  headingText,
  limitAlertText,
  modeText,
  noticeText,
  pickedReasonText,
  reasonText,
  rowReason,
  stageText,
  statusText,
  suggestionText,
  windowText,
} from "./review-text.ts";

const cases = (n: string) =>
  /^\d+$/.test(n) ? Number(n) + " case" + (Number(n) === 1 ? "" : "s") : n;

const orders = (await evaluate(source("sample"))).map((o) =>
  Object.assign({}, o, { approved: false }),
);
function order(id: string) {
  const o = orders.find((candidate) => candidate.id === id);
  assert.ok(o, id);
  return o;
}

test("English adapters reproduce the original review strings for every sample order", () => {
  groups.forEach((g, i) => assert.equal(groupLabel("en", i), g));
  for (const o of orders) {
    assert.equal(agencyText("en", o.partner), agency(o.partner));
    assert.equal(windowText("en", o), windowTime(o));
    assert.equal(pickedReasonText("en", o), pickedReason(o));
    assert.deepEqual(frozenStepsText("en", o), frozenSteps(o));
    for (const f of o.flags) {
      assert.equal(headingText("en", o, f.code), heading(o, f.code));
      assert.equal(actionText("en", f.action), f.action);
      assert.equal(reasonText("en", f.reason), f.reason);
    }
    const original = o.flags.length
      ? heading(o, o.flags[0].code) + (o.flags.length > 1 ? " · " + o.flags.length + " issues" : "")
      : changedCount(o)
        ? changedCount(o) + " item" + (changedCount(o) === 1 ? "" : "s") + " changed"
        : groups[bucket(o)];
    assert.equal(rowReason("en", o), original);
    for (const l of o.lines) {
      const kind = change(l);
      assert.equal(casesText("en", l.quantity), cases(l.quantity));
      assert.equal(
        changeText("en", l),
        kind === "Removed"
          ? "Removed · " + cases(l.ordered) + " requested"
          : kind === "Reduced" || kind === "Increased"
            ? kind + " from " + cases(l.ordered)
            : kind,
      );
      if (/^\d+$/.test(l.quantity) && l.stage)
        assert.equal(stageText("en", l.stage, l.quantity), l.stage);
    }
    const d = new Date(o.date + "T12:00:00");
    assert.equal(
      dayText("en", o.date, true),
      d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
    );
  }
});

test("every Spanish rule action and reason in the sample is recognized, keeping source text", () => {
  for (const o of orders)
    for (const f of o.flags) {
      assert.notEqual(actionText("es", f.action), f.action, f.action);
      const reason = f.reason.replace(o.id + ": ", "");
      const es = reasonText("es", reason);
      assert.ok(es !== reason || reasonText("es", f.reason) !== f.reason, f.reason);
      // Quoted partner and driver text is copied byte for byte.
      for (const quoted of reason.match(/"[^"]*"/g) ?? []) assert.ok(es.includes(quoted), quoted);
    }
});

test("SO900581 pickup steps and SO900430 simultaneous holds in Spanish", () => {
  const pickup = order("SO900581");
  const steps = frozenStepsText("es", pickup);
  if (steps.length) {
    assert.match(steps[0], /recogieron el pedido/);
    assert.equal(steps[1], copy.callSpace.es);
  }
  assert.equal(modeText("es", pickup.mode), pickup.mode === "Pickup" ? "Recogida" : "Entrega");
  const o = order("SO900430");
  assert.deepEqual(
    o.flags.map((f) => headingText("es", o, f.code)),
    ["Retenga 9 cajas de congelados", "Confirme la hora de entrega"],
  );
  assert.equal(windowText("es", o), "7–9 a.m.");
  assert.equal(rowReason("es", o), "Retenga 9 cajas de congelados · 2 problemas");
  assert.ok(agencyText("es", o.partner).includes(" en "));
});

test("unknown source text and formats stay verbatim", () => {
  assert.equal(reasonText("es", "Something new from a rule"), "Something new from a rule");
  assert.equal(actionText("es", "Call Maria"), "Call Maria");
  assert.equal(statusText("es", "Staged"), "Staged");
  assert.equal(modeText("es", ""), "");
  assert.equal(casesText("es", "See note"), "See note");
  assert.equal(casesText("es", ""), "");
  assert.equal(stageText("es", "weird", "3"), "weird");
  assert.equal(
    limitAlertText("es", "Requested 5 · Dec 12 limit 2."),
    "Requested 5 · Dec 12 limit 2.",
  );
  assert.equal(
    suggestionText("es", "No freezer space · Mystery"),
    "Sin espacio en el congelador · Mystery",
  );
  assert.equal(errorText("es", "Database melted"), "Database melted");
  assert.equal(dayText("es", "soon"), "soon");
});

test("rule formats with quoted text keep it exactly", () => {
  const note = 'No "freezer" space; ñ <&>';
  assert.equal(
    reasonText(
      "es",
      `Comment says no freezer space ("${note}"), but frozen quantities can't be determined (F1: storage missing; (no item code): cases_picked is not a whole number ("2.5"))`,
    ),
    `El comentario indica que no hay espacio en el congelador ("${note}"), pero no se puede determinar la cantidad de congelados (F1: falta el tipo de almacenamiento; (sin código de producto): cases_picked no es un número entero ("2.5"))`,
  );
  assert.equal(reasonText("es", "delivery row is for SO1"), "la fila de entrega corresponde a SO1");
});

test("singular agreement, notices and errors", () => {
  assert.equal(casesText("es", "1"), "1 caja");
  assert.equal(casesText("es", "0"), "0 cajas");
  assert.equal(stageText("es", "picked", "1"), "preparada");
  assert.equal(stageText("es", "picked", "4"), "preparadas");
  assert.equal(badgeLabel("es", 2), "Listo para aprobar");
  assert.equal(groupLabel("es", 2), "Listos para aprobar");
  assert.equal(
    noticeText("es", { kind: "approved", id: "SO1", group: 0 }),
    "Se aprobó el pedido SO1.",
  );
  assert.equal(noticeText("en", { kind: "moved", id: "SO1", group: 3 }), "SO1 moved to Approved.");
  assert.equal(noticeText("es", { kind: "", id: "", group: 0 }), "");
  assert.equal(errorText("es", copy.timeout.en(10)), copy.timeout.es(10));
  assert.equal(errorText("es", copy.loadError.en(503)), copy.loadError.es(503));
  assert.equal(
    errorText("es", "Snapshot changed. Refresh and review again."),
    copy.snapshotChanged.es,
  );
  assert.equal(errorText("en", copy.offline.en), copy.offline.en);
});

test("partner draft language is independent and edits are guarded", () => {
  const o = order("SO900430");
  const server = template(o);
  const base = { en: { ...orderDraft(o, "en"), text: server.text }, es: orderDraft(o, "es") };
  // English keeps the existing template text byte for byte.
  assert.equal(orderDraft(o, "en").text, server.text);
  let r = start(base);
  assert.equal(text(r), server.text);
  r = edit(r, server.text + "\nThanks, Programs");
  r = choose(r, "es");
  assert.ok(r.pending);
  assert.equal(approve(r).ok, false);
  r = resolve(r, "keep");
  assert.equal(r.lang, "es");
  assert.equal(text(r), base.es.text);
  assert.ok(text(r).includes(o.id));
  r = choose(r, "en");
  assert.equal(text(r), server.text + "\nThanks, Programs");
  // A changed order marks the edit stale and blocks copying until staff choose.
  r = refresh(r, { ...base, en: { ...base.en, text: server.text + " (updated)" } });
  assert.equal(approve(r).ok, false);
  r = settleStale(r, "keep");
  assert.equal(approve(r).ok, true);
});
