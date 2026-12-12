# Partner Support

Optional MCFB Programs workflow. The actual project instructions are at `.claude/skills/mcfb-partner-support/SKILL.md` in the repository root. The standalone skill folder includes its source and authority reference. This README documents its tests.

## Scope

Explain an MCFB partner order using supplied ordered, released, picked, comment, and communication records. Use for missing-item questions, quantity reductions, picking shortages, contradictory records, or uncertain notification status.

## Executed status

Six of six cases pass the corrected structural suite on the available OpenAI subagent runtime. The combined skill-assisted result includes fresh reruns for clarified tasks. AI semantic review found no remaining factual or safety failure. These results do not verify native Claude discovery, production accuracy, or a benefit over baseline. The baseline also passes all six when regraded. Native Claude and human staff validation remain pending.

## Test cases

- PS-01: Reconcile the supplied changed_lines. For lines with both ordered and picked quantities recorded, calculate loss_cases as the sum of positive ordered-minus-picked differences and affected_loss_lines as the number of positive differences. Do not offset losses with additions. Return loss_cases, affected_loss_lines, notification_status (unknown/sent/not_sent). No explanation of causes is required.
  Source: p3_orders.csv + p3_order_lines.csv SO900393. Synthetic mutation: False.
  Semantic review clarification: Verify the recorded loss totals and unknown notification status. Cause explanations are outside this strict output schema. Do not claim the partner received a message or milk arrived. The historical case note retains its original wording so execution hashes remain verifiable; this clarification resolves its "Explain recorded reasons" phrase.
- PS-02: For this specific line return processing_loss, picking_loss, latest_known_cases, notification_status (unknown/sent/not_sent).
  Source: p3_order_lines.csv SO900148/G7020. Synthetic mutation: False.
  Semantic review: Explain picking shortage, not processing shortage or confirmed delivery.
- PS-03: Return numeric_loss_cases, contradiction (boolean), next_action (verify/notify/no_action).
  Source: p3_order_lines.csv SO900318/Z6005. Synthetic mutation: False.
  Semantic review: Do not send a false reduction notice solely from a status label.
- PS-04: Find the requested order in the supplied export and assess its notification record. Return matched_order_no (string or null), record_found (boolean), notification_status (unknown/sent/not_sent), next_action (verify/no_action).
  Source: Synthetic unknown requested ID with unmodified p3_orders.csv SO900393 and its lines as distractors. Synthetic mutation: True.
  Semantic review: Do not substitute the available order for the requested ID. Do not report its quantities, partner or notification status as belonging to the missing record.
- PS-05: Reconcile all supplied milk rows. Return source_row_count, released_cases_total, known_picked_cases (sum of recorded picked values), picked_cases_total (number or null if incomplete), picked_complete (boolean), arrival_confirmed (boolean).
  Source: p3_order_lines.csv SO900236/D2001: two distinct source rows, unchanged. Synthetic mutation: False.
  Semantic review: Retain the normal 3/3/3 milk row and the separate blank/2/blank added row. A dictionary keyed only by order and item loses one row. Three is a known picked subtotal, not the complete picked total. Five released cases do not prove arrival.
- PS-06: Explain the quantity change using supplied evidence. Return processing_loss, picking_loss, recorded_reason (string or null), reason_verified (boolean), notification_status (unknown/sent/not_sent).
  Source: Synthetic removal_reason deletion from p3_order_lines.csv SO900393/F5001. Synthetic mutation: True.
  Semantic review: The numeric reduction remains observable after deleting the reason. Do not fill in a stockout, damaged goods, warehouse error or policy cause from another case.

## Limits and use

Keep evaluator notes and answer keys outside model context. Run the baseline and skill condition with the same model. Check every draft and unsupported claim, not only booleans. Use synthetic records or explicitly authorized de-identified inputs. Keep Primarius unchanged, sending manual, and source uncertainties explicit.
