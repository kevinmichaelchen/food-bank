// The only shareable state is the single-line search. Never serialize a form,
// a workflow model or another URL parameter (including login parameters).
export const shareable = (query: string) => query.length <= 2048 && !/\p{Cc}/u.test(query);

export function readSearch(search = location.search) {
  const values = new URLSearchParams(search).getAll("q");
  if (values.length !== 1 || !shareable(values[0])) return "";
  return values[0].trim();
}

export function searchPath(pathname: string, query: string) {
  const q = query.trim();
  return pathname + (q && shareable(q) ? "?" + new URLSearchParams({ q }) : "");
}

export function searchHistory(restore: (query: string) => void, signal: AbortSignal) {
  // One entry per editing session. A dropdown/map change, blur, pause or
  // traversal starts a fresh entry so Back can restore the previous search.
  let editedUntil = 0;
  window.addEventListener(
    "popstate",
    () => {
      editedUntil = 0;
      restore(readSearch());
    },
    { signal },
  );
  window.addEventListener(
    "focusout",
    (event) => {
      if (event.target instanceof HTMLElement && event.target.matches("rich-input"))
        editedUntil = 0;
    },
    { signal },
  );
  return (query: string, typing: boolean) => {
    const q = query.trim();
    if (q === readSearch()) return;
    const path = searchPath(location.pathname, q) + location.hash;
    const now = performance.now();
    if (typing && q && now < editedUntil) history.replaceState(null, "", path);
    else history.pushState(null, "", path);
    editedUntil = typing && q ? now + 1500 : 0;
  };
}
