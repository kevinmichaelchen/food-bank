import { fixtures } from "./fixtures.ts";
import { available, context, replay, stages } from "../src/replay.ts";
import { difference } from "../src/changes.ts";
const data = await fixtures();
const id = process.argv[2] ?? "SO900464";
const input = data.orders.find((x) => x.order.order_no === id);
if (!input) throw Error("Unknown Houston order " + id);
const { partner, events } = context(data, input);
console.log(
  "Houston synthetic replay · " +
    id +
    " · " +
    partner.partner_id +
    " · " +
    partner.type +
    " in " +
    partner.town,
);
console.log(
  "Observed status: " + input.order.status + ". Steps reconstruct columns, not event times.",
);
const supported = available(input);
for (const [i, label] of stages.entries()) {
  if (!supported[i]) continue;
  const frame = replay(input, i, false);
  console.log("\n" + label, frame.items.length + " lines");
  for (const l of frame.changed) console.log("  " + difference(l));
  for (const f of frame.flags) console.log("  " + f.reason);
}
const last = replay(input, supported.lastIndexOf(true), true);
console.log(
  "\nDriver sheet:",
  last.delivery?.window_given ??
    (input.order.delivery_or_pickup === "Pickup" ? "pickup" : "no matching row"),
);
for (const f of last.flags) console.log(f.action);
for (const e of events)
  console.log(
    "Same-day distribution (verify separately)",
    e.start_time,
    e.cancelled === "yes" ? e.cancel_reason : "scheduled",
  );
console.log("\nDraft for staff review · nothing sent\n" + last.draft);
