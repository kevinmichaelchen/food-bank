import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Option, Predicate, Schema as S } from "effect";
import { assetCacheControl, authPath, etagMatches, protect, returnPath } from "../src/access.ts";
import { localAuth } from "./local-auth.ts";
import { staticRoute } from "../src/routes.ts";
import { handle, headers } from "../src/api.ts";
import { OrderApproved, SnapshotChecked, ledger, type Store } from "../src/ledger.ts";
import type { Snapshot } from "../src/ingest.ts";
import { clef, draft } from "./ai.ts";
import { localCredentials } from "./auth-secrets.ts";
import { syntheticSource, source, digest, evaluate, toJson } from "./snapshot.ts";

const port = Number(process.env.PORT ?? 4317);
const dir = process.env.ORDER_GUARD_DIR || "sample";
const { password, syntheticOnly } = localCredentials();
const readOrders = syntheticOnly ? syntheticSource : () => source(dir);
const model = clef();
mkdirSync(".local", { recursive: true, mode: 0o700 });
const auth = await localAuth(port, password);
const db = new DatabaseSync(".local/reviews.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY, revision TEXT, key TEXT, body TEXT, UNIQUE(revision,key))",
);
const decode = S.decodeUnknownSync(S.fromJsonString(S.Union([SnapshotChecked, OrderApproved])));
const previousSnapshot = S.decodeUnknownOption(S.Struct({ revision: S.String }));
const requestJson = S.decodeUnknownOption(S.fromJsonString(S.Unknown));
const store: Store = {
  list: (revision) =>
    db
      .prepare("SELECT body FROM events WHERE revision=? ORDER BY seq")
      .all(revision)
      .map((row) => decode(String(row.body))),
  append: (event) => {
    db.prepare("INSERT OR IGNORE INTO events(revision,key,body) VALUES(?,?,?)").run(
      event.revision,
      Predicate.isTagged(event, "OrderApproved") ? "approve:" + event.id : "snapshot",
      toJson(event),
    );
  },
};
let active: Snapshot | undefined;
let signature = "",
  busy = false;
async function refresh() {
  if (busy) return;
  busy = true;
  try {
    const csv = readOrders();
    const hash = digest(csv);
    if (signature === hash) return;
    active = undefined;
    signature = hash;
    const orders = await evaluate(csv, model);
    if (hash !== digest(readOrders())) {
      signature = "";
      return;
    }
    const fingerprint = digest({ hash, orders });
    const prev = Option.getOrUndefined(
      previousSnapshot(
        db
          .prepare("SELECT revision FROM events WHERE key='snapshot' ORDER BY seq DESC LIMIT 1")
          .get(),
      ),
    )?.revision;
    const revision = prev?.startsWith(fingerprint + ".")
      ? prev
      : fingerprint + "." + crypto.randomUUID();
    const snapshot = { revision, orders };
    ledger(snapshot, store);
    active = snapshot;
    console.log(
      "Checked",
      orders.length,
      "orders.",
      orders.filter((o) => o.flags.length).length,
      "held or awaiting schedule.",
    );
  } catch (error) {
    signature = "";
    active = undefined;
    console.error(
      "Export unavailable. Approval paused.",
      error instanceof Error ? error.message : "Invalid snapshot",
    );
  } finally {
    busy = false;
  }
}
await refresh();
setInterval(() => {
  void refresh().catch(() => {
    active = undefined;
    signature = "";
  });
}, 2000).unref();

async function serve(req: IncomingMessage, res: ServerResponse) {
  try {
    res.setHeader("cache-control", "private, no-store");
    const host = req.headers.host;
    if (
      !["127.0.0.1:" + port, "localhost:" + port].includes(host ?? "") ||
      (req.headers.origin && req.headers.origin !== "http://" + host)
    ) {
      res.writeHead(403).end();
      return;
    }
    const path = req.url?.split("?")[0] ?? "";
    if (path === "/api/auth" || path.startsWith("/api/auth/")) {
      res.setHeader("cache-control", "no-store");
      if (authPath(path, req.method ?? "")) await auth.handle(req, res);
      else res.writeHead(404).end();
      return;
    }
    const search = req.url?.slice(path.length) ?? "";
    // Public paths skip the Better Auth session lookup entirely, even with a
    // cookie present, before any gated request runs `signedIn`.
    const denied = protect(path, false, search)
      ? protect(path, await auth.signedIn(req.headers), search)
      : undefined;
    if (denied) {
      res.setHeader("cache-control", "no-store");
      if (denied.location) res.setHeader("location", denied.location);
      res.writeHead(denied.status).end();
      return;
    }
    const asset = (req.method === "GET" || req.method === "HEAD") && staticRoute(path);
    if (asset) {
      if (asset.location) {
        res
          .writeHead(302, {
            location: returnPath(asset.location, search),
            "cache-control": "no-store",
          })
          .end();
        return;
      }
      if (!asset.type) {
        res.writeHead(404).end();
        return;
      }
      try {
        const content = await readFile("public" + asset.file);
        const policy = assetCacheControl(asset.type);
        if (policy === "private, no-store") {
          res
            .writeHead(200, { "content-type": asset.type, "content-length": content.length })
            .end(req.method === "HEAD" ? undefined : content);
          return;
        }
        const etag = '"' + createHash("sha256").update(content).digest("base64url") + '"';
        const responseHeaders = {
          "content-type": asset.type,
          etag,
          "cache-control": policy,
          "content-length": content.length,
        };
        if (etagMatches(req.headers["if-none-match"], etag)) {
          res.writeHead(304, responseHeaders).end();
          return;
        }
        res.writeHead(200, responseHeaders).end(req.method === "HEAD" ? undefined : content);
      } catch {
        res.writeHead(404).end();
      }
      return;
    }
    if (!path.startsWith("/api/")) {
      res.writeHead(404).end();
      return;
    }
    if (path === "/api/rescue-ai") {
      res.writeHead(req.method === "GET" ? 200 : 503, headers()).end(toJson({ available: false }));
      return;
    }
    let body: unknown;
    if (req.method === "POST") {
      if (!req.headers["content-type"]?.startsWith("application/json")) {
        res.writeHead(415).end();
        return;
      }
      let raw = "";
      for await (const piece of req) {
        raw += piece;
        if (raw.length > 4096) {
          res.writeHead(413).end();
          return;
        }
      }
      const parsed = requestJson(raw);
      if (Option.isNone(parsed)) {
        res.writeHead(400).end();
        return;
      }
      body = parsed.value;
    }
    await refresh();
    if (!active) {
      res
        .writeHead(503, headers())
        .end(toJson({ error: "Waiting for a complete, valid export. Refresh shortly." }));
      return;
    }
    const result = await handle(active, store, req.method ?? "", path, body, draft);
    res.writeHead(result.status, headers(result.csv)).end(result.content);
  } catch {
    res.writeHead(500, headers()).end(toJson({ error: "Review unavailable" }));
  }
}

createServer((req, res) => {
  void serve(req, res).catch(() => res.destroy());
}).listen(port, "127.0.0.1", () => console.log("pantree http://127.0.0.1:" + port));
