import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "csv-parse/sync";
import { evaluate, source } from "../scripts/snapshot.ts";
import { check } from "./rules.ts";
import type { Input } from "./model.ts";

const original = source("sample");
function mutate(index: number, change: (rows: Record<string, string>[]) => void) {
  const csv = [...original];
  const rows = parse(csv[index], { columns: true, skip_empty_lines: true }) as Record<
    string,
    string
  >[];
  const names = Object.keys(rows[0]);
  change(rows);
  const cell = (s: string) => '"' + s.replaceAll('"', '""') + '"';
  csv[index] = [names, ...rows.map((row) => names.map((key) => row[key]))]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
  return csv;
}

test("delivery pallet counts reject missing, negative, nonfinite and unsafe values", async () => {
  for (const value of ["", "-1", "unknown", "1e2", "Infinity", "NaN", "9007199254740992"]) {
    const csv = mutate(2, (rows) => {
      rows.find((row) => row.order_no === "SO900430")!.pallets_frozen = value;
    });
    await assert.rejects(evaluate(csv), Error, value);
  }
});

test("impossible order dates and nondecimal line counts reject the batch", async () => {
  for (const [field, value] of [
    ["requested_date", "2026-02-29"],
    ["requested_date", "2026-13-01"],
    ["requested_date", "tomorrow"],
    ["lines", "0x5"],
    ["lines", "5e0"],
  ]) {
    const csv = mutate(0, (rows) => {
      rows.find((row) => row.order_no === "SO900431")![field] = value;
    });
    await assert.rejects(evaluate(csv), Error, `${field}=${value}`);
  }
});

test("exact duplicate added rows require source verification", async () => {
  const csv = mutate(1, (rows) => {
    const added = rows.find(
      (row) => row.order_no === "SO900393" && row.item_code === "D2001" && row.cases_ordered === "",
    )!;
    assert.ok(added);
    rows.push({ ...added });
  });
  await assert.rejects(evaluate(csv));
});

test("distinct repeated SKU rows and blank picked values survive ingestion", async () => {
  const orders = await evaluate(original);
  const sourceRows = parse(original[1], { columns: true, skip_empty_lines: true }) as Record<
    string,
    string
  >[];
  assert.equal(
    orders.reduce((n, o) => n + o.lines.length, 0),
    sourceRows.length,
  );
  for (const o of orders) {
    const expected = sourceRows.filter((row) => row.order_no === o.id);
    assert.equal(o.lines.length, expected.length);
  }
});

test("a no-freezer order never clears when dispatch frozen pallets are unknown", () => {
  const input: Input = {
    order: {
      order_no: "SO-test",
      comment_box: "No freezer space",
      delivery_or_pickup: "Delivery",
      time_partner_chose: "08:00",
    },
    lines: [
      {
        item_code: "F1",
        storage: "Frozen",
        cases_ordered: "2",
        cases_released: "0",
        cases_picked: "0",
      },
    ],
    delivery: { order_no: "SO-test", window_given: "07:00-09:00", pallets_frozen: "unknown" },
  };
  assert.ok(check(input).some((flag) => flag.code === "missing_data"));
});

test("unsafe frozen quantities produce a review flag instead of Infinity or rounded totals", () => {
  const input: Input = {
    order: { order_no: "SO-test", comment_box: "No freezer space", delivery_or_pickup: "Pickup" },
    lines: [{ item_code: "F1", storage: "Frozen", cases_ordered: "9".repeat(400) }],
    delivery: undefined,
  };
  assert.ok(check(input).some((flag) => flag.code === "missing_data"));
});
