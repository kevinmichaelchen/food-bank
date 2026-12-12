# Pantree

**Built for the [Houston Claude Community December 2026 Impact Lab](https://github.com/Houston-Claude-Community/impact-labs-december-2026).**

[Hosted demo](https://pantree.kvnchn.dev)

Pantree helps Montgomery County Food Bank (MCFB) staff find a partner for near-date food and catch storage or delivery conflicts before a truck leaves.

Two staff workflows use the [Houston sample exports](https://github.com/Houston-Claude-Community/impact-labs-december-2026/tree/63eb55d12ff53873a324da889d8c2a4e170dfb4d/data). All data is synthetic. Staff review and send messages through their existing channels. Nothing writes to Primarius.

| Open locally                                               | Staff role              | Decision and handoff                                                                               |
| ---------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------- |
| [Food rescue](http://127.0.0.1:4317/rescue) · Problem 1    | Sourcing and Operations | Offer near-date food to a partner, record their reply and print confirmed cases for the warehouse. |
| [Partner orders](http://127.0.0.1:4317/orders) · Problem 3 | Programs Facilitator    | Review conflicts and quantity changes, then give a pantry volunteer an accurate update.            |

[Two 90-second walkthroughs](DEMO.md) · [Export contracts and missing data](SYSTEMS.md) · [Contributor guidance](AGENTS.md)

## English and Español

Choose **Language / Idioma** on the sign-in page or in the sidebar. On a phone, open **Menu / Menú** first. English is the default. The browser remembers the staff setting when local storage is available. If storage is blocked, the change lasts for the current page. The home links still work in English with scripting disabled.

Choose the message language separately for each partner. Drafts start in English because the exports have no language preference. Switching the staff interface leaves the draft alone. Check the recipient, quantities, dates and wording before copying a message into your usual channel. Spanish drafts use fixed templates. A bilingual MCFB reviewer still needs to check the terminology and partner wording.

Original comments, handwritten notes, product labels, IDs and typed text can appear in English on a Spanish screen. Search links retain the original query and field names. Warehouse printouts use the staff language and the accepted case counts.

## Try it locally

Use Node 24.13+ or Node 26 and pnpm 12.21.0. No cloud account required.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [Pantree](http://127.0.0.1:4317/) and sign in with the generated password in `.local/demo-password`. On macOS, run `pbcopy < .local/demo-password` in another terminal, then paste into **Password**. Sign-in requires JavaScript. [Access and recovery](AUTH.md) explains the shared staff demo account. It has access to all synthetic records. No pantry account is needed.

The home page shows the first rescue task and the most pressing order conflict. It also links to the order replay. After sign-in, the links still work if a summary fails. Use the sidebar or **Menu** to switch workflows, return home or sign out.

## Food rescue

The [morning list](src/rescue.ts) starts with the synthetic Dec 11, 2026, 6:30 AM snapshot. **Today & soon** includes 34 pallets with 1,109 uncommitted cases through Dec 14. The list subtracts open orders and prioritizes label dates over category estimates on the same day. Past dates and missing estimates need staff review. Dates guide prioritization. Staff judge food condition.

On a fresh browser, **Today & soon** groups 34 pallets into 10 foods. Of the 195 available deli meal cases, 36 carry today's label. Open **Dates and rack locations** to see the original pallets, commitments, label dates and estimates. The food total follows the current priority or search. Missing and past dates without a usable estimate stay separate for staff review.

1. Enter cases beside one or more agencies. **Map** filters by directory town and keeps quantities entered for other towns. A distribution is a lead. Staff still confirm room, transport, food condition and current orders.
2. Review a separate draft per agency. Approval holds all allocations together in this browser. Send each message separately. Cases come from the earliest eligible pallets first. Tomorrow's distributions cannot use today's dated or estimated stock.
3. Record each reply. A partial acceptance or decline releases the unaccepted cases from the original racks.
4. Confirm transport and receiving space before printing the warehouse sheet. Each line identifies its pallet, rack and confirmed quantity.

For example, **Mixed produce box** has 108 cases across six pallets under Today & soon. All six use category estimates. Of these, 19 are estimated for today, leaving at most 89 for tomorrow's distributions. All foods and global search may include later pallets. Search `pallet:PID487185` to restrict the offer to one pallet.

The morning list shows **Arrange transport** for accepted offers and **Awaiting reply** for unanswered offers. Each opens the earliest scheduled drop or distribution in that group. An offer awaiting a reply holds all offered cases. The warehouse sheet includes only accepted quantities with staff-confirmed transport.

Offers are saved in browser storage for this site. Other devices and ports have their own records. Use **Reset demo** only when you want to clear this browser’s rescue records. This prototype has no shared inventory lock. The [rescue tests](src/rescue.test.ts) cover ranking, reservations, partial responses, release and reload validation.

## Searching both workflows

Type words as usual or choose a filter from the suggestions. Try `milk town:"The Woodlands"` in Partner orders or `storage:Refrigerated date:2026-12-11` in Food rescue. Type `to` in order search and press Tab for `town:`. Narrow the choices, then select with ↑/↓ and Enter or tap a suggestion. Multiword values are quoted automatically. Escape dismisses suggestions. The × clears the query.

- Orders offer `town:`, `item:`, `status:` (order stage or queue), `mode:`, `agency:` (ID or type), `date:` (requested date) and `order:`.
- Rescue offers `food:`, `category:`, `storage:`, `date:` (printed label date), `source:`, `pallet:`, `priority:` and `town:`. Town filters eligible destinations while keeping the food list in view.

Queue, priority and map selections update the search text. Editing the same filters in search updates the controls. Copy the URL to share the search, or use Back and Forward to revisit it. The search itself is visible in browser history, so keep private information out of it. Searches longer than 2,048 characters stay local. Drafts and case allocations are excluded from links.

Open a food name or photo to review its order lines, inventory and offers recorded in this browser. Follow the category link to compare related foods. Picked cases and accepted offers do not confirm delivery. Suggested destinations still need staff review.

Adjacent terms mean AND. Use uppercase OR for alternatives, as in `town:Conroe OR town:Willis`. Filter values match listed choices without regard to case. While editing an incomplete filter you can still see results for the other terms. Finish the filter before taking action. An invalid committed filter shows a message and returns no matches.

The [shared Effect UI control](src/search-input.ts) bundles [Bramus’s rich-input 1.4.0](https://github.com/bramus/rich-input) locally, following [the demonstration](https://x.com/swyx/status/2131660072971342019). Suggestions come from the loaded data. The [component](https://rich-input.netlify.app/) uses native input ranges where available, falls back to a single-line editable field for CSS highlights, and still shows text errors without highlighting support.

## Partner orders

Choose **Map** beside the queue or in the mobile review bar to filter the current queue or search results by agency town. Select a town to open its first matching order. Clear the town chip to remove just that filter. Counts use the partner directory. [Offline Census and USGS geography](scripts/maps/README.md) gives context only. The map contains no agency addresses, delivery routes or service areas.

The local Node process watches three CSVs in [sample](sample/) every two seconds. The orders page checks for revisions every five seconds. To watch copies, set `ORDER_GUARD_DIR` to their folder before starting. Use synthetic files only. Keep the filenames and replace completed exports together. Food rescue and [Replay](http://127.0.0.1:4317/replay.html) always use the bundled sample.

Press **/** to search across queues by town, agency type, ZIP, ID, food or note. Try `SO900464`. With suggestions closed, use ↑/↓ in search, Enter to review and Escape to clear. Outside text fields use arrows or J/K to navigate, D to draft and ? for help. Use **Shortcuts** (the keyboard icon on smaller screens) to turn single-key shortcuts off or on. All lines appear by default. The Changed items filter overlaps the status queues.

To see how the warehouse quantities changed, open **Replay** or run `pnpm simulate SO900464`. The replay opens with the latest available quantities, driver sheet and pantry draft. Choose **Start over** to reveal ordered, released and picked columns of one snapshot in stages. It does not reconstruct a live event history.

The [sample agency directory](sample/partners.json) contains only type, town and ZIP by ID from the event’s [synthetic partners](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/63eb55d12ff53873a324da889d8c2a4e170dfb4d/data/shared_partners.csv). These descriptions are not unique. Confirm the agency ID and order number before sharing. The lookup is static and specific to this dataset.

In the sample, 107 orders have a quantity difference or a warehouse addition from a note. This compares requested cases to picked, then released, then ordered quantities, retaining zeros. Unknown quantities and unchanged counts don't imply a change. A change alone does not block approval. The demo has no contact log or proof of notification.

### Review holds

Orders with picked frozen items and a conflicting freezer note come first, followed by other picked holds, then remaining holds. The requested date and order number break ties. A historical date does not establish that handoff is still pending.

1. The sample opens on **SO900581**, a Dec 10 pickup in Conroe. The pantry reported no freezer space and one frozen case was picked. Verify whether pickup happened before setting anything aside.
2. Move to **SO900430**. The comment reports no freezer space. Six cases of fish and three frozen meal cases were picked. The driver sheet says 7–9 AM and the partner chose 10 AM. Approval is blocked.
3. Print holds or download the CSV for warehouse staff. Draft a message for the partner. Staff verify it and decide whether to send it separately.
4. Search **SO900431**. This pickup has four frozen cases ordered and none picked yet. For a simulated correction, use a copy of the exports and set that line's `cases_released` to 0. Leave the other fields intact. The new snapshot permits review and approval. Staff make real changes in the source system.
5. Run `pnpm check` for type checking, Oxlint, formatting checks and regression tests. Use `pnpm format` to format.

All three views use the experimental `effect/ui` API in Effect 4.2.1. Both `pnpm dev` and `pnpm bundle` rebuild the browser scripts with [scripts/ui.ts](scripts/ui.ts). Run `pnpm bundle` and reload after editing a view. The [home page](public/home.html) uses ordinary links. [Its small script](src/home.ts) reads local follow-up counts, uses a build-time rescue suggestion for a fresh session and requests only a short order summary from `/api/attention`. It loads no order rows or partner notes.

Food rescue and Partner orders share [Button and Badge](src/components/) adapted from [Fluid Functionalism’s Effect UI registry](https://github.com/timhanlon/fluid-functionalism-foldkit/tree/de465d94592b1a0289004a75bef01a5d693890b5/registry/effect-ui). Their [shared styles](public/components.css) use the app’s light and dark theme tokens. See the [original license](src/components/LICENSE.original).

## What's real and what's simulated

The [Houston sample exports](https://github.com/Houston-Claude-Community/impact-labs-december-2026/tree/63eb55d12ff53873a324da889d8c2a4e170dfb4d/data) are entirely synthetic. They include different stages and dates. Historical rows demonstrate detection, not interventions. The [brief](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/main/problems/3-partner-ordering.md) documents the current workflow.

| Input                  | Checks                                                                      |
| ---------------------- | --------------------------------------------------------------------------- |
| p3_orders.csv          | Partner comments, selected time, pickup or delivery                         |
| p3_order_lines.csv     | Frozen quantity, preferring picked over released over ordered. Zero counts. |
| p3_delivery_sheets.csv | Delivery windows, changes in notes and frozen pallet discrepancies          |

325 orders yield 28 distinct conflict reviews and 67 additional orders awaiting a driver sheet. Five freezer conflicts include four matches on lines and one on a pallet count alone. There are 22 selected times outside inclusive driver windows and three time-change notes. Flags overlap. A different time requires confirmation, and does not prove a missed delivery. No claims of prevented waste or time savings.

Effect Schema checks the exports. Rules decide holds. Alchemy Domain defines the two ledger events, SnapshotChecked and OrderApproved. Local SQLite records them in .local. A new snapshot invalidates old approvals. The ledger stores counts and decisions, not historical CSV copies. Missing sheets block delivery approval. Invalid batches pause review. The source files have no shared batch identifier, so staff must ensure they represent the same export cycle. The tool cannot stop physical dispatch or guarantee that every free-text constraint was recognized.

### Optional model calls in the local process

With `pnpm dev`, processing stays local by default. Model calls require explicit environment settings. Do not put keys in source, browser code, exports or Git. Use synthetic inputs only.

- Set `ORDER_GUARD_CLAUDE=1` and `ANTHROPIC_API_KEY` to have Claude rewrite a short partner draft on request. Only the proposed template goes to Claude. Default model is `claude-haiku-4-5`, overridable with `CLAUDE_MODEL`. Without a key or on failure the source label identifies a template. Verify the Claude label before claiming live use in a demo.
- Set `ORDER_GUARD_CLEF=1`, `CLOUDFLARE_ACCOUNT_ID` and `ORDER_GUARD_AI_TOKEN` (a separate Workers AI token) for optional [Clef-2](https://developers.cloudflare.com/workers-ai/models/clef-2/) checks of remaining relevant comments. A score at least 0.9 adds a freezer hold. Intermediate scores above 0.1 or unavailable inference require review. These thresholds are illustrative. Model output can never clear a rule. Live AI requests cost money.

## Alchemy and Cloudflare

`pnpm dev:worker` serves both workflows on [port 4320](http://localhost:4320). Sign in separately with the same local password. The Worker uses Better Auth on D1, a checksum-verified sample and template drafts. A SQLite-backed Durable Object keeps the order approval ledger separate from the Node demo. Its Workers AI binding can classify selected synthetic comments with Clef-2 and cache the results. Scores of 0.85 or higher appear as advisory labels. For agency offers, the configured Worker can also [ask Claude to compose a question from fixed phrases](docs/rescue-ai.md). The template supplies all offer facts. Spanish offers pair matching catalog names with the original export description. Inference may incur charges.

Use the **food-bank** Alchemy profile. For a new profile, run `pnpm profile:create` and then `pnpm profile:connect` interactively. Keep local state in `.alchemy` private and use one deployer.

`pnpm plan` previews the remote plan. Despite its name, **`pnpm deploy:local` publishes to Cloudflare**. It checks for a [separate HTTPS origin and credential](AUTH.md#alchemy-and-better-auth) before running the project checks. Only publish synthetic data. Local checks do not establish that a public deployment exists or is current.

## Handoff

Before a pilot, identify a named owner, confirm how to deliver consistent exports before picking, replace the shared account with individual staff permissions and audit identity, and test with staff how many holds they confirm or dismiss and how long review takes. For submission fill in team names and contributions, check the [submission requirements](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/main/SUBMITTING.md) and verify public access to code and a demo video under two minutes.

**Team** — add names and contributions before submission.

## Food names and traceability

[Food photos](PHOTOS.md) illustrate categories only. Unknown pallets and items without photos show a neutral placeholder.

[Display catalog](sample/catalog.json) pairs 55 Dec 11 portal codes with manually expanded names. Partner orders displays pack size and category when the code, original name and storage agree. Search by either name or code. Mixed pallet contents are unknown. A produce placeholder shows “See note” until a picked quantity exists.

Run `python3 analysis/catalog.py /path/to/impact-labs-december-2026/data` on the published synthetic data to recreate the reference and two review lists.

- [Pallets past estimate](analysis/pallet-review.csv) includes rack location, label date, estimate source and committed count. An estimate is a review signal only. Neither order lines nor driver sheets identify the pallet that filled an order.
- [Quantity checks](analysis/limit-review.csv) compares requested cases against the Dec 11 catalog. Limits may have changed since ordering. These are advisory and do not block approval.
