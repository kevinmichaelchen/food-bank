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

// Only the workflow can revalidate the complete offer against the source files.
// Never show the opening stock figure when this browser has recorded activity.
export function rescueAttention(
  raw: unknown,
  opening: string,
  lang: Language = "en",
): string | undefined {
  if (!Array.isArray(raw)) return;
  if (!raw.length) return opening;
  let accepted = 0,
    pending = 0,
    ready = 0;
  for (const row of raw) {
    if (
      !row ||
      typeof row.id !== "string" ||
      typeof row.palletId !== "string" ||
      !Number.isSafeInteger(row.cases) ||
      row.cases < 1 ||
      !Number.isSafeInteger(row.accepted) ||
      row.accepted < 0 ||
      row.accepted > row.cases
    )
      return;
    if (row.status === "accepted" && row.accepted > 0) accepted++;
    else if (row.status === "pending" && !row.accepted) pending++;
    else if (row.status === "ready" && row.accepted > 0) ready++;
    else if (row.status !== "declined" || row.accepted) return;
  }
  if (accepted) return shared.transport[lang](accepted, pending);
  if (pending) return shared.followUp[lang](pending);
  if (ready) return shared.pullSheet[lang](ready);
  return shared.remainingCases[lang];
}
