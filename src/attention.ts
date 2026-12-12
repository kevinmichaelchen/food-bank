import { Option, Schema as S } from "effect";
import { shared } from "./i18n/shared.ts";
import type { Language } from "./i18n/language.ts";

export type OpeningRescue = Omit<Parameters<typeof shared.opening.en>[0], "partnerType"> & {
  code: string;
  href: string;
  name: Record<Language, string>;
  partnerType: Record<Language, string>;
};

// Shared with the rescue view. Keep the homepage independent of its full dataset.
export const rescueStorageKey = "rescue.houston.2026-12-11.v1";

// A browser-recorded offer row. Parsing establishes string ids, safe-integer
// counts and at least one case; the summary still rejects accepted > cases.
const OfferRow = S.Struct({
  id: S.String,
  palletId: S.String,
  cases: S.Int.check(S.isGreaterThanOrEqualTo(1)),
  accepted: S.Int.check(S.isGreaterThanOrEqualTo(0)),
  status: S.Unknown,
});
type OfferRow = typeof OfferRow.Type;
const offerRows = S.decodeUnknownOption(S.Array(OfferRow));

function summarize(rows: readonly OfferRow[], opening: string, lang: Language) {
  if (!rows.length) return opening;
  let accepted = 0,
    pending = 0,
    ready = 0;
  for (const row of rows) {
    if (row.accepted > row.cases) return;
    if (row.status === "accepted" && row.accepted > 0) accepted += 1;
    else if (row.status === "pending" && !row.accepted) pending += 1;
    else if (row.status === "ready" && row.accepted > 0) ready += 1;
    else if (row.status !== "declined" || row.accepted) return;
  }
  if (accepted) return shared.transport[lang](accepted, pending);
  if (pending) return shared.followUp[lang](pending);
  if (ready) return shared.pullSheet[lang](ready);
  return shared.remainingCases[lang];
}

// Only the workflow can revalidate the complete offer against the source files.
// Never show the opening stock figure when this browser has recorded activity.
export function rescueAttention(
  raw: unknown,
  opening: string,
  lang: Language = "en",
): string | undefined {
  return Option.match(offerRows(raw), {
    onNone: () => undefined,
    onSome: (rows) => summarize(rows, opening, lang),
  });
}
