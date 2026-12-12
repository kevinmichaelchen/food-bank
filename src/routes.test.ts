import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { assets, pages, staticRoute } from "./routes.ts";

const isPage = (path: string): path is keyof typeof pages => Object.hasOwn(pages, path);

test("Node and Alchemy serve the same workflow entry points and preserve the replay URL", () => {
  assert.equal(assets.htmlHandling, "none");
  const rules = assets.redirects.split("\n");
  assert.deepEqual(staticRoute("/"), { file: "/home.html", type: "text/html; charset=utf-8" });
  assert.ok(rules.includes("/ /home.html 200"));
  assert.ok(!rules.some((rule) => rule.startsWith("//")));
  for (const [path, file] of [
    ["/rescue", "/rescue.html"],
    ["/orders", "/index.html"],
    ["/replay", "/replay.html"],
  ]) {
    assert.deepEqual(staticRoute(path), { file, type: "text/html; charset=utf-8" });
    assert.deepEqual(staticRoute(file), staticRoute(path));
    assert.deepEqual(staticRoute(path + "/"), { location: path });
    assert.ok(rules.includes(path + " " + file + " 200"));
    assert.ok(rules.includes(path + "/ " + path + " 302"));
  }
});
test("only the app's public assets go through the local static server", () => {
  for (const path of [
    "/api/orders",
    "/api/holds.csv",
    "/api/draft",
    "/orders/extra",
    "/sample/p3_orders.csv",
    "/chunks/../x.js",
    "/chunks/x.map",
    "/chunks/a/b.js",
    "/unknown",
    "//",
  ]) {
    assert.equal(staticRoute(path), undefined);
  }
  for (const path of ["/home.js", "/review.js", "/rescue.js", "/replay.js"])
    assert.match(staticRoute(path)?.type ?? "", /javascript/);
  for (const path of ["/sidebar.js", "/session.js"])
    assert.match(staticRoute(path)?.type ?? "", /javascript/);
  for (const path of [
    "/rescue.css",
    "/search.css",
    "/map.css",
    "/app.css",
    "/home.css",
    "/components.css",
    "/sidebar.css",
    "/login.css",
  ])
    assert.match(staticRoute(path)?.type ?? "", /css/);
  assert.equal(staticRoute("/food/bananas.jpg")?.type, "image/jpeg");
  assert.deepEqual(staticRoute("/chunks/chunk-ABC12345.js"), {
    file: "/chunks/chunk-ABC12345.js",
    type: "text/javascript; charset=utf-8",
  });
});

const page = (path: keyof typeof pages) => readFileSync(assets.directory + pages[path], "utf8");

const sidebar = (html: string) => html.match(/<aside class="side"[\s\S]*?<\/aside>/)?.[0] ?? "";
const normal = (html: string) => html.replace(/ aria-current="page"/g, "").replace(/\s+/g, " ");

test("every page shares one sidebar that marks only its own route", () => {
  const routes = ["/", "/rescue", "/orders", "/replay"] as const;
  const shared = normal(sidebar(page("/")));
  for (const path of routes) {
    const html = page(path);
    const side = sidebar(html);
    assert.equal(normal(side), shared, path + " sidebar drifted from home's");
    assert.equal(html.match(/<nav\b/g)?.length, 1, path + " has one nav landmark");
    const links = Array.from(side.matchAll(/<a\b[^>]*href="([^"]+)"/g), (m) => m[1]);
    // The brand, then Home, both workflows and the secondary replay link.
    assert.deepEqual(links, ["/", "/", "/rescue", "/orders", "/replay"]);
    const current = Array.from(side.matchAll(/<a\b[^>]*aria-current="page"[^>]*>/g));
    assert.equal(current.length, 1, path);
    assert.match(current[0][0], new RegExp('href="' + path + '"'));
    assert.match(side, /<a class="side-brand" href="\/"/);
    assert.match(side, /<strong class="pantree-word">pantree<\/strong>/);
    assert.match(side, /aria-controls="side-menu"[\s\S]*id="side-menu"/);
    assert.match(side, /<button class="side-signout" type="button" data-sign-out>/);
    assert.doesNotMatch(side, /account|workspace|switch org|@/i);
    assert.ok(html.includes('href="/sidebar.css"'));
    assert.ok(html.includes('src="/sidebar.js"'));
    assert.ok(html.includes('<script type="module" src="/session.js">'));
    assert.match(html, /<body class="[^"]*\bwith-side\b/);
    assert.ok(html.includes('href="/app.css"'));
  }
  for (const path of ["/rescue", "/orders", "/replay"] as const) {
    const html = page(path);
    assert.ok(html.includes('href="/components.css"') || path === "/replay");
    const target = html.match(/class="skip-link" href="#([a-z]+)"/)?.[1];
    assert.ok(target && html.includes('<main id="' + target + '"'), path + " skip link target");
  }
  // /orders keeps its page tools but no second copy of the navigation.
  const orders = page("/orders");
  for (const id of ["export", "keys"]) assert.ok(orders.includes('id="' + id + '"'));
  assert.doesNotMatch(orders, /replay\.html/);
});

test("login posts only the demo account and returns to allowlisted pages", async () => {
  const html = page("/login");
  assert.ok(html.includes('autocomplete="current-password"'));
  assert.ok(html.includes('<label for="password">Password</label>'));
  assert.ok(html.includes('value="demo@foodbank.example"'));
  // A failed script must never put the password in a GET URL.
  const form = html.match(/<form\b[^>]*>/)?.[0] ?? "";
  assert.match(form, /method="post"/);
  assert.match(form, /action="\/api\/auth\/sign-in\/email"/);
  assert.match(html, /<form\b[^>]*>\s*<fieldset disabled>/);
  assert.equal(html.match(/<input\b(?![^>]*aria-hidden="true")[^>]*>/g)?.length, 1);
  assert.ok(html.includes('role="alert"'));
  assert.doesNotMatch(html, /sign up|create account|register/i);
  assert.doesNotMatch(html, /class="side"/);
  const { safeNext } = await import("./session.ts");
  for (const path of ["/", "/orders", "/rescue", "/replay"])
    assert.equal(safeNext("?next=" + encodeURIComponent(path)), path);
  for (const bad of ["//evil.example", "https://evil.example/", "/api/holds.csv", "/orders/x", ""])
    assert.equal(safeNext("?next=" + encodeURIComponent(bad)), "/");
  assert.equal(safeNext(""), "/");
});

test("home keeps static workflow links and only loads the attention summary", () => {
  const home = page("/");
  for (const path of ["/rescue", "/orders"]) assert.ok(home.includes('href="' + path + '"'));
  assert.ok(home.includes('href="/home.css"'));
  assert.ok(home.includes('src="/home.js"'));
  for (const id of ["desk-rescue-desc", "desk-orders-desc"])
    assert.ok(home.includes('id="' + id + '"'));
  assert.doesNotMatch(home, /src="\/(rescue|review|replay)\.js"/);
});

test("/food is a progressive detail page that shares the sidebar without a nav entry", () => {
  assert.deepEqual(staticRoute("/food"), { file: "/food.html", type: "text/html; charset=utf-8" });
  assert.deepEqual(staticRoute("/food/"), { location: "/food" });
  assert.ok(assets.redirects.split("\n").includes("/food /food.html 200"));
  assert.match(staticRoute("/food.js")?.type ?? "", /javascript/);
  assert.match(staticRoute("/food.css")?.type ?? "", /css/);
  assert.equal(staticRoute("/food/bananas.jpg")?.type, "image/jpeg");
  const html = page("/food");
  assert.equal(normal(sidebar(html)), normal(sidebar(page("/"))));
  assert.doesNotMatch(sidebar(html), /aria-current/);
  assert.ok(html.includes('<main id="food"'));
  assert.ok(html.includes('class="skip-link" href="#food"'));
  for (const css of ["/app.css", "/components.css", "/sidebar.css", "/food.css"])
    assert.ok(html.includes('href="' + css + '"'));
  assert.ok(html.includes('src="/food.js"'));
  // Without scripting the page still points to both workflows.
  for (const path of ["/rescue", "/orders"])
    assert.ok(html.includes('class="food-link" href="' + path + '"'));
});

test("each static page offers a single hidden language control before enhancement", () => {
  for (const path of Object.keys(pages).filter(isPage)) {
    const html = page(path);
    assert.equal(html.match(/<select data-language>/g)?.length, 1, path);
    assert.match(
      html,
      /<label class="staff-language" hidden>[\s\S]*?<option value="en" lang="en">English<\/option>\s*<option value="es" lang="es">Español<\/option>/,
    );
    assert.ok(html.includes('src="/session.js"'));
    if (path === "/login") {
      assert.ok(html.indexOf("data-language") < html.indexOf("<form"));
      assert.doesNotMatch(html, /src="\/(home|review|rescue|replay|food|sidebar)\.js"/);
    } else {
      const side = sidebar(html);
      assert.ok(side.indexOf("data-language") > side.indexOf("</nav>"));
      assert.ok(side.includes("<span>Sign out</span>"));
    }
  }
  const home = page("/");
  assert.match(home, /What needs attention\?/);
  assert.match(home, /Find a pantry/);
  assert.match(home, /Check order changes/);
  assert.match(home, /href="\/replay"/);
});
