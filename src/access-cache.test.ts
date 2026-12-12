import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { assetCacheControl, demoEmail, etagMatches, protect } from "./access.ts";
import { ensureOnce, ensureStaff } from "./staff.ts";
import { staticRoute } from "./routes.ts";

test("assetCacheControl never stores HTML and revalidates every other asset", () => {
  assert.equal(assetCacheControl("text/html; charset=utf-8"), "private, no-store");
  assert.equal(assetCacheControl("text/css; charset=utf-8"), "private, no-cache");
  assert.equal(assetCacheControl("text/javascript; charset=utf-8"), "private, no-cache");
  assert.equal(assetCacheControl("image/jpeg"), "private, no-cache");
});

test("etagMatches implements RFC 7232 weak comparison", () => {
  const etag = '"abc123"';
  assert.equal(etagMatches('"abc123"', etag), true);
  assert.equal(etagMatches('W/"abc123"', etag), true);
  assert.equal(etagMatches('"abc123"', 'W/"abc123"'), true);
  assert.equal(etagMatches('"other"', etag), false);
  assert.equal(etagMatches('"other", "abc123"', etag), true);
  assert.equal(etagMatches("*", etag), true);
  assert.equal(etagMatches(undefined, etag), false);
  assert.equal(etagMatches('"abc123"', ""), false);
});

test("ensureOnce dedupes concurrent callers into a single run", async () => {
  let started = 0;
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const reconcile = ensureOnce();
  const once = () =>
    reconcile(async () => {
      started += 1;
      await gate;
    });
  const calls = [once(), once(), once()];
  assert.equal(started, 1);
  assert.ok(release, "the gate exposes its resolver");
  release();
  await Promise.all(calls);
  assert.equal(started, 1);
});

test("ensureOnce retries after a failure and caches a successful run", async () => {
  let runs = 0;
  const reconcile = ensureOnce();
  const once = () =>
    reconcile(async () => {
      runs += 1;
      if (runs === 1) throw new Error("boom");
    });
  await assert.rejects(once());
  assert.equal(runs, 1);
  await once();
  assert.equal(runs, 2);
  await once();
  await once();
  assert.equal(runs, 2);
});

const random = () => randomBytes(32).toString("base64url");

test("gated chunks are protected, no-cache, and rotation revokes sessions", async (t) => {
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
  const login = (password: string) =>
    auth.api.signInEmail({ body: { email: demoEmail, password }, asResponse: true });

  // A content-hashed shared chunk is a gated JS asset: unauthenticated requests
  // are denied, signed-in requests pass, and it revalidates (no-store only for
  // HTML), never caching partner/order data.
  const chunk = "/chunks/chunk-ABC12345.js";
  const chunkRoute = staticRoute(chunk);
  assert.ok(chunkRoute);
  if (!("type" in chunkRoute) || !chunkRoute.type) throw new Error("chunk must resolve to a file");
  assert.match(chunkRoute.type, /javascript/);
  assert.equal(protect(chunk, false)?.status, 401);
  assert.equal(protect(chunk, true), undefined);
  assert.equal(assetCacheControl(chunkRoute.type), "private, no-cache");

  const first = random(),
    second = random();
  await seed(first);
  const signedIn = await login(first);
  assert.equal(signedIn.status, 200);
  const cookie = signedIn.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie);
  const session = () => auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.equal((await session())?.user.email, demoEmail);

  // The single-flight reconcile preserves rotation-before-accepting-session: a
  // password change revokes the previously issued session.
  await ensureOnce()(() => seed(second));
  assert.equal(await session(), null);
  assert.equal((await login(first)).status, 401);
  assert.equal((await login(second)).status, 200);
});
