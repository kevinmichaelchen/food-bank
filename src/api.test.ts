import { test } from "node:test";
import assert from "node:assert/strict";
import { handle, headers, orderAttention } from "./api.ts";
import type { Entry, Store } from "./ledger.ts";
import type { Reviewed, Snapshot } from "./ingest.ts";

const baseReviewed: Reviewed = {
  id: "SO999001",
  partner: "P-001",
  date: "2026-12-07",
  mode: "Delivery",
  time: "09:00",
  window: "08:00-10:00",
  comment: "",
  status: "Entered",
  flags: [],
  lines: [],
};
const baseOrder = { ...baseReviewed, approved: false };

const makeStore = (): Store => {
  const entries: Entry[] = [];
  return {
    append: (e) => {
      entries.push(e);
    },
    list: (r) => entries.filter((e) => e.revision === r),
  };
};

test("API headers mark both JSON and CSV responses private, no-store", () => {
  const jsonHeaders = headers();
  assert.equal(jsonHeaders["cache-control"], "private, no-store");
  assert.equal(jsonHeaders["content-type"], "application/json");
  assert.equal("content-disposition" in jsonHeaders, false);

  const csvHeaders = headers(true);
  assert.equal(csvHeaders["cache-control"], "private, no-store");
  assert.equal(csvHeaders["content-type"], "text/csv; charset=utf-8");
  assert.match(csvHeaders["content-disposition"] ?? "", /order-guard-holds\.csv/);
});

test("orderAttention falls back to checkData for missing_data, unknown, and undefined hold codes", () => {
  assert.equal(
    orderAttention([
      {
        ...baseOrder,
        flags: [{ code: "missing_data", reason: "Missing field", action: "Check data" }],
      },
    ]),
    "1 order on hold. Check order data.",
  );
  assert.equal(
    orderAttention([
      {
        ...baseOrder,
        flags: [{ code: "unrecognized_code", reason: "Other", action: "Check" }],
      },
    ]),
    "1 order on hold. Check order data.",
  );
  assert.equal(
    orderAttention([
      {
        ...baseOrder,
        flags: [{ code: "awaiting_schedule", reason: "No sheet", action: "Wait" }],
      },
    ]),
    "Check the driver sheet for 1 order awaiting a schedule.",
  );
  assert.equal(orderAttention([baseOrder]), "1 order ready for approval.");
  assert.equal(orderAttention([]), "No orders need review.");
});

test("API handle returns expected error statuses for invalid, missing, and stale commands", async () => {
  const snapshot: Snapshot = {
    revision: "rev-1",
    orders: [
      {
        ...baseReviewed,
        flags: [{ code: "missing_data", reason: "Missing field", action: "Check data" }],
      },
    ],
  };
  const store = makeStore();

  const missingRoute = await handle(snapshot, store, "GET", "/api/unknown", null);
  assert.equal(missingRoute.status, 404);
  assert.equal(headers(missingRoute.csv)["cache-control"], "private, no-store");

  const badBody = await handle(snapshot, store, "POST", "/api/approve", {});
  assert.equal(badBody.status, 400);
  assert.equal(headers(badBody.csv)["cache-control"], "private, no-store");

  const stale = await handle(snapshot, store, "POST", "/api/approve", {
    id: baseOrder.id,
    revision: "rev-old",
  });
  assert.equal(stale.status, 409);
  assert.equal(headers(stale.csv)["cache-control"], "private, no-store");

  const held = await handle(snapshot, store, "POST", "/api/approve", {
    id: baseOrder.id,
    revision: "rev-1",
  });
  assert.equal(held.status, 409);
  assert.equal(headers(held.csv)["cache-control"], "private, no-store");
});
