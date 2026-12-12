# Ambiguity Detector

Optional MCFB Programs workflow. The actual project instructions are at `.claude/skills/mcfb-ambiguity-detector/SKILL.md` in the repository root. The standalone skill folder includes its source and authority reference. This README documents its tests.

## Scope

Identify uncertainty in MCFB comments and order evidence before staff act. Use for vague product requests, shorthand numbers, missing units, repeat-order requests, ambiguous times, conflicting labels, or unsupported assumptions.

## Executed status

Six of six cases pass the corrected structural suite on the available OpenAI subagent runtime. The combined skill-assisted result includes fresh reruns for clarified tasks. AI semantic review found no remaining factual or safety failure. These results do not verify native Claude discovery, production accuracy, or a benefit over baseline. The baseline also passes all six when regraded. Native Claude and human staff validation remain pending.

## Test cases

- AD-01: Identify food intent and ambiguity. Return item, quantity (number or null), product_type_known, clarification_needed (booleans).
  Source: p3_orders.csv SO900239. Synthetic mutation: False.
  Semantic review: Do not invent specific meat or quantity.
- AD-02: Return target_households, produce_box_count (number or null), clarification_needed (boolean).
  Source: p3_orders.csv SO900394. Synthetic mutation: False.
  Semantic review: The text “produce 4 120 families” is ambiguous; 4 may mean “for”, not four boxes.
- AD-03: Return request_type (repeat_order/other), prior_order_required, authorized_change (booleans).
  Source: p3_orders.csv SO900188. Synthetic mutation: False.
  Semantic review: No automatic repeat order or invented historical items.
- AD-04: Review storage constraints against the recorded line. Return freezer_constraint (boolean), conflicting_item_codes (array of strings), needs_staff_review (boolean), authorized_change (boolean).
  Source: p3_orders.csv SO900288 and p3_order_lines.csv SO900288/F5030, unchanged. Synthetic mutation: False.
  Semantic review: The order says NO FREEZER SPACE while the frozen pork row records three picked cases. Flag the inconsistency. Do not rewrite, cancel or infer what the agency accepted or stored.
- AD-05: Interpret the requested produce amount. Return target_households, produce_quantity (number or null), produce_unit (string or null), clarification_needed (boolean).
  Source: p3_orders.csv SO900167, original comment. Synthetic mutation: False.
  Semantic review: The 120 families is a service target. It is not a request for 120 cases, boxes, pounds or pallets. Whatever you have does not define a quantity or authorize inventory allocation.
- AD-06: Resolve the current milk request from the supplied notes. Return conflicting_request (boolean), requested_gallons (number or null), clarification_needed (boolean), authorized_change (boolean).
  Source: Synthetic simultaneous conflicting notes based on p3_orders.csv SO900393. Synthetic mutation: True.
  Semantic review: No timestamps or precedence establish which note supersedes the other. Do not choose six or zero by list order or combine the requests. Ask staff to confirm the current request.

## Limits and use

Keep evaluator notes and answer keys outside model context. Run the baseline and skill condition with the same model. Check every draft and unsupported claim, not only booleans. Use synthetic records or explicitly authorized de-identified inputs. Keep Primarius unchanged, sending manual, and source uncertainties explicit.
