import { Predicate } from "effect";
import { currentLanguage, type Language } from "./language.ts";
import products from "../../sample/catalog.json" with { type: "json" };

import { discovery } from "./discovery.ts";

// Compare only free-text terms. Keep ñ distinct and preserve raw query offsets.
export function foldText(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0301\u0308]/gu, "")
    .normalize("NFC");
}

type Label = { readonly en: string; readonly es: string };
export function matchesText(term: string, values: readonly (string | Label)[]) {
  const word = foldText(term).trim();
  return (
    !!word &&
    values.some((v) =>
      Predicate.isString(v)
        ? foldText(v).includes(word)
        : foldText(v.en).includes(word) || foldText(v.es).includes(word),
    )
  );
}

// Only call with verified catalog names, categories and storage labels.
// Never infer translations for raw descriptions, notes or arbitrary field values.
const labels = new Map<string, Label>();
for (const value of Object.values(discovery)) {
  // Formatter pairs are not labels.
  if (Predicate.isString(value.en) && Predicate.isString(value.es))
    labels.set(value.en, { en: value.en, es: value.es });
}
export function knownLabel(canonical: string) {
  return labels.get(canonical) ?? { en: canonical, es: canonical };
}

export const discoveryLanguage = (): Language =>
  typeof document === "undefined" ? "en" : currentLanguage();
export const labelFor = (text: string, language = discoveryLanguage()) =>
  knownLabel(text)[language];

const inventory = new Map(Object.entries(products));
export function productLabel(
  code: string,
  original: string,
  storage: string,
  name: string,
  language = discoveryLanguage(),
) {
  const item = inventory.get(code);
  return item && item.original === original && item.storage === storage && item.name === name
    ? labelFor(name, language)
    : name;
}

/**
 * The app's Spanish catalog label for a product, only when the pallet's item
 * code, export description, storage and display name all agree with
 * sample/catalog.json and discovery.ts has a distinct Spanish label for it.
 * Otherwise null, and the caller keeps the export's own name.
 */
export function verifiedSpanishProduct(
  code: string | undefined,
  original: string | undefined,
  storage: string,
  name: string,
) {
  if (code === undefined) return null;
  const item = inventory.get(code);
  if (!item || item.original !== original || item.storage !== storage || item.name !== name)
    return null;
  const label = labels.get(name);
  return label && label.es !== name ? { code, original: item.original, es: label.es } : null;
}

const statusNames = new Map([
  ["Entered", "Ingresado"],
  ["Reviewed", "Revisado"],
  ["Released", "Autorizado"],
  ["Picked", "Preparado"],
  ["Confirmed", "Confirmado"],
]);
export const statusLabel = (value: string, lang: Language) =>
  lang === "es" ? (statusNames.get(value) ?? labelFor(value, lang)) : value;
