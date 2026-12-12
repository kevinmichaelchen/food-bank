import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { authPath, demoEmail, protect } from "./access.ts";
import { assets, pages } from "./routes.ts";
import { ensureStaff } from "./staff.ts";

test("Worker and Node require a session for pages, aliases, data bundles and APIs", () => {
  assert.equal(assets.runWorkerFirst, true);
  for (const [path, file] of Object.entries(pages)) {
    if (path === "/login") continue;
    for (const entry of path === "/" ? [path, file] : [path, path + "/", file]) {
      assert.deepEqual(protect(entry, false), {
        status: 302,
        location: "/login?next=" + encodeURIComponent(path),
      });
      assert.equal(protect(entry, true), undefined);
    }
  }
  for (const path of [
    "/api/attention",
    "/api/revision",
    "/api/orders",
    "/api/holds.csv",
    "/api/intent/SO900430",
    "/api/draft",
    "/api/approve",
    "/rescue.js",
    "/home.js",
    "/review.js",
    "/replay.js",
    "/sidebar.js",
  ]) {
    assert.equal(protect(path, false)?.status, 401);
    assert.equal(protect(path, true), undefined);
  }
  for (const path of [
    "/login",
    "/login.html",
    "/login.css",
    "/session.js",
    "/app.css",
    "/components.css",
  ])
    assert.equal(protect(path, false), undefined);
  assert.equal(protect("//example.com", false)?.status, 404);
});

test("only sign-in, sign-out and session lookup reach Better Auth over HTTP", () => {
  assert.equal(authPath("/api/auth/get-session", "GET"), true);
  for (const path of ["sign-in/email", "sign-out"]) {
    assert.equal(authPath("/api/auth/" + path, "POST"), true);
    assert.equal(authPath("/api/auth/" + path, "GET"), false);
  }
  for (const path of [
    "sign-up/email",
    "change-password",
    "update-user",
    "delete-user",
    "get-session",
    "sign-in/email/",
  ])
    assert.equal(authPath("/api/auth/" + path, "POST"), false);
});

const random = () => randomBytes(32).toString("base64url");

test("seeding the single local account preserves sessions on restart and revokes them on password rotation", async (t) => {
  const database = new DatabaseSync(":memory:");
  t.after(() => database.close());
  const options = {
    database,
    baseURL: "http://127.0.0.1:4317",
    secret: random(),
    logger: { disabled: true },
    emailAndPassword: { enabled: true, autoSignIn: false },
  };
  await (await getMigrations(options)).runMigrations();
  const auth = betterAuth(options);
  const seed = async (password: string) =>
    ensureStaff(await auth.$context, password, (body) => auth.api.signUpEmail({ body }));
  const login = async (password: string) =>
    auth.api.signInEmail({ body: { email: demoEmail, password }, asResponse: true });
  const first = random(),
    second = random();
  await seed(first);
  const signedIn = await login(first);
  assert.equal(signedIn.status, 200);
  const cookie = signedIn.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie);
  const session = () => auth.api.getSession({ headers: new Headers({ cookie }) });
  await seed(first);
  assert.equal((await session())?.user.email, demoEmail);
  await seed(second);
  assert.equal(await session(), null);
  assert.equal((await login(first)).status, 401);
  assert.equal((await login(second)).status, 200);
});

test("login preserves only workflow search or food identity, including aliases", async () => {
  const { safeNext } = await import("./session.ts");
  const q = new URLSearchParams({ q: 'town:"The Woodlands" milk & rice + #1' }).toString();
  for (const [path, query, expected] of [
    ["/index.html", q, "/orders?" + q],
    ["/rescue/", q, "/rescue?" + q],
    ["/food", "item=D2001", "/food?item=D2001"],
    ["/food", "category=Fresh+Produce", "/food?category=Fresh+Produce"],
    ["/orders", "q=a&q=b", "/orders"],
    ["/orders", "q=a%0Ab", "/orders"],
    ["/rescue", "q=" + "a".repeat(2049), "/rescue"],
    ["/replay", q, "/replay"],
  ]) {
    const search = "?" + query + "&password=secret&draft=private&next=//example.org";
    const redirect = protect(path, false, search)?.location;
    assert.equal(redirect, "/login?next=" + encodeURIComponent(expected));
    assert.equal(safeNext(redirect.slice(6)), expected);
    assert.equal(
      safeNext("?next=" + encodeURIComponent(expected.split("?")[0] + search)),
      expected,
    );
  }
  assert.equal(safeNext("?next=/orders&next=/rescue"), "/");
});
