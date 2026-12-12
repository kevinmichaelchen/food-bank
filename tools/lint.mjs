import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";

// Only a direct call to the imported node:test registration function counts.
// Resolve its symbol so a local function called test still needs a rejection handler.
function registrations(files) {
  const program = ts.createProgram(files, { noLib: true, noResolve: true });
  const checker = program.getTypeChecker();
  const spans = new Set();
  for (const file of files) {
    const source = program.getSourceFile(file);
    function visit(node) {
      if (ts.isExpressionStatement(node) && ts.isCallExpression(node.expression)) {
        const call = node.expression;
        if (ts.isIdentifier(call.expression)) {
          const declaration = checker.getSymbolAtLocation(call.expression)?.declarations?.[0];
          const clause = declaration && ts.findAncestor(declaration, ts.isImportClause);
          if (
            clause?.parent.moduleSpecifier.text === "node:test" &&
            (ts.isImportClause(declaration) ||
              (ts.isImportSpecifier(declaration) &&
                (declaration.propertyName ?? declaration.name).text === "test"))
          ) {
            const offset = Buffer.byteLength(source.text.slice(0, call.getStart(source)));
            spans.add([file, offset, Buffer.byteLength(call.getText(source))].join(":"));
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  return spans;
}

const [mode = "check"] = process.argv.slice(2);
if (!["pilot", "check", "inventory", "update"].includes(mode)) throw new Error("Invalid lint mode");
const pilot = mode === "pilot";
const result = spawnSync(
  "effect-tsgo",
  [
    "oxlint",
    "-c",
    pilot ? ".oxlint-pilot.json" : ".oxlint-parity.json",
    "-f",
    "json",
    ...JSON.parse(readFileSync("tsconfig.json", "utf8")).include,
  ],
  { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
);
if (result.stderr) process.stderr.write(result.stderr);
if (result.error) throw result.error;
if (![0, 1].includes(result.status)) throw new Error(result.stdout || "Oxlint failed");
const { diagnostics, number_of_rules, number_of_files } = JSON.parse(result.stdout);
if (
  !number_of_files ||
  number_of_rules !== (pilot ? 8 : 317) ||
  (result.status && !diagnostics.length)
)
  throw new Error(`Unexpected Oxlint coverage: ${number_of_rules} rules, ${number_of_files} files`);
const floating = "typescript(no-floating-promises)";
const tests = [
  ...new Set(
    diagnostics
      .filter((d) => d.code === floating && d.filename.endsWith(".test.ts"))
      .map((d) => d.filename),
  ),
];
const allowed = registrations(tests);
const baseline = new URL("./lint-baseline.json", import.meta.url);
const previous =
  mode === "check" || mode === "update" ? JSON.parse(readFileSync(baseline, "utf8")) : {};
const current = new Map();
const totals = new Map();
const sources = new Map();
let added = 0;
let registered = 0;
for (const d of diagnostics) {
  const { offset, length, line, column } = d.labels[0].span;
  if (d.code === floating && allowed.has([d.filename, offset, length].join(":"))) {
    registered++;
    continue;
  }
  const rule =
    d.code ?? (d.message.startsWith("Unused oxlint-disable") ? "unused-directive" : undefined);
  if (!rule) throw new Error(d.message);
  const group = [d.severity, rule, d.filename].join(" ");
  if (!sources.has(d.filename)) {
    const source = readFileSync(d.filename);
    sources.set(d.filename, { source, lines: source.toString().split("\n") });
  }
  const { source, lines } = sources.get(d.filename);
  const context = lines[line - 1].trim();
  const id = createHash("sha256")
    .update(d.message)
    .update(context)
    .update(source.subarray(offset, offset + length))
    .digest("hex")
    .slice(0, 16);
  if (!current.has(group)) current.set(group, []);
  current.get(group).push(id);
  totals.set(rule, (totals.get(rule) ?? 0) + 1);
  const known = previous[group]?.indexOf(id) ?? -1;
  if (known >= 0) previous[group].splice(known, 1);
  else {
    added++;
    console.error(`${d.filename}:${line}:${column} ${rule} ${d.message}`);
  }
}
const removed = Object.values(previous).flat().length;
if (mode === "update" && !added) {
  const entries = [...current.keys()].sort().map((key) => [key, current.get(key).sort()]);
  writeFileSync(baseline, JSON.stringify(Object.fromEntries(entries), null, 2) + "\n");
}
if (mode === "inventory" || mode === "update")
  for (const [rule, count] of [...totals].sort()) console.log(rule, count);
console.log(
  `${number_of_rules} rules, ${number_of_files} files, ${registered} node:test registrations, ${diagnostics.length - registered} findings`,
);
if (mode === "check" && removed)
  console.error(`${removed} stale entries. Review and refresh with pnpm lint:update.`);
if (mode === "update" && added) throw new Error("Refusing to add findings to the baseline");
if ((mode === "check" && (added || removed)) || (pilot && added)) process.exitCode = 1;
