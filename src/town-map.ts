import { discovery as copy } from "./i18n/discovery.ts";
import { observeLanguage, type Language } from "./i18n/language.ts";
import { townCounts, type Order } from "./queue.ts";
import { countyPath, towns } from "./town-geometry.ts";

// Typeset the labels around the true anchors. Only the labels move.
// A town without a set position keeps its label on its anchor.
const labels = new Map<string, readonly [number, number]>([
  ["Richards", [92, 68]],
  ["Willis", [322, 117]],
  ["Montgomery", [105, 179]],
  ["Conroe", [438, 245]],
  ["Magnolia", [80, 317]],
  ["Pinehurst", [94, 455]],
  ["The Woodlands", [449, 331]],
  ["Spring", [266, 498]],
  ["Porter", [554, 409]],
]);

/** Where an arrow, Home or End key moves focus among `length` buttons. */
function nextIndex(key: string, at: number, length: number) {
  switch (key) {
    case "Home":
      return 0;
    case "End":
      return length - 1;
    case "ArrowDown":
    case "ArrowRight":
      return (at + 1) % length;
    default:
      return (at - 1 + length) % length;
  }
}

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number>,
) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

function block<K extends keyof HTMLElementTagNameMap>(tag: K, text = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function mapScope(scope: string, lang: Language) {
  for (const entry of [
    copy.onHold,
    copy.awaitingSchedule,
    copy.readyToApprove,
    copy.approved,
    copy.allOrders,
    copy.changedItems,
  ]) {
    if (scope === entry.en || scope === entry.es) return entry[lang];
  }
  for (const prefix of [copy.searchScope.en(""), copy.searchScope.es("")]) {
    if (scope.startsWith(prefix)) return copy.searchScope[lang](scope.slice(prefix.length));
  }
  return scope;
}

interface MapOptions {
  readonly counts: ReadonlyMap<string, number>;
  readonly items: number;
  readonly summary: (lang: Language) => string;
  readonly group: Record<Language, string>;
  readonly unit: Record<Language, (count: number) => string>;
  readonly selected: string;
  readonly choose: (name: string) => void;
  readonly limits: Record<Language, string>;
}

function render({ counts, items, summary, group, unit, selected, choose, limits }: MapOptions) {
  const result = block("div");
  result.className = "town-map";
  const grid = block("div");
  grid.className = "town-grid";
  const map = svg("svg", { viewBox: "0 0 640 560", "aria-hidden": "true" });
  map.append(svg("path", { d: countyPath, class: "county" }));
  grid.setAttribute("role", "group");
  const buttons: { readonly button: HTMLButtonElement; readonly name: string }[] = [];
  const max = Math.max(1, ...counts.values());
  const count = (name: string) => counts.get(name) ?? 0;
  // Shade by share of the busiest town; square root keeps small towns visible.
  const shade = (n: number) => (n ? 0.28 + 0.6 * Math.sqrt(n / max) : 0.06);
  let mapped = 0;
  // Leader lines go under every place so labels and outlines stay on top.
  const leaders = svg("g", { class: "leaders" });
  map.append(leaders);
  for (const { name, x, y, path, kind } of towns.toSorted(
    (a, b) => count(b.name) - count(a.name) || a.name.localeCompare(b.name),
  )) {
    const n = count(name);
    mapped += n;
    const state = n ? (name === selected ? "selected" : "active") : "empty";
    const row = block("button");
    row.type = "button";
    row.dataset.town = name;
    row.dataset.state = state;
    row.disabled = !n;
    buttons.push({ button: row, name });
    row.setAttribute("aria-pressed", String(name === selected));
    row.append(block("span", name), block("strong", String(n)));
    row.addEventListener("click", () => choose(name));
    grid.append(row);
    const place = svg("g", { "data-town": name, "data-kind": kind, "data-state": state });
    const [tx, ty] = labels.get(name) ?? [x, y];
    if (path)
      place.append(
        svg("path", {
          class: "place",
          d: path,
          "fill-rule": "evenodd",
          "fill-opacity": String(shade(n)),
        }),
      );
    const line = svg("line", {
      "data-town": name,
      "data-state": state,
      x1: x,
      y1: y,
      x2: tx,
      y2: ty,
    });
    leaders.append(line);
    place.append(svg("circle", { cx: x, cy: y, r: kind === "point" ? 7 : 3.5 }));
    row.style.left = (tx / 640) * 100 + "%";
    row.style.top = (ty / 560) * 100 + "%";
    if (n) {
      place.addEventListener("click", () => row.click());
      const highlight = (active: boolean) => {
        for (const el of [place, row, line]) el.classList.toggle("highlight", active);
      };
      for (const el of [row, place]) {
        el.addEventListener("pointerenter", () => highlight(true));
        el.addEventListener("pointerleave", () => highlight(false));
      }
      row.addEventListener("focus", () => highlight(true));
      row.addEventListener("blur", () => highlight(false));
    }
    map.append(place);
  }
  // Arrow keys, Home and End move between towns that have counts, busiest
  // first. Tab still walks the same buttons in the same order.
  grid.addEventListener("keydown", (event) => {
    const keys = ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const live = [...grid.querySelectorAll<HTMLButtonElement>("button:enabled")];
    const at = live.findIndex((button) => button === document.activeElement);
    if (at < 0) return;
    event.preventDefault();
    live[nextIndex(event.key, at, live.length)].focus();
  });
  grid.prepend(map);
  const caption = block("p"),
    unmapped = block("p"),
    heading = block("summary"),
    detail = block("p"),
    high = block("span"),
    county = block("span");
  result.append(caption, grid, legend(high, county));
  if (mapped < items) result.append(unmapped);
  const note = block("details");
  note.append(heading, detail);
  result.append(note);
  const stop = observeLanguage((lang) => {
    caption.textContent = summary(lang);
    grid.setAttribute("aria-label", group[lang]);
    for (const { button, name } of buttons) {
      button.ariaLabel = copy.townLabel[lang](name, unit[lang](count(name)));
    }
    high.textContent = unit[lang](max);
    county.textContent = copy.county[lang];
    unmapped.textContent = copy.unmapped[lang](unit[lang](items - mapped));
    heading.textContent = copy.mapSources[lang];
    detail.textContent = limits[lang];
  });
  // Both callers insert the map into their native dialog synchronously.
  queueMicrotask(() => {
    const dialog = result.closest("dialog");
    if (dialog) dialog.addEventListener("close", stop, { once: true });
    else stop();
  });
  return result;
}

// A small key: the shade ramp from one to the busiest town, and the county line.
function legend(high: HTMLSpanElement, county: HTMLSpanElement) {
  const key = block("div");
  key.className = "town-legend";
  key.setAttribute("aria-hidden", "true");
  const ramp = block("span");
  ramp.className = "town-ramp";
  ramp.append(block("span", "1"), block("i"), high);

  county.className = "town-county";
  key.append(ramp, county);
  return key;
}

// Like the draft and export dialogs, this view lives only while the native
// dialog is open. Its buttons send the selected town back to the Effect model.
export function townMap(
  orders: readonly Order[],
  scope: string,
  selected: string,
  choose: (name: string) => void,
) {
  return render({
    counts: townCounts(orders),
    items: orders.length,
    summary: (lang) =>
      copy.orderMapSummary[lang](
        mapScope(scope, lang),
        orders.length,
        scope === copy.allOrders.en || scope === copy.allOrders.es,
      ),
    group: copy.filterOrders,
    unit: copy.orderCount,
    selected,
    choose,
    limits: copy.orderMapLimits,
  });
}

type TownedPartner = { readonly partner_id: string; readonly town: string };

// Distinct agencies per directory town. An agency that appears in several
// events or matches several lots still counts once.
export function partnerTownCounts(partners: readonly TownedPartner[]) {
  const seen = new Map<string, Set<string>>();
  for (const { partner_id, town } of partners) {
    const ids = seen.get(town) ?? new Set<string>();
    ids.add(partner_id);
    seen.set(town, ids);
  }
  return new Map([...seen].map(([town, ids]) => [town, ids.size]));
}

// For /rescue: eligible agencies by town. Choosing the selected town again
// clears the filter, so the callback receives a town or "".
export function partnerMap(
  partners: readonly TownedPartner[],
  selected: string,
  choose: (town: string) => void,
) {
  const n = new Set(partners.map((p) => p.partner_id)).size;
  return render({
    counts: partnerTownCounts(partners),
    items: n,
    summary: (lang) => copy.partnerMapSummary[lang](n, selected),
    group: copy.filterEligible,
    unit: copy.agencyCount,
    selected,
    choose: (town) => choose(town === selected ? "" : town),
    limits: copy.partnerMapLimits,
  });
}
