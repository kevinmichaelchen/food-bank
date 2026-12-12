// Use the same explicit page aliases in Node and Cloudflare's static asset layer.
// A catch-all SPA would swallow missing assets and API routes.
export const pages = {
  "/": "/home.html",
  "/login": "/login.html",
  "/rescue": "/rescue.html",
  "/orders": "/index.html",
  "/replay": "/replay.html",
  "/food": "/food.html",
} as const;

export const assets = {
  directory: "./public",
  runWorkerFirst: true,
  htmlHandling: "none",
  redirects: Object.entries(pages)
    .flatMap(([route, file]) =>
      route === "/" ? [`${route} ${file} 200`] : [`${route} ${file} 200`, `${route}/ ${route} 302`],
    )
    .join("\n"),
} as const;

const publicFiles = new Map<string, string>([
  ...Object.values(pages).map((file): [string, string] => [file, "text/html; charset=utf-8"]),
  ["/login.css", "text/css; charset=utf-8"],
  ["/session.js", "text/javascript; charset=utf-8"],
  ["/search.css", "text/css; charset=utf-8"],
  ["/map.css", "text/css; charset=utf-8"],
  ["/sidebar.css", "text/css; charset=utf-8"],
  ["/sidebar.js", "text/javascript; charset=utf-8"],
  ["/home.css", "text/css; charset=utf-8"],
  ["/components.css", "text/css; charset=utf-8"],
  ["/app.css", "text/css; charset=utf-8"],
  ["/rescue.css", "text/css; charset=utf-8"],
  ["/home.js", "text/javascript; charset=utf-8"],
  ["/rescue.js", "text/javascript; charset=utf-8"],
  ["/review.js", "text/javascript; charset=utf-8"],
  ["/replay.js", "text/javascript; charset=utf-8"],
  ["/food.css", "text/css; charset=utf-8"],
  ["/food.js", "text/javascript; charset=utf-8"],
]);
const pageFiles = new Map<string, string>(Object.entries(pages));
export function staticRoute(path: string) {
  const canonical = path.slice(0, -1);
  if (canonical !== "/" && path.endsWith("/") && Object.hasOwn(pages, canonical))
    return { location: canonical };
  const file = pageFiles.get(path) ?? path;
  const type =
    publicFiles.get(file) ??
    (/^\/food\/[a-z-]+\.jpg$/.test(file)
      ? "image/jpeg"
      : /^\/chunks\/[A-Za-z0-9_-]+\.js$/.test(file)
        ? "text/javascript; charset=utf-8"
        : undefined);
  return type ? { file, type } : undefined;
}
