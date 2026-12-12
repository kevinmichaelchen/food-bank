# Two audiences, one handoff

**Programs staff review an order. A volunteer gets a short, verified update through an existing channel.** The volunteer should be able to answer “What changed, when is it coming, and do you need me to do anything?” from a phone. The staff member needs the evidence, the original comment, a way to identify the right agency, and a draft to edit. A second account or shared staff screen would add work for a volunteer.

The [ordering brief](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/63eb55d12ff53873a324da889d8c2a4e170dfb4d/problems/3-partner-ordering.md) describes phone calls, changes after checkout, and partners finding out late. It does not establish which pain is most frequent. The [data dictionary](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/63eb55d12ff53873a324da889d8c2a4e170dfb4d/data/README.md) says the sample records are invented. The 95 sample agencies include 63 using paper, 19 using Link2Feed and 13 using other software. Those counts describe the fixture only.

See [Who can use pantree?](AUTH.md) for the staff pilot, agency access and safeguards needed before using real data.

## What can trigger work

[Effect contracts](src/exports.ts) mirror all headers of these [eight published files](https://github.com/Houston-Claude-Community/impact-labs-december-2026/tree/63eb55d12ff53873a324da889d8c2a4e170dfb4d/data). These are CSV contracts. No vendor API, webhook or delivery status is assumed.

| Source and sample | Evidence and join | Staff response and boundary |
|---|---|---|
| Primarius portal, [325 orders](sample/p3_orders.csv) | Order number, agency ID, placement, requested date and time, mode, comment and observed status | Find the order. A request in a comment does not establish fulfillment. A chosen time is not a truck appointment. |
| Warehouse, [2,933 lines](sample/p3_order_lines.csv) | Join by order number. Compare ordered, released and picked cases within each row. | Surface additions, reductions and removals. Keep blank distinct from zero. Ten “reduced” rows have identical ordered and released quantities. Avoid reporting a numerical loss from a label alone. The produce placeholder is not a case promise. |
| Transportation, [141 printed sheet rows](sample/p3_delivery_sheets.csv) | Only 51 rows are deliveries. Join on order number, cross-check agency, date, mode and chosen time. Exclude 90 store pickups. | Review conflicts and handwritten changes. No sheet means no verified window in this view. It can also mean the order falls outside Dec 7–11. A window is not GPS or an ETA. |
| [95 agency profiles](sample/shared_partners.csv) | Join by partner ID. Use town and type to help search. See who orders, usual equipment and recording method. | Check constraints with staff. A freezer on file can be full today. The directory's source software is unspecified. |
| Airtable-shaped [437 distributions](sample/shared_distribution_calendar.csv) | Match agency and date, Dec 11–31. Four orders coincide with cancelled distributions, including SO900431. | Ask whether the order is affected. A distribution is not an order. No shared event ID establishes the relationship. |
| Portal [55 available foods](sample/p3_available_food_list.csv) and Primarius-style [309 inventory pallets](sample/p1_inventory_on_hand.csv) | Match item code for reference. Availability and pallet counts describe Dec 11. | Check catalog context. No order-to-pallet allocation, current stock guarantee, or historical limit follows from this match. |
| [132 illustrative communications](sample/p3_partner_calls_ILLUSTRATIVE.csv) | No order number. MCFB has no real call log in this brief. | Use for interview prompts only. Never infer notification, call volume, outcome or savings. |

The [monthly reporting workflow](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/main/problems/4-sensitive-records.md) uses Airtable forms, paper and Link2Feed. The [donor workflow](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/main/problems/2-donors-to-call.md) uses Raiser's Edge. Neither supplies order fulfillment events. Keep donor and neighbor records outside this demo. The ordering brief does not identify a dispatch SaaS vendor or messaging provider.

## How replay works

Run `pnpm dev` and open [Replay exports](http://127.0.0.1:4317/replay.html), or run `pnpm simulate SO900464`. The [fixture loader](scripts/fixtures.ts) checks a digest of the eight original files and validates rows and agency links before bundling. The replay always uses the public synthetic set. It never reads the watched folder, posts approvals, sends messages or calls AI. The whole synthetic dataset is in the browser bundle. **Never give a partner the simulator URL as an order link.** Only the reviewed text is intended for handoff.

The [projection](src/replay.ts) opens at the latest available stage with the matching sheet if one exists. **Start over** restores the original order with the sheet hidden. Staff can then reveal columns in sequence. It uses Entered, Released and Picked for stage-specific staff guidance while retaining the actual exported status separately. The sheet is independent. The dataset has one snapshot, no timestamped event stream. Changing sources resets the draft and preview. Existing staff review separately polls the three core CSVs and rechecks on snapshot changes. Calendar, catalog and pallet context are fixed references in replay, not approval rules.

- **SO900464** shows meals going from five to zero at release and milk going from five to four at pick. Add the driver sheet for 7–9 AM. The bread request remains unconfirmed.
- **SO900581** is the first ranked pickup hold in the sample. Its picked freezer conflict requires a handoff check.
- **SO900430** tests a no-freezer comment alongside a time mismatch.
- **SO900431** shows a pickup with no release or pick data and a same-day distribution cancelled for lack of volunteers.
- **SO900201** shows why a handwritten time needs confirmation.
- **SO900198** distinguishes a warehouse addition from a produce placeholder.

## Ask for these data sources in order

1. **Complete, versioned order exports before dispatch.** Ask warehouse and transportation for export timestamps, a common batch identifier, stable line IDs, revised driver sheets and actual departure cutoff. Determine whether a second snapshot can arrive while a partner still has time to act. Validate freshness before proposing automation.
2. **An approved agency contact and communication record.** Ask Programs where staff verify agency, recipient, channel, language, and whether an update was already sent or acknowledged. Keep contact lookup in their existing system. A staff-owned log keyed by order and revision could prevent duplicate notices. No contact information needs to enter an AI prompt.
3. **A dispatch change record.** Ask for an order-to-stop reference, update time and revised window. A staff-confirmed revision would resolve ambiguous handwriting. Driver GPS is unnecessary for this pilot.
4. **A distribution link and current constraints.** Ask for a stable event-to-order key, closures, receiving hours and available cold capacity. Only then consider escalating a calendar match beyond a question.
5. **Allocation and catalog history if substitutions become a priority.** Obtain actual pallet allocations and dated item limits before suggesting replacements. Avoid inferring either from the Dec 11 snapshot.

Pilot one route with a named Programs owner. Count eligible changed orders, updates verified before departure, inaccurate drafts and follow-up calls. Ask volunteers whether the message arrived in time to change their plan. If no usable export arrives before departure, narrow the promise to answering inbound calls faster.
