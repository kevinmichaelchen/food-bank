# Grader hardening

Date: 2026-12-12

The grader now reports structural checks separately from semantic review and production readiness. A successful process exit means complete structural checks. It does not mean a Claude skill passed evaluation or a production release is approved.

## Reproduced defects

Seven probes were executed against the original grader and the revised grader. The original source is preserved in `audit/grade-original.py`. Results appear in `audit/grader-before.json` and `audit/grader-after.json`.

| Probe | Original behavior | Revised behavior |
| --- | --- | --- |
| Empty responses | Exit 0, all 30 cases NOT_RUN | Exit 1, incomplete coverage |
| Unknown case ID | Silently ignored, exit 0 | Input error, exit 2 |
| Nested quantity `true` replacing `1` | PASS_STRUCTURAL | FAIL with the exact nested field path |
| CM-01 without required draft | PASS_STRUCTURAL | FAIL, missing required text |
| Correct fields plus unsupported delivery/authorization claim | Extra claim ignored, PASS_STRUCTURAL | FAIL, unexpected answer field |
| Duplicate JSON quantity key | Last value accepted, PASS_STRUCTURAL | Input error, exit 2 |
| Answer provided as array | Unhandled AttributeError | JSON input error, exit 2 |

The nested boolean probe also omitted its draft, as the original suite fixture did. The separate unit regression supplies a draft and still fails specifically at `answer.changes[0].latest_known`, isolating the nested type defect.

## Verification

Command:

```sh
python -m unittest discover -s tests -p test_grade.py -v
```

Observed result: 65 tests passed. The tests cover strict JSON parsing, input envelopes, duplicate IDs, unknown IDs, missing answers, recursive types, ordered arrays, unexpected fields, required drafts, optional text, suite configuration, file errors, CLI exit codes, exact byte hashes, and mandatory semantic review.

The completed suite also has 36 tests for `release_gate.py` and 35 tests for `run_claude_evals.py`. Combined command `python -m unittest discover -s tests -v` passed 136 tests in 2.904 seconds. Gate tests reject missing evidence, changed file hashes, missing skill files, non-Claude smoke declarations, exposed answer keys, duplicate or incomplete case reviews, AI-only reviews, pending reviews, invalid timestamps, and incomplete candidate responses. A failed baseline remains measurable when its evidence and reviews are complete.

Gate input handling was tightened for malformed runner metadata, overflowing JSON floats, malformed grader output, escaped Unicode report output, and input changes between the gate's hashing step and grading. The positive gate test uses synthetic declarations and verifies schema mechanics only. It does not authenticate Claude, a human reviewer, or production readiness.

## API runner verification

Every provider call in the runner tests is mocked. No request reached Anthropic, and these results provide no model-performance evidence.

The runner now imports the existing strict parser correctly, validates every case before creating output, and sends only case ID, task, and input to the model. Tests check omission of evaluator notes, expected answers, source metadata, and the API key from prompts and output files. The key appears only in the request header.

The cases hash now identifies the same byte snapshot used to construct prompts. Provider JSON uses strict duplicate-key and nonfinite-number checks. Truncation, tool output, malformed JSON, wrong case IDs, invalid answer types, and unexpected fields fail the request. HTTP failures record the status code. Other failures record the exception class without its potentially sensitive message.

The runner writes an initial `IN_PROGRESS` manifest before the first request and updates it after each attempted case. A failed request stops subsequent calls and records `INCOMPLETE`. Changed or deleted case or skill-reference files produce `SOURCE_CHANGED`. An interruption leaves the incomplete manifest available for inspection.

Skill loading includes nested Markdown references and rejects package or reference symlinks leaving the selected package/root. API evidence declares `package_files_sha256` for `SKILL.md` and the loaded references. The gate checks each file hash, requires coverage of all current Markdown references, and rejects path traversal. API runs also require `run_status: COMPLETE` and `source_unchanged: true` before recorded evaluation evidence is complete.

These are tests of grader mechanics. The complete-suite positive fixture copies the answer key and adds clearly labeled placeholder draft text. It is deliberately not evidence of model performance. No Claude execution occurred in these tests.

## CLI compatibility and output

The original command remains valid:

```sh
python grade.py responses.jsonl
```

Optional `--cases` and `--answer-key` paths support isolated test suites. Each JSONL record has `case_id`, an object `answer`, and an optional object `metadata`. Other envelope fields fail input validation.

| Exit | Meaning |
| --- | --- |
| 0 | Every required case has passed structural checks and input validation |
| 1 | A structural mismatch or missing case exists |
| 2 | A response, input file, or suite configuration is invalid |

The old status `PASS_STRUCTURAL` is now `STRUCTURAL_PASS`. Report consumers must update their status lookup. Summary also includes `FAIL` and `NOT_RUN`.

The report includes `structural_checks_complete`, `input_valid`, `input_errors`, `coverage`, and SHA-256 hashes of the exact bytes read for responses, cases, and the answer key. File hashes do not authenticate a model or reviewer. Supplied metadata appears only under `unverified_response_metadata`.

Every report sets `release_ready` to false. Every answered case has `semantic_review_status: NOT_REVIEWED`. Mandatory review applies to all workflows, including numerical answers with plausible but unsupported explanations.

## Contracts and remaining limits

Numeric integers and equal finite floats compare equally. Booleans do not count as numbers. `null` stays distinct from zero, blank text, and missing fields. Array order is strict. Unexpected fields fail at every depth.

Cases support explicit `required_text_fields` and `optional_text_fields`. The existing CM-01 and CM-02 prompt wording supplies the legacy required `draft` contract. CM-03 permits an optional draft. An explicitly declared empty text contract overrides this legacy inference.

The grader checks text presence and type, not meaning. Incorrect Spanish, false fulfillment claims inside a draft, unsafe recommendations, unsupported causal claims, and misleading uncertainty require human semantic review. A nonempty malicious draft passes only the text-presence check and remains blocked for release.

Input files are bounded at 20 MiB. A response line is bounded at 1 MiB, and at most 10,000 nonblank response records are processed. Oversized input receives an error. Invalid UTF-8 and escaped surrogate characters do not produce an unhandled reporting traceback.

Production validation still requires real model runs without answer-key exposure, evidence bound to exact skill versions, human review of generated language, and operational tests outside this grader.
