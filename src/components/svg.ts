// Adapted from Fluid Functionalism Foldkit. See README.md and LICENSE.original.
import { View } from "effect/ui";
import { Html } from "effect/ui/html";

type SvgElement<Msg, Tag extends string> = View.Shorthand<
  Html.Element<Msg, never, Html.Events, HTMLElement, Tag>
>;

/**
 * `effect/ui/html` supports SVG namespaces and case-sensitive SVG attributes in
 * both its DOM and SSR hosts (`dom.js` / `server.js` check `svgTags`), but does
 * not yet expose SVG tags on `Html.tags`. This small helper bridges that gap.
 */
const makeSvgTag = <Tag extends string>(tag: Tag) => {
  const base = View.shorthand(new Html.Element<never, never, Html.Events, HTMLElement, Tag>(tag));
  // Html.Element is declared covariant in Msg (`out Msg`), so a fresh builder
  // with no handlers fits any message type without an assertion.
  return <Msg = never>(): SvgElement<Msg, Tag> => base;
};

export const svg = makeSvgTag("svg");
export const g = makeSvgTag("g");

export const circle = makeSvgTag("circle");
