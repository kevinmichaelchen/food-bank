import { test } from "node:test";
import assert from "node:assert/strict";
import { Struct } from "effect";
import { fixtures } from "../scripts/fixtures.ts";
import { discovery as copy } from "./i18n/discovery.ts";
import {
  InvalidOffer,
  TODAY,
  foodCard,
  foodMatches,
  foods,
  matches,
  morning,
  restore,
  transition,
  type Data,
  type Offer,
} from "./rescue.ts";
import { categories, category, item, type FoodData } from "./food.ts";
import { when } from "./rescue-group.ts";
import { jsonRoundTrip, must, thrownBy } from "./rescue-test-fixtures.ts";

const data: FoodData = await fixtures();
const allLots = morning(data);
const allGroups = foods(allLots);

function legacyWhen(
  d: { basis: string; days: number | null; remaining: number },
  lang: "en" | "es",
  full = false,
) {
  if (d.days === null) return copy.unknownDate[lang];
  if (d.basis.startsWith("Category estimate")) {
    if (d.days < 0) return copy.pastEstimate[lang];
    if (d.days === 0) return copy.estimateToday[lang];
    if (d.days === 1) return copy.estimateTomorrow[lang];
    return copy.estimateDays[lang](d.days);
  }
  if (!full && d.days === 0) return copy.labelToday[lang];
  if (!full && d.days === 1) return copy.labelTomorrow[lang];
  const iso = d.basis.slice("Label · ".length);
  const date = new Date(iso + "T12:00:00").toLocaleDateString(lang === "es" ? "es-US" : "en-US", {
    month: "short",
    day: "numeric",
    year: full || !iso.startsWith(TODAY.slice(0, 4)) ? "numeric" : undefined,
  });
  return copy.shortLabel[lang](date);
}

test("memoized matches deep-equal uncached results for every lot in sample data and isolate caller mutations", () => {
  const shared: Data = {
    pallets: data.pallets,
    partners: data.partners,
    calendar: data.calendar,
    deliveries: data.deliveries,
  };

  for (const lot of allLots) {
    // A brand-new Data object per call forces an uncached computation.
    const fresh: Data = {
      pallets: data.pallets,
      partners: data.partners,
      calendar: data.calendar,
      deliveries: data.deliveries,
    };
    const expected = matches(fresh, lot);
    const actual = matches(shared, lot);
    assert.deepEqual(actual, expected, `lot ${lot.p.pallet_id}`);

    // Mutating the returned array must not corrupt the cached value.
    if (actual.length > 0) {
      actual.reverse();
      actual.pop();
      assert.deepEqual(matches(shared, lot), expected, `mutation isolation for ${lot.p.pallet_id}`);
    }
  }
});

test("different Data objects yield fresh match and food results without stale cache reuse", () => {
  const bananas = must(
    allLots.find((l) => l.p.pallet_id === "PID487307"),
    "bananas lot",
  );
  const base: Data = {
    pallets: data.pallets,
    partners: data.partners,
    calendar: data.calendar,
    deliveries: data.deliveries,
  };
  const first = matches(base, bananas);
  assert.ok(first.length > 1);
  const topPartnerId = first[0].partner.partner_id;

  // Removing a partner on a new Data object must change matches immediately.
  const withoutTopPartner: Data = {
    ...base,
    partners: base.partners.filter((p) => p.partner_id !== topPartnerId),
  };
  const second = matches(withoutTopPartner, bananas);
  assert.ok(!second.some((m) => m.partner.partner_id === topPartnerId));
  // Original Data object remains unchanged.
  assert.equal(matches(base, bananas)[0].partner.partner_id, topPartnerId);

  // Removing deliveries on a new Data object changes transport details.
  const withoutDeliveries: Data = { ...base, deliveries: [] };
  const driverBefore = first.find((m) => m.transportInfo.code === "deliveryWindow");
  assert.ok(driverBefore);
  const driverAfter = must(
    matches(withoutDeliveries, bananas).find((m) => m.id === driverBefore.id),
    `match ${driverBefore.id} without deliveries`,
  );
  assert.notEqual(driverAfter.transportInfo.code, "deliveryWindow");

  // Cancelling all calendar events yields no matches on the new Data object.
  const cancelled: Data = {
    ...base,
    calendar: base.calendar.map((e) => Struct.evolve(e, { cancelled: (): "yes" => "yes" })),
  };
  assert.deepEqual(matches(cancelled, bananas), []);

  // Different FoodData objects yield fresh item() and category() results.
  const foodA: FoodData = { ...data };
  const foodB: FoodData = {
    ...data,
    pallets: data.pallets.filter((p) => p.item_code !== "P1120"),
    orders: [],
  };
  const itemA = must(item(foodA, "P1120"), "item P1120 in foodA");
  const itemB = must(item(foodB, "P1120"), "item P1120 in foodB");
  assert.ok(itemA.pallets.count > 0);
  assert.equal(itemB.pallets.count, 0);
  assert.equal(itemB.history.lines.length, 0);
  assert.equal(itemB.current.lines.length, 0);
});

test("restore() preserves output and invariants across multi-status batch and legacy offers", () => {
  assert.deepEqual(restore(data, []), []);

  let offers: Offer[] = [];
  // Build a diverse chain: batch pending, batch accepted, batch partial+ready, batch declined, and legacy approve.
  const eligible = allGroups.filter(
    (g) => g.remaining >= 4 && foodMatches(data, g, []).length >= 2,
  );
  assert.ok(eligible.length >= 4);

  // 1. Batch offer -> partial accept -> handoff ready
  const g0 = eligible[0];
  const m0 = foodMatches(data, g0, offers);
  offers = transition(data, offers, {
    type: "approveBatch",
    palletIds: g0.lots.map((l) => l.p.pallet_id),
    requests: [{ matchId: m0[0].id, cases: 3, text: "Offer 1", language: "en" }],
    checked: true,
  });
  offers = transition(data, offers, { type: "reply", id: "1", accepted: 2 });
  offers = transition(data, offers, {
    type: "handoff",
    id: "1",
    transport: "Dock pickup 2pm",
    checked: true,
  });

  // 2. Batch offer on same food to second partner -> declined
  const g0After = must(
    foods(morning(data, offers)).find((g) => g.id === g0.id),
    `food ${g0.id} after offers`,
  );
  const m0Next = foodMatches(data, g0After, offers);
  offers = transition(data, offers, {
    type: "approveBatch",
    palletIds: g0After.lots.map((l) => l.p.pallet_id),
    requests: [{ matchId: m0Next[0].id, cases: 2, text: "Offer 2", language: "es" }],
    checked: true,
  });
  offers = transition(data, offers, { type: "reply", id: "2", accepted: 0 });

  // 3. Multi-agency batch offer on g1 -> one accepted, one pending
  const g1 = eligible[1];
  const m1 = foodMatches(data, g1, offers);
  offers = transition(data, offers, {
    type: "approveBatch",
    palletIds: g1.lots.map((l) => l.p.pallet_id),
    requests: [
      { matchId: m1[0].id, cases: 2, text: "Offer 3" },
      { matchId: m1[1].id, cases: 2, text: "Offer 4" },
    ],
    checked: true,
  });
  offers = transition(data, offers, { type: "reply", id: "3", accepted: 2 });

  // 4. Legacy single-pallet approve (no picks field)
  const g2 = eligible[2];
  const lot2 = must(
    g2.lots.find((l) => l.priority !== "check" && l.remaining >= 2),
    `offerable lot in ${g2.id}`,
  );
  const m2 = matches(data, lot2);
  offers = transition(data, offers, {
    type: "approve",
    palletId: lot2.p.pallet_id,
    matchId: m2[0].id,
    cases: 1,
    text: "Legacy offer",
    checked: true,
  });

  // Round-trip through JSON to mirror browser storage.
  const serialized = jsonRoundTrip(offers);
  const restored = restore(data, serialized);
  assert.deepEqual(restored, offers);

  // Fresh Data object produces identical restore output.
  assert.deepEqual(restore({ ...data }, serialized), offers);

  // Declined partner on g0 still cannot be batch-offered the same food again.
  const badDuplicatePartner: Offer = {
    id: String(offers.length + 1),
    palletId: g0After.lots[0].p.pallet_id,
    picks: [{ palletId: g0After.lots[0].p.pallet_id, cases: 1 }],
    matchId: m0Next[0].id,
    cases: 1,
    text: "Duplicate partner",
    status: "pending",
    accepted: 0,
    transport: "",
  };
  assert.equal(
    thrownBy(InvalidOffer, () => restore(data, [...serialized, badDuplicatePartner])).problem.code,
    "inconsistentAllocation",
  );

  // Legacy offer cannot be duplicated for the same (matchId, palletId).
  const badLegacyDup: Offer = {
    id: String(offers.length + 1),
    palletId: lot2.p.pallet_id,
    matchId: m2[0].id,
    cases: 1,
    text: "Dup legacy",
    status: "pending",
    accepted: 0,
    transport: "",
  };
  assert.equal(
    thrownBy(InvalidOffer, () => restore(data, [...serialized, badLegacyDup])).problem.code,
    "alreadyOffered",
  );
});

test("category() and item() outputs match fresh computation with and without local offers", () => {
  const shared: FoodData = { ...data };
  const firstGroup = must(
    allGroups.find((g) => g.remaining >= 2 && foodMatches(data, g, []).length > 0),
    "a food with two cases and an agency",
  );
  const m = foodMatches(data, firstGroup, [])[0];
  const localOffers = transition(data, [], {
    type: "approveBatch",
    palletIds: firstGroup.lots.map((l) => l.p.pallet_id),
    requests: [{ matchId: m.id, cases: 1, text: "Local hold" }],
    checked: true,
  });

  for (const { value } of categories(shared)) {
    const catShared = must(category(shared, value, []), `category ${value}`);
    const catFresh = must(category({ ...data }, value, []), `fresh category ${value}`);
    assert.deepEqual(catShared, catFresh, `category ${value} (no offers)`);

    const catWithOffers = must(
      category(shared, value, localOffers),
      `category ${value} with offers`,
    );
    const catWithOffersFresh = must(
      category({ ...data }, value, localOffers),
      `fresh category ${value} with offers`,
    );
    assert.deepEqual(catWithOffers, catWithOffersFresh, `category ${value} (with offers)`);
  }

  // Mutating item().pallets.lots must not corrupt cached baseLotsByCode.
  const p = must(item(shared, "P1120"), "item P1120");
  const origCount = p.pallets.lots.length;
  p.pallets.lots.pop();
  assert.equal(must(item(shared, "P1120"), "cached item P1120").pallets.lots.length, origCount);

  // foodCard across all groups matches fresh computation.
  for (const g of allGroups) {
    assert.deepEqual(foodCard(shared, g, localOffers), foodCard({ ...data }, g, localOffers));
  }
});

test("when() in en and es matches previous toLocaleDateString output across dates and year boundaries", () => {
  const syntheticBuckets = [
    // Year boundaries & every month
    "2025-12-31",
    "2026-01-01",
    "2026-02-28",
    "2026-03-15",
    "2026-04-05",
    "2026-05-19",
    "2026-06-30",
    "2026-07-04",
    "2026-08-22",
    "2026-09-09",
    "2026-10-31",
    "2026-11-11",
    "2026-12-10",
    "2026-12-11",
    "2026-12-12",
    "2026-12-13",
    "2026-12-31",
    "2027-01-01",
    "2027-06-15",
  ].map((iso) => ({
    basis: "Label · " + iso,
    days: (Date.parse(iso) - Date.parse(TODAY)) / 86400000,
    remaining: 10,
  }));

  const sampleBuckets = allGroups.flatMap((g) => g.dates);
  for (const bucket of [...syntheticBuckets, ...sampleBuckets]) {
    for (const lang of ["en", "es"] as const) {
      for (const full of [false, true]) {
        assert.equal(
          when(bucket, lang, full),
          legacyWhen(bucket, lang, full),
          `when(${bucket.basis}, days=${bucket.days}, lang=${lang}, full=${full})`,
        );
      }
    }
  }
});
