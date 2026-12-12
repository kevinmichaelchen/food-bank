import type { Ai, AbortSignal as WorkerSignal } from "@cloudflare/workers-types";

import { agencyWriting, type Rejection } from "./rescue-writing.ts";

type Facts = { template: string; language: "en" | "es" };

export const rescueModel = "anthropic/claude-haiku-5.5";
const timeoutMs = 5000;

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
    const blocks = response?.content;
    if (
      response?.type !== "message" ||
      response.role !== "assistant" ||
      !Array.isArray(blocks) ||
      blocks.length !== 1
    )
      return { error: "response" };
    if (response.model !== "claude-haiku-5-5") return { error: "model" };
    if (response.stop_reason === "max_tokens") return { error: "truncated" };
    if (response.stop_reason !== "end_turn") return { error: "response" };
    const block = blocks[0];
    if (block?.type !== "text" || typeof block.text !== "string") return { error: "response" };
    // Claude only picks fixed phrases. The rejection names a fixed reason,
    // never the answer itself.
    const composed = writing.compose(block.text);
    return "error" in composed ? { error: composed.error } : { text: composed.text };
  } catch {
    return { error: controller.signal.aborted ? "timeout" : "binding" };
  } finally {
    clearTimeout(timer);
  }
}
