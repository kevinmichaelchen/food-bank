// Regression tests for the P8 ledger deferral: `ledger(snapshot, store)` must
// not run on routes that ignore it, and the responses stay byte-identical.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Schema } from "effect";
import { evaluate, source } from "../scripts/snapshot.ts";
import { handle, holds } from "./api.ts";
import type { Entry, Store } from "./ledger.ts";

const parseJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown));

const orders = await evaluate(source("sample"));
const snapshot = { revision: "ledger-test", orders };

function spy() {
  const entries: Entry[] = [];
  let listCalls = 0;
  const store: Store = {
    list: (rev) => {
      listCalls += 1;
      return entries.filter((e) => e.revision === rev);
    },
    append: (e) => {
      entries.push(e);
    },
  };
  return { store, calls: () => listCalls, entries };
}

test("holds.csv and draft never read the ledger", async () => {
  const s = spy();
  const old = { content: holds(snapshot) };
  const csv = await handle(snapshot, s.store, "GET", "/api/holds.csv", null);
  assert.equal(s.calls(), 0);
  assert.deepEqual(csv, { content: old.content, csv: true, status: 200 });
  await handle(snapshot, s.store, "POST", "/api/draft", {
    id: orders[0].id,
    revision: snapshot.revision,
  });
  assert.equal(s.calls(), 0);
});

test("404, 400 and stale-409 paths never read the ledger", async () => {
  const s = spy();
  await handle(snapshot, s.store, "GET", "/api/nope", null);
  await handle(snapshot, s.store, "POST", "/api/approve", {});
  await handle(snapshot, s.store, "POST", "/api/approve", {
    id: orders[0].id,
    revision: "stale",
  });
  assert.equal(s.calls(), 0);
});

test("orders, attention and approve still read the ledger", async () => {
  const s = spy();
  await handle(snapshot, s.store, "GET", "/api/orders", null);
  assert.ok(s.calls() > 0, "orders reads the ledger");
  const before = s.calls();
  await handle(snapshot, s.store, "GET", "/api/attention", null);
  assert.ok(s.calls() > before, "attention reads the ledger");
  const again = s.calls();
  const ok = orders.find((o) => !o.flags.length);
  assert.ok(ok, "an unflagged order");
  const reply = await handle(snapshot, s.store, "POST", "/api/approve", {
    id: ok.id,
    revision: snapshot.revision,
  });
  assert.equal(reply.status, 200);
  assert.ok(s.calls() > again, "approve reads the ledger");
});

test("revision returns the snapshot revision without touching the ledger", async () => {
  const s = spy();
  const reply = await handle(snapshot, s.store, "GET", "/api/revision", null);
  assert.equal(s.calls(), 0);
  assert.deepEqual(parseJson(reply.content), { revision: snapshot.revision });
});
