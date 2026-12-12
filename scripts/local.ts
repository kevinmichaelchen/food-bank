import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Schema as S } from "effect";
import { handle, headers } from "../src/api.ts";
import { OrderApproved, SnapshotChecked, ledger, type Store } from "../src/ledger.ts";
import type { Snapshot } from "../src/ingest.ts";
import { clef, draft } from "./ai.ts";
import { source, digest, evaluate } from "./snapshot.ts";

const port = Number(process.env.PORT ?? 4317);
const dir = process.env.ORDER_GUARD_DIR || "sample";
const model = clef();
mkdirSync(".local", { recursive: true });
const db = new DatabaseSync(".local/reviews.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY, revision TEXT, key TEXT, body TEXT, UNIQUE(revision,key))",
);
const decode = S.decodeUnknownSync(S.Union([SnapshotChecked, OrderApproved]));
const store: Store = {
  list: (revision) =>
    db
      .prepare("SELECT body FROM events WHERE revision=? ORDER BY seq")
      .all(revision)
      .map((row) => decode(JSON.parse(String(row.body)))),
  append: (event) => {
    db.prepare("INSERT OR IGNORE INTO events(revision,key,body) VALUES(?,?,?)").run(
      event.revision,
      event._tag === "OrderApproved" ? "approve:" + event.id : "snapshot",
      JSON.stringify(event),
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
    const csv = source(dir);
    const hash = digest(csv);
    if (signature === hash) return;
    active = undefined;
    signature = hash;
    const orders = await evaluate(csv, model);
    if (hash !== digest(source(dir))) {
      signature = "";
      return;
    }
    const fingerprint = digest({ hash, orders });
    const prev = db
      .prepare("SELECT revision FROM events WHERE key='snapshot' ORDER BY seq DESC LIMIT 1")
      .get();
    const revision =
      typeof prev?.revision === "string" && prev.revision.startsWith(fingerprint + ".")
        ? prev.revision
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
setInterval(refresh, 2000).unref();
createServer(async (req, res) => {
  try {
    const host = req.headers.host;
    if (
      !["127.0.0.1:" + port, "localhost:" + port].includes(host ?? "") ||
      (req.headers.origin && req.headers.origin !== "http://" + host)
    ) {
      res.writeHead(403).end();
      return;
    }
    const path = req.url?.split("?")[0] ?? "";
    if (req.method === "GET" && /^\/food\/[a-z-]+\.jpg$/.test(path)) {
      res.writeHead(200, { "Content-Type": "image/jpeg" }).end(readFileSync("public" + path));
      return;
    }
    if (path === "/" && req.method === "GET") {
      res
        .writeHead(200, { "Content-Type": "text/html; charset=utf-8", "cache-control": "no-store" })
        .end(readFileSync("public/index.html"));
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
      try {
        body = JSON.parse(raw);
      } catch {
        res.writeHead(400).end();
        return;
      }
    }
    await refresh();
    if (!active) {
      res
        .writeHead(503, headers())
        .end(JSON.stringify({ error: "Waiting for a complete, valid export. Refresh shortly." }));
      return;
    }
    const result = await handle(active, store, req.method ?? "", path, body, draft);
    res.writeHead(result.status, headers(result.csv)).end(result.content);
  } catch {
    res.writeHead(500, headers()).end(JSON.stringify({ error: "Review unavailable" }));
  }
}).listen(port, "127.0.0.1", () => console.log("Order Guard http://127.0.0.1:" + port));
