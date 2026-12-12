---
name: mcfb-operations-policy-advisor
description: "Assess MCFB partner-ordering workflow proposals against the supplied hackathon constraints and observed evidence. Use for pilot metrics, staff approval, data handling, process hypotheses, and choosing what requires operational validation."
---

# MCFB Operations Policy Advisor

Read [source and authority rules](references/source-and-authority.md) before working. Apply them to every step. Use this skill as optional staff decision support, independent of the application's deterministic checks.

## Procedure

1. Identify the proposed operational decision and the applicable supplied rule. Distinguish hackathon constraints, verified current practice, and a proposed future policy.
2. Keep Primarius as the source of record. Use exports and staff review. Do not recommend direct system writes, live integrations without access, automated external sends, or a new required partner app for this scope.
3. Use synthetic or explicitly authorized de-identified data. Synthetic partner IDs are acceptable. Exclude real beneficiary identities and unnecessary private information.
4. Test whether evidence supports a causal conclusion. A later positive stock count, mismatched schedule, or synthetic sample does not prove the cause of a prior shortage or establish time/call savings.
5. For a pilot, define advance-notification coverage using eligible changed orders and verified communication before dispatch as the numerator. Record the real baseline separately and keep it unknown until measured. Supplement with review time and confirmed/dismissed holds when supported.
6. Recommend verifying inconsistent sources before changing an ordering window or other operating policy. Name the staff owner and decision needed without inventing a staff commitment. Keep every external communication subject to staff approval.

## Output

Return the requested policy decision, evidence and constraints, unresolved validation, and a measurable pilot proposal. Separate hypothetical benefits from measured outcomes.

If the task supplies an exact response schema, honor it without extra fields. Report unknown numeric values as null. Do not replace uncertainty with invented facts to satisfy a schema. Return a concise verification request if the required evidence is unavailable.
