import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const [base] = process.argv.slice(2);
if (!/^[0-9a-f]{40}$/.test(base)) throw new Error("Expected a base commit");
const path = "tools/lint-baseline.json";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
if (!git("ls-tree", base, "--", path)) {
  console.log("Initial baseline. Review the complete inventory before merging.");
} else {
  const previous = JSON.parse(git("show", base + ":" + path));
  const current = JSON.parse(readFileSync(path, "utf8"));
  for (const [group, ids] of Object.entries(current)) {
    for (const id of ids) {
      const index = previous[group]?.indexOf(id) ?? -1;
      if (index < 0) throw new Error(`New baseline entry: ${group} ${id}`);
      previous[group].splice(index, 1);
    }
  }
}
