import { readFileSync } from "node:fs";
import { Effect, Schema as S } from "effect";
import { exportsByFile as schemas } from "../src/exports.ts";
import { ingest, parseRows, files } from "../src/ingest.ts";
import { digest } from "./snapshot.ts";

export async function fixtures() {
  const names = Object.keys(schemas).toSorted();
  const data = Object.fromEntries(
    names.map((name) => [name, readFileSync("sample/" + name, "utf8")]),
  );
  if (
    digest(names.map((name) => data[name])) !==
    "9e724c1b5511ad11aa3aa81be1c7fa489af7dd0eb32245e1cd8a218c200db741"
  )
    throw Error("Replay requires the eight original Houston files");
  const read = <K extends keyof typeof schemas>(name: K) => {
    const rows = parseRows(data[name]);
    return S.decodeUnknownSync(S.Array(schemas[name]))(rows) as ReadonlyArray<
      (typeof schemas)[K]["Type"]
    >;
  };
  const orders = await Effect.runPromise(ingest(files.map((f) => data[f])));
  const partners = read("shared_partners.csv"),
    calendar = read("shared_distribution_calendar.csv"),
    offers = read("p3_available_food_list.csv"),
    pallets = read("p1_inventory_on_hand.csv"),
    calls = read("p3_partner_calls_ILLUSTRATIVE.csv");
  const ids = new Set(partners.map((p) => p.partner_id));
  if (
    ids.size !== partners.length ||
    [...orders.map((x) => x.order), ...calendar, ...calls].some((r) => !ids.has(r.partner_id))
  )
    throw Error("Invalid partner reference");
  const deliveries = read("p3_delivery_sheets.csv").filter((row) => row.stop_type === "Delivery");
  return { orders, partners, calendar, offers, pallets, calls, deliveries };
}
