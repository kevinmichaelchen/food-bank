import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect, Schema as S } from "effect";
import { files, ingest, review, type Classify, type Reviewed } from "../src/ingest.ts";
export const source = (dir: string) => files.map((f) => readFileSync(join(dir, f), "utf8"));
// Encodes exactly as JSON.stringify does, but reports unserializable input as a SchemaError.
export const toJson = S.encodeSync(S.fromJsonString(S.Unknown));
/** What gets fingerprinted: export file contents, reviewed orders, or both together. */
export type Digestible =
  | ReadonlyArray<string>
  | ReadonlyArray<Reviewed>
  | { readonly hash: string; readonly orders: ReadonlyArray<Reviewed> };
export const digest = (value: Digestible) =>
  createHash("sha256").update(toJson(value)).digest("hex");
export const evaluate = (csv: string[], model?: Classify) =>
  Effect.runPromise(ingest(csv).pipe(Effect.flatMap((batch) => review(batch, model))));

export function syntheticSource() {
  const csv = source("sample");
  if (digest(csv) !== "f8b36b686317dd9d1671dcf7985b273b2bc84f8e59940e04a79e5c7508fe5aaf")
    throw Error("Deployment requires the original synthetic CSVs");
  return csv;
}
