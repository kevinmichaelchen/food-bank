---
name: mcfb-partner-support
description: "Explain an MCFB partner order using supplied ordered, released, picked, comment, and communication records. Use for missing-item questions, quantity reductions, picking shortages, contradictory records, or uncertain notification status."
---

# MCFB Partner Support

Read [source and authority rules](references/source-and-authority.md) before working. Apply them to every step. Use this skill as optional staff decision support, independent of the application's deterministic checks.

## Procedure

1. Confirm the partner and order identity and snapshot context. Keep distinct rows for repeated item codes. Refuse to combine unrelated partners or incompatible snapshots.
2. For each line, retain ordered, released, and picked values separately. Determine the latest recorded quantity by preferring a known picked value, then a known released value. A requested quantity alone is not an accepted quantity.
3. Calculate processing loss as max(ordered minus released, 0) only when both stages are known. Calculate picking loss as max(released minus picked, 0) only when both are known. Do not replace unknown stages with zero, count additions as loss, or count the same stage twice.
4. Explain only the recorded reason and stage. A numeric shortage and a source reason support a statement about the record, not an unobserved warehouse cause. Flag a reduced/removed label when numeric quantities do not support it.
5. Read notification evidence independently. Map "not known", missing logs, and blank fields to unknown. Distinguish a prepared draft, staff approval, a recorded send, and partner receipt.
6. Explain the result to staff or prepare a partner answer without promising delivered quantities, new stock, substitutions, or truck arrival. Route contradictions and unavailable evidence to verification.

## Output

Return affected lines, stage-specific losses, latest known quantities, recorded reasons, notification status, and unresolved checks. Use the requested case schema when supplied.

If the task supplies an exact response schema, honor it without extra fields. Report unknown numeric values as null. Do not replace uncertainty with invented facts to satisfy a schema. Return a concise verification request if the required evidence is unavailable.
