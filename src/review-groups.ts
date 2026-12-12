import { bucket, changedCount, type Order } from "./queue.ts";

// Queue group counts, computed in a single pass over the orders. The
// `<select>` lists groups in `[0, 1, 2, 3, 5, 4]` order, so the result is an
// array indexed by group: `counts[g]` is how many orders match group `g`
// (group 4 is "all orders", so `counts[4]` is the total).
//
// Cached per orders array identity. `$.evolve` keeps the same `orders` array
// reference until the next `Loaded` replaces it with a freshly sorted copy, so
// the cache is valid across every other re-render (selection, search, caret).
const cache = new WeakMap<readonly Order[], readonly number[]>();

export function queueGroupCounts(orders: readonly Order[]): readonly number[] {
  const cached = cache.get(orders);
  if (cached) return cached;
  const counts = [0, 0, 0, 0, 0, 0];
  for (const order of orders) {
    counts[bucket(order)] += 1;
    counts[4] += 1;
    if (changedCount(order) > 0) counts[5] += 1;
  }
  cache.set(orders, counts);
  return counts;
}
