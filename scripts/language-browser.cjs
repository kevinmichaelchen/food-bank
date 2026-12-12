/// <reference types="node" />
// Optional local regression suite. Requires Playwright and the running synthetic demo.
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const port = process.argv[2] || "4317";
assert.ok(["4317", "4320"].includes(port));
const baseURL = port === "4320" ? "http://localhost:4320" : "http://127.0.0.1:4317";
const output = ".local/i18n";
fs.mkdirSync(output, { recursive: true });
/** @param {import("playwright").Browser} browser */
async function run(browser) {
  const context = await browser.newContext({ baseURL, viewport: { width: 1366, height: 900 } });
  const p = await context.newPage();
  await p.route("**/api/intent/**", (route) => route.abort());
  /** @type {string[]} */
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(6500);
  /** @param {string} s */
  const loc = (s) => p.locator(s).first();
  /** @param {string} value */
  const lang = async (value) => {
    const url = p.url();
    await loc("select[data-language]").selectOption(value);
    await p.waitForFunction((v) => document.documentElement.lang === v, value);
    assert.equal(p.url(), url);
  };
  /** @param {string} name */
  const shot = async (name) => p.screenshot({ path: output + "/" + port + "-" + name + ".png" });
  const login = await p.goto("/");
  assert.ok(login);
  console.log("Login", login.status(), await p.title());
  await loc("#password").waitFor();
  await lang("es");
  await loc("#sign-in button").click();
  assert.match(await loc("#sign-in-error").innerText(), /contraseña/i);
  const secret = fs.readFileSync(".local/synthetic-password", "utf8").trim();
  await loc("#password")
    .fill(secret)
    .catch(() => {
      throw Error("Password field unavailable");
    });
  await loc("#sign-in button").click();
  await p.waitForURL(baseURL + "/");
  console.log("Signed in", port);
  /** @param {string} path @param {string} selector */
  async function visit(path, selector) {
    await p.goto(path);
    await loc(selector).waitFor({ state: "attached" });
    await p.waitForFunction(() => document.documentElement.lang === "es");
    console.log(
      path,
      (await loc("main").innerText()).slice(0, 145),
      await p
        .locator("main button:visible")
        .allTextContents()
        .then((a) => a.slice(-6)),
    );
    for (const width of [375, 1366, 1920]) {
      await p.setViewportSize({ width, height: 900 });
      await p.emulateMedia({ colorScheme: width === 1920 ? "dark" : "light" });
      await p.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined))),
          ),
      );
      if (width === 375) {
        const menu = loc(".side-toggle");
        await menu.press("Enter");
        await loc("select[data-language]").waitFor();
        await p.keyboard.press("Escape");
        assert.ok(await menu.evaluate((el) => document.activeElement === el));
      }
      await shot(path.split("?")[0].slice(1) + width);
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        path + " overflow " + width,
      );
    }
    await p.setViewportSize({ width: 1366, height: 900 });
    await p.emulateMedia({ colorScheme: "light" });
    if (path.startsWith("/food?")) {
      assert.equal(await p.title(), "Alimentos · pantree");
      await lang("en");
      assert.equal(await p.title(), "Food · pantree");
      await lang("es");
    }
    if (path === "/rescue") {
      await p.goto("/rescue?q=pl%C3%A1tano");
      // A single result opens its detail. Search lives on the grid.
      await loc(".r-back").click();
      await p.waitForFunction(() => {
        const el = document.querySelector("rich-input");
        return el && "value" in el && el.value === "plátano";
      });
      await lang("en");
      const query = () =>
        loc("rich-input").evaluate((el) => {
          if (!("value" in el) || typeof el.value !== "string")
            throw new Error("Missing search value");
          return el.value;
        });
      assert.equal(await query(), "plátano");
      await lang("es");
      await p.goto("/rescue");
      await loc(".r-card-open").click();
      await p.getByRole("button", { name: "Mapa", exact: true }).click();
      await loc(".town-map").waitFor();
      await shot("towns");
      await loc('[data-town="Magnolia"]:enabled').click();
      await p.waitForURL(/q=town/i);
      await loc(".r-back").click();
      const original = await query();
      assert.match(original, /Magnolia/i);
      await lang("en");
      assert.equal(await query(), original);
      await lang("es");
      assert.equal(
        await loc('rich-input [part~="clear-button"]').getAttribute("aria-label"),
        "Borrar búsqueda",
      );
      await loc(".r-card-open").click();
      await loc(".r-town").click();
      await p.waitForURL(baseURL + "/rescue");
      const amount = loc(".r-allocation input");
      await amount.fill("3");
      await lang("en");
      assert.equal(await amount.inputValue(), "3");
      await lang("es");
      await p.getByRole("button", { name: "Revisar oferta", exact: true }).click();
      const recipient = loc(".r-language select");
      assert.equal(await recipient.inputValue(), "en");
      await recipient.selectOption("es");
      const edit = loc(".r-draft textarea");
      const text = await edit.inputValue();
      assert.match(text, /3 cajas/);
      await edit.fill(text + " Gracias.");
      await lang("en");
      assert.equal(await edit.inputValue(), text + " Gracias.");
      await lang("es");
      await shot("rescue-draft");
      await loc(".r-check input").check();
      await p.getByRole("button", { name: "Aprobar oferta", exact: true }).click();
      assert.equal(await loc(".r-message").innerText(), text + " Gracias.");
      await loc(".r-number input").fill("2");
      await p.getByRole("button", { name: "Registrar respuesta" }).click();
      const transport = loc(".r-compose input[type=text]");
      await transport.fill("Ruta 3");
      await loc(".r-check input").check();
      await lang("en");
      assert.equal(await transport.inputValue(), "Ruta 3");
      assert.ok(await loc(".r-check input").isChecked());
      await lang("es");
      await p.getByRole("button", { name: /Agregar a la lista/ }).click();
      await loc(".r-record .r-compose button").click();
      const sheet = loc(".r-sheet");
      await sheet.waitFor();
      await p.emulateMedia({ media: "print" });
      assert.equal(await p.locator(".site-foot:visible").count(), 0);
      const paper = await sheet.innerText();
      for (const fact of [/2 cajas/, /P-041/, /PID\d+/, /Ruta 3/]) assert.match(paper, fact);
      await shot("warehouse");
      await p.pdf({ path: output + "/" + port + "-warehouse.pdf", format: "Letter" });
      await p.emulateMedia({ media: "screen" });
      console.log("Rescue release and print verified");
    }
    if (path === "/orders") {
      assert.match(await loc(".queue-select").innerText(), /Todos los pedidos/);
      const selected = async () => (await loc("#review details").textContent()) ?? "";
      const original = await selected();
      assert.match(original, /SO900581/);
      await lang("en");
      assert.match(await selected(), /SO900581/);
      await lang("es");
      assert.equal(await selected(), original);
      await loc(".queue-map").click();
      await loc(".town-map").waitFor();
      await shot("orders-map");
      await p.keyboard.press("Escape");
      assert.equal(
        (await loc("#export").innerText()).replace(/\s+/g, " ").trim(),
        "Exportar retenciones",
      );
      await p.emulateMedia({ media: "print" });
      assert.equal(await p.locator(".site-foot:visible").count(), 0);
      await p.pdf({ path: output + "/" + port + "-orders.pdf", format: "Letter" });
      assert.ok(await loc("#print").isVisible());
      assert.ok(!(await loc(".orders").isVisible()));
      await p.emulateMedia({ media: "screen" });
      assert.match((await loc("#print").textContent()) ?? "", /Pedidos retenidos/);
      assert.match((await loc("#print").textContent()) ?? "", /SO900581/);
      await p.goto("/orders?q=platanos");
      const hint = loc(".row .match");
      await hint.waitFor();
      assert.equal(await hint.innerText(), "Plátanos");
      const product = await hint.getAttribute("href");
      await lang("en");
      assert.equal(await hint.innerText(), "Bananas");
      assert.equal(await hint.getAttribute("href"), product);
      await lang("es");
      await p.goto("/orders");
      await loc("#order-title").waitFor();
      // Only the Worker guarantees template drafts without local opt-in model calls.
      if (port === "4320") {
        await p.getByRole("button", { name: "Redactar mensaje" }).click();
        const field = loc("#modal textarea");
        await field.waitFor();
        assert.ok(await loc('input[name="partner-language"][value="en"]').isChecked());
        await loc('input[name="partner-language"][value="es"]').check();
        const draft = await field.inputValue();
        assert.match(draft, /pedido SO900581/);
        const guard = loc("#modal .draft-guard");
        const copy = p.getByRole("button", { name: "Copiar borrador" });
        await field.fill("()");
        assert.match(await guard.innerText(), /paréntesis vacíos/);
        assert.ok(await copy.isDisabled());
        await field.fill(draft.replace("SO900581", ""));
        assert.match(await guard.innerText(), /faltan en el borrador.*SO900581/);
        assert.ok(await copy.isEnabled());
        await field.fill(draft + " Gracias.");
        assert.ok(await guard.isHidden());
        await shot("orders-draft");
        await p.keyboard.press("Escape");
        await p.getByRole("button", { name: "Redactar mensaje" }).click();
        await field.waitFor();
        assert.equal(await field.inputValue(), draft + " Gracias.");
        await p.keyboard.press("Escape");
      }
    }
    if (path === "/replay") {
      await loc("#message-language").selectOption("es");
      const edit = loc("main textarea");
      assert.match(await edit.inputValue(), /pedido/i);
      await edit.fill("Mi edición 25 — P-041");
      await lang("en");
      assert.equal(await edit.inputValue(), "Mi edición 25 — P-041");
      await loc("#update button.primary").click();
      await lang("es");
      assert.equal(await loc("#update .message").innerText(), "Mi edición 25 — P-041");
    }
  }
  await visit("/", "main a");
  await visit("/replay", "#message-language");
  await visit("/food?item=M3000", "main h1");
  await visit("/rescue", ".r-card-open");
  await visit("/orders", "#order-title");
  await loc(".side-brand").click();
  await p.waitForURL(baseURL + "/");
  const noScript = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    storageState: await context.storageState(),
  });
  const home = await noScript.newPage();
  await home.goto("/");
  for (const href of ["/orders", "/rescue", "/replay"])
    assert.ok(
      await home
        .locator('a[href="' + href + '"]')
        .first()
        .isVisible(),
    );
  await noScript.close();
  await loc("[data-sign-out]").click();
  await p.waitForURL(baseURL + "/login");
  await p.waitForFunction(() => document.documentElement.lang === "es");
  await p.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  await p.reload();
  assert.equal(await loc("html").getAttribute("lang"), "en");
  await lang("es");
  console.log("Signed out, no-script links and blocked storage verified");
  assert.deepEqual(errors, []);
  await context.close();
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
  try {
    await run(browser);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
