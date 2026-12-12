// Bundle only the published synthetic demo. Never read the watched directory here.
import { mkdirSync, writeFileSync } from "node:fs";
import { syntheticSource, evaluate, digest } from "./snapshot.ts";
const csv = syntheticSource();
const orders = await evaluate(csv);
mkdirSync(".local", { recursive: true });
writeFileSync(".local/demo.json", JSON.stringify({ revision: digest(orders), orders }));
