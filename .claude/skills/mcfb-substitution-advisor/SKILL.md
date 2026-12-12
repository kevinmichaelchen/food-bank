---
name: mcfb-substitution-advisor
description: "Review MCFB partner substitution requests and prepare staff questions or candidate checks. Use for swap requests, missing requested originals, storage constraints, dated stock lists, dietary uncertainty, or quantity-unit mismatches. Do not modify or reserve orders."
---

# MCFB Substitution Advisor

Read [source and authority rules](references/source-and-authority.md) before working. Apply them to every step. Use this skill as optional staff decision support, independent of the application's deterministic checks.

## Procedure

1. Extract the requested original and replacement, quantity, and unit without turning the request into approval. Check whether the original appears in the supplied order.
2. Keep a missing original unresolved. Do not add the replacement or label a swap complete when the target line is absent, repeated ambiguously, or already changed.
3. Check explicit freezer/refrigeration capacity, diet/allergen information, product eligibility, pack units, and quantity constraints. Unknown suitability requires verification. Do not infer assorted-product contents.
4. Treat catalog availability as a dated count. It does not establish live stock, historical availability at ordering, or a reservation for this partner.
5. Present a supported candidate only as a staff-reviewed proposal. If there is no evidence for a specific candidate, ask for the missing information instead of inventing an equivalent.
6. Keep authorization and inventory changes false unless an explicit supplied record establishes the relevant fact. This skill still performs no writes, commitments, or external sends. No reply means no change.

## Output

Return request intent, original and replacement, constraints, unresolved checks, and authorization/availability status. Do not promise an offer before required checks.

If the task supplies an exact response schema, honor it without extra fields. Report unknown numeric values as null. Do not replace uncertainty with invented facts to satisfy a schema. Return a concise verification request if the required evidence is unavailable.
