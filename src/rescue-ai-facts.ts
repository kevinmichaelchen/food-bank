import { Result, Schema as S } from "effect";
import { rescueDraft } from "./i18n/templates.ts";
import { allocate, foods, InvalidOffer, morning, TODAY, type Data } from "./rescue.ts";

const Selection = S.Struct({
  palletIds: S.Array(S.NonEmptyString),
  matchId: S.NonEmptyString,
  cases: S.Number,
  language: S.Literals(["en", "es"]),
});
export type RescueSelection = typeof Selection.Type;

export function rescueFacts(data: Data, input: unknown) {
  const parsed = S.decodeUnknownResult(Selection)(input, { onExcessProperty: "error" });
  if (Result.isFailure(parsed)) return null;
  const { palletIds, matchId, cases, language } = parsed.success;
  const ids = new Set(palletIds);
  if (!ids.size || ids.size !== palletIds.length) return null;

  // Rebuild only the filtered selection, in the export's morning priority order.
  const lots = morning(data).filter((lot) => ids.has(lot.p.pallet_id) && lot.remaining > 0);
  const groups = foods(lots);
  if (lots.length !== ids.size || groups.length !== 1) return null;
  const [food] = groups;
  try {
    const [{ match }] = allocate(data, food, [], [{ matchId, cases }]);
    // Internal requests ask Transportation about space and transport, not agency interest.
    if (match.event.distribution_type === "Mobile market") return null;
    const template = rescueDraft({ lot: food.lots[0], match, cases, today: TODAY }, language).text;
    return { template, language };
  } catch (error) {
    if (error instanceof InvalidOffer) return null;
    throw error;
  }
}
