import { questions, classifyIntent } from "./intent.ts";
import * as CF from "@alchemy.run/cloudflare";
import { Effect, Schema as S } from "effect";
import * as Request from "effect/http/HttpServerRequest";
import * as Response from "effect/http/HttpServerResponse";
import snapshot from "../.local/demo.json";
import { handle, headers } from "./api.ts";
import { OrderApproved, SnapshotChecked, type Store } from "./ledger.ts";

const decode = S.decodeUnknownSync(S.Union([SnapshotChecked, OrderApproved]));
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
            .map((r) => decode(JSON.parse(String(r.body)))),
        append: (e) => {
          sql.exec(
            "INSERT OR IGNORE INTO events(revision,key,body) VALUES(?,?,?)",
            e.revision,
            e._tag === "OrderApproved" ? "approve:" + e.id : "snapshot",
            JSON.stringify(e),
          );
        },
      };
      // Reserve each immutable comment once per snapshot, even across visitors.
      sql.exec(
        "CREATE TABLE IF NOT EXISTS classifications (key TEXT PRIMARY KEY, labels TEXT, attempted INTEGER, attempts INTEGER)",
      );
      return {
        reserve: (key: string) =>
          Effect.sync(() => {
            const found = sql
              .exec("SELECT labels,attempted,attempts FROM classifications WHERE key=?", key)
              .toArray()[0];
            if (found) {
              if (
                !["failed", "pending"].includes(String(found.labels)) ||
                Number(found.attempts) >= 3 ||
                Date.now() - Number(found.attempted) < 30000
              )
                return String(found.labels);
              sql.exec(
                "UPDATE classifications SET labels='pending',attempted=?,attempts=attempts+1 WHERE key=?",
                Date.now(),
                key,
              );
            } else
              sql.exec("INSERT INTO classifications VALUES (?,?,?,1)", key, "pending", Date.now());
            return "new";
          }),
        save: (key: string, labels: string) =>
          Effect.sync(() => {
            sql.exec("UPDATE classifications SET labels=? WHERE key=?", labels, key);
          }),
        request: (method: string, path: string, body: string) =>
          Effect.promise(() => handle(snapshot, store, method, path, JSON.parse(body))),
      };
    }),
  ),
) {}

export default class OrderGuard extends CF.Worker<OrderGuard>()(
  "OrderGuard",
  {
    main: import.meta.url,
    assets: "./public",
    dev: { port: 4320 },
  },
  Effect.gen(function* () {
    const reviews = yield* Reviews;
    const ai = yield* CF.Workers.AI();
    return {
      fetch: Effect.gen(function* () {
        const req = yield* Request.HttpServerRequest;
        const path = req.url.split("?")[0];
        if (req.method === "GET" && path.startsWith("/api/intent/")) {
          const order = snapshot.orders.find((o) => path === "/api/intent/" + o.id);
          if (!order?.comment) return Response.empty({ status: 404 });
          const db = reviews.getByName("demo");
          const key = "v3:" + snapshot.revision + ":" + order.comment;
          let cached = yield* db.reserve(key);
          if (cached === "new") {
            const binding = yield* ai.raw;
            // The pinned workers-types catalog predates Clef-2.
            const runner = binding as unknown as {
              run: (model: string, input: ReturnType<typeof questions>) => Promise<unknown>;
            };
            cached = yield* Effect.tryPromise(async () =>
              JSON.stringify(
                classifyIntent(await runner.run("@cf/cloudflare/clef-2", questions(order.comment))),
              ),
            ).pipe(
              Effect.timeout("10 seconds"),
              Effect.catch(() => Effect.succeed("failed")),
            );
            yield* db.save(key, cached);
          }
          if (cached === "pending" || cached === "failed")
            return Response.empty({ status: cached === "pending" ? 202 : 503 });
          return Response.text(cached, {
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }
        let body = "null";
        if (req.method === "POST") {
          if (!req.headers["content-type"]?.startsWith("application/json"))
            return Response.empty({ status: 415 });
          const data = yield* req.json.pipe(Effect.catch(() => Effect.succeed(null)));
          body = JSON.stringify(data);
          if (body.length > 4096) return Response.empty({ status: 413 });
        }
        const reply = yield* reviews.getByName("demo").request(req.method, path, body);
        return Response.text(reply.content, { status: reply.status, headers: headers(reply.csv) });
      }),
    };
  }).pipe(Effect.provide(CF.Workers.AIBinding)),
) {}
