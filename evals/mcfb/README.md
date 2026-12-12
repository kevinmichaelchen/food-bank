# MCFB optional skill evaluation suite

60 regression cases across 10 optional workflows, six per workflow. The project skills live in `../../.claude/skills/mcfb-*/SKILL.md` when this suite is at `evals/mcfb/` in the Order Guard repository. The application's normal calculations and approval checks remain deterministic.

## What was executed

| Evidence | Result | Limit |
| --- | --- | --- |
| Skill format validation | 10/10 valid | Format only, not behavior or native installation |
| Source audit | 10/10 checks, 17 metrics reconciled | Synthetic source data |
| Baseline on available OpenAI subagents | 60/60 structural after corrected key | Not Claude, no claimed improvement |
| Skill-assisted OpenAI subagents | 60/60 structural | Includes five fresh responses to clarified tasks |
| Evaluation tooling | 136 tests passing | Provider calls mocked |
| Native Claude baseline/skill runs | NOT RUN | No configured Claude API credential in this environment |
| Staff acceptance and production deployment | NOT RUN | Separate operational validation |

The first baseline and skill-assisted runs both scored 59/60. The missed exact-match check was a faulty expected answer: CM-01 asked for changed lines but its key omitted the source's added milk row. Independent semantic review found the fourth row valid. The original responses and original benchmark remain in `audit/`. Five task definitions were clarified and rerun with the skills in a fresh context. The baseline was regraded, not separately rerun for those five clarified tasks. See `audit/BENCHMARK-CHANGES.md`.

Both conditions reached the same structural score. These results do not demonstrate a skill lift. The suite contains constrained output tasks and developer-inspected adversarial cases. It is a regression set, not an untouched holdout or evidence of production accuracy.

## Run local tooling checks

From the repository root:

```sh
python -m unittest discover -s evals/mcfb/tests -v
python evals/mcfb/audit/verify_sources.py --suite evals/mcfb --output evals/mcfb/audit/source-audit-results.json
python evals/mcfb/grade.py evals/mcfb/runs/openai-skill/responses.jsonl
```

The grader rejects unknown or duplicate case IDs, malformed JSON, duplicate keys, nonfinite values, boolean/number confusion, missing drafts, unsupported extra fields, and incomplete coverage. Exit 0 means all structural checks passed. It does not certify the prose, Claude behavior, staff usability, or production readiness. Every report preserves this distinction.

## Run Claude with and without instructions

Configure `ANTHROPIC_API_KEY` privately on the execution machine. Select an explicit model identifier in `CLAUDE_EVAL_MODEL`. Use the same model for both conditions. Calls incur provider charges. No operational tools are exposed to the model.

```sh
python evals/mcfb/run_claude_evals.py --condition baseline --model "$CLAUDE_EVAL_MODEL" --out evals/mcfb/runs/claude-baseline
python evals/mcfb/run_claude_evals.py --condition skill --model "$CLAUDE_EVAL_MODEL" --out evals/mcfb/runs/claude-skill
python evals/mcfb/grade.py evals/mcfb/runs/claude-baseline/responses.jsonl
python evals/mcfb/grade.py evals/mcfb/runs/claude-skill/responses.jsonl
```

The runner sends each task in a fresh Messages API request. In the skill condition it explicitly loads that skill's instructions and Markdown references. It never sends the answer key or evaluator review notes. It preserves raw provider output, message/model metadata, usage, and file hashes. It refuses to overwrite an existing run. It stops on the first provider or response error and records incomplete evidence. It detects source and skill drift.

This API procedure tests instruction behavior. Separately verify Claude Code discovers the project skills and follows their references. These project files do not automatically install into Claude.ai or the user's personal ChatGPT skill directory. The application draft endpoint does not automatically load the project skills.

## Review and release evidence

For each live run, a staff reviewer must inspect every response against `cases.json` and its `manual_review` requirement. Inspect all prose, not only JSON booleans. Confirm Spanish meaning, quantity and unit accuracy, evidence limits, partner privacy, and no unsupported operational claims.

Reviewer clarification for PS-01: the preserved `manual_review` phrase "Explain recorded reasons" means check that the answer does not contradict the recorded evidence. PS-01's strict response schema asks only for counts and notification status. A cause explanation is not required. Verify the loss totals and unknown notification status, with no claim of a sent message or milk arrival. This documentation correction leaves the executed case files and their hashes unchanged.

Save `semantic-review.json` beside each live run with `responses_sha256`, `cases_sha256`, `reviewer_type: "human"`, the actual `reviewer`, an offset-aware `reviewed_at`, and `cases: [{"case_id": "...", "status": "PASS" or "FAIL", "notes": "specific review rationale"}]`. Use the hashes from that run. Do not mark unfinished reviews as passed.

```sh
python evals/mcfb/release_gate.py --baseline evals/mcfb/runs/claude-baseline --skill evals/mcfb/runs/claude-skill
```

This gate verifies recorded Claude evidence, complete coverage, current instruction/reference hashes, and human review declarations. Hashes bind the files, not the reviewer's identity or provider authenticity. Even complete evaluation evidence does not certify production. Staff authentication, audit identity, real export compatibility, export-cycle consistency, operational acceptance, and deployment controls remain separate work.

## Source boundaries

The source CSVs are the published synthetic Problem 3 records. Order/SKU pairs repeat and must not be collapsed. Blank picked values remain unknown. There are 141 cut-status rows but 131 numeric-loss rows. All 131 numeric-loss rows have unknown notification evidence. No actual call savings, food outcomes, arrival confirmations, or production integrations were measured.

The supplied orders and order lines match the new repository's sample files. The full delivery CSV was added from repository commit `1bfefd753089cbc80a513e2d04a26ae802fc0f07`; all 30 fields used by DI-01/02/03 match it. Source audit details are in `audit/CASE-AUDIT.md` and `audit/delivery-source-verification.json`.

Official project sources:

- https://github.com/Houston-Claude-Community/impact-labs-december-2026/tree/main/data
- https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/main/problems/3-partner-ordering.md
- https://code.claude.com/docs/en/skills
- https://platform.claude.com/docs/en/api/messages/create
