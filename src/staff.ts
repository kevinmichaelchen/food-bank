import type { AuthContext } from "better-auth";
import { demoEmail } from "./access.ts";

// One operator-managed demo account. Rotation must also invalidate existing sessions.
export async function ensureStaff(
  context: Pick<AuthContext, "internalAdapter"> & {
    password: Pick<AuthContext["password"], "hash" | "verify">;
  },
  password: string,
  register: (body: { email: string; password: string; name: string }) => Promise<unknown>,
) {
  const db = context.internalAdapter;
  const found = await db.findUserByEmail(demoEmail, { includeAccounts: true });
  if (!found) {
    await register({ email: demoEmail, password, name: "Food Bank Desk" });
    return;
  }
  const hash = found.accounts.find((a) => a.providerId === "credential")?.password;
  if (!hash) throw new Error("Demo account is missing credentials");
  if (await context.password.verify({ hash, password })) return;
  await db.deleteUserSessions(found.user.id);
  await db.updatePassword(found.user.id, await context.password.hash(password));
}

// Memoize an async setup across concurrent callers: the first caller starts
// the work, everyone else awaits the same in-flight promise, and a failure
// clears the memo so the next caller retries. A successful run is cached for
// the lifetime of the returned function. This dedupes the cold-start scrypt
// reconcile in `src/worker.ts` (N concurrent requests → one verify).
export function ensureOnce() {
  let memo: Promise<void> | null = null;
  return (run: () => Promise<void>) => {
    memo ??= run().catch((error) => {
      memo = null;
      throw error;
    });
    return memo;
  };
}
