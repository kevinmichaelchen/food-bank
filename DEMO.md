# pantree demos

**Before recording**, run `pnpm dev` and open [pantree](http://127.0.0.1:4317/). Sign in using the generated password. On macOS, copy it privately with `pbcopy < .local/demo-password` in a second terminal. Keep credentials off camera. Stay in that browser profile as you switch pages. Use **Sign out** in the sidebar or **Menu** when finished.

Rehearse one story for a 90-second recording. Both use synthetic Houston data. Each ends with something staff can use outside the app.

## Food rescue · Sourcing and Operations

Start in a signed-in profile with no prior offers at [Food rescue](http://127.0.0.1:4317/rescue). The morning list uses Dec 11, 2026, at 6:30 AM. The pantry reply and transport below are **simulated inputs** for this rehearsal.

| Time   | Show                                                                                                                                          | Explain                                                                                                                                                        |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0–15s  | Select **Mixed produce box** in **Today & soon**. Expand **Dates and rack locations**, then close it.                                         | Six pallets add up to 108 cases. The date estimates put 19 today and 70 tomorrow. Staff still check labels, condition and existing orders.                     |
| 15–30s | Enter **24** beside **P-041** in Magnolia. Choose **Map**, select **Conroe**, and enter **15** beside **P-049**.                              | We can split the food. Both agencies list cooler space and same-day interest. We still have to confirm capacity and transport. The map uses agency towns only. |
| 30–50s | Show **39 allocated** and **69 left**. Choose **Review 2 offers**, check both drafts, confirm and choose **Approve 2 offers**.                | Each agency gets a separate draft. Approval holds the cases locally. Staff copy and send each message themselves.                                              |
| 50–65s | On P-041, enter **22** under **Cases accepted** and choose **Record reply**.                                                                  | Magnolia takes 22. Two return to the list. Conroe's 15 are still held pending a reply.                                                                         |
| 65–80s | Enter `Delivery · truck 2 · 3:00 PM at receiving dock` as a simulated arrangement. Check the confirmation, then choose **Add to pull sheet**. | In a pilot, staff would first confirm actual transport, space and quantity.                                                                                    |
| 80–90s | Choose **View pull sheet**, then **Print sheet**.                                                                                             | One accepted offer becomes two rack instructions. Pull 19 cases from C-06-2 and 3 from C-14-4. Conroe stays off the sheet until confirmed.                     |

After approval, **Awaiting reply** on the morning list reopens the offer. After acceptance, **Arrange transport** takes staff to the handoff. Home shows the same pending task.

A pilot could track time to confirmed placement and whether the warehouse actually released the cases. The sample does not establish pounds saved. Offers stay in this browser. Use **Reset demo** only to clear the demo records you intend to discard.

## Partner orders · Programs staff

### Replay a warehouse change

For the first order to investigate, open [Partner orders](http://127.0.0.1:4317/orders). SO900581 has one frozen case picked despite the Conroe pantry reporting no freezer space. Check whether pickup happened. The Dec 10 export alone cannot answer that question.

For the volunteer update story, open [Replay exports](http://127.0.0.1:4317/replay.html) with SO900464 selected. Keep one order on screen.

- **0–15 seconds** · A volunteer in Magnolia planned around five cases of milk and five cases of meals. Lead with the two changes and the driver window. Choose **Start over** to show the original order and bread request.
- **15–35 seconds** · Select Released, then Picked. Meals drop to zero. Milk drops to four. The bread request is still only a note.
- **35–50 seconds** · Add the driver sheet. Point out the difference between 8:30 requested and the 7–9 AM window.
- **50–75 seconds** · Verify the template, edit it and choose Preview as pantry. Staff would share just this message through an existing channel. No message is sent.
- **75–90 seconds** · Leave the volunteer’s update on screen. Explain what they can plan around and how a one-route pilot would check whether notices arrive before dispatch.

### Alternative walkthrough for a staff phone call

The Programs Facilitator is the operator. The volunteer planning a pantry distribution is the beneficiary. This is a historical replay with invented orders. Use [Partner orders](http://127.0.0.1:4317/orders) and start with a fresh page.

| Time   | Show                                                                           | Say                                                                                                                                                                                                              |
| ------ | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0–12s  | Show the order lines for SO900464 in the sample CSV.                           | “A volunteer in Magnolia is planning meals for families. She ordered five cases of milk and five cases of deli meals. Will they be there when the truck arrives?”                                                |
| 12–25s | Show the three export filenames, then choose Changed items in the order queue. | “Programs staff have orders, warehouse quantities and driver sheets in separate files. pantree compares those exports. In this synthetic batch, 107 of 325 orders have an addition or a quantity change.” |
| 25–40s | Press /, type `SO900464`, then Enter.                                          | “I can find the order by the number on the volunteer’s order. I still check the agency ID and order date before sharing anything.”                                                                               |
| 40–57s | Point to the two highlighted items and the driver window.                      | “Four cases of milk were picked. All five deli meal cases were removed. The driver’s window is seven to nine in the morning. The volunteer’s bread request is only a note. We can’t promise bread.”              |
| 57–75s | Press D. Show the draft, check its numbers, edit the greeting and copy it.     | “Here’s what I can send before delivery. I check the facts and use our normal communication channel. The volunteer needs no new login. This demo uses a template and sends nothing.”                             |
| 75–90s | Leave the message visible.                                                     | “Now she can look for another meal option before distribution. I’d pilot this with one route and measure how often agencies get an accurate update before the truck leaves.”                                     |

If shortcuts are disabled, open **Shortcuts** (the keyboard icon on smaller screens) and enable **Single-key shortcuts on**. Use the source label in the draft. If verified live, explain that Claude rewrites a prepared summary and staff check the result. The comparison works without a model. Never present this replay as a saved delivery, a prevented call or a measured impact. The data doesn't establish when a change was noticed.

For Q&A, clear search with Escape and open SO900430. SO900430 combines a freezer warning with a delivery time conflict. Keep it out of the timed story.

The [brief](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/main/problems/3-partner-ordering.md) describes the workflow. The [rubric](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/main/JUDGING.md) rewards a working, useful path and a credible next step.
