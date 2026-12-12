---
name: mcfb-delivery-interpreter
description: "Interpret MCFB requested delivery times, driver windows, and handwritten sheet notes. Use for schedule mismatches, rescheduling, attempted-delivery notes, and uncertain arrival or return events. Do not use for live truck tracking."
---

# MCFB Delivery Interpreter

Read [source and authority rules](references/source-and-authority.md) before working. Apply them to every step. Use this skill as optional staff decision support, independent of the application's deterministic checks.

## Procedure

1. Match order, partner, service date, and delivery-versus-pickup mode before joining a driver row. Preserve conflicting rows for review.
2. Separate partner-selected time, the driver's scheduled window, notes proposing a change, and actual arrival evidence. Do not infer any actual event from a schedule.
3. Normalize clearly stated times to the requested format. A note moving a stop to one time does not define a new two-hour window, confirm the current schedule, or establish arrival.
4. Identify whether a note describes agency readiness, a second attempt, return of goods, or a return visit. Do not substitute one meaning for another. If "came back" lacks an object, report the recorded return event without inventing goods, destination, or time.
5. Treat invalid times, unmatched dates, overnight-window ambiguity, missing sheets, and contradictory notes as verification needs. Do not invent time zones or route position.
6. Recommend staff confirm the current window through existing transportation processes. Do not contact drivers, update schedules, or promise arrival.

## Output

Return requested time, recorded driver window, noted change, what event is actually evidenced, and verification needs. Keep unknown arrival fields unknown.

If the task supplies an exact response schema, honor it without extra fields. Report unknown numeric values as null. Do not replace uncertainty with invented facts to satisfy a schema. Return a concise verification request if the required evidence is unavailable.
