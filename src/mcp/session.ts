// Fail-closed session verification for both the MCP endpoint and the in-app
// chat adapter. Only a server-side session check decides access. No tool
// argument, header flag or client-supplied identity is trusted.
import { Context, Effect, Schema as S } from "effect";
import { McpSchema } from "effect/ai";

export interface DeskStaffSession {
  readonly email: string;
}

export interface DeskSessionRequest {
  readonly headers: Readonly<Record<string, string | undefined>>;
  readonly sessionId?: string | undefined;
}

export type VerifyDeskSession = (
  request: DeskSessionRequest,
) => Effect.Effect<DeskStaffSession | null>;

export class DeskSession extends Context.Service<DeskSession, DeskStaffSession>()(
  "food-bank/mcp/DeskSession",
) {}

export class Unauthorized extends S.Error<Unauthorized>("Unauthorized")({
  ...McpSchema.McpErrorBase.fields,
  _tag: S.tag("Unauthorized"),
  code: S.tag(-32001),
}) {}

const normalize = (email: string) => email.trim().toLowerCase();

// An empty allowlist denies everyone. A verifier defect, timeout or empty email
// is a denial, never an implicit pass.
export function verifyDeskSession(
  options: {
    readonly verify: VerifyDeskSession;
    readonly staffEmails: readonly string[];
  },
  request: DeskSessionRequest,
): Effect.Effect<DeskStaffSession | null> {
  const allowed = new Set(
    options.staffEmails.map(normalize).filter((email) => email.length > 0 && email.length <= 254),
  );
  if (allowed.size === 0) return Effect.succeed(null);
  return Effect.suspend(() => options.verify(request)).pipe(
    Effect.timeout("10 seconds"),
    Effect.catchCause(() => Effect.succeed(null)),
    Effect.map((session) => {
      if (session === null || typeof session !== "object") return null;
      if (typeof session.email !== "string") return null;
      const email = normalize(session.email);
      return email.length > 0 && email.length <= 254 && allowed.has(email) ? { email } : null;
    }),
  );
}
