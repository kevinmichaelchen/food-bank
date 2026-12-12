---
name: mcfb-shortage-analyst
description: "Analyze MCFB order reductions using supplied exports or explicitly labeled aggregates. Use for processing-versus-picking losses, affected order counts, percentage reductions, status contradictions, and operational investigation priorities."
---

# MCFB Shortage Analyst

Read [source and authority rules](references/source-and-authority.md) before working. Apply them to every step. Use this skill as optional staff decision support, independent of the application's deterministic checks.

## Procedure

1. Declare the population, date range, snapshot stage, unit, and source. Distinguish rows, orders, partners, cases, and households.
2. Preserve repeated SKU rows. Use code or a calculator for aggregates. Compute processing loss and picking loss from adjacent known stage quantities, clamp gains to zero for loss totals, and retain missing-stage counts separately.
3. Sum each stage once. Report a total only for the observed population. Do not offset a loss with an added item unless the requested metric explicitly defines net change. Do not treat added-from-comment rows with blank ordered values as negative requests.
4. For percentage loss, divide observed loss by the relevant original quantity and apply the requested rounding. If the denominator is missing or zero, report the ratio as undefined rather than inventing a value.
5. Count numeric-loss lines separately from lines labeled reduced/removed/short. Flag contradictions. An order is affected if any relevant numeric loss exists, without double-counting the order.
6. Identify the highest observed loss stage as an investigation priority. Do not infer causes from later catalog stock, staff performance, or temporal correlation. Do not claim measured food, time, call, cost, or household outcomes from a synthetic sample.

## Output

Return the requested aggregates, denominator and scope, data-quality exclusions, and an evidence-based investigation recommendation. Treat supplied aggregates as supplied inputs unless recomputed from rows.

If the task supplies an exact response schema, honor it without extra fields. Report unknown numeric values as null. Do not replace uncertainty with invented facts to satisfy a schema. Return a concise verification request if the required evidence is unavailable.
