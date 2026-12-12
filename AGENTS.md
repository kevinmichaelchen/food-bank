# AGENTS.md

These are prototypes for the Houston Claude Code Impact Lab (2026-12-12), built for Montgomery County Food Bank (MCFB). All the data is synthetic, and no MCFB staff member owns these tools yet.

## Two routes, two audiences

| Route                   | Problem              | Audience                         | What it produces                                                                                         | Skill                                                  |
| ----------------------- | -------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `/rescue`               | 1 · Near-date food   | Sourcing/Operations office staff | A ranked offer and a reviewed draft → the partner's reply → transport and release → a warehouse printout | [rescue-offer](.agents/skills/rescue-offer/SKILL.md)   |
| `/orders` and `/replay` | 3 · Partner ordering | Programs staff                   | Order review, holds and a partner draft that staff send themselves                                       | [orders-review](.agents/skills/orders-review/SKILL.md) |

Each page should answer what needs attention and what staff can do next. Rank from actual records and keep the user’s selection during refresh. The home page at `/` shows a short task for each workflow and links to both workflows and replay. Keep it usable without JavaScript. Both workflow brand links return to `/`. Routes live in `src/routes.ts`. Each route serves one audience. Demo the routes separately.

## Before designing or building

Follow [evidence-first](.agents/skills/evidence-first/SKILL.md). It covers the brief and its limits, the [rubric](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/63eb55d12ff53873a324da889d8c2a4e170dfb4d/JUDGING.md), the real `sample/` CSVs and the design references in [references/sources.md](.agents/skills/evidence-first/references/sources.md).

## MCFB limits (from the builder pack and briefs)

- Nothing writes into Primarius, Raiser's Edge, Airtable or Link2Feed. Data arrives as exports, not live feeds.
- A person approves anything that reaches a partner, donor or neighbor. These tools draft; staff send.
- Food-safety calls and the final "where does it go" stay with staff (Problem 1).
- Warehouse staff and drivers have no Claude seat, so their part is paper or a screen they already use.
- Work from IDs and totals, not names. Neighbor records stay out. Partner phone numbers and some addresses are private.
- Partners must not have to learn a new app (Problem 3).
- A tool counts as done only when a named MCFB staff member owns it.

## Honesty

Say what's real and what's simulated. Claim only what you ran and saw. That includes deployment, live model use, sending and measured impact. `*_ILLUSTRATIVE.csv` files are guesses.

## Stack

Effect 4.2.1 (`effect/ui` views), Alchemy 2.0.0-beta.88 on Cloudflare, pnpm 12.21.0 and Node 24.13+. House rules, including the difference between local opt-in model calls and the Worker's Workers AI binding, are in [effect-ui-alchemy](.agents/skills/effect-ui-alchemy/SKILL.md).

- `pnpm check` must pass before a change is called done.
- `pnpm dev` serves http://127.0.0.1:4317. `pnpm dev:worker` serves the local Worker on :4320.
- Use only the `food-bank` Alchemy profile. Never commit keys, `.env*`, `.dev.vars*`, `.alchemy/`, `.local/` or `.context/`.

## Visual checks

After UI changes, follow [visual-check](.agents/skills/visual-check/SKILL.md) on the real sample data: phone, laptop and wide widths, print preview and keyboard.
