import { Schema as S } from "effect";
import { rescue as t } from "./i18n/rescue.ts";
import { day, type Language } from "./i18n/language.ts";
import { rescueDraft, clockEn, clockEs } from "./i18n/templates.ts";
import { refresh, start, type Recipient } from "./i18n/recipient-language.ts";
import { TODAY, InvalidOffer, type Lot, type Match } from "./rescue.ts";

export const LanguageSchema = S.Literals(["en", "es"]);
export const Note = S.Struct({
  cases: S.Finite,
  lang: LanguageSchema,
  edits: S.Struct({ en: S.optionalKey(S.String), es: S.optionalKey(S.String) }),
  stale: S.Array(LanguageSchema),
  pending: S.optionalKey(S.Struct({ to: LanguageSchema })),
});
export function remember(
  { lang, edits, stale, pending }: Recipient,
  cases: number,
): typeof Note.Type {
  return { lang, edits, stale, ...(pending ? { pending } : {}), cases };
}
export function recipient(
  lot: Lot,
  match: Match,
  cases: number,
  note?: typeof Note.Type,
): Recipient {
  function base(n: number) {
    const input = { lot, match, cases: n, today: TODAY };
    return { en: rescueDraft(input, "en"), es: rescueDraft(input, "es") };
  }
  if (!note) return start(base(cases));
  const previous = { ...note, base: base(note.cases) };
  return cases === note.cases ? previous : refresh(previous, base(cases));
}
export function failure(e: unknown) {
  if (e instanceof InvalidOffer) {
    const p = e.problem;
    return p.code === "insufficientCases"
      ? { en: e.message, es: t.insufficientCases.es(p.partnerId) }
      : t[p.code];
  }
  return e instanceof Error ? { en: e.message, es: e.message } : t.saveFailed;
}
const names = new Map<string, string>(
  [
    t.dry,
    t.refrigerated,
    t.frozen,
    t.seniorHousing,
    t.mealSite,
    t.schoolPantry,
    t.marketHost,
    t.shelter,
    t.communityPantry,
    t.churchPantry,
    t.priorityUrgent,
    t.priorityToday,
    t.prioritySoon,
    t.priorityLater,
    t.priorityCheck,
    t.priorityAll,
  ].map((x) => [x.en, x.es]),
);
export function display(raw: string, language: Language) {
  return language === "es" ? (names.get(raw) ?? raw) : raw;
}
export const agency = (c: Match, l: Language) =>
  t.agency[l](display(c.partner.type, l), c.partner.town);
export const distribution = (c: Match, l: Language) =>
  [day(l, c.event.date), (l === "en" ? clockEn : clockEs)(c.event.start_time)]
    .filter(Boolean)
    .join(" · ");
export function label(lot: Lot, l: Language) {
  const { days, p } = lot;
  if (p.date_on_label) {
    const date = day(l, p.date_on_label);
    if (days === 0) return t.sheetLabelToday[l](date);
    if (days === 1) return t.sheetLabelTomorrow[l](date);
    return t.labelDate[l](date);
  }
  return days === null
    ? t.dateUnknown[l]
    : days < 0
      ? t.pastEstimate[l]
      : days === 0
        ? t.estimatedToday[l]
        : t.estimateDays[l](days);
}
