import { pages, staticRoute } from "./routes.ts";
import { readSearch, searchPath, shareable } from "./search-history.ts";

export const demoEmail = "demo@foodbank.example";
export const authPath = (path: string, method: string) =>
  (method === "GET" && path === "/api/auth/get-session") ||
  (method === "POST" && (path === "/api/auth/sign-in/email" || path === "/api/auth/sign-out"));

const publicPaths = new Set([
  "/login",
  "/login/",
  "/login.html",
  "/login.css",
  "/session.js",
  "/app.css",
  "/components.css",
]);

// Cache policy for a static asset once access checks have passed. HTML is
// never stored; every other safe static asset (JS/CSS/images, public or
// gated) revalidates via ETag on each request so auth still runs on gated
// paths while the body transfer is skipped on a 304.
export function assetCacheControl(type: string): string {
  return type.startsWith("text/html") ? "private, no-store" : "private, no-cache";
}

const weakEtag = (tag: string) => (tag.startsWith("W/") ? tag.slice(2) : tag);

// RFC 7232 weak comparison: an `If-None-Match` value revalidates an ETag when
// either tag matches ignoring the `W/` weakness prefix, or the value is `*`.
export function etagMatches(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch || !etag) return false;
  const target = weakEtag(etag);
  return ifNoneMatch
    .split(",")
    .map((tag) => tag.trim())
    .some((tag) => tag === "*" || weakEtag(tag) === target);
}

export function returnPath(path: string, search: string) {
  if (path === "/orders" || path === "/rescue") return searchPath(path, readSearch(search));
  if (path === "/food") {
    const params = new URLSearchParams(search);
    for (const key of ["item", "category"]) {
      const values = params.getAll(key);
      if (values.length === 1 && values[0] && shareable(values[0]))
        return path + "?" + new URLSearchParams({ [key]: values[0] });
    }
  }
  return path;
}

export function protect(
  path: string,
  signedIn: boolean,
  search = "",
): { status: number; location?: string } | undefined {
  if (signedIn || publicPaths.has(path)) return;
  const page = Object.entries(pages).find(
    ([route, file]) => path === route || path === file || (route !== "/" && path === route + "/"),
  );
  if (page)
    return {
      status: 302,
      location: "/login?next=" + encodeURIComponent(returnPath(page[0], search)),
    };
  if (path.startsWith("/api/") || staticRoute(path)) return { status: 401 };
  return { status: 404 };
}
