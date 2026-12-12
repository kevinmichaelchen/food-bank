# Order Guard

Houston Claude Code Impact Lab · December 12, 2026 · Challenge 3, Partner ordering

**Owner to confirm** — Montgomery County Food Bank Programs Facilitator, working with warehouse and transportation leads.

Catch a pantry's storage or delivery conflict before the truck leaves. Staff see the instruction, the planned load and the driver window together. They can print a hold sheet, edit a partner draft or approve a clear order inside this tool. Nothing connects to Primarius or sends a message.

## Try it locally

Use Node 24.13+ or Node 26 and pnpm 12.21.0. No cloud account required.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [Order Guard](http://127.0.0.1:4317). The local process watches the three CSVs in [sample](sample/) every two seconds. The page checks for revisions every five seconds. To watch copies, set `ORDER_GUARD_DIR` to their folder before starting. Use synthetic files only. Keep the filenames and replace completed exports together. No scheduler or live feed is assumed.

1. Start on **SO900430**. The comment reports no freezer space. Six cases of fish and three frozen meal cases were picked. The driver sheet says 7–9 AM and the partner chose 10 AM. Approval is blocked.
2. Print holds or download the CSV for warehouse staff. Draft a message for the partner. Staff verify it and decide whether to send it separately.
3. Search **SO900431**. This pickup has four frozen cases ordered and none picked yet. For a simulated correction, use a copy of the exports and set that line's `cases_released` to 0. Leave the other fields intact. The new snapshot permits review and approval. Staff make real changes in the source system.
4. Run `pnpm check` for type checking, Oxlint, formatting checks and regression tests. Use `pnpm format` to format.

## What's real and what's simulated

The [Houston sample exports](https://github.com/Houston-Claude-Community/impact-labs-december-2026/tree/63eb55d12ff53873a324da889d8c2a4e170dfb4d/data) are entirely synthetic. They include different stages and dates. Historical rows demonstrate detection, not interventions. The [brief](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/main/problems/3-partner-ordering.md) documents the current workflow.

| Input | Checks |
|---|---|
| p3_orders.csv | Partner comments, selected time, pickup or delivery |
| p3_order_lines.csv | Frozen quantity, preferring picked over released over ordered. Zero counts. |
| p3_delivery_sheets.csv | Delivery windows, changes in notes and frozen pallet discrepancies |

325 orders yield 28 distinct conflict reviews and 67 additional orders awaiting a driver sheet. Five freezer conflicts include four matches on lines and one on a pallet count alone. There are 22 selected times outside inclusive driver windows and three time-change notes. Flags overlap. A different time requires confirmation, and does not prove a missed delivery. No claims of prevented waste or time savings.

Effect Schema checks the exports. Rules decide holds. Alchemy Domain defines the two ledger events, SnapshotChecked and OrderApproved. Local SQLite records them in .local. A new snapshot invalidates old approvals. The ledger stores counts and decisions, not historical CSV copies. Missing sheets block delivery approval. Invalid batches pause review. The source files have no shared batch identifier, so staff must ensure they represent the same export cycle. The tool cannot stop physical dispatch or guarantee that every free-text constraint was recognized.

### Optional model calls in the local process

With `pnpm dev`, processing stays local by default. Model calls require explicit environment settings. Do not put keys in source, browser code, exports or Git. Use synthetic inputs only.

- Set `ORDER_GUARD_CLAUDE=1` and `ANTHROPIC_API_KEY` to have Claude rewrite a short partner draft on request. Only the proposed template goes to Claude. Default model is `claude-haiku-4-5`, overridable with `CLAUDE_MODEL`. Without a key or on failure the source label identifies a template. Verify the Claude label before claiming live use in a demo.
- Set `ORDER_GUARD_CLEF=1`, `CLOUDFLARE_ACCOUNT_ID` and `ORDER_GUARD_AI_TOKEN` (a separate Workers AI token) for optional [Clef-2](https://developers.cloudflare.com/workers-ai/models/clef-2/) checks of remaining relevant comments. A score at least 0.9 adds a freezer hold. Intermediate scores above 0.1 or unavailable inference require review. These thresholds are illustrative. Model output can never clear a rule. Live AI requests cost money.

## Alchemy and Cloudflare

`pnpm dev:worker` runs the local Alchemy Worker on [port 4320](http://localhost:4320). It uses one SQLite-backed Durable Object for the demo ledger, with the same rules and approval checks. It bundles a fixed, checksum-verified sample at build time and uses template drafts. The deployed Worker uses a Workers AI binding for Clef-2. It classifies the selected synthetic comment, caches results in the Durable Object and displays labels scoring at least 0.85. Labels are advisory. View order shows the original. Inference can incur charges. The watched folder belongs to the local Node process. The two demos have separate approval histories.

Use only the **food-bank** profile. It has already been created on the development machine. On another machine, run `pnpm profile:create` once. For a manual Cloudflare deployment from a laptop with Bun installed, run `pnpm bundle`, then `pnpm profile:connect`. Choose OAuth → Custom Scopes. Clear preselected scopes before selecting these suggested permissions.

- `memberships.read` for account selection
- `workers-scripts.read` and `workers-scripts.write` for the Worker, its static assets and same-script Durable Object migration

Alchemy adds offline access for refresh. Deployment succeeded with the existing food-bank OAuth profile. The minimum scope set is unverified. No zones, custom hostname, D1, R2, CI or model token required by the local demo. The Cloudflare state file lives locally under .alchemy. Keep it private and use one deployer.

`pnpm plan` previews the remote plan. `pnpm deploy:local` runs checks and publishes the synthetic demo to Cloudflare from this machine. It is a shared, unauthenticated demo. Anyone with access could record demo approvals. Do not use it for real data or decisions. No CI/CD is configured.

## Handoff

### Optional staff skills and evaluation evidence

Ten project skills are now prepared under [`.claude/skills`](.claude/skills). They cover comment interpretation, partner support, ambiguity, shortages, catalog facts, delivery notes, communication drafts, export mapping, substitutions, and operations-policy review. Each folder has a `SKILL.md` and source/authority reference. They support optional staff tasks. The application does not automatically load them, and routine review still works without a model.

[The evaluation suite](evals/mcfb/README.md) contains 60 source-based and mutated cases, exact-value grading, semantic review requirements, raw local model outputs, and a Claude API runner. Individual workflow READMEs are under [`evals/mcfb/skills`](evals/mcfb/skills).

The local skill-assisted and baseline runs both reach 60/60 structural checks after an independently reviewed answer-key correction. Five clarified tasks passed fresh skill-assisted runs. These used OpenAI subagents, not Claude. They show no measured skill lift. AI semantic review found no remaining factual or safety failure in the tested outputs. Native Claude execution, automatic skill discovery, and human staff review remain pending.

The revised application passes 38 Node regression tests, type checking, lint, formatting, and 12 real Chromium UI regressions. Provider and UI network calls in tests are mocked. The [readiness report](audit/READINESS.md) describes the concrete corrections and remaining production gates. A passing test suite is not permission to use the unauthenticated demo for real data or decisions.

The `test` and `bundle` commands now use Node's `--import tsx` loader. This preserves TypeScript execution while avoiding the extra IPC listener created by the tsx command-line wrapper in restricted execution environments.

Before a pilot, identify a named owner, confirm how to deliver consistent exports before picking, add staff authentication and audit identity, and test with staff how many holds they confirm or dismiss and how long review takes. For submission fill in team names and contributions, check the [submission requirements](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/main/SUBMITTING.md) and verify public access to code and a demo video under two minutes.

**Team** — add names and contributions before submission.

## Food names and traceability

[Food photos](PHOTOS.md) illustrate categories only. Unknown pallets show a box icon.

[Display catalog](sample/catalog.json) pairs 55 Dec 11 portal codes with manually expanded names. Order Guard displays pack size and category when the code, original name and storage agree. Search by either name or code. Mixed pallet contents are unknown. A produce placeholder shows “See note” until a picked quantity exists.

Run `python3 analysis/catalog.py /path/to/impact-labs-december-2026/data` on the published synthetic data to recreate the reference and two review lists.

- [Pallets past estimate](analysis/pallet-review.csv) includes rack location, label date, estimate source and committed count. An estimate is a review signal only. Neither order lines nor driver sheets identify the pallet that filled an order.
- [Quantity checks](analysis/limit-review.csv) compares requested cases against the Dec 11 catalog. Limits may have changed since ordering. These are advisory and do not block approval.

For OAuth, the Alchemy provider identifier is case sensitive. Run `pnpm profile:connect` interactively, equivalent to `alchemy profile edit --profile food-bank --add Cloudflare`.
