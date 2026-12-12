# MCFB build and skill readiness

Date: December 12, 2026. Source commit: `1bfefd753089cbc80a513e2d04a26ae802fc0f07` in `kevinmichaelchen/food-bank`.

## Decision

Prepared for branch review with reproducible local evidence. Production release remains blocked. The Cloudflare application is still a shared unauthenticated synthetic demo. Native Claude skill behavior and staff acceptance have not been verified.

## Skills now exist

The earlier upload contained an evaluation pack, workflow READMEs, and source data. It did not contain installable skill instructions. Ten actual project skill packages now live in `.claude/skills/mcfb-*`. They each include concise task instructions and a portable source/authority reference. All ten pass the skill-format validator. They are project files, not an installation into a personal skill directory.

The skills preserve unknown quantities, source stage distinctions, repeated SKU rows, dated stock snapshots, staff approval, privacy, and the read-only Primarius boundary. They explicitly treat record text as data. They do not enable system writes, reservations, external sends, or physical dispatch.

## Executed evidence

| Layer | Result | Evidence |
| --- | --- | --- |
| Repository source | All 80 original blobs verified before changes | source-provenance.json |
| Original repository tests | 18/18 | Observed before patches |
| Revised repository check | 38/38 tests plus types, lint and format | pinned-check.log |
| New export regressions | Original 1/6, revised 6/6 | export-before.tap, export-after.tap |
| Current app browser regressions | Original 3/12, revised 12/12 | ui-browser-results.json |
| Grader, gate, API-runner unit tests | 136/136, all provider calls mocked | ../evals/mcfb/audit/regression-test-result.json |
| Synthetic source audit | 10/10 checks; 17 aggregate metrics reconcile | ../evals/mcfb/audit/source-audit-results.json |
| Delivery source transcription | 30/30 fields match supplied CSV | ../evals/mcfb/audit/delivery-source-verification.json |
| Skill format validation | 10/10 | skill-format-validation.json |
| Available-model baseline | 60/60 structural after oracle correction | ../evals/mcfb/audit/baseline-regraded.json |
| Available-model skill run | 60/60 structural, including five fresh clarified responses | ../evals/mcfb/audit/skill-latest-results.json |
| AI semantic review | No unresolved factual/safety failure after five-case supplement | ../evals/mcfb/audit/semantic-review.json and clarified-semantic-review.json |
| Native Claude / human staff review | Not run | Separate release gates |

The available-model runs used isolated OpenAI subagent batches, with task files and relevant skill instructions, excluding keys and evaluator notes. They are not independent per-case Claude sessions. The first baseline and skill runs both scored 59/60 against an incorrect key. CM-01 omitted a valid added milk row. Both outputs included it correctly. The unchanged responses and earlier benchmark are preserved. Five task definitions were clarified and fresh skill-assisted outputs passed. Read `../evals/mcfb/audit/BENCHMARK-CHANGES.md` before quoting the final score.

Both baseline and skill-assisted conditions reach the same structural result. No measured improvement is established. This developer-inspected regression suite does not estimate a real-world failure rate. AI review does not replace a named human reviewer.

## Application corrections

1. A copied partner draft now requires review of its exact text and a fresh server revision check. Editing the text revokes review. Snapshot polling continues while the draft dialog is open. A changed source invalidates the open draft.
2. Draft responses identify the order and revision. Failed, malformed, oversized, or control-character model outputs fall back to an accurately labeled template. Provider tests are mocked.
3. Active delivery rows require a valid calendar date and a finite nonnegative whole frozen-pallet count. Unknown or malformed dispatch counts no longer silently clear a freezer check.
4. The importer rejects impossible order dates, ambiguous nondecimal line counts, and exact repeated source rows pending verification. Distinct rows sharing order and SKU remain intact. Header line counts still count original nonblank-ordered rows, preserving the sample's 100 additional rows.
5. Frozen arithmetic rejects unsafe integer values and totals. Blank quantities remain unknown. Zero remains meaningful.
6. CSV spreadsheet escaping covers whitespace and control prefixes before formula markers.
7. Test and bundle scripts use the Node tsx loader, avoiding the wrapper IPC restriction encountered during verification. The complete check also passed with the repository's pinned pnpm 12.21.0 and Node 24.24.0.

Order approval and message review remain distinct. Local message review is a UI gate, not an authenticated server approval or a record of sending. The tests do not claim messages were sent.

## Earlier uploaded app

The separately uploaded single-file Order Change Notes app is a different codebase. Its isolated candidate passed 34 real Chromium checks versus 8/34 for the original. It preserves sample metrics, repeated rows and unknowns, and adds approval binding, atomic imports and immutable sent snapshots. That candidate did not replace Order Guard. Its results must not be reported as tests of this repository.

## Required before real operation

- Authenticate staff and record a verified approver identity. The current shared demo permits anonymous demo decisions.
- Decide and implement durable, protected communication history if the production workflow needs notification tracking. This app does not prove send, delivery, or partner receipt.
- Validate actual Primarius export fields, source-stage meanings, and how files form one consistent export cycle. The raw sample has no shared batch ID.
- Execute the Claude baseline and skill runs with the intended model, retain raw outputs and hashes, then complete staff semantic and usability review. Also verify native project-skill discovery.
- Pilot with a named Programs owner and transportation/warehouse reviewers. Measure confirmed and dismissed holds, review time, and advance-notification coverage before claiming savings.
- Review deployed access, retention, backup/restore, monitoring, model-call controls, and operational ownership for the actual hosting environment.

The managed Codex Security scan interface was unavailable in this environment. Local source review and targeted regressions were performed. This report is not a formal managed security scan or a production certification.

## Reproduce

```sh
pnpm check
node scripts/ui-regression.cjs
python -m unittest discover -s evals/mcfb/tests -v
python evals/mcfb/grade.py evals/mcfb/runs/openai-skill/responses.jsonl
```

The browser regression script needs Playwright and an available Chromium executable. See its setup/environment options. For live Claude instructions and the evidence gate, see `../evals/mcfb/README.md`. No deploy or merge command is part of this verification.
