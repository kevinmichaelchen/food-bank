// Small typed helpers for tests: narrow fixture lookups with an assertion
// instead of `!`, and run ordered async steps without awaiting inside a loop.
import assert from "node:assert/strict";

/** Fails the test with `label` when a fixture lookup found nothing. */
export function defined<T>(value: T | null | undefined, label: string): T {
  if (value === undefined || value === null) assert.fail(label);
  return value;
}

/** Runs `step` for each item strictly one after another, in order. */
export function inOrder<A>(
  items: Iterable<A>,
  step: (item: A, index: number) => Promise<void>,
): Promise<void> {
  return Array.from(items).reduce<Promise<void>>(
    (previous, item, index) => previous.then(() => step(item, index)),
    Promise.resolve(),
  );
}
