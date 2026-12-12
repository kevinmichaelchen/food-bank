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
      typeof v === "string"
        ? foldText(v).includes(word)
        : foldText(v.en).includes(word) || foldText(v.es).includes(word),
    )
  );
}

// Only call with verified catalog names, categories and storage labels.
// Never infer translations for raw descriptions, notes or arbitrary field values.
const labels = new Map<string, Label>();
for (const value of Object.values(discovery)) {
  if (typeof value.en === "string" && typeof value.es === "string")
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

const statusNames = new Map([
  ["Entered", "Ingresado"],
  ["Reviewed", "Revisado"],
  ["Released", "Autorizado"],
  ["Picked", "Preparado"],
  ["Confirmed", "Confirmado"],
]);
export const statusLabel = (value: string, lang: Language) =>
  lang === "es" ? (statusNames.get(value) ?? labelFor(value, lang)) : value;
