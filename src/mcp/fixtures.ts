// Node-only fixture loader for tests and local experiments. The Worker must
// inject its own bundled read data instead; importing this module pulls in fs.
import { Effect } from "effect";
import { fixtures } from "../../scripts/fixtures.ts";
import { review } from "../ingest.ts";
import { deskAsOf, toDeskOrder, type DeskDataset } from "./data.ts";

export async function loadDeskFixtureDataset(): Promise<DeskDataset> {
  const fixture = await fixtures();
  const reviewed = await Effect.runPromise(review([...fixture.orders]));
  return {
    revision: "sample-2026-12-11",
    asOf: deskAsOf,
    orders: reviewed.map(toDeskOrder),
    partners: fixture.partners,
    calendar: fixture.calendar,
    pallets: fixture.pallets,
    deliveries: fixture.deliveries,
  };
}
