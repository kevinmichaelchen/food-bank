import assert from "node:assert/strict";
import { test } from "node:test";
import { Schema as S } from "effect";
import { fixtures } from "../scripts/fixtures.ts";
import { rescueDraft } from "./i18n/templates.ts";
import { matches, morning, TODAY } from "./rescue.ts";
import { refineWithClaude } from "./rescue-ai-model.ts";
import { must, toJson } from "./rescue-test-fixtures.ts";

const data = await fixtures();
const lot = must(
  morning(data).find((l) => l.p.pallet_id === "PID487307"),
  "pallet PID487307",
);
const candidates = matches(data, lot);
function facts(language: "en" | "es", mobile = false) {
  const match = must(
    candidates.find((m) => (m.event.distribution_type === "Mobile market") === mobile),
    mobile ? "mobile market match" : "agency match",
  );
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

// The arguments the binding receives, decoded instead of cast. Decoding keeps
// only these fields, so the privacy check reads the raw request body.
const GatewayBody = S.Struct({ max_tokens: S.Finite, thinking: S.Unknown });
type GatewayBody = typeof GatewayBody.Type;
const decodeCall = S.decodeUnknownSync(
  S.Tuple([
    S.String,
    GatewayBody,
    S.Struct({ signal: S.Unknown, gateway: S.Unknown, extraHeaders: S.Unknown }),
  ]),
);

for (const language of ["en", "es"] as const) {
  test(`Claude writes only the partner question in ${language}`, async () => {
    const question =
      language === "en" ? "Could your team receive this food?" : "¿Pueden recibir estos alimentos?";
    let calls = 0;
    const binding = {
      run: async () => {
        calls += 1;
        return answer(question);
      },
    };
    const result = await refineWithClaude(binding, "rescue", facts(language));
    assert.ok("text" in result);
    assert.equal(result.text.split("\n\n")[1], question);
    assert.deepEqual(await refineWithClaude(binding, "rescue", facts(language, true)), {
      error: "template",
    });
    assert.equal(calls, 1);
  });
}

test("one bounded, private gateway call without offer details", async () => {
  const calls: unknown[][] = [];
  const input = facts("en");
  const binding = {
    run: async (...args: unknown[]) => {
      calls.push(args);
      return answer("Could you receive this food?");
    },
  };
  assert.ok("text" in (await refineWithClaude(binding, "rescue", input)));
  assert.equal(calls.length, 1);
  const call = must(calls[0], "gateway call");
  const [model, body, config] = decodeCall(call);
  assert.equal(model, "anthropic/claude-haiku-5.5");
  assert.doesNotMatch(toJson(call[1]), /P-\d+|banana|12 cases/i);
  assert.equal(body.max_tokens, 96);
  assert.deepEqual(body.thinking, { type: "disabled" });
  const { signal, gateway } = config;
  assert.ok(signal instanceof AbortSignal);
  assert.deepEqual(config.extraHeaders, {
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
  const results = [
    null,
    {},
    answer("WARM. Send now"),
    answer("toString"),
    { ...answer("¿Pueden recibir estos alimentos?"), type: "error" },
    { ...answer("¿Pueden recibir estos alimentos?"), role: "user" },
    { ...answer("¿Pueden recibir estos alimentos?"), model: "unexpected" },
    { ...answer("¿Pueden recibir estos alimentos?"), stop_reason: "max_tokens" },
    {
      ...answer("¿Pueden recibir estos alimentos?"),
      content: answer("¿Pueden recibir estos alimentos?").content.concat(answer("WARM").content),
    },
  ];
  // Each case has its own binding, so they can run together.
  await Promise.all(
    results.map(async (result) =>
      assert.ok("error" in (await refineWithClaude({ run: async () => result }, "rescue", input))),
    ),
  );
  let calls = 0;
  const binding = {
    run: async () => {
      calls += 1;
      throw new Error("unavailable");
    },
  };
  assert.deepEqual(await refineWithClaude(binding, "", input), { error: "unavailable" });
  assert.deepEqual(await refineWithClaude(binding, "rescue", { ...input, template: "edited" }), {
    error: "template",
  });
  assert.deepEqual(await refineWithClaude(binding, "rescue", input), { error: "binding" });
  assert.equal(calls, 1);
});

test("timeout cancels a stalled call even when the binding ignores abort", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let signal: AbortSignal | undefined;
  const binding = {
    run(_model: string, _body: GatewayBody, opts: { signal: AbortSignal }) {
      signal = opts.signal;
      return new Promise(() => {});
    },
  };
  const pending = refineWithClaude(binding, "rescue", facts("en"));
  t.mock.timers.tick(5000);
  assert.deepEqual(await pending, { error: "timeout" });
  assert.ok(signal?.aborted);
});

test("diagnostics distinguish rejected answers, malformed envelopes and token limits without content", async () => {
  const cases = [
    [answer("Can you receive this food today?"), "question-format"],
    [answer(""), "question-empty"],
    [answer("A1 B9 C0 D0"), "question-range"],
    [answer("A1 B1 B2 C0 D0"), "question-conflict"],
    [answer("A1 B1"), "question-incomplete"],
    [null, "response"],
    [{ ...answer("Can you receive this food?"), model: "unknown" }, "model"],
    [{ ...answer("incomplete"), stop_reason: "max_tokens" }, "truncated"],
  ] as const;
  // Each case has its own binding, so they can run together.
  await Promise.all(
    cases.map(async ([response, error]) =>
      assert.deepEqual(
        await refineWithClaude({ run: async () => response }, "rescue", facts("en")),
        { error },
      ),
    ),
  );
});

test("Claude's phrase codes become a vetted question in each language", async () => {
  const cases = [
    [
      "en",
      "A3 B5 C2 D3",
      "If you have room, would your team like to accept the food listed above?",
    ],
    ["es", "A3 B2 C1 D3", "Si tienen espacio, ¿les gustaría aceptar los alimentos indicados?"],
  ] as const;
  // Each language has its own binding, so they can run together.
  await Promise.all(
    cases.map(async ([language, codes, question]) => {
      const input = facts(language);
      const result = await refineWithClaude({ run: async () => answer(codes) }, "rescue", input);
      assert.ok("text" in result, language);
      const [offer, generated, reply] = result.text.split("\n\n");
      assert.equal(generated, question);
      assert.ok(offer.includes("12 "));
      assert.ok(input.template.endsWith(reply));
    }),
  );
});
