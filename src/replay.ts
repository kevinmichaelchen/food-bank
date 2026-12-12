import type { fixtures } from "../scripts/fixtures.ts";
import type { Input } from "./model.ts";
import { change } from "./changes.ts";
import { describe } from "./catalog.ts";
import { check } from "./rules.ts";
import { template } from "./template.ts";
export type Data = Awaited<ReturnType<typeof fixtures>>;
export const stages = ["Ordered", "Released", "Picked"] as const;
export function available(input: Input) {
  return [
    true,
    input.lines.some((l) => l.cases_released !== ""),
    input.lines.some((l) => l.cases_picked !== ""),
  ];
}
// Show the fullest snapshot on entry. "Start over" replays from the order alone.
export function latestFrame(input: Input) {
  return { stage: available(input).lastIndexOf(true), sheet: !!input.delivery };
}

// A projection of columns from one snapshot. The source status stays separate.
// No event times are reconstructed. A sheet can appear at any step.
export function replay(input: Input, stage: number, sheet: boolean) {
  if (!available(input)[stage]) throw Error("No export for this stage");
  const { order } = input;
  const delivery = sheet ? input.delivery : undefined;
  // One pass keeps the lines visible at this stage, as copies with later columns blanked.
  const lines: Input["lines"] = [];
  for (const l of input.lines) {
    const shown =
      l.cases_ordered !== "" ||
      (stage >= 1 && l.cases_released !== "") ||
      (stage >= 2 && l.cases_picked !== "");
    if (!shown) continue;
    lines.push({
      ...l,
      cases_released: stage >= 1 ? l.cases_released : "",
      cases_picked: stage >= 2 ? l.cases_picked : "",
    });
  }
  // Use the same rule vocabulary as the source for stage-dependent actions.
  const flags = check({
    order: { ...order, status: ["Entered", "Released", "Picked"][stage] },
    lines,
    delivery,
  });
  const items = lines.map(describe);
  const reviewed = {
    id: order.order_no,
    partner: order.partner_id,
    date: order.requested_date,
    mode: order.delivery_or_pickup,
    time: order.time_partner_chose,
    window: delivery?.window_given ?? "",
    comment: order.comment_box,
    status: order.status,
    flags,
    lines: items,
  };
  return {
    lines,
    items,
    flags,
    delivery,
    changed: items.filter(change),
    draft: template(reviewed).text,
  };
}
export function context(data: Data, input: Input) {
  const o = input.order;
  const partner = data.partners.find((p) => p.partner_id === o.partner_id);
  if (!partner) throw Error(`No directory row for partner ${o.partner_id}`);
  const events = data.calendar.filter(
    (e) => e.partner_id === o.partner_id && e.date === o.requested_date,
  );
  return { partner, events };
}
