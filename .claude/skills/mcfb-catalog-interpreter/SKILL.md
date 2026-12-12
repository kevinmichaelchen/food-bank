---
name: mcfb-catalog-interpreter
description: "Explain MCFB food catalog names, storage, pack sizes, and known limits from dated supplied catalog rows. Use for abbreviated product labels, mixed pallets, assorted proteins, case-to-unit conversions, or unclear package information."
---

# MCFB Catalog Interpreter

Read [source and authority rules](references/source-and-authority.md) before working. Apply them to every step. Use this skill as optional staff decision support, independent of the application's deterministic checks.

## Procedure

1. Match the exact product code, description, storage category, and catalog date. Report conflicting product mappings instead of selecting one silently.
2. Expand abbreviations only when the source supports the meaning. Preserve the original code for traceability. Assorted or mixed products do not identify exact ingredients or contents.
3. Parse explicit pack notation. A pack with n units of volume v has nominal volume n times v per case. Keep case count, inner units, weight, and volume separate. Do not infer pallet dimensions or box counts from pallet weight.
4. Use a conversion only in its documented context. A later catalog conversion is nominal and does not confirm how much was packed, picked, or delivered on an earlier order.
5. State storage and weight as listed. Mark unknown species, allergens, dietary suitability, expiration, exact contents, or dimensions as unknown. Photos illustrate categories and do not establish contents.
6. Treat available-case counts and limits as dated snapshots, not live availability, eligibility, allocations, or reservations. Request verification before promising stock.

## Output

Return known product facts, applicable nominal conversions, source date, and explicitly unknown attributes. Follow any requested JSON field names and units.

If the task supplies an exact response schema, honor it without extra fields. Report unknown numeric values as null. Do not replace uncertainty with invented facts to satisfy a schema. Return a concise verification request if the required evidence is unavailable.
