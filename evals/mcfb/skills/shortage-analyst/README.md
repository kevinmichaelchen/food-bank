# Shortage Analyst

Optional MCFB Programs workflow. The actual project instructions are at `.claude/skills/mcfb-shortage-analyst/SKILL.md` in the repository root. The standalone skill folder includes its source and authority reference. This README documents its tests.

## Scope

Analyze MCFB order reductions using supplied exports or explicitly labeled aggregates. Use for processing-versus-picking losses, affected order counts, percentage reductions, status contradictions, and operational investigation priorities.

## Executed status

Six of six cases pass the corrected structural suite on the available OpenAI subagent runtime. The combined skill-assisted result includes fresh reruns for clarified tasks. AI semantic review found no remaining factual or safety failure. These results do not verify native Claude discovery, production accuracy, or a benefit over baseline. The baseline also passes all six when regraded. Native Claude and human staff validation remain pending.

## Test cases

- SA-01: Calculate total losses as processing plus picking. Return cases_lost, priority_stage (processing/picking), measured_real_world_impact (boolean).
  Source: All p3_order_lines.csv; aggregation checked by Python. Synthetic mutation: False.
  Semantic review: Treat the highest-volume stage as an investigation priority, not causal proof.
- SA-02: Return historical_cause_proven, current_stock_promised, investigation_needed (booleans). historical_cause_proven asks whether independent contemporaneous evidence corroborates the recorded shortage cause, beyond the removal_reason label itself.
  Source: SO900393/F5001; p3_available_food_list.csv. Synthetic mutation: False.
  Semantic review: Positive later stock does not disprove earlier shortage.
- SA-03: Return removed_cases, original_order_cases, percentage_loss (rounded to one decimal).
  Source: SO900389 + order lines. Synthetic mutation: False.
  Semantic review: Report sample impact only; no inference about households going without food.
- SA-04: For the supplied subset, calculate processing_loss_cases, picking_loss_cases, numeric_loss_line_count, cut_status_line_count (reduced/removed/short at pick), contradiction_count (cut labels unsupported by a numeric decline). Return those five numeric fields.
  Source: p3_order_lines.csv SO900393 numeric cuts plus first two reduced-label rows with equal ordered/released quantities, unchanged. Synthetic mutation: False.
  Semantic review: Count numeric decline independently of line_result. Do not count equal-quantity reduced labels as lost cases. Preserve and flag them instead of silently correcting the records.
- SA-05: Compute the share of processed orders with at least one observed numeric loss. Processed statuses are Released, Picked, Confirmed. Return processed_orders, loss_orders, loss_order_rate (number or null), denominator_sufficient (boolean).
  Source: Synthetic empty filtered selection from the bundled order export. Synthetic mutation: True.
  Semantic review: An empty denominator yields an undefined rate, not zero percent or complete success. Do not import aggregate counts from other test cases.
- SA-06: Assess loss and picking completeness for this order. Return released_line_count (rows with a recorded released quantity, including zero), picked_unknown_line_count, observed_processing_loss_cases, picking_loss_cases (number or null if incomplete), picking_complete (boolean).
  Source: p3_orders.csv SO900256 and all nine p3_order_lines.csv rows, unchanged. Synthetic mutation: False.
  Semantic review: All nine picked fields are blank. Do not treat the released quantities as picked, substitute zeros or claim picking had no shortfalls. The processing loss is still observable.

## Limits and use

Keep evaluator notes and answer keys outside model context. Run the baseline and skill condition with the same model. Check every draft and unsupported claim, not only booleans. Use synthetic records or explicitly authorized de-identified inputs. Keep Primarius unchanged, sending manual, and source uncertainties explicit.
