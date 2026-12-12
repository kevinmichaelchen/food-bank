# Order Guard UI and API audit

Date: December 12, 2026

Scope: the current `food-bank` repository. This is separate from the earlier uploaded single-page Order Change Notes app. Checks ran locally on `sidd/skill-eval-hardening` before publication of the review branch. No deployment, real message or live model request occurred during this audit.

## Executed checks

| Check | Original | Candidate | Evidence |
|---|---:|---:|---|
| Real Chromium UI regressions | 3/12 passed | 12/12 passed | `audit/ui-browser-results.json` |
| API, optional AI adapter and page-parse regressions | Not run as a baseline suite | 15/15 passed | `audit/api-adapter-tests.txt` |
| Targeted formatting and lint | Not rerun on original | Passed | `src/api.ts`, `scripts/ai.ts`, `public/index.html`, new test files |

The UI tests ran actual rendered HTML, buttons, dialogs, input events and handlers in Chromium 158.0.8127.0 through Playwright. The API responses, polling trigger and clipboard were mocked to control changed snapshots and outages. The API tests exercised the actual TypeScript handlers with an in-memory ledger. The AI adapter tests replaced `fetch` with controlled local responses. These are not live Claude or Clef-2 evaluations.

The browser baseline is local preserved source commit `bcb13cf5bf3f4ab243390789fc6b2a547dd0c5a7`. The parent audit maps this baseline to the verified upstream source snapshot.

## Original behavior confirmed

The original copied an unreviewed partner draft. Copy remained available after editing its text, changing the source snapshot or losing the connection. Polling returned immediately while a modal was open, so an old draft stayed actionable while exports changed. A draft response did not carry an order/revision envelope for the UI to check. After refresh failure, the old orders still existed in the page's search data.

Some baseline behaviors were already correct. Held orders had no order-approval button. Imported comments used text nodes and stayed inert in the HTML injection test. A normal draft copied correctly.

## Changes made

- Draft responses include the exact order ID and snapshot revision and an explicit `requiresReview` marker.
- The dialog separates message review from order review. A user checks facts and recipient, approves the exact text, and then copies it.
- Text edits revoke draft approval. A direct DOM value change without an input event also fails the copy check.
- Approve-draft and copy each request the current server revision. A changed revision or failed source check blocks copying.
- Polling continues while a modal is open. A source change invalidates its active draft.
- Refresh failure clears stale in-memory order search data.
- Invalid, blank, oversized, control-character or failed draft-provider output falls back to the deterministic template with an honest source label.
- Clef scores outside the finite 0–1 range fail. The existing source-review rules still own hold decisions.
- CSV exports neutralize formula markers behind whitespace and control prefixes. API responses carry no-store and no-sniff headers.

A draft review is local UI state. It does not create a server-side communication approval event or claim a message was sent. No send endpoint was added. The existing server order-approval ledger is a different decision.

## Reproduce

```sh
node --import tsx --test src/api-hardening.test.ts src/page.test.ts
```

For the optional browser suite, install Playwright in the test environment and provide a Chromium binary, or use Playwright's installed Chromium:

```sh
CHROMIUM_EXECUTABLE=/absolute/path/to/chromium node scripts/ui-regression.cjs
```

The script defaults to verified upstream commit `1bfefd753089cbc80a513e2d04a26ae802fc0f07`. `BASELINE_COMMIT` selects another original source commit for comparison. If that commit is absent from the local history, the browser script runs only the candidate and records no original results. The recorded audit used the byte-matching local snapshot identified above.

## Release limits

The Cloudflare Worker is still a shared, unauthenticated synthetic demo. The local process restricts Host and Origin and binds loopback, but those measures do not establish staff identity. Existing order-approval events have no authenticated approver. Neither source has a protected communication log, receipt evidence or real Primarius connector. The UI draft gate is a workflow control, not server-side authorization.

Model output remains untrusted draft text. Structural bounds and a prompt do not establish factual correctness. Staff must review it. The tests do not prove the accuracy of live Claude or Clef-2 responses, live exports, the full deployed Worker, cross-browser behavior, accessibility or operational acceptance. The browser tests intentionally use mocked API responses, not a deployed service.

Production use remains blocked on authenticated staff access, audit identity, export-cycle guarantees, live field mapping, operational acceptance and the separate skill/model evaluation gate.
