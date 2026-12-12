import { test } from "node:test";
import assert from "node:assert/strict";
import type { Input, Row } from "./model.ts";
import { check, freezerConflict, freezerStatement } from "./rules.ts";
import { defined } from "./test-fixture-assert.ts";

// Fixtures copied verbatim from the synthetic p3_*.csv files.
const ORDER_HEAD =
  "order_no,partner_id,placed_at,requested_date,delivery_or_pickup,time_partner_chose,status,comment_box,lines,total_cases_ordered,approx_lbs_ordered".split(
    ",",
  );
const LINE_HEAD =
  "order_no,item_code,description,storage,cases_ordered,cases_released,cases_picked,line_result,removal_reason,partner_told_before_truck".split(
    ",",
  );
const SHEET_HEAD =
  "date,driver,stop_type,who,order_no,time_partner_chose,window_given,pallets_dry,pallets_refrigerated,pallets_frozen,stop_order,truck,handwritten_note".split(
    ",",
  );

const row = (head: string[], values: string[]): Row =>
  Object.fromEntries(head.map((h, i) => [h, values[i] ?? ""]));
const order = (...v: string[]) => row(ORDER_HEAD, v);
const line = (...v: string[]) => row(LINE_HEAD, v);
const sheet = (...v: string[]) => row(SHEET_HEAD, v);
const codes = (input: Input) => check(input).map((f) => f.code);

const SO900430: Input = {
  order: order(
    "SO900430",
    "P-014",
    "2026-12-04 08:22",
    "2026-12-11",
    "Delivery",
    "10:00",
    "Picked",
    "We dont have freezer space this week",
    "5",
    "24",
    "655",
  ),
  lines: [
    line("SO900430", "G7001", "RICE LONG GRAIN 2#", "Dry", "3", "3", "3", "ok", "", ""),
    line("SO900430", "F5040", "FISH FILLET FRZ", "Frozen", "6", "6", "6", "ok", "", ""),
    line("SO900430", "Z6001", "FROZEN MEALS ASST", "Frozen", "3", "3", "3", "ok", "", ""),
    line("SO900430", "G7040", "CANNED VEG ASST", "Dry", "2", "2", "2", "ok", "", ""),
    line("SO900430", "P1140", "BANANAS", "Dry", "10", "10", "10", "ok", "", ""),
  ],
  delivery: sheet(
    "2026-12-11",
    "Driver B",
    "Delivery",
    "P-014",
    "SO900430",
    "10:00",
    "07:00-09:00",
    "1",
    "0",
    "1",
    "",
    "",
    "",
  ),
};

const SO900431: Input = {
  order: order(
    "SO900431",
    "P-040",
    "2026-12-04 11:15",
    "2026-12-14",
    "Pickup",
    "10:30",
    "Entered",
    "no freezer space this wk",
    "5",
    "16",
    "374",
  ),
  lines: [
    line("SO900431", "G7035", "OATS QUICK 42 OZ", "Dry", "3", "", "", "", "", ""),
    line("SO900431", "L4001", "DELI MEALS ASST", "Refrigerated", "5", "", "", "", "", ""),
    line("SO900431", "Z6005", "FRZ VEG ASST", "Frozen", "4", "", "", "", "", ""),
    line("SO900431", "P1120", "APPLES ASST", "Refrigerated", "2", "", "", "", "", ""),
    line("SO900431", "B3001", "BREAD ASST", "Dry", "2", "", "", "", "", ""),
  ],
  delivery: undefined,
};

const withLines = (base: Input, lines: Row[]): Input => ({ ...base, lines });
const withOrder = (base: Input, patch: Row): Input => ({
  ...base,
  order: { ...base.order, ...patch },
});

test("SO900430: freezer conflict and time outside window, both flagged", () => {
  const flags = check(SO900430);
  assert.deepEqual(
    flags.map((f) => f.code),
    ["freezer_conflict", "time_outside_window"],
  );
  assert.match(flags[0].reason, /9 frozen case/);
  assert.match(flags[0].reason, /F5040 6 picked, Z6001 3 picked/);
  assert.match(flags[0].action, /already picked/);
  assert.match(flags[1].reason, /10:00 .*07:00-09:00/);
});

test("SO900431: caught before picking using ordered qty; pickup skips time rule", () => {
  const flags = check(SO900431);
  assert.deepEqual(
    flags.map((f) => f.code),
    ["freezer_conflict"],
  );
  assert.match(flags[0].reason, /Z6005 4 ordered/);
  assert.match(flags[0].action, /before picking/);
});

const frz = (o: string, r: string, p: string) =>
  line("SO900430", "F5040", "FISH FILLET FRZ", "Frozen", o, r, p, "", "", "");

test("quantity precedence: picked over released over ordered; zero is meaningful", () => {
  // picked 0 overrides released 6 / ordered 6 -> no conflict
  assert.deepEqual(codes(withLines(SO900431, [frz("6", "6", "0")])), []);
  // released 0 with no pick yet overrides ordered 6
  assert.deepEqual(codes(withLines(SO900431, [frz("6", "0", "")])), []);
  // released used when picked blank (e.g. "added by warehouse" lines with blank ordered)
  const f = check(withLines(SO900431, [frz("", "2", "")]));
  assert.equal(f[0]?.code, "freezer_conflict");
  assert.match(f[0].reason, /F5040 2 released/);
});

test("time window is inclusive at both ends and Delivery only", () => {
  for (const t of ["07:00", "09:00", "08:30"]) {
    assert.ok(
      !codes(withOrder(SO900430, { time_partner_chose: t, comment_box: "" })).includes(
        "time_outside_window",
      ),
      t,
    );
  }
  assert.ok(
    codes(withOrder(SO900430, { time_partner_chose: "09:01", comment_box: "" })).includes(
      "time_outside_window",
    ),
  );
  assert.ok(
    codes(withOrder(SO900430, { time_partner_chose: "06:59", comment_box: "" })).includes(
      "time_outside_window",
    ),
  );
  assert.deepEqual(
    codes(withOrder(SO900430, { delivery_or_pickup: "Pickup", comment_box: "" })),
    [],
  );
});

test("negated, qualified or questioning freezer statements are never treated as a constraint", () => {
  for (const c of [
    "Freezer is not full anymore",
    "We have freezer space again",
    "No problem with freezer space",
    "no freezer space?",
    "freezer full but can take turkeys",
  ]) {
    assert.equal(freezerStatement(c), "unclear", c);
    assert.deepEqual(
      codes(withOrder(SO900431, { comment_box: c })),
      ["freezer_statement_unclear"],
      c,
    );
  }
});

test("real no-freezer comment variants are recognised; unrelated comments are ignored", () => {
  for (const c of [
    "NO FREEZER SPACE this week",
    "freezer is full this week - nothing frozen please",
    "no room in our freezer this week",
    "We dont have freezer space this week",
    "No freezer space",
    "Freezer is full this week",
    "We have no freezer space this week",
  ])
    assert.equal(freezerStatement(c), "no_freezer", c);
  for (const c of [
    "",
    "Any turkeys left for holiday distribution?",
    "More meat/protein please - ran out early last week",
  ]) {
    assert.equal(freezerStatement(c), "none", c);
  }
});

test("missing data fails closed", () => {
  // no lines at all
  assert.deepEqual(codes(withLines(SO900431, [])), ["missing_data"]);
  // frozen line with no quantity anywhere
  const noQty = line("SO900431", "Z6005", "FRZ VEG ASST", "Frozen", "", "", "", "", "", "");
  assert.deepEqual(codes(withLines(SO900431, [noQty])), ["missing_data"]);
  // storage unknown
  const noStorage = line("SO900431", "Z6005", "FRZ VEG ASST", "", "4", "", "", "", "", "");
  assert.deepEqual(codes(withLines(SO900431, [noStorage])), ["missing_data"]);
  // non-numeric quantity
  const bad = line("SO900431", "Z6005", "FRZ VEG ASST", "Frozen", "4", "", "two", "", "", "");
  assert.deepEqual(codes(withLines(SO900431, [bad])), ["missing_data"]);
  // unknown fulfilment mode
  assert.deepEqual(codes(withOrder(SO900431, { delivery_or_pickup: "", comment_box: "" })), [
    "missing_data",
  ]);
  // delivery with malformed chosen time or window
  assert.deepEqual(codes(withOrder(SO900430, { time_partner_chose: "", comment_box: "" })), [
    "missing_data",
  ]);
  assert.deepEqual(
    codes({
      ...withOrder(SO900430, { comment_box: "" }),
      delivery: { ...defined(SO900430.delivery, "SO900430 delivery row"), window_given: "" },
    }),
    ["missing_data"],
  );
  // delivery row belongs to another order
  assert.deepEqual(
    codes({
      ...withOrder(SO900430, { comment_box: "" }),
      delivery: { ...defined(SO900430.delivery, "SO900430 delivery row"), order_no: "SO900457" },
    }),
    ["missing_data"],
  );
});

test("delivery with no schedule row is marked awaiting_schedule", () => {
  const flags = check({ ...withOrder(SO900430, { comment_box: "" }), delivery: undefined });
  assert.deepEqual(
    flags.map((f) => f.code),
    ["awaiting_schedule"],
  );
});

test("handwritten time changes need review; other notes do not", () => {
  // SO900201 sheet row: "Moved to 1pm"
  const base = withOrder(SO900430, { comment_box: "", time_partner_chose: "08:30" });
  const moved = {
    ...base,
    delivery: sheet(
      "2026-12-07",
      "Driver D",
      "Delivery",
      "P-085",
      "SO900430",
      "08:30",
      "08:00-10:00",
      "4",
      "1",
      "2",
      "",
      "",
      "Moved to 1pm",
    ),
  };
  assert.deepEqual(codes(moved), ["handwritten_time_change"]);
  for (const note of [
    "Agency not ready, came back",
    "added: extra bread",
    "Called ahead, gate code at office",
  ]) {
    assert.deepEqual(
      codes({ ...moved, delivery: { ...moved.delivery, handwritten_note: note } }),
      [],
      note,
    );
  }
});

test("freezerConflict: model-detected constraint independent of comment", () => {
  const noComment = withOrder(SO900430, { comment_box: "" });
  const f = freezerConflict(noComment);
  assert.equal(f?.code, "freezer_conflict_model");
  assert.match(f.reason, /9 frozen case/);
  // no frozen going out -> no flag
  const dryOnly = withLines(noComment, [SO900430.lines[0]]);
  assert.match(defined(freezerConflict(dryOnly), "dry-only conflict").reason, /frozen pallets/);
  assert.equal(freezerConflict({ ...dryOnly, delivery: undefined }), undefined);
  // missing data -> fail closed
  assert.equal(freezerConflict(withLines(noComment, []))?.code, "missing_data");
});
