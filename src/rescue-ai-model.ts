import type { Ai, AbortSignal as WorkerSignal } from "@cloudflare/workers-types";

type Facts = { template: string; language: "en" | "es" };

// Only accept server-built rescueDraft text. Keep the question and all reply
// instructions intact, including the different request for Transportation.
function options({ template, language }: Facts) {
  const en = language === "en";
  const internal = template.startsWith(en ? "Transportation team, " : "Equipo de Transporte: ");
  const greeting = en ? "Hi " : "Hola, ";
  if (!internal && !template.startsWith(greeting)) return null;
  const split = template.lastIndexOf(en ? "? Please " : "? Por favor, ");
  if (split < 0) return null;
  const question = template.slice(internal ? 0 : greeting.length, split + 1);
  const request = template.slice(split + 2);
  const direct = internal ? "" : en ? "Hello " : "Saludos, ";
  const warm = internal ? (en ? "Hello! " : "¡Hola! ") : greeting;
  const thanks = en
    ? "Thank you for considering this offer."
    : "Gracias por considerar esta oferta.";
  return {
    audience: internal ? "transportation staff" : "partner agency",
    today: question.includes(en ? " today, " : " hoy, "),
    direct: direct + question + "\n\n" + request,
    warm: warm + question + "\n\n" + request + "\n" + thanks,
  };
}

export const rescueModel = "anthropic/claude-haiku-5.5";
const timeoutMs = 5000;

export async function refineWithClaude(
  binding: unknown,
  gatewayId: string,
  facts: Facts,
): Promise<string | null> {
  const variants = options(facts);
  if (!variants || !gatewayId.trim() || !binding) return null;
  const prompt = [
    "Choose the clearest tone for a food bank availability question.",
    `Audience: ${variants.audience}. Language: ${facts.language}. Same-day distribution: ${variants.today}.`,
    "DIRECT uses a brief greeting and separate reply instructions for quick coordination.",
    "WARM adds a friendly greeting and thanks for considering the offer.",
    "Balance urgency and courtesy. Return only DIRECT or WARM.",
  ].join("\n");

  // Only the fixed, short classification prompt fits the reserved budget.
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
          // Haiku 5.5 otherwise spends the eight-token answer budget on thinking.
          thinking: { type: "disabled" },
          max_tokens: 8,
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
    const choice = block.text.trim();
    return choice === "DIRECT" ? variants.direct : choice === "WARM" ? variants.warm : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
