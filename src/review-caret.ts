import { searchState, type Choices } from "./search-data.ts";
import type { Language } from "./i18n/language.ts";

// A caret-only move changes the rendered result only while the caret sits
// inside an invalid or pending filter token: outside one, `searchState` returns
// the same `{ query, problem, pending }` for any caret. When the result is
// unchanged the model can keep its identity and skip a full re-render (P6).
//
// The boolean result is language-independent: `problem` is a localized string,
// but the guard only compares its presence, and the pending preview's `query`
// and `problem` do not depend on the language.
export function caretOnlyChanges(
  query: string,
  choices: Choices,
  before: number,
  after: number,
  lang: Language = "en",
): boolean {
  if (before === after || !query.trim()) return false;
  const prev = searchState(query, choices, before, lang);
  if (!prev.problem && !prev.pending) return false;
  const next = searchState(query, choices, after, lang);
  return (
    prev.query !== next.query || prev.problem !== next.problem || prev.pending !== next.pending
  );
}
