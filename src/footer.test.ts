import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { assets, pages } from "./routes.ts";
import { shared } from "./i18n/shared.ts";

const page = (path: keyof typeof pages) => readFileSync(assets.directory + pages[path], "utf8");
const footer = (html: string) => html.match(/<footer class="site-foot">[\s\S]*?<\/footer>/g) ?? [];
const links = (html: string) =>
  [...html.matchAll(/<a href="([^"]+)"[^>]*data-site="([^"]+)"[\s\S]*?<\/a\s*>/g)].map((m) => ({
    href: m[1],
    site: m[2],
    body: m[0],
  }));

test("every page carries the same credits footer after its main content", () => {
  const paths = Object.keys(pages) as (keyof typeof pages)[];
  const first = footer(page("/"))[0]?.replace(/\s+/g, " ");
  assert.ok(first, "home has a footer");
  for (const path of paths) {
    const html = page(path);
    const found = footer(html);
    assert.equal(found.length, 1, path);
    assert.equal(found[0].replace(/\s+/g, " "), first, path);
    assert.ok(html.indexOf("</main>") < html.indexOf('<footer class="site-foot">'), path);
  }
});

test("credit links are named, use local icons and point only at GitHub or LinkedIn", () => {
  const found = links(footer(page("/"))[0] ?? "");
  assert.ok(found.length > 0);
  for (const { href, site, body } of found) {
    const url = new URL(href);
    assert.equal(url.protocol, "https:");
    assert.equal(url.hostname, site === "GitHub" ? "github.com" : "www.linkedin.com", href);
    assert.match(body, /<svg viewBox="[^"]+" aria-hidden="true" focusable="false">/);
    assert.doesNotMatch(body, /<(img|use|image)\b|xlink:href|url\(/);
    const label = body.match(/<span class="site-foot-label">([^<]+)<\/span>/)?.[1];
    assert.ok(label?.endsWith(" on " + site), href);
  }
});

test("credit labels translate", () => {
  assert.equal(shared.builtBy.es, "Creado por");
  assert.equal(shared.profileOn.es("Kevin Chen", "GitHub"), "Kevin Chen en GitHub");
});
