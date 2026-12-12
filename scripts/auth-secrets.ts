import { randomBytes } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";

function privateValue(file: string) {
  mkdirSync(".local", { recursive: true, mode: 0o700 });
  const path = ".local/" + file;
  try {
    writeFileSync(path, randomBytes(32).toString("base64url"), { mode: 0o600, flag: "wx" });
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
  }
  const value = readFileSync(path, "utf8");
  // The low six mode bits are the group and other permissions; both must be clear.
  if (statSync(path).mode % 0o100 !== 0 || !/^[\w-]{43}$/.test(value))
    throw new Error("Expected a private mode 0600 generated secret in " + path);
  return value;
}

export function syntheticPassword() {
  const path = ".local/synthetic-password";
  if (!existsSync(path)) return;
  const info = lstatSync(path);
  // The low nine mode bits are the permissions; only owner read and write may be set.
  if (!info.isFile() || info.mode % 0o1000 !== 0o600 || process.env.ORDER_GUARD_DIR)
    throw Error("Synthetic login requires a private mode 0600 file and no watched directory");
  const value = readFileSync(path, "utf8");
  if (!/^[!-~]{8,128}$/.test(value)) throw Error("Invalid synthetic login setting");
  return value;
}

export function localCredentials() {
  const password = syntheticPassword();
  return {
    password: password ?? privateValue("demo-password"),
    syntheticOnly: password !== undefined,
  };
}
export const demoPassword = () => localCredentials().password;
export const nodeSecret = () => privateValue("node-auth-secret");
