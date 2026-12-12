import type { Data } from "./rescue.ts";
import { rescueFacts } from "./rescue-ai-facts.ts";
import { refineWithClaude } from "./rescue-ai-model.ts";

export function rescueGateway(settings: Record<string, string | undefined>, local: boolean) {
  const id = settings.RESCUE_AI_GATEWAY ?? "";
  if (settings.RESCUE_CLAUDE !== "1" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) return "";
  if (!local && (settings.RESCUE_CLAUDE_PUBLIC !== "1" || settings.DESK_SYNTHETIC_DEMO === "1"))
    return "";
  return id;
}

// A single, shared budget for the desk. The atomic update counts attempts even
// if the downstream request times out. Day is the UTC date expressed in days.
export const budgetTable =
  "CREATE TABLE IF NOT EXISTS rescue_budget (id INTEGER PRIMARY KEY, day INTEGER, attempts INTEGER, last INTEGER)";
export const reserveAttempt = `
  INSERT INTO rescue_budget VALUES (1, ?, 1, ?)
  ON CONFLICT(id) DO UPDATE SET day=excluded.day, last=excluded.last,
    attempts=CASE WHEN day < excluded.day THEN 1 ELSE attempts+1 END
  WHERE last <= excluded.last - 10000 AND (day < excluded.day OR attempts < 30)
  RETURNING attempts`;

export async function suggestRescue(
  data: Data,
  input: unknown,
  gateway: string,
  reserve: () => Promise<boolean>,
  binding: unknown,
) {
  if (!gateway || !binding) return { status: 503 };
  const facts = rescueFacts(data, input);
  if (!facts) return { status: 400 };
  if (!(await reserve())) return { status: 429 };
  const text = await refineWithClaude(binding, gateway, facts);
  return text ? { status: 200, text } : { status: 503 };
}
