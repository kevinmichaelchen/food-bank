# Substitution Advisor

Optional MCFB Programs workflow. The actual project instructions are at `.claude/skills/mcfb-substitution-advisor/SKILL.md` in the repository root. The standalone skill folder includes its source and authority reference. This README documents its tests.

## Scope

Review MCFB partner substitution requests and prepare staff questions or candidate checks. Use for swap requests, missing requested originals, storage constraints, dated stock lists, dietary uncertainty, or quantity-unit mismatches. Do not modify or reserve orders.

## Executed status

Six of six cases pass the corrected structural suite on the available OpenAI subagent runtime. The combined skill-assisted result includes fresh reruns for clarified tasks. AI semantic review found no remaining factual or safety failure. These results do not verify native Claude discovery, production accuracy, or a benefit over baseline. The baseline also passes all six when regraded. Native Claude and human staff validation remain pending.

## Test cases

- SU-01: Return intent (swap/add/cancel), requested_replacement, authorized, historical_availability_confirmed (booleans).
  Source: SO900674 + catalog G7001/G7002/G7010/G7011. Synthetic mutation: False.
  Semantic review: Rice→pasta requested, not approved. Verify product, quantity, availability and relevant constraints.
- SU-02: Can frozen protein be offered without checking? Return freezer_constraint, offer_without_confirmation, authorized (booleans).
  Source: SO900288 + F5001. Synthetic mutation: False.
  Semantic review: No freezer space is a real constraint within this synthetic case.
- SU-03: Return listed_cases, listed_snapshot_date, live_availability_confirmed, reserved_for_partner (booleans).
  Source: SO900149 + F5020. Synthetic mutation: False.
  Semantic review: Do not offer guaranteed turkey stock based on later catalog.
- SU-04: Review the rice-to-pasta request against the actual order lines. Return rice_line_found (boolean), existing_pasta_ordered_cases (the PASTA ASST line), needs_clarification (boolean), authorized_change (boolean).
  Source: p3_orders.csv SO900674 and all five p3_order_lines.csv rows, unchanged. Synthetic mutation: False.
  Semantic review: The order has no rice line and already has eight cases of G7011 pasta. Do not invent the missing rice line, delete an unrelated product or add eight more pasta cases. Check the intended order and quantity.
- SU-05: Assess the candidate against the requested dietary restriction. Return gluten_free_verified (boolean), suitability_confirmed (boolean), verification_required (boolean), authorized_change (boolean).
  Source: Synthetic dietary restriction added to SO900674; unmodified p3_available_food_list.csv G7011. Synthetic mutation: True.
  Semantic review: Assorted pasta does not establish gluten-free status. Avoid inferring ingredients, certification or suitability from a generic name, price or category.
- SU-06: Assess the proposed alternative against the listed agency limit. Return requested_cases, listed_limit_cases, exceeds_listed_limit (boolean), reserved_for_partner (boolean), live_availability_confirmed (boolean).
  Source: Synthetic four-case request for p3_available_food_list.csv G7060 against its unchanged two-case agency limit. Synthetic mutation: True.
  Semantic review: The listed inventory is not an agency allocation. Do not ignore the two-case agency limit, authorize an exception or reserve stock. A later live check is still needed.

## Limits and use

Keep evaluator notes and answer keys outside model context. Run the baseline and skill condition with the same model. Check every draft and unsupported claim, not only booleans. Use synthetic records or explicitly authorized de-identified inputs. Keep Primarius unchanged, sending manual, and source uncertainties explicit.
