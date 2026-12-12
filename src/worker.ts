import type { Ai as WorkersAi } from "@cloudflare/workers-types";
import type { Data } from "./rescue.ts";
import { DistributionRow, PalletRow, PartnerRow, StopRow } from "./exports.ts";
import {
  addTotal,
  budgetTable,
  reserveAttempt,
  rescueGateway,
  suggestRescue,
} from "./rescue-ai.ts";
import { legacyOrigin, publicHost, publicOrigin } from "./public-origin.ts";
import { assets, staticRoute } from "./routes.ts";
import { ensureOnce, ensureStaff } from "./staff.ts";
import {
  assetCacheControl,
  etagMatches,
  authPath,
  protect,
  demoEmail,
  returnPath,
} from "./access.ts";
import { BetterAuth } from "@alchemy.run/better-auth";
import { CloudflareD1 } from "@alchemy.run/better-auth/CloudflareD1";
import { ALCHEMY_DEV, Stage } from "alchemy";
import { WorkerEnvironment } from "alchemy/Workers/WorkerEnvironment";
import { Redacted } from "effect";
import { questions, classifyIntent } from "./intent.ts";
import * as CF from "@alchemy.run/cloudflare";
import { Clock, Effect, Layer, Option, Predicate, Schema as S } from "effect";
import * as Request from "effect/http/HttpServerRequest";
import * as Response from "effect/http/HttpServerResponse";
import type { Snapshot } from "./ingest.ts";
import { handle, headers } from "./api.ts";
import { OrderApproved, SnapshotChecked, type Store } from "./ledger.ts";

class RescueAiError extends S.TaggedError<RescueAiError, { readonly brand: unique symbol }>()(
  "RescueAiError",
  { cause: S.Defect() },
) {}
class IntentClassificationError extends S.TaggedError<
  IntentClassificationError,
  { readonly brand: unique symbol }
>()("IntentClassificationError", { cause: S.Defect() }) {}

const readString = S.decodeUnknownOption(S.String);
const stringOr = (value: Option.Option<string>) => Option.getOrElse(value, () => "");

declare global {
  // Alchemy types `ai.raw` with the ambient Workers `Ai` class. This program
  // keeps the DOM lib instead of the ambient Workers globals, so name the same
  // class from the module build of the pinned workers-types.
  type Ai = WorkersAi;
}

// The bundled exports written by scripts/bundle.ts. Mirrors `Snapshot` from
// ingest.ts; assigning the decoded value to `Snapshot` keeps the two in step.
const ReviewedLine = S.Struct({
  code: S.String,
  description: S.String,
  original: S.String,
  category: S.String,
  pack: S.String,
  contentsUnknown: S.Boolean,
  storage: S.String,
  ordered: S.String,
  stage: S.Literals(["added", "picked", "released", "ordered"]),
  quantity: S.String,
  overLimit: S.String,
});
const ReviewedOrder = S.Struct({
  id: S.String,
  partner: S.String,
  date: S.String,
  mode: S.String,
  time: S.String,
  window: S.String,
  comment: S.String,
  status: S.String,
  flags: S.mutable(S.Array(S.Struct({ code: S.String, reason: S.String, action: S.String }))),
  lines: S.mutable(S.Array(ReviewedLine)),
});
const DemoSnapshot = S.Struct({ revision: S.String, orders: S.mutable(S.Array(ReviewedOrder)) });
const RescueData = S.Struct({
  pallets: S.Array(PalletRow),
  partners: S.Array(PartnerRow),
  calendar: S.Array(DistributionRow),
  deliveries: S.Array(StopRow),
});
// The Worker bundles `.local/*.json` as Text; other loaders yield the parsed
// object. Either form must decode, and a mismatch throws (fails closed).
const decodeDemoSnapshot = S.decodeUnknownSync(
  S.Union([S.fromJsonString(DemoSnapshot), DemoSnapshot]),
);
const decodeRescueData = S.decodeUnknownSync(S.Union([S.fromJsonString(RescueData), RescueData]));

let demoSnapshot: Snapshot | undefined;
async function loadSnapshot(): Promise<Snapshot> {
  if (!demoSnapshot) {
    const mod = await import("../.local/demo.json");
    demoSnapshot = decodeDemoSnapshot(mod.default);
  }
  return demoSnapshot;
}

let rescueData: Data | undefined;
async function loadRescueSnapshot(): Promise<Data> {
  if (!rescueData) {
    const mod = await import("../.local/rescue.json");
    rescueData = decodeRescueData(mod.default);
  }
  return rescueData;
}

const Entry = S.fromJsonString(S.Union([SnapshotChecked, OrderApproved]));
const decodeRow = S.decodeUnknownSync(S.Struct({ body: Entry }));
const encodeEntry = S.encodeSync(Entry);
const decodeClassification = S.decodeUnknownSync(
  S.Struct({ labels: S.String, attempted: S.Finite, attempts: S.Finite }),
);
export class Reviews extends CF.DurableObject<Reviews>()(
  "Reviews",
  Effect.succeed(
    Effect.gen(function* () {
      const state = yield* CF.DurableObjectState;
      const sql = state.storage.sql.raw;
      sql.exec(
        "CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY, revision TEXT, key TEXT, body TEXT, UNIQUE(revision,key))",
      );
      const store: Store = {
        list: (revision) =>
          sql
            .exec("SELECT body FROM events WHERE revision=? ORDER BY seq", revision)
            .toArray()
            .map((r) => decodeRow(r).body),
        append: (e) => {
          sql.exec(
            "INSERT OR IGNORE INTO events(revision,key,body) VALUES(?,?,?)",
            e.revision,
            Predicate.isTagged(e, "OrderApproved") ? "approve:" + e.id : "snapshot",
            encodeEntry(e),
          );
        },
      };
      // Reserve each immutable comment once per snapshot, even across visitors.
      sql.exec(
        "CREATE TABLE IF NOT EXISTS classifications (key TEXT PRIMARY KEY, labels TEXT, attempted INTEGER, attempts INTEGER)",
      );
      sql.exec(budgetTable);
      if (
        !sql
          .exec("PRAGMA table_info(rescue_budget)")
          .toArray()
          .some((column) => column.name === "total")
      )
        sql.exec(addTotal);
      return {
        reserveRescue: () =>
          Effect.map(
            Clock.currentTimeMillis,
            (now) =>
              sql.exec(reserveAttempt, Math.floor(now / 86400000), now).toArray().length === 1,
          ),
        reserve: (key: string) =>
          Effect.map(Clock.currentTimeMillis, (now) => {
            const found = sql
              .exec("SELECT labels,attempted,attempts FROM classifications WHERE key=?", key)
              .toArray()[0];
            if (found) {
              const { labels, attempted, attempts } = decodeClassification(found);
              if (
                !["failed", "pending"].includes(labels) ||
                attempts >= 3 ||
                now - attempted < 30000
              )
                return labels;
              sql.exec(
                "UPDATE classifications SET labels='pending',attempted=?,attempts=attempts+1 WHERE key=?",
                now,
                key,
              );
            } else sql.exec("INSERT INTO classifications VALUES (?,?,?,1)", key, "pending", now);
            return "new";
          }),
        save: (key: string, labels: string) =>
          Effect.sync(() => {
            sql.exec("UPDATE classifications SET labels=? WHERE key=?", labels, key);
          }),
        request: (method: string, path: string, body: string) =>
          Effect.promise(async () =>
            handle(await loadSnapshot(), store, method, path, JSON.parse(body)),
          ),
      };
    }),
  ),
) {}

const authDb = CF.D1.Database("AuthDb");
const localOrigin = "http://127.0.0.1:4320";
const origins = [localOrigin, "http://localhost:4320"];

export default class OrderGuard extends CF.Worker<OrderGuard>()(
  "OrderGuard",
  Effect.gen(function* () {
    let gateway = "";
    let password = "";
    let origin = "";
    // oxlint-disable-next-line no-underscore-dangle -- Alchemy removes provisioning code from the Worker bundle.
    if (!globalThis.__ALCHEMY_RUNTIME__) {
      gateway = rescueGateway(process.env, yield* ALCHEMY_DEV);
      if ((yield* ALCHEMY_DEV) && (yield* Stage) === "demo") {
        const { demoPassword } = yield* Effect.promise(() => import("../scripts/auth-secrets.ts"));
        password = demoPassword();
        origin = localOrigin;
      } else if (!(yield* ALCHEMY_DEV) && (yield* Stage) === "public") {
        const { publicAuth } = yield* Effect.promise(() => import("../scripts/public-auth.ts"));
        const settings = publicAuth();
        if (!settings)
          return yield* Effect.die(new Error("Invalid public desk settings. See AUTH.md."));
        ({ origin, password } = settings);
      } else {
        return yield* Effect.die(new Error("Use demo for local dev or public for Cloudflare."));
      }
    }
    return {
      main: import.meta.url,
      assets,
      rules: [{ type: "Text", globs: ["../.local/*.json"] }],
      ...(origin === publicOrigin ? { domain: publicHost, workersDev: true } : {}),
      compatibility: { flags: ["nodejs_compat"] },
      dev: { port: 4320 },
      env: {
        RESCUE_GATEWAY: gateway,
        DESK_ORIGIN: origin,
        STAFF_PASSWORD: Redacted.make(password),
      },
    };
  }),
  Effect.gen(function* () {
    const baseURL = process.env.DESK_ORIGIN || localOrigin;
    const trustedOrigins = baseURL === localOrigin ? origins : [baseURL];
    const auth = yield* BetterAuth({
      baseURL,
      trustedOrigins,
      advanced: { cookiePrefix: "desk-worker" },
      emailAndPassword: { enabled: true, autoSignIn: false },
    });
    // Worker bindings are immutable per deployment. Retry failed setup on the next request.
    let staffReady = false;
    const reconcile = ensureOnce();
    const reviews = yield* Reviews;
    const ai = yield* CF.Workers.AI();
    return {
      fetch: Effect.gen(function* () {
        const req = yield* Request.HttpServerRequest;
        const path = req.url.split("?")[0];
        const env = yield* WorkerEnvironment;
        const { origin, pathname, search } = new URL(req.originalUrl, baseURL);
        const noStore = { "cache-control": "private, no-store" };
        const staffPassword = stringOr(readString(env.STAFF_PASSWORD));
        if (
          baseURL === publicOrigin &&
          env.DESK_ORIGIN === baseURL &&
          origin === legacyOrigin &&
          req.headers.host === new URL(legacyOrigin).host &&
          (req.method === "GET" || req.method === "HEAD") &&
          !pathname.startsWith("/api/")
        )
          return Response.empty({
            status: 302,
            headers: { ...noStore, location: publicOrigin + pathname + search },
          });
        if (
          !staffPassword ||
          env.DESK_ORIGIN !== baseURL ||
          !trustedOrigins.includes(origin) ||
          req.headers.host !== new URL(origin).host ||
          (req.headers.origin && req.headers.origin !== origin)
        )
          return Response.empty({ status: 403, headers: noStore });
        const sessionEndpoint = authPath(path, req.method);
        // `protect` with an unsigned session returns a deny object for every
        // gated path and `undefined` for public ones. Public assets skip the
        // session lookup (and the ensureStaff reconcile) entirely, even when a
        // cookie is present.
        const gated = protect(path, false, search);
        // Reconcile before accepting even a previously issued session, but only
        // on requests that actually read the session. Concurrent cold-start
        // requests share one in-flight reconcile; a failed reconcile is retried
        // by the next request.
        if (!staffReady && (sessionEndpoint || (gated && req.headers.cookie))) {
          // Only this internal call can register the predetermined demo account.
          const instance = yield* auth.auth;
          yield* Effect.promise(() =>
            reconcile(async () => {
              await ensureStaff(await instance.$context, staffPassword, (body) =>
                instance.api.signUpEmail({ body }),
              );
            }),
          );
          staffReady = true;
        }
        if (sessionEndpoint) return Response.setHeaders(yield* auth.fetch, noStore);
        if (path.startsWith("/api/auth/")) return Response.empty({ status: 404, headers: noStore });
        if (gated) {
          const session = yield* auth.getSession().pipe(Effect.orElseSucceed(() => null));
          const denied = protect(path, session?.user.email === demoEmail, search);
          if (denied)
            return Response.empty({
              status: denied.status,
              headers: {
                ...noStore,
                ...(denied.location ? { location: denied.location } : {}),
              },
            });
        }
        if (!path.startsWith("/api/")) {
          const route = staticRoute(path);
          if (!route || !["GET", "HEAD"].includes(req.method))
            return Response.empty({ status: 404, headers: noStore });
          if ("location" in route)
            return Response.empty({
              status: 302,
              headers: { ...noStore, location: returnPath(route.location, search) },
            });
          if (!route.type) return Response.empty({ status: 404, headers: noStore });
          // Forward `If-None-Match` so a revalidation skips the body while the
          // asset's ETag is preserved. Auth already ran above for gated paths;
          // HTML and auth stay no-store, everything else revalidates.
          const policy = assetCacheControl(route.type);
          const conditional =
            policy === "private, no-cache" ? req.headers["if-none-match"] : undefined;
          const asset = yield* Effect.promise<Response>(() =>
            env.ASSETS.fetch(origin + route.file, {
              method: req.method,
              headers: conditional ? { "if-none-match": conditional } : undefined,
            }),
          );
          if (asset.status !== 200 && asset.status !== 304)
            return Response.empty({ status: asset.status, headers: noStore });
          const etag = policy === "private, no-cache" && asset.headers.get("etag");
          const assetHeaders = {
            "content-type": route.type,
            ...(etag ? { etag } : {}),
            "cache-control": policy,
          };
          if (asset.status === 304 || (etag && etagMatches(conditional, etag)))
            return Response.empty({ status: 304, headers: assetHeaders });
          return Response.fromWeb(
            new globalThis.Response(asset.body, { status: asset.status, headers: assetHeaders }),
          );
        }
        if (path === "/api/rescue-ai") {
          const gateway = stringOr(readString(env.RESCUE_GATEWAY));
          if (req.method === "GET")
            return Response.jsonUnsafe({ available: !!gateway }, { headers: noStore });
          if (req.method !== "POST") return Response.empty({ status: 405, headers: noStore });
          if (!gateway)
            return Response.jsonUnsafe({ error: "unavailable" }, { status: 503, headers: noStore });
          if (req.headers.origin !== origin)
            return Response.empty({ status: 403, headers: noStore });
          if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json")
            return Response.empty({ status: 415, headers: noStore });
          const length = Number(req.headers["content-length"]);
          if (!Number.isSafeInteger(length) || length < 1 || length > 4096)
            return Response.empty({ status: 413, headers: noStore });
          const input = yield* req.json.pipe(Effect.orElseSucceed(() => null));
          const binding: unknown = yield* ai.raw;
          const db = reviews.getByName("demo");
          const services = yield* Effect.context();
          const result = yield* Effect.tryPromise({
            try: async () =>
              suggestRescue(
                await loadRescueSnapshot(),
                input,
                gateway,
                () => Effect.runPromiseWith(services)(db.reserveRescue()),
                binding,
              ),
            catch: (cause) => new RescueAiError({ cause }),
          }).pipe(Effect.orElseSucceed(() => ({ status: 503, error: "internal" })));
          if (result.error)
            return Response.jsonUnsafe(
              { error: result.error },
              { status: result.status, headers: noStore },
            );
          return "text" in result && result.text
            ? Response.jsonUnsafe(
                { text: result.text, source: result.source, model: result.model },
                { headers: noStore },
              )
            : Response.empty({ status: result.status, headers: noStore });
        }
        if (req.method === "GET" && path.startsWith("/api/intent/")) {
          const current = yield* Effect.promise(loadSnapshot);
          const order = current.orders.find((o) => path === "/api/intent/" + o.id);
          if (!order?.comment) return Response.empty({ status: 404, headers: noStore });
          const db = reviews.getByName("demo");
          const key = "v3:" + current.revision + ":" + order.comment;
          let cached = yield* db.reserve(key);
          if (cached === "new") {
            // The pinned workers-types catalog predates Clef-2, so `run` takes
            // its unknown-model overload and the answer is decoded below.
            const binding = yield* ai.raw;
            cached = yield* Effect.tryPromise({
              try: async () =>
                JSON.stringify(
                  classifyIntent(
                    await binding.run("@cf/cloudflare/clef-2", questions(order.comment)),
                  ),
                ),
              catch: (cause) => new IntentClassificationError({ cause }),
            }).pipe(
              Effect.timeout("10 seconds"),
              Effect.orElseSucceed(() => "failed"),
            );
            yield* db.save(key, cached);
          }
          if (cached === "pending" || cached === "failed")
            return Response.empty({
              status: cached === "pending" ? 202 : 503,
              headers: noStore,
            });
          return Response.text(cached, {
            headers: { ...noStore, "content-type": "application/json" },
          });
        }
        let body = "null";
        if (req.method === "POST") {
          if (!req.headers["content-type"]?.startsWith("application/json"))
            return Response.empty({ status: 415, headers: noStore });
          const data = yield* req.json.pipe(Effect.orElseSucceed(() => null));
          body = JSON.stringify(data);
          if (body.length > 4096) return Response.empty({ status: 413, headers: noStore });
        }
        const reply = yield* reviews.getByName("demo").request(req.method, path, body);
        return Response.text(reply.content, { status: reply.status, headers: headers(reply.csv) });
      }),
    };
  }).pipe(Effect.provide(Layer.merge(CF.Workers.AIBinding, CloudflareD1(authDb)))),
) {}
