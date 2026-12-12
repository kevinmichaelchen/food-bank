import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect } from "effect";
import { fixtures } from "../scripts/fixtures.ts";
import { matches, morning, draft } from "./rescue.ts";
import { rescueAiAvailable, refineRescueDraft } from "./rescue-ai-client.ts";
import { fromJson, must } from "./rescue-test-fixtures.ts";

const data = await fixtures();
const [lot] = morning(data);
const [match] = matches(data, lot);
const input = {
  palletIds: [lot.p.pallet_id],
  matchId: match.id,
  cases: 12,
  language: "en",
} as const;
const text = draft(lot, match, input.cases);

test("checks availability and posts only the selected offer fields", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) =>
    Response.json(
      init.method === "POST"
        ? { text, source: "claude", model: "anthropic/claude-haiku-5.5" }
        : { available: true },
    ),
  );
  assert.equal(await rescueAiAvailable(), true);
  const state = { ...input, text: "private staff edits", notes: ["do not send"] };
  assert.equal(await refineRescueDraft(state), text);
  const [get, post] = fetch.mock.calls;
  assert.equal(get.arguments[0], "/api/rescue-ai");
  assert.equal(get.arguments[1]?.method ?? "GET", "GET");
  assert.equal(post.arguments[0], "/api/rescue-ai");
  const options = post.arguments[1];
  assert.ok(options);
  assert.equal(options.method, "POST");
  assert.equal(new Headers(options.headers).get("content-type"), "application/json");
  // Decoding fails unless the body is a JSON string.
  assert.deepEqual(fromJson(options.body), input);
});

test("unavailable, malformed and failed requests leave the draft alone", async (t) => {
  let respond: (() => Response) | undefined;
  t.mock.method(globalThis, "fetch", async () => must(respond, "a mocked response")());
  const responses: ReadonlyArray<() => Response> = [
    () => Response.json({ text }),
    () => Response.json({ text, source: "template", model: "anthropic/claude-haiku-5.5" }),
    () => Response.json({ text, source: "claude", model: "unknown" }),
    () => Response.json({ available: false, text: "  " }),
    () => Response.json({ available: "true", text: 1 }),
    () => Response.json({ available: true, text }, { status: 503 }),
    () => new Response("invalid JSON"),
    () => {
      throw new Error("offline");
    },
  ];
  // Every case shares the one fetch mock, so they run strictly in order.
  await Effect.runPromise(
    Effect.forEach(
      responses,
      (next) =>
        Effect.promise(async () => {
          respond = next;
          assert.equal(await rescueAiAvailable(), false);
          assert.equal(await refineRescueDraft(input), null);
        }),
      { concurrency: 1, discard: true },
    ),
  );
});
