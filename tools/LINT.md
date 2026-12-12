# Typed lint

Run `pnpm install --frozen-lockfile` and `pnpm check` with the Node and pnpm versions used in CI. The check bundles the synthetic exports first. It keeps tsc and the original Oxlint rules, adds the tsrs compiler via @effect/tsgo and runs two typed Oxlint passes before formatting and tests. Keep Oxlint and @oxlint/plugins at the same version and test them against the wrapper before upgrading. No patched TypeScript or module resolution change is needed.

- `pnpm lint:pilot` requires zero findings from the eight rules in .oxlint-pilot.json. It does not consult the inventory.
- `pnpm lint:parity` compares the full typed run with tools/lint-baseline.json. New findings and obsolete entries fail, including warnings. Each group identifies severity, rule and file. Sorted hashes cover the diagnostic message, trimmed line and highlighted bytes, retaining duplicate counts. Moving unrelated lines does not invalidate the baseline. Identical source moved within a file can still match.
- `pnpm lint:inventory` prints locations, messages and totals without changing the baseline. Inspect the source before deciding whether a finding is a defect.
- After fixing findings, run `pnpm lint:update`, review the baseline diff and run `pnpm check` again. Commit removals with fixes. A changed fingerprint requires reviewing the edited code. Do not accept a new violation by regenerating the file. Rules without baseline entries already block every new finding.

Both runs exempt only the exact span of a standalone call to the default or named test import from node:test in a test file. Node owns these registrations. Promises in callbacks and shadowed functions remain checked. Both typescript and effecttsgo must be enabled.

## Triage

Prioritize unsafe calls and non-null assumptions at input boundaries. Preserve runtime narrowing of untrusted data until a schema can establish the same contract. Review JSON fixture serialization separately from production parsing. The pinned Effect UI and MCP APIs trigger experimental and unstable diagnostics. Review those on dependency changes. The vendored plugins under tools/oxlint retain their upstream provenance and license files.

The optional browser exercise uses a pinned Playwright dev dependency. `pnpm typecheck:browser` checks its JavaScript separately with strict TypeScript. The parity inventory includes its ordered awaits because language, viewport and navigation transitions use the same page. Parallelizing them would change the test. To run it locally with the synthetic demo running and its password file available, install Chromium with `pnpm exec playwright install chromium` or set PW_CHROME to a local executable, then use `pnpm test:browser 4317` (4320 for the local Worker). CI checks the script without launching a browser or deploying.

## Coverage and baseline policy

The typed passes use the source roots in tsconfig.json. The wrapper checks for exactly 8 pilot rules and 317 parity rules. When upgrading, inspect the resolved configuration with `pnpm exec effect-tsgo oxlint -c .oxlint-parity.json --print-config src/review.ts` and review any change to these counts. The parity total includes 111 Effect rules and 21 vendored rules. Of the 78 explicit settings, 74 are active. The remaining rules come from categories and the recommended preset. These counts overlap.

Pantree uses four explicit exceptions. Local layer provisioning is intentional (strict-effect-provide), Effect guard branches can return yield* (consistent-return), optional properties may be omitted with a conditional spread (no-conditional-empty-object-spread), and the formatter owns spacing (require-readable-spacing). Tests use node:test, so Vitest focused-test detection is omitted. Pantree retains its underscore warning with an exception for _tag. All applicable rules run even when their initial inventory is empty.

The update command only removes entries. Resolve any added diagnostics before refreshing. CI compares each group and fingerprint, including multiplicity, against the pull request base or previous push commit. A new branch has no previous push commit. The first commit introducing the baseline needs full inventory review. Later edits that change a diagnostic's fingerprint require fixing it. A separate pilot run keeps its eight rules at zero regardless of baseline contents. Compiler errors also fail the pilot. Run `pnpm test:lint` to exercise the real typed wrapper against a temporary test file with Unicode, a named registration, a promise inside its callback and a shadowed registration function.
