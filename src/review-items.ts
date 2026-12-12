import { isCold, frozenLines, type Order } from "./queue.ts";
import { change } from "./changes.ts";

// The order's line items in display order: frozen lines (for a cold flag) are
// excluded, and changed lines sort to the front. Extracted from review.ts so
// its output is unit-testable under node --test (review.ts mounts at import).
export function remainingItems(o: Order) {
  const shown = o.flags.some((f) => isCold(f.code)) ? frozenLines(o) : [];
  return o.lines
    .filter((l) => !shown.includes(l))
    .toSorted((a, b) => Number(!!change(b)) - Number(!!change(a)));
}
