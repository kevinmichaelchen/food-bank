/* Optional real-browser regression suite. Install Playwright separately for this script.
   API responses and clipboard calls are controlled mock fixtures; no real messages or AI calls. */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const cp = require("node:child_process");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const baseline = process.env.BASELINE_COMMIT || "1bfefd753089cbc80a513e2d04a26ae802fc0f07";
let original = null;
try {
  original = cp.execFileSync("git", ["show", baseline + ":public/index.html"], {
    cwd: root,
    encoding: "utf8",
  });
} catch {}
const candidate = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const sample = {
  id: "SO900430",
  partner: "P-001",
  date: "2026-12-10",
  mode: "Delivery",
  time: "10:00",
  window: "07:00-09:00",
  comment: "Please confirm the delivery time.",
  status: "Confirmed",
  flags: [
    {
      code: "time_outside_window",
      reason: "Requested time is outside the driver window",
      action: "Confirm timing with staff",
    },
  ],
  approved: false,
  lines: [
    {
      code: "I1",
      description: "Rice",
      original: "Rice 2 LB",
      storage: "Dry",
      pack: "12/2 LB",
      category: "Dry",
      quantity: "1",
    },
  ],
};
const tests = [];
const test = (name, run) => tests.push({ name, run });
async function draft(p) {
  await p.getByRole("button", { name: "Draft message", exact: true }).click();
  await p.getByRole("textbox", { name: "Partner draft" }).waitFor();
}
async function approve(p, patched) {
  if (patched) {
    await p.getByRole("checkbox", { name: "I checked the draft facts and recipient" }).check();
    await p.getByRole("button", { name: "Approve this draft", exact: true }).click();
    await p.waitForFunction(() =>
      [...document.querySelectorAll("#modal button")].some(
        (x) => x.textContent === "Copy approved draft" && !x.disabled,
      ),
    );
  }
}
async function forceCopy(p) {
  await p.evaluate(() =>
    [...document.querySelectorAll("#modal button")]
      .find((b) => b.textContent.startsWith("Copy"))
      .dispatchEvent(new MouseEvent("click", { bubbles: true })),
  );
  await p.waitForTimeout(25);
}
const copies = (p) => p.evaluate(() => window.testCopies.length);

test("unreviewed draft copy is blocked in its handler", async ({ p }) => {
  await draft(p);
  await forceCopy(p);
  assert.equal(await copies(p), 0);
});
test("reviewed exact text copies through the existing channel workflow", async ({ p, patched }) => {
  await draft(p);
  await approve(p, patched);
  await forceCopy(p);
  assert.equal(await copies(p), 1);
});
test("editing reviewed text revokes copy permission", async ({ p, patched }) => {
  await draft(p);
  await approve(p, patched);
  await p.getByRole("textbox", { name: "Partner draft" }).fill("Changed message");
  await forceCopy(p);
  assert.equal(await copies(p), 0);
});
test("DOM changes without an input event still fail the content binding", async ({
  p,
  patched,
}) => {
  await draft(p);
  await approve(p, patched);
  await p.evaluate(
    () => (document.querySelector("#modal textarea").value = "Changed without input"),
  );
  await forceCopy(p);
  assert.equal(await copies(p), 0);
});
test("changed server revision blocks a previously reviewed copy", async ({
  p,
  patched,
  server,
}) => {
  await draft(p);
  await approve(p, patched);
  server.revision = "snapshot-2";
  await forceCopy(p);
  assert.equal(await copies(p), 0);
});
test("source outage blocks a previously reviewed copy", async ({ p, patched, server }) => {
  await draft(p);
  await approve(p, patched);
  server.offline = true;
  await forceCopy(p);
  assert.equal(await copies(p), 0);
});
test("revision polling invalidates an open draft modal", async ({ p, patched, server }) => {
  await draft(p);
  await approve(p, patched);
  server.revision = "snapshot-2";
  await p.evaluate(async () => await window.testPoll());
  assert.match(await p.locator("#modal").innerText(), /export changed/i);
  await forceCopy(p);
  assert.equal(await copies(p), 0);
});
test("mismatched draft response revision is rejected", async ({ p, server }) => {
  server.draftRevision = "unmatched";
  await p.getByRole("button", { name: "Draft message", exact: true }).click();
  await p.waitForTimeout(50);
  assert.equal(await p.locator("#modal[open]").count(), 0);
  await p
    .locator("#status")
    .filter({ hasText: /could not be verified/ })
    .waitFor({ timeout: 3000 });
});
test("refresh failure clears stale order search data", async ({ p, server }) => {
  server.offline = true;
  await p.evaluate(async () => await refresh());
  assert.equal(await p.evaluate(() => orders.length), 0);
});
test("held orders never expose an order approval action", async ({ p }) => {
  assert.equal(await p.getByRole("button", { name: /^Approve(?: order review)?$/ }).count(), 0);
});
test("malicious comments render as inert text", async ({ p, server }) => {
  server.order.comment = '<img id="payload" src=x onerror="window.testXss=1">';
  await p.evaluate(async () => await refresh());
  assert.equal(await p.locator("#payload").count(), 0);
  assert.equal(await p.evaluate(() => window.testXss || 0), 0);
});
test("draft and order approval use distinct labels", async ({ p, server }) => {
  server.order.flags = [];
  await p.evaluate(async () => {
    group = 4;
    await refresh();
  });
  assert.equal(
    await p.getByRole("button", { name: "Approve order review", exact: true }).count(),
    1,
  );
  await draft(p);
  assert.equal(await p.getByRole("button", { name: "Approve this draft", exact: true }).count(), 1);
});

(async () => {
  const b = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}),
    args: ["--no-sandbox", "--disable-gpu", "--no-zygote"],
  });
  const report = {
    date: new Date().toISOString(),
    browser: await b.version(),
    baseline,
    scope:
      "Rendered Chromium UI with mocked API, polling clock and clipboard. No live provider or sending integration.",
    original: [],
    candidate: [],
  };
  for (const patched of [false, true]) {
    const html = patched ? candidate : original;
    if (!html) continue;
    for (const spec of tests) {
      const ctx = await b.newContext();
      const p = await ctx.newPage();
      const server = {
        revision: "snapshot-1",
        draftRevision: null,
        offline: false,
        order: structuredClone(sample),
      };
      const pageErrors = [];
      p.on("pageerror", (e) => pageErrors.push(e.message));
      await p.addInitScript(() => {
        window.testCopies = [];
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText: async (text) => window.testCopies.push(text) },
          configurable: true,
        });
        window.setInterval = (callback) => {
          window.testPoll = callback;
          return 1;
        };
      });
      await ctx.route("http://order-guard.test/**", async (route) => {
        const url = new URL(route.request().url());
        let status = 200,
          contentType = "application/json",
          body = "";
        if (url.pathname === "/") {
          body = html;
          contentType = "text/html";
        } else if (server.offline && url.pathname.startsWith("/api/")) {
          status = 503;
          body = JSON.stringify({ error: "Export unavailable" });
        } else if (url.pathname === "/api/orders")
          body = JSON.stringify({ revision: server.revision, orders: [server.order] });
        else if (url.pathname === "/api/revision")
          body = JSON.stringify({ revision: server.revision });
        else if (url.pathname === "/api/draft")
          body = JSON.stringify({
            id: sample.id,
            revision: server.draftRevision || server.revision,
            requiresReview: true,
            source: "Template",
            text: "Please confirm your availability for order SO900430.",
          });
        else {
          status = 404;
          body = "{}";
        }
        await route.fulfill({ status, contentType, body });
      });
      let passed = false,
        error = "";
      try {
        await p.goto("http://order-guard.test/");
        await p.locator("#card h1").waitFor();
        await spec.run({ p, patched, server });
        passed = true;
      } catch (e) {
        error = e.message;
      }
      report[patched ? "candidate" : "original"].push({
        name: spec.name,
        passed,
        ...(error ? { error } : {}),
        ...(pageErrors.length ? { pageErrors } : {}),
      });
      console.log(
        `${patched ? "candidate" : "original"} ${passed ? "PASS" : "FAIL"} ${spec.name}${error ? " :: " + error.split("\n")[0] : ""}`,
      );
      await ctx.close();
    }
  }
  await b.close();
  report.summary = Object.fromEntries(
    ["original", "candidate"].map((k) => [
      k,
      {
        passed: report[k].filter((x) => x.passed).length,
        failed: report[k].filter((x) => !x.passed).length,
        total: report[k].length,
      },
    ]),
  );
  fs.mkdirSync(path.join(root, "audit"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "audit/ui-browser-results.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(report.summary);
  if (report.summary.candidate.failed) process.exitCode = 1;
})().catch((e) => {
  console.error(e);
  process.exitCode = 2;
});
