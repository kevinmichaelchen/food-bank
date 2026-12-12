import type { RescueSelection } from "./rescue-ai-facts.ts";

const endpoint = "/api/rescue-ai";

export async function rescueAiAvailable(): Promise<boolean> {
  try {
    const response = await fetch(endpoint, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    return response.ok && (await response.json())?.available === true;
  } catch {
    return false;
  }
}

export async function refineRescueDraft(input: RescueSelection): Promise<string | null> {
  try {
    // Never serialize the surrounding draft state or staff edits.
    const { palletIds, matchId, cases, language } = input;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ palletIds, matchId, cases, language }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return null;
    const result = await response.json();
    if (result?.source !== "claude" || result.model !== "anthropic/claude-haiku-5.5") return null;
    const text = result.text;
    return typeof text === "string" && text.trim() ? text : null;
  } catch {
    return null;
  }
}
