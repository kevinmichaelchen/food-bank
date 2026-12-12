import { build, type BuildOptions } from "esbuild";
import { firstFood, morning, foods, foodMatches } from "../src/rescue.ts";
import { foodHref } from "../src/food-link.ts";
import { labelFor, productLabel } from "../src/i18n/search.ts";
import type { OpeningRescue } from "../src/attention.ts";
import { fixtures } from "./fixtures.ts";

const data = await fixtures();
const { pallets, partners, calendar, deliveries } = data;
const first = firstFood(
  data,
  foods(morning(data).filter((l) => l.priority === "today" || l.priority === "soon")),
  [],
);
const candidate = first && foodMatches(data, first, [])[0];
const pallet = first?.lots[0].p;
const opening: OpeningRescue | null =
  first && candidate && pallet
    ? {
        code: pallet.item_code,
        href: foodHref(pallet.item_code),
        name: {
          en: first.name,
          es: productLabel(
            pallet.item_code,
            pallet.item_description,
            pallet.storage,
            first.name,
            "es",
          ),
        },
        due: first.dates[0].remaining,
        total: first.remaining,
        labeled: Boolean(pallet.date_on_label),
        today: first.dates[0].days === 0,
        partnerType: {
          en: candidate.partner.type.toLowerCase(),
          es: labelFor(candidate.partner.type, "es").toLowerCase(),
        },
        town: candidate.partner.town,
      }
    : null;
const config = { bundle: true, minify: true, target: "es2022" } satisfies BuildOptions;
await Promise.all([
  build({
    ...config,
    entryPoints: ["src/session.ts"],
    format: "esm",
    outfile: "public/session.js",
  }),
  build({
    ...config,
    entryPoints: ["src/home.ts"],
    outfile: "public/home.js",
    define: { OPENING_RESCUE: JSON.stringify(opening) },
  }),
  build({ ...config, entryPoints: ["src/review.ts"], outfile: "public/review.js" }),
  build({ ...config, entryPoints: ["src/sidebar.ts"], outfile: "public/sidebar.js" }),
  build({
    ...config,
    entryPoints: ["src/replay-view.ts"],
    outfile: "public/replay.js",
    define: { HOUSTON: JSON.stringify(data) },
  }),
  build({
    ...config,
    entryPoints: ["src/food-view.ts"],
    outfile: "public/food.js",
    // The illustrative call log never feeds a food page.
    define: { HOUSTON: JSON.stringify({ ...data, calls: [] }) },
  }),
  build({
    ...config,
    entryPoints: ["src/rescue-view.ts"],
    outfile: "public/rescue.js",
    define: { HOUSTON: JSON.stringify({ pallets, partners, calendar, deliveries }) },
  }),
]);
