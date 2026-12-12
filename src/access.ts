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
