import { fixtures } from "./fixtures.ts";
// Bundle only the published synthetic demo. Never read the watched directory here.
import { mkdirSync, writeFileSync } from "node:fs";
import { syntheticSource, evaluate, digest } from "./snapshot.ts";
const csv = syntheticSource();
const orders = await evaluate(csv);
mkdirSync(".local", { recursive: true });
writeFileSync(".local/demo.json", JSON.stringify({ revision: digest(orders), orders }));

// The same digest-checked export as the browser, excluding unrelated orders and calls.
const { pallets, partners, calendar, deliveries } = await fixtures();
writeFileSync(".local/rescue.json", JSON.stringify({ pallets, partners, calendar, deliveries }));
