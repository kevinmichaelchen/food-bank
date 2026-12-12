import { labelFor } from "./i18n/search.ts";
import type { Language } from "./i18n/language.ts";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import catalog from "../sample/catalog.json" with { type: "json" };

const products = new Map<string, (typeof catalog)[keyof typeof catalog]>(Object.entries(catalog));
const codesByName = new Map<string, string>(
  Object.entries(catalog).map(([code, item]) => [item.name, code]),
);

export function foodHref(code: string): string {
  const value = code.trim();
  if (!value) return "";
  return "/food?" + new URLSearchParams({ item: value }).toString();
}

export function categoryHref(category: string): string {
  const value = category.trim();
  if (!value) return "";
  return "/food?" + new URLSearchParams({ category: value }).toString();
}

/** Category from the frozen Dec 11 reference, only when description and storage match. */
export function catalogCategory(code: string, original: string, storage: string): string {
  const item = products.get(code);
  return item && item.original === original && item.storage === storage ? item.category : "";
}

/** Exact item code for a catalog display name, or undefined if not an exact match. */
export function codeForFoodName(name: string): string | undefined {
  return codesByName.get(name.trim());
}

/** Split an opening rescue summary into a linkable food prefix and trailing text. */
export function openingFoodMatch(
  text: string,
  opening: string,
): { readonly code: string; readonly name: string; readonly rest: string } | undefined {
  if (!text || text !== opening) return undefined;
  const sep = text.indexOf(" · ");
  if (sep <= 0) return undefined;
  const name = text.slice(0, sep);
  const code = codeForFoodName(name);
  return code ? { code, name, rest: text.slice(sep) } : undefined;
}

export interface FoodLinkOptions {
  readonly className?: string;
  readonly label?: string;
  /** Keep clicks inside a selectable row container from also triggering the row handler. */
  readonly stopRow?: boolean;
}

export function foodLink<Msg>(
  h: Html.H<Msg>,
  code: string,
  children: View.Input<Msg>,
  options: FoodLinkOptions = {},
) {
  const href = foodHref(code);
  const className = ["food-link", options.className].filter(Boolean).join(" ");
  if (!href) return h.span.class(options.className ?? "").children(children);
  const base = h.a.class(className).attrs({
    href,
    ...(options.label ? { "aria-label": options.label } : {}),
  });
  return (options.stopRow ? base.on("click", () => undefined) : base).children(children);
}

export function categoryLink<Msg>(
  h: Html.H<Msg>,
  category: string,
  options: FoodLinkOptions & { language?: Language; display?: string } = {},
) {
  const href = categoryHref(category);
  const display = options.display ?? labelFor(category, options.language);
  const className = ["food-link", options.className].filter(Boolean).join(" ");
  if (!href) return h.span.class(options.className ?? "").children(display);
  const base = h.a.class(className).attrs({
    href,
    "data-kind": "category",
    ...(options.label ? { "aria-label": options.label } : {}),
  });
  return (options.stopRow ? base.on("click", () => undefined) : base).children(display);
}
