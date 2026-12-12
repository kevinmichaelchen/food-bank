import { discovery as copy } from "./i18n/discovery.ts";
import type { Language } from "./i18n/language.ts";
export type SearchDiagnostic =
  | { code: "operatorTerms"; operator: "AND" | "OR" }
  | { code: "closeQuote" | "unknownFilter" | "addValue"; field: string }
  | { code: "quoteSpace" }
  | { code: "unlisted"; field: string; value: string };

export function formatDiagnostic(error: SearchDiagnostic, lang: Language) {
  switch (error.code) {
    case "operatorTerms":
      return copy.operatorTerms[lang](error.operator);
    case "closeQuote":
    case "unknownFilter":
    case "addValue":
      return copy[error.code][lang](error.field);
    case "quoteSpace":
      return copy.quoteSpace[lang];
    case "unlisted":
      return copy.unlisted[lang](error.value, error.field);
    default: {
      const _: never = error;
      return _;
    }
  }
}

export type Token = {
  diagnostic?: SearchDiagnostic;
  start: number;
  end: number;
  field: string;
  value: string;
  kind: "field" | "text" | "or" | "error";
};

const operator = (word: string) => word === "AND" || word === "OR";

// rich-input 1.4.0 only exports a DOM-dependent entry point. Mirror its keyword
// syntax here so the same matcher can run in a browser, a Worker and Node.
export function parseQuery(q: string, fields: readonly string[]) {
  const tokens: Token[] = [];
  const errors = new Set<string>();
  const known = new Set(fields.map((field) => field.toLowerCase()));
  const terms = [...q.matchAll(/([a-z0-9][a-z0-9_-]*):("[^"]*"?|'[^']*'?|\S*)|\S+/gi)];
  for (const [i, term] of terms.entries()) {
    const [raw, key, arg] = term;
    const field = key?.toLowerCase() ?? "";
    const start = term.index;
    const end = start + raw.length;
    const token: Token = { start, end, field, value: arg ?? raw, kind: field ? "field" : "text" };
    let error: SearchDiagnostic | undefined;
    if (operator(raw)) {
      const before = terms[i - 1]?.[0];
      const after = terms[i + 1]?.[0];
      if (!before || !after || operator(before) || operator(after)) {
        error = { code: "operatorTerms", operator: raw };
      } else if (raw === "AND") {
        continue; // Adjacent terms already mean AND.
      } else {
        token.kind = "or";
      }
    } else if (field) {
      const quote = arg[0];
      if (quote === '"' || quote === "'") {
        if (arg.length < 2 || !arg.endsWith(quote)) error = { code: "closeQuote", field };
        else if (end < q.length && !/\s/.test(q[end])) error = { code: "quoteSpace" };
        else token.value = arg.slice(1, -1);
      }
      if (!known.has(field)) error = { code: "unknownFilter", field };
      else if (!token.value.trim()) error = { code: "addValue", field };
    }
    if (error) {
      token.kind = "error";
      token.diagnostic = error;
      errors.add(formatDiagnostic(error, "en"));
    }
    tokens.push(token);
  }
  return { tokens, errors: [...errors] };
}

// AND binds more tightly than OR. An invalid alternative must never widen a search.
export function testQuery(
  parsed: ReturnType<typeof parseQuery>,
  match: (field: string, value: string) => boolean,
): boolean {
  if (parsed.errors.length) return false;
  let group = true;
  for (const token of parsed.tokens) {
    if (token.kind === "or") {
      if (group) return true;
      group = true;
    } else {
      group = group && match(token.field, token.value);
    }
  }
  return group;
}

// A single-select control represents a value only if it applies to every OR
// alternative. Keep the original spelling and quotes of unrelated terms.
function branches(query: string, field: string) {
  const groups: Token[][] = [[]];
  for (const token of parseQuery(query, [field]).tokens) {
    if (token.kind === "or") groups.push([]);
    else groups[groups.length - 1].push(token);
  }
  return groups;
}

export function selectedFilter(query: string, field: string, options: readonly string[]) {
  const groups = branches(query, field);
  const allowed = new Set(options.map((v) => v.toLowerCase()));
  const values = groups.map((group) =>
    group
      .filter((t) => t.field === field)
      .map((t) => t.value.toLowerCase())
      .filter((value) => allowed.has(value)),
  );
  return (
    options.find((option) =>
      values.every((group) => group.length && group.every((v) => v === option.toLowerCase())),
    ) ?? ""
  );
}

export function setFilter(
  query: string,
  field: string,
  value: string,
  managed?: readonly string[],
) {
  const term = value ? field + ":" + (/\s/.test(value) ? '"' + value + '"' : value) : "";
  const parts = branches(query, field)
    .map((group) => {
      const keep = group.filter(
        (t) =>
          t.field !== field ||
          (managed && !managed.some((v) => v.toLowerCase() === t.value.toLowerCase())),
      );
      return keep
        .map((t, i) => {
          const prev = keep[i - 1];
          const separator = !prev
            ? ""
            : /\bAND\b/.test(query.slice(prev.end, t.start))
              ? " AND "
              : " ";
          return separator + query.slice(t.start, t.end);
        })
        .join("");
    })
    .filter(Boolean);
  return parts.length ? parts.map((part) => (term ? part + " " + term : part)).join(" OR ") : term;
}
