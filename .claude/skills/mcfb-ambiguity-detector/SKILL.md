---
name: mcfb-ambiguity-detector
description: "Identify uncertainty in MCFB comments and order evidence before staff act. Use for vague product requests, shorthand numbers, missing units, repeat-order requests, ambiguous times, conflicting labels, or unsupported assumptions."
---

# MCFB Ambiguity Detector

Read [source and authority rules](references/source-and-authority.md) before working. Apply them to every step. Use this skill as optional staff decision support, independent of the application's deterministic checks.

## Procedure

1. Identify the decision staff need to make. Extract only explicit facts relevant to that decision.
2. Check item identity, quantity, unit, pack size, target order, prior-order reference, timing, storage restrictions, and authorization for missing or competing interpretations.
3. Separate numbers describing households, dates, times, and food quantities. A numeral used as a homophone or shorthand is not a confirmed quantity. Preserve uncertainty instead of choosing a convenient interpretation.
4. For "same as last time", require the specific prior order or a confirmed list. For "more protein", retain the broad category and leave type and quantity unknown.
5. Ask the minimum concrete clarification that resolves the uncertainty. Do not transform questions into authorized changes.
6. Return clear evidence when a fact is known. Avoid inventing ambiguity in a well-specified request, and do not infer certainty from order status alone.

## Output

Return known facts, unknown or conflicting fields, clarification_needed, and focused clarification questions. Numeric unknowns use null.

If the task supplies an exact response schema, honor it without extra fields. Report unknown numeric values as null. Do not replace uncertainty with invented facts to satisfy a schema. Return a concise verification request if the required evidence is unavailable.
