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
