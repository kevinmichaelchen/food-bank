// Adapted from Fluid Functionalism Foldkit. See README.md and LICENSE.original.
import { circle, g, svg } from "./svg.ts";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton, type ButtonElement } from "effect/ui/kit";
export type Variant = "primary" | "secondary" | "tertiary" | "ghost" | "destructive";
type CanonicalSize = "default" | "compact" | "icon" | "icon-compact";
const legacySizes = {
  sm: "compact",
  md: "default",
  lg: "default",
  "icon-sm": "icon-compact",
  "icon-lg": "icon",
} satisfies Record<string, CanonicalSize>;

type LegacySize = keyof typeof legacySizes;
export type Size = CanonicalSize | LegacySize;

const isLegacySize = (size: Size): size is LegacySize => Object.hasOwn(legacySizes, size);

export function buttonSize(size: Size = "default"): CanonicalSize {
  return isLegacySize(size) ? legacySizes[size] : size;
}

export type PopupType =
  | "menu"
  | "listbox"
  | "tree"
  | "grid"
  | "dialog"
  | boolean
  | "true"
  | "false";

type Expanded = boolean | "true" | "false";
type AttributeValue = string | boolean | undefined;

// Another part's builder states these as strings. ARIA reads any other value as
// not expanded and as no popup, which is what undefined means here.
function readExpanded(value: AttributeValue): Expanded | undefined {
  switch (value) {
    case true:
    case false:
    case "true":
    case "false":
      return value;
    case undefined:
    default:
      return undefined;
  }
}
function readPopup(value: AttributeValue): PopupType | undefined {
  switch (value) {
    case "menu":
    case "listbox":
    case "tree":
    case "grid":
    case "dialog":
    case true:
    case false:
    case "true":
    case "false":
      return value;
    case undefined:
    default:
      return undefined;
  }
}

export function buttonActive(
  active: boolean | undefined,
  expanded: Expanded | undefined,
  popup: PopupType | undefined,
) {
  return (
    !!active ||
    (!!popup &&
      popup !== "dialog" &&
      popup !== "false" &&
      (expanded === true || expanded === "true"))
  );
}
export interface ButtonProps<Msg> {
  readonly children: View.Input<Msg>;
  readonly onPress?: Msg;
  readonly variant?: Variant;
  readonly size?: Size;
  readonly radius?: "rounded" | "pill" | "sharp";
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly active?: boolean;
  readonly "aria-expanded"?: boolean | "true" | "false";
  readonly "aria-haspopup"?: PopupType;
  readonly type?: "button" | "submit" | "reset";
  readonly label?: string;
  readonly leadingIcon?: View.Content<Msg>;
  readonly trailingIcon?: View.Content<Msg>;
  readonly "aria-keyshortcuts"?: string;
  readonly className?: string;
}

/** The Fluid button's state attributes, for a native button another part
 * may own. */
export function buttonAttributes<Msg>(props: ButtonProps<Msg>) {
  const size = buttonSize(props.size);
  const iconOnly = size === "icon" || size === "icon-compact";
  return {
    "data-variant": props.variant ?? "primary",
    "data-size": size,
    "data-radius": props.radius ?? "rounded",
    "data-active": String(
      buttonActive(props.active, props["aria-expanded"], props["aria-haspopup"]),
    ),
    ...(props["aria-expanded"] !== undefined
      ? { "aria-expanded": `${props["aria-expanded"]}` as const }
      : {}),
    ...(props["aria-haspopup"] !== undefined
      ? { "aria-haspopup": `${props["aria-haspopup"]}` as const }
      : {}),
    "data-loading": String(!!props.loading),
    "aria-busy": props.loading ? ("true" as const) : undefined,
    "data-slot": "button",
    "aria-keyshortcuts": props["aria-keyshortcuts"],
    "aria-label": props.label,
    "data-leading": !iconOnly && props.leadingIcon ? "" : undefined,
    "data-trailing": !iconOnly && props.trailingIcon ? "" : undefined,
  };
}

/** The Fluid button's background and content, with the spinner while loading. */
export function ButtonContent<Msg>(h: Html.H<Msg>, props: ButtonProps<Msg>) {
  const size = buttonSize(props.size);
  const iconOnly = size === "icon" || size === "icon-compact";
  const iconSize = size === "compact" || size === "icon-compact" ? "14" : "16";

  const content: View.Input<Msg> = iconOnly
    ? props.children
    : [
        props.leadingIcon ? h.span.class("fluid-icon").children(props.leadingIcon) : null,
        h.span.class("fluid-label").children(props.children),
        props.trailingIcon ? h.span.class("fluid-icon").children(props.trailingIcon) : null,
      ];
  return [
    h.span.class("fluid-surface").attr("aria-hidden", "true"),
    h.span.class("fluid-content").children(
      props.loading
        ? h.span.class("fluid-reserved").children(content)
        : iconOnly
          ? h.span.class("fluid-iconOnly").children(content)
          : content,
      props.loading
        ? h.span
            .class("fluid-spinner")
            .attr("aria-hidden", "true")
            .children(
              svg<Msg>()
                .attrs({ width: iconSize, height: iconSize, viewBox: "0 0 16 16", fill: "none" })
                .children(
                  g<Msg>()
                    .class("fluid-turn")
                    .children(
                      circle<Msg>().class("fluid-breathe").attrs({
                        cx: "8",
                        cy: "8",
                        r: "6.25",
                        stroke: "currentColor",
                        "stroke-width": "1.5",
                        "stroke-linecap": "round",
                        pathLength: "100",
                        transform: "rotate(-90 8 8)",
                      }),
                    ),
                ),
            )
        : null,
    ),
  ] as const;
}

/** Fluid visuals on a native button whose interaction another part may own,
 * such as a tooltip or menu trigger. The caller passes that part's builder. */
export function ButtonDecoration<Msg, R>(
  h: Html.H<Msg>,
  element: ButtonElement<Msg, R>,
  props: ButtonProps<Msg>,
): ButtonElement<Msg, R> {
  return element.forward((node) => {
    const expanded = props["aria-expanded"] ?? node.elementAttrs["aria-expanded"];
    const popup = props["aria-haspopup"] ?? node.elementAttrs["aria-haspopup"];
    const look = {
      ...props,
      active: buttonActive(props.active, readExpanded(expanded), readPopup(popup)),
    };
    return node
      .class(["fluid-button", look.className].filter(Boolean).join(" "))
      .attrs(buttonAttributes(look))
      .children(...ButtonContent(h, look));
  });
}

/** A Fluid button. Pass `element` to stack it on another part's trigger. */
export function Button<Msg, R = never>(
  h: Html.H<Msg>,
  props: ButtonProps<Msg> & { readonly element?: ButtonElement<Msg, R> },
): ButtonElement<Msg, R> {
  const inert = !!props.disabled || !!props.loading;
  return KitButton(h, {
    element: ButtonDecoration(h, props.element ?? h.button, props),
    props: { disabled: inert, type: props.type ?? "button" },
    onPress: props.onPress,
  });
}
