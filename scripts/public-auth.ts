import { existsSync, readFileSync } from "node:fs";
import { Schema as S } from "effect";

import { legacyOrigin, publicOrigin } from "../src/public-origin.ts";
import { syntheticPassword } from "./auth-secrets.ts";

// Alchemy writes the stack output; only its optional `url` matters here, and any
// other value refuses below because it cannot equal DESK_ORIGIN.
const stackOutput = S.decodeUnknownSync(S.fromJsonString(S.Struct({ url: S.optional(S.Unknown) })));

export function publicAuth() {
  const output = ".alchemy/state/OrderGuard/public/__stack_output__.json";
  const origin = process.env.DESK_ORIGIN ?? "";

  const deployed = existsSync(output) ? stackOutput(readFileSync(output, "utf8")).url : undefined;
  // Permit only the known public Worker to migrate to the canonical hostname.
  const migrating = deployed === legacyOrigin && origin === publicOrigin;
  if (
    (existsSync(output) && deployed !== origin && !migrating) ||
    origin === legacyOrigin ||
    !URL.canParse(origin) ||
    new URL(origin).origin !== origin ||
    !origin.startsWith("https://")
  )
    return;
  if (process.env.DESK_SYNTHETIC_DEMO === "1") {
    if (!existsSync(output) || process.env.DESK_PASSWORD !== undefined) return;
    const password = syntheticPassword();
    return password ? { origin, password } : undefined;
  }
  const password = process.env.DESK_PASSWORD ?? "";
  if (
    process.env.DESK_SYNTHETIC_DEMO !== undefined ||
    password === syntheticPassword() ||
    !/^[\w-]{43}$/.test(password) ||
    (existsSync(".local/demo-password") &&
      readFileSync(".local/demo-password", "utf8") === password)
  )
    return;
  return { origin, password };
}

if (import.meta.main && !publicAuth()) {
  console.error(
    "Public deployment requires DESK_ORIGIN (HTTPS origin matching the public stack) and either a separate random DESK_PASSWORD or explicit synthetic demo settings. See AUTH.md.",
  );
  process.exitCode = 1;
}
