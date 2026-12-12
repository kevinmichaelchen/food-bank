import { chmodSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { ensureStaff } from "../src/staff.ts";
import { demoEmail } from "../src/access.ts";
import { nodeSecret } from "./auth-secrets.ts";

export async function localAuth(port: number, password: string) {
  const hosts = ["127.0.0.1:" + port, "localhost:" + port];
  const file = ".local/auth.sqlite";
  const database = new DatabaseSync(file);
  chmodSync(file, 0o600);
  const options = {
    database,
    baseURL: "http://" + hosts[0],
    trustedOrigins: hosts.map((host) => "http://" + host),
    secret: nodeSecret(),
    advanced: { cookiePrefix: "desk-node" },
    emailAndPassword: { enabled: true, disableSignUp: true },
  } satisfies BetterAuthOptions;
  const { runMigrations } = await getMigrations(options);
  await runMigrations();

  const auth = betterAuth(options);
  await ensureStaff(await auth.$context, password, async (body) => {
    // Only this private startup instance permits signup. No HTTP handler uses it.
    const bootstrap = betterAuth({
      ...options,
      emailAndPassword: { enabled: true, autoSignIn: false },
    });
    await bootstrap.api.signUpEmail({ body });
  });

  return {
    handle: toNodeHandler(auth),
    async signedIn(headers: IncomingHttpHeaders) {
      const session = await auth.api.getSession({ headers: fromNodeHeaders(headers) });
      return session?.user.email === demoEmail;
    },
  };
}
