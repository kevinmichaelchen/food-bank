// Adapted from Fluid Functionalism Foldkit. See README.md and LICENSE.original.
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { colors, type Color } from "./colors.ts";
export { colors, type Color };

export type Size = "default" | "compact" | "sm" | "md" | "lg";
export interface BadgeProps<Msg, C extends View.Input<Msg>> {
  readonly children: C;
  readonly color?: Color;
  readonly variant?: "solid" | "dot" | "ghost";
  readonly size?: Size;
  readonly radius?: "rounded" | "pill" | "sharp";
  readonly className?: string;
}

export function Badge<Msg, C extends View.Input<Msg>>(h: Html.H<Msg>, props: BadgeProps<Msg, C>) {
  const color = props.color ?? "gray";
  const variant = props.variant ?? "solid";
  const size = props.size === "sm" || props.size === "compact" ? "compact" : "default";
  return h.span
    .class(["fluid-badge", props.className].filter(Boolean).join(" "))
    .attrs({
      "data-slot": "badge",
      "data-size": size,
      "data-radius": props.radius ?? "rounded",
      "data-variant": variant,
      "data-color": color,
    })
    .style({ "--fluid-color": colors[color] })
    .children(
      variant === "dot" || variant === "ghost"
        ? h.span.class("fluid-dot").attr("aria-hidden", "true")
        : null,
      h.span.class("fluid-label").children(props.children),
    );
}
