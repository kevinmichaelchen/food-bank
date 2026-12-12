import type { Ai, AbortSignal as WorkerSignal } from "@cloudflare/workers-types";

import { agencyWriting } from "./rescue-writing.ts";

type Facts = { template: string; language: "en" | "es" };

export const rescueModel = "anthropic/claude-haiku-5.5";
const timeoutMs = 5000;

export async function refineWithClaude(
  binding: unknown,
  gatewayId: string,
  facts: Facts,
): Promise<string | null> {
  const writing = agencyWriting(facts);
  if (!writing || !gatewayId.trim() || !binding) return null;
  const { prompt } = writing;
  if (new TextEncoder().encode(prompt).length > 1024) return null;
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
    const blocks = response?.content;
    if (
      response?.type !== "message" ||
      response.role !== "assistant" ||
      response.model !== "claude-haiku-5-5" ||
      response.stop_reason !== "end_turn" ||
      !Array.isArray(blocks) ||
      blocks.length !== 1
    )
      return null;
    const block = blocks[0];
    if (block?.type !== "text" || typeof block.text !== "string") return null;
    return writing.compose(block.text);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
