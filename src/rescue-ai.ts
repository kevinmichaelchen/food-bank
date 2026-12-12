import type { Data } from "./rescue.ts";
import { rescueFacts } from "./rescue-ai-facts.ts";
import { refineWithClaude, rescueModel } from "./rescue-ai-model.ts";

export function rescueGateway(settings: Record<string, string | undefined>, local: boolean) {
  const id = settings.RESCUE_AI_GATEWAY ?? "";
  if (settings.RESCUE_CLAUDE !== "1" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) return "";
  // The dedicated credential may only be used by the public desk's one ledger.
  if (local) return id === "pantree-rescue" ? "" : id;
  if (settings.RESCUE_CLAUDE_PUBLIC !== "1" || id !== "pantree-rescue") return "";
  if (settings.DESK_SYNTHETIC_DEMO === "1" && settings.RESCUE_CLAUDE_DEMO !== "1") return "";
  return id;
}

// A single, shared budget for the desk. The atomic update counts attempts even
// if the downstream request times out. Day is the UTC date expressed in days.
export const budgetTable =
  "CREATE TABLE IF NOT EXISTS rescue_budget (id INTEGER PRIMARY KEY, day INTEGER, attempts INTEGER, last INTEGER)";
// Existing rows already contain today's attempts. Seed the cumulative count once.
export const addTotal = "ALTER TABLE rescue_budget ADD COLUMN total INTEGER";
// Anthropic standard Haiku 5.5 rates per million tokens: $0.10 in, $0.50 out.
// Even 10,000 input tokens (including framing) and 96 output cost $0.001048.
// Round up to a cent, never refund, and allow only one upstream attempt.
const lifetimeCents = 1000;
const reservedCents = 1;
export const reserveAttempt = `
  INSERT INTO rescue_budget VALUES (1, ?, 1, ?, 1)
  ON CONFLICT(id) DO UPDATE SET day=excluded.day, last=excluded.last,
    total=COALESCE(total, attempts)+1, attempts=CASE WHEN day < excluded.day THEN 1 ELSE attempts+1 END
  WHERE (COALESCE(total, attempts)+1) * ${reservedCents} <= ${lifetimeCents} AND last <= excluded.last - 10000 AND (day < excluded.day OR attempts < 30)
  RETURNING attempts`;

export async function suggestRescue(
  data: Data,
  input: unknown,
  gateway: string,
  reserve: () => Promise<boolean>,
  binding: unknown,
) {
  if (!gateway || !binding) return { status: 503, error: "unavailable" };
  const facts = rescueFacts(data, input);
  if (!facts) return { status: 400 };
  if (!(await reserve())) return { status: 429 };
  const result = await refineWithClaude(binding, gateway, facts);
  if ("error" in result) return { status: 503, error: result.error };
  return { status: 200, text: result.text, source: "claude", model: rescueModel };
}
