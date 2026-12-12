import type { Ai, AbortSignal as WorkerSignal } from "@cloudflare/workers-types";
import { Result, Schema as S } from "effect";

import { agencyWriting, type Rejection } from "./rescue-writing.ts";

type Facts = { template: string; language: "en" | "es" };

export const rescueModel = "anthropic/claude-haiku-5.5";
const timeoutMs = 5000;

// A single assistant message with exactly one content block. Model and stop
// reason are checked separately so each maps to its own fixed error.
const Envelope = S.Struct({
  type: S.Literal("message"),
  role: S.Literal("assistant"),
  content: S.Tuple([S.Unknown]),
  // Optional so a missing model still maps to "model", as before.
  model: S.optional(S.Unknown),
  stop_reason: S.optional(S.Unknown),
});
const TextBlock = S.Struct({ type: S.Literal("text"), text: S.String });

// Only these fixed categories may cross the API boundary. Never forward
// provider errors, prompts, or rejected content.
type Refinement =
  | { text: string }
  | {
      error:
        | "unavailable"
        | "template"
        | "timeout"
        | "binding"
        | "model"
        | "response"
        | "truncated"
        | Rejection;
    };

export async function refineWithClaude(
  binding: unknown,
  gatewayId: string,
  facts: Facts,
): Promise<Refinement> {
  const writing = agencyWriting(facts);
  if (!gatewayId.trim() || !binding) return { error: "unavailable" };
  if (!writing) return { error: "template" };
  const { prompt } = writing;
  if (new TextEncoder().encode(prompt).length > 1024) return { error: "template" };
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // Bound the caller's wait even if a binding ignores cancellation.
    const deadline = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve(null);
      }, timeoutMs);
    });
    // SAFETY: worker.ts passes its Workers AI binding (tests pass doubles).
    // It is only invoked inside this try, so a value without a callable `run`
    // throws here and fails closed as "binding"; the answer is decoded below
    // before any field is read. The signal is this module's own AbortSignal;
    // workers-types declares the same runtime class with different listener
    // option types.
    const response = await Promise.race([
      deadline,
      (binding as Ai).run(
        rescueModel,
        {
          messages: [{ role: "user", content: prompt }],
          // Haiku 5.5 otherwise spends the answer budget on thinking.
          thinking: { type: "disabled" },
          max_tokens: 96,
        },
        {
          signal: controller.signal as unknown as WorkerSignal,
          extraHeaders: {
            "cf-aig-allowed-providers": "anthropic",
            "cf-aig-no-wholesale": "true",
          },
          gateway: {
            id: gatewayId,
            collectLog: false,
            skipCache: true,
            requestTimeoutMs: timeoutMs,
            retries: { maxAttempts: 1 },
          },
        },
      ),
    ]);
    if (controller.signal.aborted) return { error: "timeout" };
    const envelope = S.decodeUnknownResult(Envelope)(response);
    if (Result.isFailure(envelope)) return { error: "response" };
    const message = envelope.success;
    if (message.model !== "claude-haiku-5-5") return { error: "model" };
    if (message.stop_reason === "max_tokens") return { error: "truncated" };
    if (message.stop_reason !== "end_turn") return { error: "response" };
    const block = S.decodeUnknownResult(TextBlock)(message.content[0]);
    if (Result.isFailure(block)) return { error: "response" };
    // Claude only picks fixed phrases. The rejection names a fixed reason,
    // never the answer itself.
    const composed = writing.compose(block.success.text);
    return "error" in composed ? { error: composed.error } : { text: composed.text };
  } catch {
    return { error: controller.signal.aborted ? "timeout" : "binding" };
  } finally {
    clearTimeout(timer);
  }
}
