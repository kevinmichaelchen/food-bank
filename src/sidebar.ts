// Progressive enhancement for the shared sidebar in public/*.html.
// Without this script every link still works: on narrow screens the CSS shows
// the links as a row (`@media (scripting: none)`). With it, narrow screens get a
// Menu disclosure that follows the WAI-ARIA disclosure pattern: the button
// keeps focus, Escape closes and returns focus, and a click or focus outside
// closes it. Wide screens show the rail and never use the button.
const WIDE = "(min-width: 1100px)";

export function enhanceSidebar(doc: Document = document) {
  const side = doc.querySelector<HTMLElement>(".side");
  const toggle = side?.querySelector<HTMLButtonElement>(".side-toggle");
  if (!side || !toggle) return;
  const set = (open: boolean, returnFocus = false) => {
    toggle.setAttribute("aria-expanded", String(open));
    side.toggleAttribute("data-open", open);
    if (!open && returnFocus) toggle.focus();
  };
  toggle.addEventListener("click", () => set(toggle.getAttribute("aria-expanded") !== "true"));
  side.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !side.hasAttribute("data-open")) return;
    // Handled here so page shortcuts (e.g. /orders clearing search) skip it.
    e.preventDefault();
    set(false, true);
  });
  side.addEventListener("focusout", (e) => {
    const next = e.relatedTarget;
    if (next instanceof Node && !side.contains(next)) set(false);
  });
  doc.addEventListener("pointerdown", (e) => {
    const target = e.target;
    if (side.hasAttribute("data-open") && !(target instanceof Node && side.contains(target)))
      set(false);
  });
  // Back/forward cache restores the page as it was left: start closed.
  addEventListener("pageshow", () => set(false));
  matchMedia(WIDE).addEventListener("change", () => set(false));
}

if (typeof document !== "undefined") enhanceSidebar();
