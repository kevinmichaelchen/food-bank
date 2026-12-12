import { Result, Schema as S } from "effect";
import type { RescueSelection } from "./rescue-ai-facts.ts";

const endpoint = "/api/rescue-ai";

// Only a positive availability answer and a Claude draft from the pinned model
// are accepted. Anything else falls back to the template.
const Availability = S.Struct({ available: S.Literal(true) });
const Draft = S.Struct({
  source: S.Literal("claude"),
  model: S.Literal("anthropic/claude-haiku-5.5"),
  text: S.String,
});
const encodeJson = S.encodeUnknownResult(S.fromJsonString(S.Unknown));

export async function rescueAiAvailable(): Promise<boolean> {
  try {
    const response = await fetch(endpoint, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return false;
    const body: unknown = await response.json();
    return Result.isSuccess(S.decodeUnknownResult(Availability)(body));
  } catch {
    return false;
  }
}

export async function refineRescueDraft(input: RescueSelection): Promise<string | null> {
  try {
    // Never serialize the surrounding draft state or staff edits.
    const { palletIds, matchId, cases, language } = input;
    const body = encodeJson({ palletIds, matchId, cases, language });
    if (Result.isFailure(body)) return null;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body.success,
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return null;
    const result: unknown = await response.json();
    const draft = S.decodeUnknownResult(Draft)(result);
    if (Result.isFailure(draft)) return null;
    return draft.success.text.trim() ? draft.success.text : null;
  } catch {
    return null;
  }
}
