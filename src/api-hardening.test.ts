import { test } from "node:test";
import assert from "node:assert/strict";
import { Effect } from "effect";
import { evaluate, source } from "../scripts/snapshot.ts";
import { draft as aiDraft, clef } from "../scripts/ai.ts";
import { handle, headers, holds, template, type Draft } from "./api.ts";
import type { Entry, Store } from "./ledger.ts";

const orders = await evaluate(source("sample"));
const snapshot = { revision: "api-regression-v1", orders };
const order = orders[0];
function fixture() {
  const entries: Entry[] = [];
  const store: Store = {
    list: (revision) => entries.filter((e) => e.revision === revision),
    append: (event) => {
      entries.push(event);
    },
  };
  return { store, entries };
}
const body = { id: order.id, revision: snapshot.revision };

test("draft response identifies its exact source and requires human review", async () => {
  const { store, entries } = fixture();
  const result = await handle(snapshot, store, "POST", "/api/draft", body);
  const data = JSON.parse(result.content);
  assert.equal(result.status, 200);
  assert.equal(data.id, order.id);
  assert.equal(data.revision, snapshot.revision);
  assert.equal(data.requiresReview, true);
  assert.equal(data.source, "Template");
  assert.equal(entries.filter((e) => e._tag === "OrderApproved").length, 0);
});

test("stale draft requests never invoke a model", async () => {
  const { store } = fixture();
  let called = false;
  const result = await handle(
    snapshot,
    store,
    "POST",
    "/api/draft",
    { ...body, revision: "old" },
    async () => {
      called = true;
      return template(order);
    },
  );
  assert.equal(result.status, 409);
  assert.equal(called, false);
});

test("oversized and blank API identifiers fail before draft generation", async () => {
  for (const invalid of [
    { ...body, id: " " },
    { ...body, id: "x".repeat(129) },
    { ...body, revision: "x".repeat(257) },
  ]) {
    assert.equal(
      (await handle(snapshot, fixture().store, "POST", "/api/draft", invalid)).status,
      400,
    );
  }
});

test("failed, blank, oversized and control-character drafts fall back with an honest source", async () => {
  const providers: Draft[] = [
    async () => {
      throw Error("simulated offline");
    },
    () => {
      throw Error("synchronous failure");
    },
    async () => ({ text: " ", source: "Claude" }),
    async () => ({ text: "x".repeat(2001), source: "Claude" }),
    async () => ({ text: "hello\u0000world", source: "Claude" }),
    async () => ({ text: "hello", source: "x".repeat(81) }),
  ];
  for (const provider of providers) {
    const response = await handle(snapshot, fixture().store, "POST", "/api/draft", body, provider);
    const data = JSON.parse(response.content);
    assert.equal(response.status, 200);
    assert.equal(data.text, template(order).text);
    assert.equal(data.source, "Template (draft unavailable)");
    assert.equal(data.requiresReview, true);
  }
});

test("CSV exports neutralize formula markers behind whitespace and control prefixes", () => {
  for (const partner of [" =1+1", "\t@SUM(1)", "\u0000=1+1", "\r\n-1+2"]) {
    const content = holds({
      revision: "r",
      orders: [
        { ...order, partner, flags: [{ code: "test", reason: "Review", action: "Check source" }] },
      ],
    });
    assert.ok(content.includes("\"'" + partner + '"'));
  }
});

test("API responses disable content sniffing and are never cached", () => {
  assert.equal(headers()["cache-control"], "no-store");
  assert.equal(headers()["x-content-type-options"], "nosniff");
  assert.equal(headers()["referrer-policy"], "no-referrer");
});

test("there is no API send path", async () => {
  assert.equal((await handle(snapshot, fixture().store, "POST", "/api/send", body)).status, 404);
});

test("AI adapters use mocked network and fail closed for invalid provider responses", async (t) => {
  const oldFetch = globalThis.fetch;
  const keys = [
    "ORDER_GUARD_CLAUDE",
    "ANTHROPIC_API_KEY",
    "ORDER_GUARD_CLEF",
    "CLOUDFLARE_ACCOUNT_ID",
    "ORDER_GUARD_AI_TOKEN",
  ];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  let calls = 0;
  try {
    delete process.env.ORDER_GUARD_CLAUDE;
    delete process.env.ANTHROPIC_API_KEY;
    globalThis.fetch = async () => {
      calls++;
      throw Error("No live network permitted by this test");
    };
    await t.test("disabled Claude uses local template with no request", async () => {
      assert.equal((await aiDraft(order)).source, "Template");
      assert.equal(calls, 0);
    });
    process.env.ORDER_GUARD_CLAUDE = "1";
    process.env.ANTHROPIC_API_KEY = "mock-key-not-a-secret";
    await t.test("Claude network failure uses labeled template", async () => {
      assert.equal((await aiDraft(order)).source, "Template (Claude unavailable)");
    });
    await t.test("oversized Claude response uses labeled template", async () => {
      globalThis.fetch = async () =>
        new Response(JSON.stringify({ content: [{ text: "x".repeat(2001) }] }));
      assert.equal((await aiDraft(order)).source, "Template (Claude unavailable)");
    });
    await t.test("valid mock response is labeled Claude without granting approval", async () => {
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({ content: [{ text: "Please confirm your available delivery time." }] }),
        );
      assert.equal((await aiDraft(order)).source, "Claude");
    });
    process.env.ORDER_GUARD_CLEF = "1";
    process.env.CLOUDFLARE_ACCOUNT_ID = "mock-account";
    process.env.ORDER_GUARD_AI_TOKEN = "mock-token-not-a-secret";
    await t.test(
      "out-of-range Clef score fails rather than treating it as confidence",
      async () => {
        globalThis.fetch = async () =>
          new Response(JSON.stringify({ result: { answers: { unavailable: 9 } } }));
        await assert.rejects(Effect.runPromise(clef()!("synthetic comment")));
      },
    );
    await t.test("valid Clef boundary score remains supported", async () => {
      globalThis.fetch = async () =>
        new Response(JSON.stringify({ result: { answers: { unavailable: { noul: 1 } } } }));
      assert.equal(await Effect.runPromise(clef()!("synthetic comment")), 1);
    });
  } finally {
    globalThis.fetch = oldFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
