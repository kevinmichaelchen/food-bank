export type Language = "en" | "es";
type Formatter = (...args: never[]) => string;
type Pair = Record<Language, string> | Record<Language, Formatter>;
type Matching<T extends Pair> =
  T extends Record<Language, Formatter>
    ? [Parameters<T["en"]>, Parameters<T["es"]>] extends [Parameters<T["es"]>, Parameters<T["en"]>]
      ? T
      : never
    : T;

// Check both directions, including optional arguments, without widening concrete keys.
export function catalog<const C extends Record<string, Pair>>(
  entries: C & {
    [K in keyof C]: Matching<C[K]>;
  },
): C {
  return entries;
}

export const languageKey = "food-bank.language.v1";
const change = "food-bank:language";
type Page = EventTarget & { documentElement: { lang: string } };
type StorageAccess = () => Pick<Storage, "getItem" | "setItem">;
const local: StorageAccess = () => window.localStorage;

export function isLanguage<T>(value: T): value is T & Language {
  return value === "en" || value === "es";
}

export function currentLanguage(page: Page = document): Language {
  const lang = page.documentElement.lang;
  return isLanguage(lang) ? lang : "en";
}

function apply(page: Page, lang: Language) {
  if (page.documentElement.lang === lang) return;
  page.documentElement.lang = lang;
  page.dispatchEvent(new Event(change));
}

// Single shell owner. Storage getter itself may throw in restricted browsers.
export function initializeLanguage(
  page: Page = document,
  storage: StorageAccess = local,
): Language {
  let saved: string | null = null;
  try {
    saved = storage().getItem(languageKey);
  } catch {
    /* English static fallback */
  }
  const lang = isLanguage(saved) ? saved : "en";
  apply(page, lang);
  return lang;
}

export function chooseLanguage(
  value: string,
  page: Page = document,
  storage: StorageAccess = local,
) {
  if (!isLanguage(value)) return;
  try {
    storage().setItem(languageKey, value);
  } catch {
    /* still switch this document */
  }
  apply(page, value);
}

// A document event connects independent esbuild bundles even when storage is unavailable.
export function observeLanguage(render: (lang: Language) => void, page: Page = document) {
  const refresh = () => render(currentLanguage(page));
  page.addEventListener(change, refresh);
  refresh();
  return () => page.removeEventListener(change, refresh);
}

const formats = new Map<string, Intl.DateTimeFormat>();
const styleParts = {
  short: {},
  year: { year: "numeric" },
  weekday: { weekday: "short" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;
export function day(lang: Language, iso: string, style: "short" | "year" | "weekday" = "short") {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const date = new Date(iso + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return iso;
  const key = lang + style;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(lang === "es" ? "es-US" : "en-US", {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
      ...styleParts[style],
    });
    formats.set(key, format);
  }
  return format.format(date);
}

// Keep the patch deliberately narrow. Only the Effect UI update handler merges it.
export const languagePatch = (language: Language) => ({ language });
