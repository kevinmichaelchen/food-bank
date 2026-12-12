import {
  discoveryLanguage,
  knownLabel,
  matchesText,
  productLabel,
  foldText,
  labelFor,
  statusLabel,
} from "./i18n/search.ts";
import {
  formatDiagnostic,
  parseQuery,
  testQuery,
  setFilter,
  selectedFilter,
} from "./search-query.ts";
import type { Language } from "./i18n/language.ts";
import type { Lot } from "./rescue.ts";

export type SearchFields<Row> = Record<string, [string, (row: Row) => string[]]>;
export type Choices = Record<
  string,
  { label: string; values: string[]; products?: ReadonlyMap<string, string> }
>;

export function suggestion(id: string, value: string, choice: Choices[string], lang: Language) {
  const es =
    id === "food" || id === "item"
      ? (choice.products?.get(value) ?? value)
      : id === "priority"
        ? labelFor(priorityLabels.get(value) ?? value, "es")
        : id === "status"
          ? statusLabel(value, "es")
          : ["category", "storage", "agency", "source", "mode"].includes(id)
            ? labelFor(value, "es")
            : value;
  const display = lang === "es" ? es : value;
  // rich-input matches label as well as value and text, inserting only value.
  const alias =
    es === value
      ? value
      : lang === "es"
        ? foldText(es)
        : [...new Set([es, foldText(es)])].join(" ");
  return { display, alias };
}

// One field definition drives both datalist suggestions and exact value matching.
export function searchChoices<Row>(fields: SearchFields<Row>) {
  const cache = new WeakMap<readonly Row[], Choices>();
  return (rows: readonly Row[]) => {
    const cached = cache.get(rows);
    if (cached) return cached;
    const choices: Choices = {};
    for (const [field, [label, read]] of Object.entries(fields)) {
      const values = [...new Set(rows.flatMap(read).filter(Boolean))].toSorted((a, b) =>
        a.localeCompare(b),
      );
      choices[field] = { label, values };
    }
    cache.set(rows, choices);
    return choices;
  };
}

export type SearchState = { query: string; problem: string; pending: boolean };

// Preview completed terms while the caret is inside a new filter. A committed
// typo fails closed, even when another OR branch would otherwise match.
export function searchState(
  query: string,
  choices: Choices,
  caret = -1,
  lang = discoveryLanguage(),
): SearchState {
  const parsed = parseQuery(query, Object.keys(choices));
  for (const token of parsed.tokens) {
    const { field, value, start, end, kind } = token;
    const invalid =
      kind === "error" ||
      (field && !choices[field].values.some((v) => v.toLowerCase() === value.toLowerCase()));
    if (!invalid) continue;
    if (caret >= start && caret <= end) {
      const left = query
        .slice(0, start)
        .trimEnd()
        .replace(/(?:^|\s)(AND|OR)$/, "");
      const right = query
        .slice(end)
        .trimStart()
        .replace(/^(AND|OR)\s+/, "");
      const preview = searchState((left + " " + right).trim(), choices, -1, lang);
      return { ...preview, pending: true };
    }
    const problem = formatDiagnostic(token.diagnostic ?? { code: "unlisted", field, value }, lang);
    return { query: "", problem, pending: false };
  }
  return { query: query.trim(), problem: "", pending: false };
}

export function searchMatcher<Row>(
  query: string,
  fields: SearchFields<Row>,
  text: (row: Row, word: string) => boolean,
) {
  const parsed = parseQuery(query, Object.keys(fields));
  return (row: Row) =>
    testQuery(parsed, (key, value) =>
      key
        ? fields[key][1](row).some((v) => v.toLowerCase() === value.toLowerCase())
        : text(row, value),
    );
}

export const priorities = {
  urgent: "Today & soon",
  today: "Today",
  soon: "Soon",
  check: "Staff checks",
  later: "Later",
  all: "All foods",
};

const priorityLabels = new Map(Object.entries(priorities));

const lotFields = {
  priority: [
    "Food priority",
    (l) => [l.priority, "all", ...(["today", "soon"].includes(l.priority) ? ["urgent"] : [])],
  ],
  food: ["Food", (l) => [l.name]],
  category: ["Category", (l) => [l.p.category]],
  storage: ["Storage", (l) => [l.p.storage]],
  date: ["Date on label", (l) => [l.p.date_on_label]],
  source: ["Source", (l) => [l.p.source]],
  pallet: ["Pallet ID", (l) => [l.p.pallet_id]],
} satisfies SearchFields<Lot>;
const choicesForLots = searchChoices(lotFields);
export function lotChoices(lots: readonly Lot[]) {
  const choices = choicesForLots(lots);
  choices.food.products ??= new Map(
    lots.map(({ p, name }) => [
      name,
      productLabel(p.item_code, p.item_description, p.storage, name, "es"),
    ]),
  );
  return choices;
}
export const lotMatcher = (query: string, town?: string) =>
  searchMatcher<Lot>(
    query,
    town === undefined ? lotFields : { ...lotFields, town: ["Agency town", () => [town]] },
    (l, word) =>
      matchesText(word, [
        l.name,
        productLabel(l.p.item_code, l.p.item_description, l.p.storage, l.name, "es"),
        l.p.item_description,
        l.p.pallet_id,
        l.p.item_code,
        l.p.location,
        knownLabel(l.p.category),
        knownLabel(l.p.storage),
        knownLabel(l.p.source),
        l.p.date_on_label,
      ]),
  );

export function rescueChoices(lots: readonly Lot[], partners: readonly { town: string }[]) {
  return {
    ...lotChoices(lots),
    town: { label: "Agency town", values: [...new Set(partners.map((p) => p.town))].toSorted() },
  };
}

// Destination is a constraint on agencies, independent of the inventory list.
export function rescueSearch(query: string, choices: Choices, caret = -1) {
  const active = searchState(query, choices, caret);
  const inventory = setFilter(active.query, "town", "");
  const town = selectedFilter(active.query, "town", choices.town.values);
  const priority =
    selectedFilter(inventory, "priority", Object.keys(priorities)) ||
    (inventory ? "all" : "urgent");
  const hasTown = parseQuery(active.query, ["town"]).tokens.some((t) => t.field === "town");
  return { ...active, inventory, town, priority, hasTown };
}

export function changePriority(query: string, value: string) {
  const rest = setFilter(query, "priority", "");
  return value === "all" && setFilter(rest, "town", "") ? rest : setFilter(rest, "priority", value);
}
