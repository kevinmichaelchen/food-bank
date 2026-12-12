import { test } from "node:test";
import assert from "node:assert/strict";
import { Struct } from "effect";
import { fixtures } from "../scripts/fixtures.ts";
import {
  InvalidOffer,
  morning,
  allocate,
  availableFor,
  foods,
  foodMatches,
  heldPicks,
  firstFood,
  suggestOffer,
  suggestForFood,
  foodCard,
  offerQueue,
  matches,
  transition,
  draft,
  restore,
  TODAY,
  type Offer,
  type Data,
} from "./rescue.ts";
import { jsonRoundTrip, must, thrownBy } from "./rescue-test-fixtures.ts";
const data: Data = await fixtures();
const lots = morning(data);
const get = (id: string) =>
  must(
    lots.find((l) => l.p.pallet_id === id),
    `lot ${id}`,
  );
const bananas = get("PID487307");
const candidates = matches(data, bananas);
const request = {
  type: "approve",
  palletId: bananas.p.pallet_id,
  matchId: candidates[0].id,
  cases: 12,
  text: draft(bananas, candidates[0], 12),
  checked: true,
} as const;
const remaining = (offers: readonly Offer[]) =>
  must(
    morning(data, offers).find((l) => l.p.pallet_id === request.palletId),
    `lot ${request.palletId}`,
  ).remaining;

test("morning queue ranks the Dec 11 labels and estimates without promising allocated cases", () => {
  assert.equal(data.pallets.length, 309);
  assert.equal(lots.length, 298);
  assert.equal(lots[0].p.pallet_id, "PID487706");
  assert.equal(lots[0].free, 36);
  assert.equal(lots[0].days, 0);
  assert.equal(lots.filter((l) => l.priority === "today").length, 10);
  assert.equal(lots.filter((l) => l.priority === "soon").length, 24);
  assert.equal(get("PID487623").free, 40);
  assert.match(get("PID487623").basis, /estimate/);
  assert.ok(lots.every((l) => l.remaining === l.free && l.free > 0));
  const sorted = get("PID487180");
  assert.notEqual(sorted.p.sorted_on, sorted.p.donation_date_on_record);
  assert.equal(sorted.days, 6);
  assert.equal(sorted.priority, "later");
});
test("past and missing dates stay in staff checks; the printed label takes precedence", () => {
  const [unknown, past] = [
    must(
      lots.find((l) => l.days === null),
      "a lot without a date",
    ),
    get("PID488438"),
  ];
  for (const lot of [unknown, past]) {
    assert.equal(lot.priority, "check");
    assert.deepEqual(matches(data, lot), []);
    assert.throws(() => transition(data, [], { ...request, palletId: lot.p.pallet_id }));
  }
  const [l] = morning({ ...data, pallets: [{ ...bananas.p, est_days_left: "-5" }] });
  assert.equal(l.days, 2);
  assert.match(l.basis, /Label/);
});
test("matches use open distributions, calendar horizon, equipment and advisory route evidence", () => {
  const best = candidates[0];
  assert.equal(best.partner.partner_id, "P-041");
  assert.equal(best.event.start_time, "17:30");
  assert.match(best.transport, /No matching/);
  assert.match(draft(bananas, best, 10), /10 cases of bananas.*5:30 PM/);
  assert.ok(
    candidates.every(
      (m) => m.event.cancelled === "no" && [TODAY, "2026-12-12"].includes(m.event.date),
    ),
  );
  assert.ok(candidates.some((m) => m.event.date === "2026-12-12"));
  assert.ok(!candidates.some((m) => m.partner.partner_id === "P-050"));
  const driver = must(
    candidates.find((m) => m.partner.partner_id === "P-071"),
    "the P-071 match",
  );
  assert.match(driver.transport, /09:00-11:00/);
  assert.match(driver.transport, /Confirm/);
  const deli = matches(data, get("PID487706"));
  assert.ok(
    deli.length > 0 && deli.every((m) => m.event.date === TODAY && m.partner.has_cooler === "yes"),
  );
  const market = must(
    candidates.find((m) => m.event.distribution_type === "Mobile market"),
    "a mobile market match",
  );
  assert.match(draft(bananas, market, 3), /Transportation team/);
});
test("staff approval and valid whole case quantities are required; holds cannot overlap", () => {
  for (const cases of [0, -1, 22, 0.5, NaN, Infinity])
    assert.throws(() => transition(data, [], { ...request, cases }));
  const unchecked = thrownBy(InvalidOffer, () =>
    transition(data, [], { ...request, checked: false }),
  );
  assert.ok(unchecked instanceof Error);
  assert.equal(unchecked._tag, "InvalidOffer");
  assert.match(unchecked.message, /Staff must verify/);
  assert.throws(() => transition(data, [], { ...request, matchId: "unknown" }));
  assert.throws(() => transition(data, [], { ...request, text: "  " }));
  const first = transition(data, [], request);
  assert.equal(remaining(first), 9);
  assert.throws(() => transition(data, first, { ...request, cases: 1 }));
  const second = { ...request, matchId: candidates[1].id };
  assert.throws(() => transition(data, first, { ...second, cases: 10 }));
  const full = transition(data, first, { ...second, cases: 9 });
  assert.equal(remaining(full), 0);
  const declined = transition(data, full, { type: "reply", id: full[1].id, accepted: 0 });
  assert.equal(remaining(declined), 9);
  assert.throws(() => transition(data, declined, { ...second, cases: 1 }), InvalidOffer);
  assert.equal(remaining(full), 0);
  assert.deepEqual(restore(data, declined), declined);
});
test("partial acceptance releases only the difference and transport needs explicit confirmation", () => {
  const pending = transition(data, [], request);
  const id = pending[0].id;
  const handoff = {
    type: "handoff",
    id,
    checked: true,
    transport: "Pickup confirmed for noon",
  } as const;
  assert.throws(() => transition(data, pending, handoff));
  for (const accepted of [13, -1, 2.5, NaN])
    assert.throws(() => transition(data, pending, { type: "reply", id, accepted }));
  const yes = transition(data, pending, { type: "reply", id, accepted: 5 });
  assert.equal(remaining(yes), 16);
  assert.throws(() => transition(data, yes, request), InvalidOffer);
  assert.throws(() => transition(data, yes, { type: "reply", id, accepted: 0 }));
  assert.throws(() => transition(data, yes, { ...handoff, checked: false }));
  assert.throws(() => transition(data, yes, { ...handoff, transport: " " }), InvalidOffer);
  const ready = transition(data, yes, handoff);
  assert.equal(ready[0].status, "ready");
  assert.equal(remaining(ready), 16);
  assert.throws(() => transition(data, ready, handoff));
  const all = transition(data, ready, { ...request, cases: 16, matchId: candidates[1].id });
  assert.equal(remaining(all), 0);
  assert.deepEqual(restore(data, jsonRoundTrip(all)), all);
});
test("reject corrupt, stale or overallocated saved records", () => {
  const [row] = transition(data, [], request);
  for (const raw of [
    null,
    {},
    [{}],
    [{ ...row, cases: "12" }],
    [{ ...row, accepted: 5 }],
    [{ ...row, status: "ready" }],
    [{ ...row, status: "declined", accepted: 4 }],
    [row, row],
    [row, { ...row, id: "2", matchId: candidates[1].id }],
  ]) {
    assert.throws(() => restore(data, raw), InvalidOffer);
  }
  assert.throws(() => restore({ ...data, pallets: [] }, [row]));
});

test("open work counts offers and leads to the earliest calendar slot in each task", () => {
  const empty = offerQueue(data, []);
  assert.deepEqual(empty, { transport: [], reply: [], history: [] });
  let offers: Offer[] = [];
  for (const match of candidates.slice(0, 3)) {
    offers = transition(data, offers, {
      ...request,
      matchId: match.id,
      cases: 3,
      text: draft(bananas, match, 3),
    });
  }
  const initial = offerQueue(data, offers);
  assert.equal(initial.reply.length, 3);
  assert.equal(initial.reply[0].matchId, candidates[1].id);
  assert.equal(initial.transport.length, 0);
  const [a, b, c] = offers;
  offers = transition(data, offers, { type: "reply", id: a.id, accepted: 1 });
  offers = transition(data, offers, { type: "reply", id: c.id, accepted: 2 });
  const split = offerQueue(data, offers);
  assert.deepEqual(
    split.transport.map((o) => o.id),
    [c.id, a.id],
  );
  assert.deepEqual(
    split.reply.map((o) => o.id),
    [b.id],
  );
  assert.deepEqual(
    split.history.map((o) => o.id),
    [c.id, a.id, b.id],
  );
  assert.equal(split.transport[0].accepted, 2);
  offers = transition(data, offers, {
    type: "handoff",
    id: c.id,
    checked: true,
    transport: "Confirmed with staff",
  });
  offers = transition(data, offers, { type: "reply", id: b.id, accepted: 0 });
  const final = offerQueue(data, offers);
  assert.deepEqual(
    final.transport.map((o) => o.id),
    [a.id],
  );
  assert.equal(final.reply.length, 0);
  assert.deepEqual(
    final.history.map((o) => o.status),
    ["accepted", "ready", "declined"],
  );
  assert.deepEqual(
    offers.map((o) => o.id),
    [a.id, b.id, c.id],
  );
});

const near = (offers: readonly Offer[] = []) =>
  foods(morning(data, offers).filter((l) => l.priority === "today" || l.priority === "soon"));
const produce = must(
  near().find((f) => f.lots[0].p.item_code === "M3000"),
  "the M3000 produce food",
);
const agencies = foodMatches(data, produce, []);
const tomorrow = must(
  agencies.find((m) => m.event.date !== TODAY),
  "a match after today",
);
const requests = agencies.slice(0, 2).map((m, i) => ({
  matchId: m.id,
  cases: i ? 15 : 24,
  text: draft(produce.lots[0], m, i ? 15 : 24),
}));
const batch = {
  type: "approveBatch",
  palletIds: produce.lots.map((l) => l.p.pallet_id),
  requests,
  checked: true,
} as const;
test("group within the filter, with separate review totals and date evidence", () => {
  const all = foods(lots);
  assert.equal(all.length, 55);
  assert.equal(near().length, 10);
  assert.equal(produce.lots.length, 6);
  assert.equal(produce.remaining, 108);
  assert.deepEqual(
    produce.dates.map((d) => [d.days, d.remaining]),
    [
      [0, 19],
      [1, 70],
      [2, 19],
    ],
  );
  assert.ok(produce.dates.every((d) => d.basis.includes("estimate")));
  const complete = must(
    all.find((f) => f.id === produce.id),
    `food ${produce.id}`,
  );
  assert.equal(complete.review, 72);
  assert.equal(complete.lots.length, 14);
  assert.equal(
    complete.remaining + complete.review,
    complete.lots.reduce((sum, l) => sum + l.free, 0),
  );
  const [past] = foods([get("PID487148")]);
  assert.equal(past.remaining, 0);
  assert.equal(past.review, 34);
  assert.deepEqual(foodMatches(data, past, []), []);
  assert.equal(foods([bananas, { ...bananas, p: { ...bananas.p, storage: "Frozen" } }]).length, 2);
  const best = must(firstFood(data, near(), []), "the first food");
  assert.equal(best.name, "Assorted deli meals");
  assert.equal(best.remaining, 195);
  const [first] = foodMatches(data, best, []);
  assert.equal(first.partner.partner_id, "P-041");
  const full = transition(data, [], {
    ...batch,
    palletIds: best.lots.map((l) => l.p.pallet_id),
    requests: [
      {
        matchId: first.id,
        cases: best.remaining,
        text: draft(best.lots[0], first, best.remaining),
      },
    ],
  });
  assert.equal(firstFood(data, near(full), full)?.id, produce.id);
  const declined = transition(data, full, { type: "reply", id: "1", accepted: 0 });
  assert.equal(
    foodMatches(
      data,
      must(firstFood(data, near(declined), declined), "first food after decline"),
      declined,
    )[0].partner.partner_id,
    "P-049",
  );
});

test("split one food into agency offers and keep the accepted pulls on their original racks", () => {
  const held = transition(data, [], batch);
  assert.equal(held.length, 2);
  assert.deepEqual(
    held.map((o) => o.text),
    requests.map((r) => r.text),
  );
  assert.deepEqual(held.map(heldPicks), [
    [
      { palletId: "PID487185", cases: 19 },
      { palletId: "PID487162", cases: 5 },
    ],
    [{ palletId: "PID487162", cases: 15 }],
  ]);
  assert.deepEqual(restore(data, held), held);
  const available = (offers: readonly Offer[]) =>
    must(
      near(offers).find((f) => f.id === produce.id),
      `food ${produce.id}`,
    ).remaining;
  assert.equal(available(held), 69);
  const yes = transition(data, held, { type: "reply", id: "1", accepted: 21 });
  assert.deepEqual(heldPicks(yes[0]), [
    { palletId: "PID487185", cases: 19 },
    { palletId: "PID487162", cases: 2 },
  ]);
  assert.equal(available(yes), 72);
  const no = transition(data, yes, { type: "reply", id: "2", accepted: 0 });
  assert.equal(available(no), 87);
  assert.deepEqual(heldPicks(no[1]), []);
  const ready = transition(data, no, {
    type: "handoff",
    id: "1",
    transport: "Confirmed pickup",
    checked: true,
  });
  assert.deepEqual(restore(data, jsonRoundTrip(ready)), ready);
  assert.deepEqual(heldPicks(ready[0]), heldPicks(yes[0]));
  const other = must(produce.lots.at(-1), "the last produce lot");
  assert.throws(
    () =>
      transition(data, ready, {
        ...batch,
        palletIds: [other.p.pallet_id],
        requests: [{ ...requests[1], cases: 1 }],
      }),
    InvalidOffer,
  );
  const released = transition(data, held, { type: "reply", id: "1", accepted: 0 });
  assert.deepEqual(restore(data, released), released);
});

test("batch approval is atomic and tomorrow cannot use today's estimate", () => {
  assert.equal(new Set(agencies.map((m) => m.partner.partner_id)).size, agencies.length);
  assert.equal(availableFor(produce, tomorrow), 89);
  const next = { ...requests[1], matchId: tomorrow.id, cases: 89 };
  const [plan] = allocate(data, produce, [], [next]);
  assert.ok(plan.picks.every((p) => must(get(p.palletId).days, `days for ${p.palletId}`) >= 1));
  const mixed = transition(data, [], { ...batch, requests: [next, { ...requests[0], cases: 19 }] });
  assert.deepEqual(restore(data, mixed), mixed);
  for (const bad of [
    { ...batch, checked: false },
    { ...batch, palletIds: [...batch.palletIds, batch.palletIds[0]] },
    { ...batch, palletIds: [...batch.palletIds, bananas.p.pallet_id] },
    { ...batch, palletIds: [batch.palletIds[0]] },
    { ...batch, requests: [] },
    { ...batch, requests: [requests[0], requests[0]] },
    { ...batch, requests: [requests[0], { ...requests[1], text: " " }] },
    { ...batch, requests: [requests[0], { ...requests[1], matchId: "unknown" }] },
    { ...batch, requests: [{ ...next, cases: 90 }] },
    ...[0, 0.1, NaN, Infinity, -5, 85].map((cases) =>
      Struct.evolve(batch, {
        requests: () => [requests[0], Struct.evolve(requests[1], { cases: () => cases })],
      }),
    ),
  ]) {
    const initial: Offer[] = [];
    assert.throws(() => transition(data, initial, bad), InvalidOffer);
    assert.deepEqual(initial, []);
  }
});

test("persisted splits cannot introduce foreign racks, duplicate pulls, or invalid dates", () => {
  const [row] = transition(data, [], batch);
  const [a, b] = must(row.picks, "batch row picks");
  for (const changed of [
    { picks: [] },
    { picks: [a] },
    { picks: [a, { ...b, palletId: a.palletId }] },
    { picks: [a, { ...b, palletId: bananas.p.pallet_id }] },
    {
      picks: [
        { ...a, cases: 20 },
        { ...b, cases: 4 },
      ],
    },
    {
      picks: [
        { ...a, cases: 0 },
        { ...b, cases: 24 },
      ],
    },
    { matchId: tomorrow.id },
    { palletId: b.palletId },
  ])
    assert.throws(() => restore(data, [{ ...row, ...changed }]), InvalidOffer);
});

test("the first-screen suggestion is the earliest eligible date for the top agency", () => {
  const urgent = foods(lots.filter((l) => l.priority === "today" || l.priority === "soon"));
  const s = must(suggestOffer(data, urgent, []), "first-screen suggestion");
  assert.equal(s.food, firstFood(data, urgent, []));
  assert.equal(s.food.name, "Assorted deli meals");
  assert.equal(s.match.id, "P-041/2026-12-11/17:30");
  assert.deepEqual(s.match, foodMatches(data, s.food, [])[0]);
  assert.deepEqual(
    s.lots.map((l) => l.p.pallet_id),
    ["PID487706"],
  );
  assert.equal(s.cases, 36);
  assert.equal(s.lots[0].basis, "Label · 2026-12-11");
  // The review step pulls exactly the suggested rack.
  const [plan] = allocate(data, s.food, [], [{ matchId: s.match.id, cases: s.cases }]);
  assert.deepEqual(plan.picks, [{ palletId: "PID487706", cases: 36 }]);

  // After approval those 36 cases are held, so the next suggestion is the next
  // earliest stock: an estimated-today produce box, still flagged for a label check.
  const offers = transition(data, [], {
    type: "approveBatch",
    palletIds: s.food.lots.map((l) => l.p.pallet_id),
    requests: [{ matchId: s.match.id, cases: s.cases, text: "Reviewed" }],
    checked: true,
  });
  const next = suggestOffer(
    data,
    foods(morning(data, offers).filter((l) => l.priority === "today" || l.priority === "soon")),
    offers,
  );
  assert.ok(next, "a suggestion after the deli offer");
  assert.equal(next.food.name, "Mixed produce box");
  assert.deepEqual(
    next.lots.map((l) => [l.p.pallet_id, l.basis]),
    [["PID487185", "Category estimate · verify label"]],
  );
  assert.equal(next.cases, 19);

  // A town filter narrows agencies; nothing eligible means no suggestion.
  const conroe = must(
    suggestOffer(data, urgent, [], (m) => m.partner.town === "Conroe"),
    "a Conroe suggestion",
  );
  assert.equal(conroe.match.id, "P-049/2026-12-11/16:00");
  assert.equal(conroe.cases, 36);
  assert.equal(
    suggestOffer(data, urgent, [], () => false),
    undefined,
  );
  assert.equal(
    suggestOffer(data, foods(lots.filter((l) => l.priority === "check")), []),
    undefined,
  );
});

test("a picked food gets a suggestion whatever its date priority", () => {
  const all = foods(lots);
  const later = all.find(
    (f) =>
      f.remaining > 0 &&
      f.lots.every((l) => l.priority === "later") &&
      foodMatches(data, f, []).length > 0,
  );
  assert.ok(later, "the sample has a later-only food with an eligible agency");
  // The first-screen ranking skips it; a picked card does not.
  assert.equal(suggestOffer(data, [later], []), undefined);
  const s = must(suggestForFood(data, later, []), "suggestion for the picked food");
  assert.deepEqual(s.match, foodMatches(data, later, [])[0]);
  assert.ok(s.lots.every((l) => l.days === s.lots[0].days && l.basis === s.lots[0].basis));
  assert.equal(
    s.cases,
    s.lots.reduce((n, l) => n + l.remaining, 0),
  );
  const [plan] = allocate(data, later, [], [{ matchId: s.match.id, cases: s.cases }]);
  assert.deepEqual(
    plan.picks.map((p) => p.palletId),
    s.lots.map((l) => l.p.pallet_id),
  );
  // Review-only stock has nothing to suggest.
  const check = must(
    all.find((f) => !f.remaining),
    "a review-only food",
  );
  assert.equal(suggestForFood(data, check, []), undefined);
});

test("grid cards show the earliest date, its basis and counts from the records", () => {
  const urgent = foods(lots.filter((l) => l.priority === "today" || l.priority === "soon"));
  const deli = urgent[0];
  const card = foodCard(data, deli, []);
  assert.equal(deli.name, "Assorted deli meals");
  assert.equal(card.priority, "today");
  assert.deepEqual(card.first, { basis: "Label · 2026-12-11", days: 0, remaining: 36 });
  assert.equal(card.cases, 195);
  assert.equal(card.review, deli.review);
  assert.equal(card.pallets, deli.lots.length);
  assert.equal(card.agencies, foodMatches(data, deli, []).length);
  // The town filter narrows the agency count, not the stock.
  const conroe = foodCard(data, deli, [], (m) => m.partner.town === "Conroe");
  assert.equal(
    conroe.agencies,
    foodMatches(data, deli, []).filter((m) => m.partner.town === "Conroe").length,
  );
  assert.ok(conroe.agencies < card.agencies);
  assert.equal(conroe.cases, 195);
  // Offers already made are not counted again.
  const offers = transition(data, [], {
    type: "approveBatch",
    palletIds: deli.lots.map((l) => l.p.pallet_id),
    requests: [{ matchId: "P-041/2026-12-11/17:30", cases: 36, text: "Reviewed" }],
    checked: true,
  });
  const after = foods(
    morning(data, offers).filter((l) => l.priority === "today" || l.priority === "soon"),
  ).find((f) => f.id === deli.id);
  assert.ok(after, `food ${deli.id} after the offer`);
  const next = foodCard(data, after, offers);
  assert.equal(next.cases, 159);
  assert.equal(next.agencies, card.agencies - 1);
  // Review-only foods say so and list no agencies.
  const check = must(
    foods(lots.filter((l) => l.priority === "check")).find((f) => !f.remaining),
    "a review-only food",
  );
  const checkCard = foodCard(data, check, []);
  assert.equal(checkCard.priority, "check");
  assert.equal(checkCard.cases, 0);
  assert.ok(checkCard.review > 0);
  assert.equal(checkCard.agencies, 0);
});
