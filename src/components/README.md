# Fluid components

Adapted from Tim Hanlon’s [Fluid Functionalism Foldkit Effect UI registry](https://github.com/timhanlon/fluid-functionalism-foldkit/tree/de465d94592b1a0289004a75bef01a5d693890b5/registry/effect-ui), based on Micka Touillaud’s Fluid Functionalism. The upstream [original MIT notice](./LICENSE.original) is reproduced verbatim. The pinned repository does not supply a separate root license for the port.

The editable copies include Button, Badge, the spinner SVG helpers, and shared button state and badge colors. Imports use Effect 4.2.1’s built-in UI, HTML and kit modules. The button accepts a native aria-keyshortcuts string in place of the key-cap dependency. Badge also accepts a text child. The upstream Tailwind utilities and shared spinner CSS are translated into scoped rules in [components.css](../../public/components.css) using the desk’s color, spacing and touch target tokens. Load it after app.css and before page rules.
