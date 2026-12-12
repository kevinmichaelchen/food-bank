import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { files, ingest, review, type Classify } from "../src/ingest.ts";
export const source = (dir: string) => files.map((f) => readFileSync(join(dir, f), "utf8"));
export const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const evaluate = (csv: string[], model?: Classify) =>
  Effect.runPromise(ingest(csv).pipe(Effect.flatMap((batch) => review(batch, model))));

export function syntheticSource() {
  const csv = source("sample");
  if (digest(csv) !== "f8b36b686317dd9d1671dcf7985b273b2bc84f8e59940e04a79e5c7508fe5aaf")
    throw Error("Deployment requires the original synthetic CSVs");
  return csv;
}
