---
name: evidence-first
description: Ground any design, copy, metric or demo claim in this food-bank repo in the MCFB builder pack, the event rubric, the real sample CSVs and vetted design references before building. Use before designing a screen, writing README/DEMO text, quoting a number, adding a constraint, or preparing a judged demo for /rescue or /orders.
---

# Evidence first

Judges score Impact, Works, Scale and Innovation equally and reward honesty about what's faked. A confident claim the sample data contradicts costs points, so research before you design.

Sources, sample facts and design references are in [references/sources.md](references/sources.md). Read it first.

## Workflow

1. **Name the one person.** Take the staff role from the brief's "Who runs it" row. Also name who gets the paper or message outside the tool.
2. **Read the limits.** Read the brief's "What you can't change" section and the pack's "Make it plug in" rules. Build inside them. Don't add restrictions the sources don't state.
3. **Look at references** before choosing a layout (see the design table in `references/sources.md`). Use them for patterns, not for facts about MCFB.
4. **Recompute every number you show** from `sample/` and say what it counts. Two true numbers can differ by definition: for example, ≤2 estimated days gives 37 pallets, while 0–2 without past-estimate pallets gives 24.
5. **Write down unknowns** rather than filling them in. The briefs list several, such as today's waste and partner call volume.
6. **State what's real and what's simulated** in the README or DEMO. Claim only what you ran and saw.

## Traps in the sample data

- `est_days_left` is the pack's estimate, "Not an MCFB rule"; 152 of 309 pallets have no label date.
- Sorted boxes keep the original donation date (all 14 are M3000). A naive oldest-first sort picks a non-food pallet.
- A blank `can_take_same_day_offer` means "nobody knows".
- 100 of the 437 calendar rows are cancelled.
- `*_ILLUSTRATIVE.csv` files are guesses. Never derive call volume, savings or waste from them.
- Partner phone numbers aren't in the data, and partner location is ZIP and town only.
