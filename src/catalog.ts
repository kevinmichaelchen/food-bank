import catalog from "../sample/catalog.json" with { type: "json" };
import type { Row } from "./model.ts";

const products = new Map<string, (typeof catalog)[keyof typeof catalog]>(Object.entries(catalog));

// Only enrich when the order agrees with the frozen Dec 11 reference.
export function describe(line: Row) {
  const item = products.get(line.item_code);
  const match = item && item.original === line.description && item.storage === line.storage;
  const placeholder = line.line_result?.startsWith("placeholder:");
  return {
    code: line.item_code,
    description: match ? item.name : line.description,
    original: line.description,
    category: match ? item.category : "",
    pack: match ? item.pack : "",
    contentsUnknown: Boolean(match && item.pack.includes("pallet")),
    storage: line.storage,
    ordered: line.cases_ordered,
    stage:
      line.line_result === "added by warehouse from comment"
        ? "added"
        : line.cases_picked !== ""
          ? "picked"
          : line.cases_released !== ""
            ? "released"
            : "ordered",
    quantity:
      line.cases_picked ||
      (placeholder ? "See note" : line.cases_released || line.cases_ordered || "Unknown"),
    overLimit:
      match && item.limit && Number(line.cases_ordered) > Number(item.limit)
        ? `Requested ${line.cases_ordered} · Dec 11 limit ${item.limit}. Verify applicable limit.`
        : "",
  };
}
