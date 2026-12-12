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
