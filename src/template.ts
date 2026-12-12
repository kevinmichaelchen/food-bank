import { difference } from "./changes.ts";
import { clock } from "./queue.ts";
import type { Reviewed } from "./ingest.ts";
export function template(o: Reviewed) {
  const timing = o.flags.some((f) => f.code === "handwritten_time_change")
    ? "The driver’s note mentions a time change. Please confirm when you can receive the delivery."
    : o.window && !o.flags.some((f) => f.code === "missing_data")
      ? "The driver’s delivery window is " +
        o.window.split("-").map(clock).join("–") +
        "." +
        (o.flags.some((f) => f.code === "time_outside_window")
          ? " You requested " + clock(o.time) + ". Does this window work for you?"
          : "")
      : o.mode === "Pickup" && o.time
        ? "Requested pickup time: " + clock(o.time) + "."
        : o.mode === "Delivery"
          ? "We’re still checking your delivery time."
          : "";
  const freezer = o.flags.some((f) => f.code.startsWith("freezer") || f.code === "uncertain")
    ? "Can you accept frozen items? We can discuss alternatives."
    : "";
  const changes = o.lines.map(difference).filter(Boolean);
  return {
    source: "Template",
    text: [
      "Hello! Here’s an update on your " +
        o.mode.toLowerCase() +
        " for " +
        o.date +
        " (order " +
        o.id +
        ").",
      changes.length ? "Changes to your order:\n" + changes.map((x) => "• " + x).join("\n") : "",
      timing,
      freezer,
      "Please let us know if you have questions. Thank you!",
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}
