// Bundle only the published synthetic demo. Never read the watched directory here.
import { mkdirSync, writeFileSync } from "node:fs";
import { source, evaluate, digest } from "./snapshot.ts";
const csv = source("sample");
if (digest(csv) !== "f8b36b686317dd9d1671dcf7985b273b2bc84f8e59940e04a79e5c7508fe5aaf")
  throw Error("Deployment requires the original synthetic CSVs");
const orders = await evaluate(csv);
mkdirSync(".local", { recursive: true });
writeFileSync(".local/demo.json", JSON.stringify({ revision: digest(orders), orders }));
