import { readFileSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { build, type BuildOptions, type Plugin } from "esbuild";
import { firstFood, morning, foods, foodMatches } from "../src/rescue.ts";
import { foodHref } from "../src/food-link.ts";
import { labelFor, productLabel } from "../src/i18n/search.ts";
import type { OpeningRescue } from "../src/attention.ts";
import type { ReplayData } from "../src/replay-view.ts";
import { fixtures } from "./fixtures.ts";
import { toJson } from "./snapshot.ts";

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
const replayPartnerIds = new Set(data.orders.map((x) => x.order.partner_id));
const replayEventKeys = new Set(
  data.orders.map((x) => x.order.partner_id + "\0" + x.order.requested_date),
);
const offerCases: Record<string, string> = {};
for (const offer of data.offers) {
  if (!Object.hasOwn(offerCases, offer.item_code)) {
    offerCases[offer.item_code] = offer.cases_available;
  }
}
const palletCounts: Record<string, number> = {};
for (const lot of data.pallets) {
  palletCounts[lot.item_code] = (palletCounts[lot.item_code] ?? 0) + 1;
}
const replayData: ReplayData = {
  orders: data.orders.map(({ order, lines, delivery }) => ({
    order: {
      order_no: order.order_no,
      partner_id: order.partner_id,
      placed_at: order.placed_at,
      requested_date: order.requested_date,
      delivery_or_pickup: order.delivery_or_pickup,
      time_partner_chose: order.time_partner_chose,
      status: order.status,
      comment_box: order.comment_box,
    },
    lines: lines.map((line) => ({
      item_code: line.item_code,
      description: line.description,
      storage: line.storage,
      cases_ordered: line.cases_ordered,
      cases_released: line.cases_released,
      cases_picked: line.cases_picked,
      line_result: line.line_result,
    })),
    delivery: delivery
      ? {
          order_no: delivery.order_no,
          window_given: delivery.window_given,
          handwritten_note: delivery.handwritten_note,
          pallets_frozen: delivery.pallets_frozen,
        }
      : undefined,
  })),
  partners: data.partners
    .filter((p) => replayPartnerIds.has(p.partner_id))
    .map((p) => ({
      partner_id: p.partner_id,
      type: p.type,
      town: p.town,
      has_freezer: p.has_freezer,
      has_cooler: p.has_cooler,
      orders_placed_by: p.orders_placed_by,
      pantry_software: p.pantry_software,
    })),
  calendar: data.calendar
    .filter((e) => replayEventKeys.has(e.partner_id + "\0" + e.date))
    .map((e) => ({
      partner_id: e.partner_id,
      date: e.date,
      cancelled: e.cancelled,
      distribution_type: e.distribution_type,
      start_time: e.start_time,
      cancel_reason: e.cancel_reason,
    })),
  offerCases,
  palletCounts,
  callCount: data.calls.length,
};

const houstonData = new Map<string, string>([
  ["replay", toJson(replayData)],
  // The illustrative call log never feeds a food page.
  ["food", toJson({ ...data, calls: [] })],
  ["rescue", toJson({ pallets, partners, calendar, deliveries })],
]);
const viewTargets = new Map<string, string>([
  [resolve("src/replay-view.ts"), "replay"],
  [resolve("src/food-view.ts"), "food"],
  [resolve("src/rescue-view.ts"), "rescue"],
]);
const houstonPlugin: Plugin = {
  name: "virtual-houston",
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /^virtual:houston\// }, (args) => ({
      path: args.path.slice("virtual:houston/".length),
      namespace: "houston",
    }));
    pluginBuild.onLoad({ filter: /.*/, namespace: "houston" }, (args) => {
      const json = houstonData.get(args.path);
      if (json === undefined) {
        return { errors: [{ text: `Unknown virtual HOUSTON view: ${args.path}` }] };
      }
      return {
        contents: `export default ${json};`,
        loader: "js",
      };
    });
    pluginBuild.onLoad({ filter: /(?:replay|food|rescue)-view\.ts$/ }, (args) => {
      const name = viewTargets.get(resolve(args.path));
      if (!name) return undefined;
      const source = readFileSync(args.path, "utf8");
      const rewritten = source.replace(
        /^declare const HOUSTON:[^\n]*$/m,
        `import HOUSTON from "virtual:houston/${name}";`,
      );
      if (rewritten === source) {
        return { errors: [{ text: `Expected declare const HOUSTON in ${args.path}` }] };
      }
      return {
        contents: rewritten,
        loader: "ts",
        resolveDir: dirname(args.path),
      };
    });
  },
};

rmSync("public/chunks", { recursive: true, force: true });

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
    define: { OPENING_RESCUE: toJson(opening) },
  }),
  build({ ...config, entryPoints: ["src/sidebar.ts"], outfile: "public/sidebar.js" }),
  build({
    ...config,
    entryPoints: {
      review: "src/review.ts",
      rescue: "src/rescue-view.ts",
      replay: "src/replay-view.ts",
      food: "src/food-view.ts",
    },
    format: "esm",
    splitting: true,
    outdir: "public",
    entryNames: "[name]",
    chunkNames: "chunks/[name]-[hash]",
    plugins: [houstonPlugin],
  }),
]);
