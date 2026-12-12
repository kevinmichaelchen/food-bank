// Test-only helpers shared by the rescue and food test files. They narrow values
// with real assertions instead of `!` and round-trip JSON through Effect Schema.
// Nothing here calls a model or the network.
import assert from "node:assert/strict";
import { Schema } from "effect";

/** Returns `value` when it is present; fails the test with `label` otherwise. */
export function must<A>(value: A | null | undefined, label: string): A {
  assert.ok(value !== null && value !== undefined, `expected ${label}`);
  return value;
}

/** Runs `run`, requires it to throw an `Expected`, and returns that typed error. */
export function thrownBy<E>(Expected: abstract new (...args: never) => E, run: () => void): E {
  try {
    run();
  } catch (error) {
    assert.ok(error instanceof Expected, `expected ${Expected.name}, got ${String(error)}`);
    return error;
  }
  return assert.fail(`expected ${Expected.name} to be thrown`);
}

const JsonArray = Schema.fromJsonString(Schema.Array(Schema.Unknown));
const JsonText = Schema.fromJsonString(Schema.String);

/** Serializes records to JSON text and parses them back, as browser storage would. */
export const jsonRoundTrip = (values: ReadonlyArray<object>): ReadonlyArray<unknown> =>
  Schema.decodeSync(JsonArray)(Schema.encodeSync(JsonArray)(values));

/** JSON-quoted text for an assertion message, so blank or multi-line input stays visible. */
export const jsonText = (value: string): string => Schema.encodeSync(JsonText)(value);

const Json = Schema.fromJsonString(Schema.Unknown);

/** Encodes a value as JSON text through Effect Schema. */
export const toJson = Schema.encodeSync(Json);

/** Decodes JSON text through Effect Schema. Fails if the input is not a JSON string. */
export const fromJson = Schema.decodeUnknownSync(Json);

/** The mounted root's current Model. Throws if the root crashed. */
export const modelOf = <Model>(root: { readonly model: () => Model | undefined }): Model =>
  must(root.model(), "a model on the mounted root (did it crash?)");
