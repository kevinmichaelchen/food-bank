import { test } from "node:test";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { Record as Rec } from "effect";
import assert from "node:assert/strict";
import { assets, pages } from "./routes.ts";
import { shared } from "./i18n/shared.ts";
import {
  applyTheme,
  chooseTheme,
  currentTheme,
  isThemeChoice,
  resolveTheme,
  storedTheme,
  themeKey,
} from "./theme.ts";

const paths = Rec.keys(pages);
const page = (path: keyof typeof pages) => readFileSync(assets.directory + pages[path], "utf8");
const css = (file: string) => readFileSync(assets.directory + "/" + file, "utf8");
const head = (html: string) => html.slice(0, html.indexOf("</head>"));
const inline = (html: string) => head(html).match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    access: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    }),
  };
}
const blocked = () => {
  throw new Error("SecurityError");
};
function fakePage() {
  const meta = {
    content: "light dark",
    setAttribute: (_: string, v: string) => (meta.content = v),
  };
  const dataset: DOMStringMap = {};
  // applyTheme only calls `?.setAttribute("content", …)` on what querySelector
  // returns, and the tests below compare `meta.content` after each change.
  return Object.assign(new EventTarget(), {
    documentElement: { dataset },
    querySelector: (s: string) => (s === 'meta[name="color-scheme"]' ? meta : null),
    meta,
  });
}

test("all six pages apply a saved theme in <head> before any stylesheet", () => {
  assert.equal(paths.length, 6);
  for (const path of paths) {
    const html = page(path);
    const top = head(html);
    const meta = top.indexOf('<meta name="color-scheme" content="light dark" />');
    const script = top.indexOf("<script>");
    const sheet = top.indexOf('<link rel="stylesheet"');
    assert.ok(meta > 0, path + " color-scheme meta");
    assert.ok(meta < script, path + " meta before script");
    assert.ok(script > 0 && script < sheet, path + " script before CSS");
    assert.match(inline(html), /localStorage\.getItem\("pantree-theme"\)/, path);
    assert.match(inline(html), /try\s*\{[\s\S]*\}\s*catch/, path);
  }
});

test("the inline head script matches applyTheme for every stored value", () => {
  const source = inline(page("/"));
  for (const path of paths) assert.equal(inline(page(path)), source, path + " drifted");
  // Run the head script as the browser would: its own scope, with only the
  // `document` and `localStorage` globals it reads.
  const headScript = new Script(source);
  for (const stored of [null, "light", "dark", "system", "purple", "<b>"]) {
    const run = fakePage();
    const document = { documentElement: run.documentElement, querySelector: run.querySelector };
    const localStorage = { getItem: () => stored };
    headScript.runInNewContext({ document, localStorage });
    const expected = fakePage();
    applyTheme(isThemeChoice(stored) ? stored : "system", expected);
    assert.equal(run.documentElement.dataset.theme, expected.documentElement.dataset.theme);
    assert.equal(run.meta.content, expected.meta.content, String(stored));
  }
  // Blocked storage must not throw.
  const run = fakePage();
  const denied = { getItem: blocked };
  assert.doesNotThrow(() => {
    headScript.runInNewContext({ document: run, localStorage: denied });
  });
  assert.equal(run.documentElement.dataset.theme, undefined);
});

test("the five signed-in pages carry the theme radio group in the sidebar footer", () => {
  for (const path of paths) {
    const html = page(path);
    if (path === "/login") {
      assert.doesNotMatch(html, /side-theme/);
      continue;
    }
    const footer = html.match(/<div data-slot="sidebar-footer">[\s\S]*?<\/aside>/)?.[0] ?? "";
    const group = footer.match(/<div class="side-theme"[^>]*>/)?.[0] ?? "";
    assert.match(group, /role="radiogroup"/, path);
    assert.match(group, /aria-labelledby="side-theme-label"/, path);
    assert.match(group, /\bhidden\b/, path + " hidden until scripting runs");
    const radios = [...footer.matchAll(/<button[^>]*data-theme-choice="(\w+)"[^>]*>/g)];
    assert.deepEqual(
      radios.map((m) => m[1]),
      ["system", "light", "dark"],
      path,
    );
    for (const [radio] of radios) {
      assert.match(radio, /role="radio"/);
      assert.match(radio, /type="button"/);
      assert.match(radio, /aria-label="\w+"/);
    }
    assert.ok(footer.indexOf("side-theme") < footer.indexOf("data-sign-out"), path);
    assert.ok(footer.indexOf("data-language") < footer.indexOf("side-theme"), path);
  }
});

test("theme labels translate", () => {
  assert.deepEqual(shared.theme, { en: "Theme", es: "Tema" });
  assert.deepEqual(shared.themeSystem, { en: "System", es: "Sistema" });
  assert.deepEqual(shared.themeLight, { en: "Light", es: "Claro" });
  assert.deepEqual(shared.themeDark, { en: "Dark", es: "Oscuro" });
});

test("preference resolution: explicit choice wins, System follows the OS", () => {
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("bogus", true), "dark");
  assert.equal(resolveTheme(undefined, false), "light");
  assert.equal(isThemeChoice("bogus"), false);
  assert.equal(isThemeChoice(undefined), false);
});

test("choosing persists light/dark, clears System, and survives blocked storage", () => {
  const store = memory({ [themeKey]: "nonsense" });
  assert.equal(storedTheme(store.access), "system");
  const doc = fakePage();
  let events = 0;
  doc.addEventListener("pantree:theme", () => {
    events += 1;
  });

  chooseTheme("dark", doc, store.access);
  assert.equal(store.data.get(themeKey), "dark");
  assert.equal(doc.documentElement.dataset.theme, "dark");
  assert.equal(doc.meta.content, "dark");
  assert.equal(currentTheme(doc), "dark");
  assert.equal(storedTheme(store.access), "dark");

  chooseTheme("system", doc, store.access);
  assert.equal(store.data.has(themeKey), false);
  assert.equal(doc.documentElement.dataset.theme, undefined);
  assert.equal(doc.meta.content, "light dark");
  assert.equal(currentTheme(doc), "system");
  assert.equal(events, 2);

  const invalid = { theme: "dark" };
  chooseTheme("dark", doc, store.access);
  assert.equal(chooseTheme(invalid, doc, store.access), "system");
  assert.equal(store.data.has(themeKey), false);
  assert.equal(doc.documentElement.dataset.theme, undefined);
  assert.equal(doc.meta.content, "light dark");
  assert.equal(resolveTheme(invalid, true), "dark");

  assert.equal(storedTheme(blocked), "system");
  assert.equal(chooseTheme("light", doc, blocked), "light");
  assert.equal(doc.documentElement.dataset.theme, "light");
});

test("dark rules honour data-theme and print is always light", () => {
  const app = css("app.css");
  assert.match(app, /:root\[data-theme="light"\]\s*\{\s*color-scheme: light;/);
  assert.match(app, /:root\[data-theme="dark"\]\s*\{\s*color-scheme: dark;/);
  assert.match(
    app,
    /@media print \{\s*:root,\s*:root\[data-theme\] \{\s*color-scheme: light;/,
    "print forces the light scheme",
  );
  assert.match(app, /--bg: light-dark\(#fafafa, #171717\)/);
  for (const file of ["app.css", "components.css", "search.css", "home.css", "map.css"]) {
    const text = css(file);
    // Every OS-dark block must be screen-only and step aside for data-theme="light".
    for (const block of text.matchAll(/@media[^{]*prefers-color-scheme: dark[^{]*\{([^{]*)\{/g)) {
      assert.match(block[0], /@media screen and \(prefers-color-scheme: dark\)/, file);
      assert.match(block[1], /:root:not\(\[data-theme="light"\]\)/, file);
    }
    // Nothing below :root may pin its own scheme and escape the preference.
    assert.doesNotMatch(
      text.replace(/:root[^{]*\{[^}]*\}/g, ""),
      /color-scheme:\s*light dark/,
      file,
    );
  }
});
