---
name: orders-review
description: Design, build, test or demo the /orders route and /replay.html — MCFB Problem 3 partner ordering — where Programs staff review order changes from exports, see holds and driver windows, and edit a partner draft they send themselves. Use for changes to src/review.ts, src/replay*.ts, src/rules.ts, src/queue.ts, public/index.html, public/replay.html or the Partner orders demo.
---

# /orders and /replay: partner order review

## Brief contract ([Problem 3](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/63eb55d12ff53873a324da889d8c2a4e170dfb4d/problems/3-partner-ordering.md))

- **In:** the Available Food List, order and order-line exports, and delivery sheets (`sample/p3_*.csv`).
- **Out:** "Something partners read without another login … or help that lets staff answer a call faster."
- **Audience:** Programs staff (the Programs Facilitator). The partner volunteer appears only through "Preview as pantry" or as reviewed text.
- **Limits:** orders live in Primarius, so you can't change it or connect to it. Partner phone numbers and some addresses are private. "No new app to learn."

## Already documented (reuse, don't re-derive)

`README.md`, `DEMO.md` and `SYSTEMS.md` hold the verified counts and the story orders: SO900581 for the opening pickup conflict, SO900464 for the replay, SO900430 for the freezer and time holds, SO900431, SO900201 and SO900198. `analysis/ui-audit.md` lists the friction found by three model reviews; no staff have tested it.

## Design guidance

- Use `compareAttention` for the queue and home summary. Prioritize picked freezer conflicts, other picked holds, then other conflicts. Break ties by requested date and ID. Do not pin an example or assume pickup or delivery is pending.

- **Item lines stay visible by default.** The user asked why items were hidden, and the README now says "All lines appear by default." Show ordered → released → picked for every line. Don't fold lines into a collapsed section.
- **Show provenance on every value:** which export and column it came from, and when a value is a template, a catalog expansion (`sample/catalog.json`) or a model suggestion. Model output never hides the original partner comment and never clears a rule.
- From `analysis/ui-audit.md`: each hold gets its own heading and staff action, above the draft. Use the same status names throughout. Keep the reviewer's place in the queue after approval.
- **Keyboard** — In Partner orders, press / to search, ↑/↓ to move through results, Enter to review, D to draft and ? for help. Test **Shortcuts** (the keyboard icon on narrow screens) with the switch off, after a reload and after turning it back on. The control must stay reachable when ? is disabled. Check that typing in a field never triggers a draft. See [WCAG 2.1.4](https://www.w3.org/WAI/WCAG21/Understanding/character-key-shortcuts.html).
- **Replay is a simulation.** `/replay.html` opens at the latest available export stage and sheet for the selected example. **Start over** resets the stage, sheet and draft. The replay uses the bundled public synthetic set. It never reads the watched folder, posts approvals, sends or calls AI. Never give a partner the replay URL.

## Tests and demo

- The tests are `src/rules.test.ts`, `replay.test.ts`, `page.test.ts`, `integration.test.ts` and `routes.test.ts`. Add a regression using a real order number for each rule change. Run `pnpm check`.
- Demo per `DEMO.md` and end on the volunteer's update. Never present the replay as a saved delivery, a prevented call or a measured impact.
