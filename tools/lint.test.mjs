import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("typed gate distinguishes node:test registrations and rejects new debt", () => {
  const cwd = mkdtempSync(resolve("lint-fixture-"));
  const run = (mode) => {
    const result = spawnSync(process.execPath, ["tools/lint.mjs", mode], { cwd, encoding: "utf8" });
    const output = result.stdout + result.stderr;
    assert.equal(result.status, 1, output);
    return output;
  };
  try {
    mkdirSync(cwd + "/tools");
    mkdirSync(cwd + "/src");
    mkdirSync(cwd + "/scripts");
    for (const file of ["tools/lint.mjs", ".oxlint-pilot.json", "tsconfig.json"])
      copyFileSync(file, cwd + "/" + file);
    const config = JSON.parse(readFileSync(".oxlint-parity.json", "utf8"));
    config.extends = config.extends.map((path) => resolve(path));
    for (const plugin of config.jsPlugins) plugin.specifier = resolve(plugin.specifier);
    writeFileSync(cwd + "/.oxlint-parity.json", JSON.stringify(config));
    writeFileSync(cwd + "/alchemy.run.ts", "export {};\n");
    writeFileSync(
      cwd + "/src/example.test.ts",
      `import { test as register } from "node:test";
// hábitat 🥕
register("example", () => { Promise.resolve(); });
export function shadow(register: () => Promise<void>) { register(); }
`,
    );
    const output = run("pilot");
    assert.match(output, /8 rules, .*1 node:test registrations, 2 findings/);
    assert.equal(output.match(/typescript\(no-floating-promises\)/g)?.length, 2, output);
    const baseline = cwd + "/tools/lint-baseline.json";
    writeFileSync(baseline, "{}");
    assert.match(run("update"), /Refusing to add findings/);
    assert.equal(readFileSync(baseline, "utf8"), "{}");
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
