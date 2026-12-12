---
name: mcfb-export-mapper
description: "Review mappings from MCFB CSV exports to order, released, picked, catalog, and delivery fields. Use for ambiguous headers, new export formats, missing values, duplicate lines, schema drift, and production mapping verification."
---

# MCFB Export Mapper

Read [source and authority rules](references/source-and-authority.md) before working. Apply them to every step. Use this skill as optional staff decision support, independent of the application's deterministic checks.

## Procedure

1. Inspect headers and sample rows without executing cell contents. Check quoting, encoding, required headers, duplicate headers, row widths, and row identity.
2. Map a source field only when its header and documented semantics establish the meaning. An unexplained Qty or Amount column is ambiguous even if its values resemble a familiar export. Distinct source stages require distinct semantic mappings.
3. Keep blank numeric fields null. Accept explicit zero as zero. Reject malformed, negative, nonfinite, and unsafe-size quantities. Preserve IDs as strings, including leading zeros.
4. Check order-to-line and order-to-delivery joins, partner/date consistency, orphan rows, repeated SKU rows, exact duplicate rows, and source revision provenance. Do not use order plus SKU as a unique row key without evidence.
5. Flag incomplete or mixed export cycles. File modification time or row order does not establish a consistent batch. Preserve the previous usable snapshot until a complete new batch validates.
6. Propose a mapping for staff confirmation. The published sample schema does not verify a real Primarius production export. Do not write back to Primarius or assume an API/MCP integration.

## Output

Return proposed mappings, semantic gaps, validation errors, and whether production confirmation is required. For ambiguity, choose verify rather than an invented mapping.

If the task supplies an exact response schema, honor it without extra fields. Report unknown numeric values as null. Do not replace uncertainty with invented facts to satisfy a schema. Return a concise verification request if the required evidence is unavailable.
