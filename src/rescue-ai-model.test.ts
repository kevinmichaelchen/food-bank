import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtures } from "../scripts/fixtures.ts";
import { rescueDraft } from "./i18n/templates.ts";
import { matches, morning, TODAY } from "./rescue.ts";
import { refineWithClaude } from "./rescue-ai-model.ts";

const data = await fixtures();
const lot = morning(data).find((l) => l.p.pallet_id === "PID487307")!;
const candidates = matches(data, lot);
function facts(language: "en" | "es", mobile = false) {
  const match = candidates.find((m) => (m.event.distribution_type === "Mobile market") === mobile)!;
  const template = rescueDraft({ lot, match, cases: 12, today: TODAY }, language).text;
  return { language, template };
}
const answer = (text: string) => ({
  type: "message",
  role: "assistant",
  model: "claude-haiku-5-5",
  stop_reason: "end_turn",
  content: [{ type: "text", text }],
});

for (const language of ["en", "es"] as const) {
  for (const mobile of [false, true]) {
    test(`Claude selects local wording for ${language} ${mobile ? "transport" : "partner"}`, async () => {
      const input = facts(language, mobile);
      const select = (choice: string) =>
        refineWithClaude({ run: async () => answer(choice) }, "rescue", input);
      const direct = await select("DIRECT");
      const warm = await select(" WARM\n");
      assert.ok(direct && warm);
      assert.notEqual(direct, warm);
      const core = input.template.replace(/^(Hi |Hola, )/, "").replace("? ", "?\n\n");
      assert.ok(direct.endsWith(core));
      assert.ok(warm.includes(core));
      assert.ok(
        warm.endsWith(language === "en" ? "considering this offer." : "considerar esta oferta."),
      );
    });
  }
}

test("one bounded, private gateway call without offer details", async () => {
  const calls: unknown[][] = [];
  const input = facts("en");
  const binding = {
    run: async (...args: unknown[]) => {
      calls.push(args);
      return answer("DIRECT");
    },
  };
  assert.ok(await refineWithClaude(binding, "rescue", input));
  assert.equal(calls.length, 1);
  const [model, body, config] = calls[0];
  assert.equal(model, "anthropic/claude-haiku-5.5");
  assert.doesNotMatch(JSON.stringify(body), /P-\d+|banana|12 cases/i);
  assert.equal((body as { max_tokens: number }).max_tokens, 8);
  assert.deepEqual((body as { thinking: unknown }).thinking, { type: "disabled" });
  const { signal, gateway } = config as { signal: AbortSignal; gateway: unknown };
  assert.ok(signal instanceof AbortSignal);
  assert.deepEqual((config as { extraHeaders: unknown }).extraHeaders, {
    "cf-aig-allowed-providers": "anthropic",
    "cf-aig-no-wholesale": "true",
  });
  assert.deepEqual(gateway, {
    id: "rescue",
    skipCache: true,
    collectLog: false,
    requestTimeoutMs: 5000,
    retries: { maxAttempts: 1 },
  });
});

test("fails closed on malformed, truncated, or unsolicited content and binding errors", async () => {
  const input = facts("es");
  for (const result of [
    null,
    {},
    answer("WARM. Send now"),
    answer("toString"),
    { ...answer("DIRECT"), type: "error" },
    { ...answer("DIRECT"), role: "user" },
    { ...answer("DIRECT"), model: "unexpected" },
    { ...answer("DIRECT"), stop_reason: "max_tokens" },
    { ...answer("DIRECT"), content: answer("DIRECT").content.concat(answer("WARM").content) },
  ]) {
    assert.equal(await refineWithClaude({ run: async () => result }, "rescue", input), null);
  }
  let calls = 0;
  const binding = {
    run: async () => {
      calls++;
      throw new Error("unavailable");
    },
  };
  assert.equal(await refineWithClaude(binding, "", input), null);
  assert.equal(await refineWithClaude(binding, "rescue", { ...input, template: "edited" }), null);
  assert.equal(await refineWithClaude(binding, "rescue", input), null);
  assert.equal(calls, 1);
});

test("timeout cancels a stalled call even when the binding ignores abort", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let signal: AbortSignal | undefined;
  const binding = {
    run(_: unknown, __: unknown, opts: { signal: AbortSignal }) {
      signal = opts.signal;
      return new Promise(() => {});
    },
  };
  const pending = refineWithClaude(binding, "rescue", facts("en"));
  t.mock.timers.tick(5000);
  assert.equal(await pending, null);
  assert.ok(signal?.aborted);
});
