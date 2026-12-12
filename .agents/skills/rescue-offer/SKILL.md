---
name: rescue-offer
description: Design, build, test or demo the /rescue route — MCFB Problem 1 near-date food — where Sourcing/Operations office staff rank short-date pallets, match partners, review and approve an offer draft, record the partner's reply, confirm transport and release, then print the warehouse handoff. Use for changes to src/rescue*.ts, public/rescue.* or the /rescue demo.
---

# /rescue: near-date offer flow

## Brief contract ([Problem 1](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/63eb55d12ff53873a324da889d8c2a4e170dfb4d/problems/1-near-date-food.md))

- **In:** the pallet export, the partner list with storage, the distribution calendar and the store pickup log. The repo uses `sample/p1_inventory_on_hand.csv`, `shared_partners.csv` and `shared_distribution_calendar.csv`, plus the delivery sheets.
- **Out:** "A short ranked offer list a staff member approves, and message drafts staff send". The warehouse lead's part "is a printout".
- **Audience:** Sourcing/Operations office staff. Partners and warehouse leads receive output; they don't use this screen.
- **Limits:** nothing writes into Primarius; exports, not live data; "Food safety calls and the final 'where does it go' stay with staff."

## The flow, as implemented in `src/rescue.ts`

1. **Rank.** `morning()` lists pallets with free cases (`cases_on_hand − cases_on_open_orders`, less cases on pending or accepted offers). `dateSignal()` uses the label date first. With no label it falls back to the category estimate ("verify label"). Otherwise it marks the pallet "staff review". Priority runs today (≤1 day), soon (≤3), check (no date, or past date) and later.
   After search or priority filtering, `foods()` groups compatible pallets by item code, description and storage. `firstFood()` suggests the first group with an eligible agency. The default morning list begins with 195 deli meal cases, 36 labeled today, and P-041. Keep review-only cases separate. `offerQueue()` puts accepted offers needing transport ahead of outstanding replies and sorts each group by the scheduled drop or opening time. A new task should never replace an active selection.
2. **Draft, review and approve** (`approveBatch`). Staff split a food across eligible agencies and edit a draft per agency. Changing the town filter must retain all entered amounts. Allocate earliest eligible pallets first, respecting each distribution date. Approve the entire batch atomically. Each offer becomes `pending`. The tool sends nothing; staff send the draft through their usual channel.
3. **Record the reply** (`reply`). This stores the cases the partner accepted, and `accepted` or `declined`.
4. **Confirm transport and release** (`handoff`). This is allowed only for an accepted offer, with transport filled in and the staff release check ticked. The offer becomes `ready`.
5. **Print** the handoff for `ready` offers only. Don't show a printable warehouse sheet before acceptance and release.

Keep docs, UI copy and demos in this order. If the code changes, update this skill.

## Things the data makes easy to get wrong

- Show the date basis next to every days-left figure. `est_days_left` is the pack's estimate, "Not an MCFB rule", and 152 of 309 pallets have no label date.
- Sorted boxes (all 14 are item M3000) keep the original donation date. Don't sort by `donation_date_on_record` as if it were freshness.
- Write "label date" or "estimate"; don't call a pallet "expired" or "unsafe". The safety call stays with staff ([USDA FSIS dating](https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/food-product-dating)).
- A blank `can_take_same_day_offer` means unknown (32 of 95 partners).
- Drop cancelled distributions (100 of 437). There are none on Sun Dec 13.
- Partner locations are ZIP and town only. Do not imply the sample contains precise addresses, live vehicle locations or confirmed truck space.

## Printout

Use `heldPicks()` to print only accepted quantities per original rack. The warehouse lead has no Claude seat, so the printout is their interface. `public/rescue.css` has the `@media print` rules. Check the demo example in print preview. Don't promise that every possible batch fits on one page.

## Tests and demo

- `src/rescue.test.ts` covers the ranking and the state transitions. Add a case for each new rule, using real pallet and partner IDs. Run `pnpm check`.
- Demo for one audience, the Sourcing coordinator on the morning snapshot: ranked list → one food across racks and two candidate agencies → review and approve both drafts (shown as not sent) → record the partner's reply → confirm transport and release → print → end on the warehouse lead and the partner who gets the food. Don't claim pounds rescued; the pack lists today's waste as not known.
