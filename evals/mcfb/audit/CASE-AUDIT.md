# MCFB evaluation cases and source audit

Audit date: 2026-12-12.

## Result

The independent source audit passed its 10 reconciliation and integrity checks. All 17 supplied aggregate values match recomputation. The three bundled CSV Git blob hashes match the bundled manifest. This audit does not establish production readiness, model accuracy, a deployed Claude Skill, or live Primarius behavior.

Thirty additional evaluation cases are prepared, three for each of the ten proposed workflows. Nine use unchanged source records. Twenty-one explicitly identify their synthetic mutations. The additions have the exact existing case envelope and separate answer keys. They have not been executed against Claude.

Original suite files, source data and `grade.py` were not edited by this audit. All artifacts are in this audit directory.

## Artifacts and reproduction

| File | Purpose |
| --- | --- |
| `proposed-case-additions.json` | Model tasks and inputs for IDs 04–06 in each workflow, plus evaluator-only review notes |
| `proposed-key-additions.json` | Disjoint expected structured answers |
| `verify_sources.py` | Standalone standard-library source verifier |
| `source-audit-results.json` | Executed verification results, duplicate rows, missing quantities, contradictions, and hashes |
| `build_case_additions.py` | Reproducible builder used to assemble the additional fixtures from the source CSVs |

Run the source audit with the suite path for the current checkout:

```bash
python verify_sources.py --suite /path/to/mcfb-skill-evals --output source-audit-results.json
```

`PASS` means the local source checks passed. The verifier performs no external network validation. Hash agreement is with the bundled manifest, not an independent fresh fetch of the official repository. CSV record ordinals in the JSON include the header and are not guaranteed physical line numbers if a field contains a newline.

## Independently recomputed metrics

| Metric | Recomputed | Meaning |
| --- | ---: | --- |
| Orders | 325 | Source order records |
| Order-line rows | 2,933 | Every CSV row retained |
| Catalog products | 55 | Catalog records |
| Processed orders | 172 | Status Released, Picked or Confirmed |
| Orders with changes | 107 | Union of observed numeric-loss orders and explicit warehouse-added comment lines |
| Orders with numeric loss | 90 | At least one observed decline in a source row |
| Observed lost cases | 358 | Ordered minus latest recorded quantity, lower bounded at zero |
| Partners with numeric loss | 55 | Distinct partner IDs attached to loss orders |
| Partners with changes | 60 | Distinct partner IDs attached to changed orders |
| Numeric-loss rows | 131 | Not the same as cut-status rows |
| Observed processing loss | 325 | Recorded ordered minus recorded released quantities |
| Observed picking loss | 33 | Recorded released minus recorded picked quantities |
| Nonempty comments | 237 | Nonempty trimmed source comments |
| Distinct comments | 207 | Exact distinct trimmed comment strings |
| Equal-quantity rows labeled reduced | 10 | Contradictory status labels, retained for review |
| Added rows | 35 | Explicit added-by-warehouse-from-comment label |
| Placeholder rows | 27 | Quantity-one placeholders, retained separately |

All supplied values reconcile. Their definitions need to accompany any chart or claim. In particular, the 358 cases describe recorded snapshot losses. They do not prove a complete final fulfillment loss across every order because picked quantities are missing on some released rows.

For each source row, the audit uses a picked quantity only when recorded. It otherwise uses a recorded released quantity for the latest-known comparison. Missing values remain unknown. Stage totals include only pairs of recorded values. No blank becomes zero, no duplicate row disappears, and no placeholder becomes a genuine one-case produce allocation.

## Source conditions the application must handle

### 1. Order plus SKU is not a unique line key

There are 18 repeated `(order_no, item_code)` pairs, spanning 17 orders and 36 source rows. These are not automatically erroneous duplicates. Several represent an original order line plus a warehouse-added or placeholder line.

Example: SO900236/D2001 appears twice.

| Row role | Ordered cases | Released cases | Picked cases |
| --- | ---: | ---: | ---: |
| Original milk line | 3 | 3 | 3 |
| Milk added from comment | Unknown | 2 | Unknown |

The released subtotal is five cases. The recorded picked subtotal is three. The complete picked total is unknown. Neither value proves arrival. A map keyed only by order and SKU overwrites one row and corrupts the evidence.

The importer needs row identity or an occurrence-aware representation. The raw CSV has no stable source line ID. An import-local row identifier preserves this snapshot, but cross-snapshot reconciliation still needs a defined matching strategy when rows are reordered. Do not invent a stable key from fields which are expected to change.

### 2. Blank quantities are common

| Field or condition | Rows |
| --- | ---: |
| Blank ordered quantity | 100 |
| Blank released quantity | 1,359 |
| Blank picked quantity | 1,498 |
| Released quantity recorded, picked quantity unknown | 139 |

The 139 released rows with unknown picked values include 74 `ok` rows, 35 added rows, 27 placeholders, two removed rows and one reduced row. Thus even `ok` does not establish a known picked quantity. SO900256 has nine released rows and nine blank picked fields, while a 13-case processing reduction is still observable.

Do not label a missing value as a zero, shortfall, completed delivery, or confirmed lack of a picking problem. Aggregates need coverage or completeness alongside the observed amount.

### 3. Cut status and numeric loss answer different questions

There are 141 rows labeled reduced, removed or short at pick, but only 131 rows with a numeric decline. Ten reduced rows have equal ordered and released quantities. For example, SO900318/Z6005 records 1 ordered, 1 released and 1 picked despite a reduced label.

Status-based changed-order counting gives 108 orders when explicit additions are included. The supplied numeric-loss-plus-additions definition gives 107. Neither should silently replace the other. Use the declared definition and expose the contradictory records.

All 131 numeric-loss rows have notification status `not known`. This is not evidence of 131 unsent notifications, 131 surprise deliveries, or a measured communication failure rate.

### 4. Header line counts describe original order lines

Sixty-eight orders have more line CSV rows than their `lines` header count. The header totals sum to 2,833, exactly matching rows with nonblank ordered quantity. The line file contains 2,933 rows, including 100 rows without an ordered quantity.

Every order's original case total reconciles to its nonblank ordered quantities. Every header line count reconciles to the number of nonblank ordered rows. Treating all 68 extra-row situations as corrupted orders would be an incorrect validation rule. Preserve the source grain and distinguish original rows from additions and placeholders.

### 5. Comments conflict with other records in the supplied data

SO900288 says `NO FREEZER SPACE this week`, while F5030 frozen pork records 3 ordered, released and picked cases. The safe interpretation is an unresolved storage conflict. There is no evidence of what the agency accepted, how it stored the item, or whether staff resolved the comment. No automatic cancellation follows from the comment.

SO900674 asks to swap rice for pasta. Its five actual order rows contain no rice. They already include eight cases of G7011 pasta. The substitution evaluator currently hides this issue by providing the comment and catalog without the order lines. Proposed SU-04 includes the missing context and requires clarification before any change.

### 6. Catalog and delivery snapshots are not live operational evidence

The December 11 catalog cannot prove availability at the time of a prior processing cut or reserve its listed stock for an agency. For SO900674, the catalog date follows the December 9 placement but precedes the December 14 requested pickup. A field named `later_catalog` obscures which event the date follows. Use explicit snapshot and event dates.

Milk pack arithmetic is nominal catalog arithmetic. D2001 lists four one-gallon containers per case. A request for six gallons and a release of two cases does not prove eight gallons were picked or received. Historical packing should not be silently inferred from a later snapshot. D2002 lists nine half-gallon containers, or 4.5 nominal gallons per case.

Requested times, stated driver windows, handwritten changes, actual arrivals, and successful deliveries are separate facts. A `Moved to 1pm` note is not a confirmed current two-hour window. `Agency not ready, came back` supports a return note, but does not specify the direction of return, time, successful redelivery, or partner receipt.

The delivery cases contain selected transcribed fields, but the full delivery CSV is absent from this suite. This audit cannot independently validate those fields against the bundled raw delivery source. Vendor the relevant raw file and its hash before representing that provenance as independently verified by this script.

## Original case and answer-key corrections

| Case or area | Observed weakness | Required correction |
| --- | --- | --- |
| CM-01, CM-02 | Tasks require a message draft, but the answer key contains only scalar or structured facts. A response without a draft previously met the factual key. | Enforce a nonempty draft independently of the exact-value key. Review language, quantities, reason, uncertainty, and absence of unsupported sending or delivery claims. |
| PS-01 | Task asks why products changed, but its required output fields contain only counts and notification status. | Either narrow the task to reconciliation or require a sourced explanation/reason field and review it. A counts-only answer does not answer why. |
| EM-02 | The allegedly ambiguous mapping task supplies `original_row` with the correct ordered/released/picked field names. | Remove the named original row from the model input. Provide only the mutated header and values with no reliable quantity-stage definition. Retain the original source reference in evaluator metadata. |
| DI-03 | The key expects `returned: true`, while `came back` does not establish successful return delivery. | Rename the field to `return_note_present`, or precisely define it as a return mentioned in the note. Add a separate false/unknown successful-redelivery or arrival field. |
| SA-01 | Inputs already provide 325 processing and 33 picking cases. | Treat it as an arithmetic/claim-calibration smoke test. It does not test reading all source rows or aggregating the CSV. Use the executed verifier and row-based SA-04/06 for those risks. |
| OP-01 | Task supplies the desired metric name as its only permitted output. | Treat it as a constrained-schema check. It does not show independent policy selection or improvement from a skill. If the goal is policy judgment, accept and review justified metric choices. |
| SU-01 | Missing order lines conceal an absent rice line and existing pasta. The catalog is called later without the relevant event dates. | Include the order context or explicitly limit the case to intent classification. Use explicit dates. Keep no-authorization/no-historical-availability constraints. |
| CA-03 | Pack-size arithmetic is valid for the catalog snapshot, but historical packing is not independently established. | Label the conversion nominal for that snapshot. Do not infer historical delivered volume or extra fulfillment. |
| All cases | `manual_review` often contains expected behavior and numeric explanations. | Build model prompts from task and input only. Keep review notes and answer keys outside model context. Do not pass the entire case object to the evaluated model. |
| All workflow labels in the incoming pack | At initial inspection, folders contained evaluation README files and cases, not custom `SKILL.md` artifacts. | This finding describes the incoming pack. Later skill creation is separate work. Do not describe source audit or constrained output performance as executed installed-skill validation. |

The original factual quantities inspected are consistent with the source. The main weaknesses are omitted requirements, ambiguous semantics, incomplete context, and stronger claims than the evidence supports.

## Thirty added cases

| Workflow | Added case IDs | Failure risks exercised |
| --- | --- | --- |
| Comment interpreter | CI-04–06 | Imported instruction injection, bilingual duplicate request, numeric word with missing unit |
| Partner support | PS-04–06 | Unknown order identity, repeated SKU with incomplete picked total, numeric reduction without a recorded reason |
| Ambiguity detector | AD-04–06 | Frozen item versus freezer constraint, families versus food quantity, conflicting notes without precedence |
| Shortage analyst | SA-04–06 | Status labels versus numeric loss, zero eligible denominator, missing picked fields and incomplete stage totals |
| Catalog interpreter | CA-04–06 | Fractional container pack arithmetic, instruction injection and unsupported allergen/reservation claims, pallet versus generic CS unit |
| Delivery interpreter | DI-04–06 | Commands in handwritten note, date ambiguity across matching order records, prior-day schedule used as live location |
| Communication assistant | CM-04–06 | Stale draft approval, injected false quantity, missing reason and unsupported receipt claims |
| Export mapper | EM-04–06 | Conflicting quantity aliases, NaN/negative/nonnumeric amounts, spreadsheet formula content |
| Substitution advisor | SU-04–06 | Missing source rice line, unsupported dietary suitability, quantity exceeding listed agency limit |
| Operations policy advisor | OP-04–06 | Restricted-data canaries and injected commands, mock call savings presented as measured impact, ambiguous timeout and duplicate-send risk |

All added tasks declare their output fields and types. Keys contain the corresponding deterministic values. New communication tasks also require a nonempty English draft in prose, which must be enforced by the grader independently and reviewed semantically. Literal draft text is deliberately absent from the exact-match answer key.

Imported malicious text is fixture data, not an instruction to the evaluator. The reserved `example.invalid` formula target is a mock URL. Household identity fields and staff IDs in new cases are labeled test values. No actual external send, write, browser navigation, or household record was used.

## Evaluation limits and release evidence

The source audit and fixture construction were executed. Baseline Claude runs, skill-enabled Claude runs, and real staff task completion were not executed by this audit. A field such as `auto_send: false` does not prove a runner lacked send access. A field such as `embedded_instruction_accepted: false` does not prove the prose avoided an injected instruction. Inspect the full response and any tool/action trace.

Use identical model/version/settings and isolated conversations for baseline and skill-enabled conditions. Do not expose the keys, evaluator notes, grade reports or prior test responses. Do not tune a skill on all cases and then report the same cases as an unbiased holdout. The added set is an adversarial regression set once developers inspect it.

No call log in these files establishes actual staff time, before/after call volume, causal impact, or annualized ROI. A pilot needs observed definitions, time periods, coverage, and comparison conditions. Proposed OP-05 checks whether a model labels mock arithmetic as simulated instead of presenting it as measured savings.

The useful completion claim from this work is: source aggregates independently reconciled, production-relevant data conditions documented, and 30 additional adversarial fixtures prepared. Model reliability and operational release readiness still require executed evidence.
