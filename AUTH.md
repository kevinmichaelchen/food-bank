# Who can use pantree?

**For a pilot, use one food bank, named staff accounts and no required pantry login.** Montgomery County Food Bank (MCFB) operates the desk. Agencies receive a staff-reviewed message on an existing channel and can reply there. If volunteers need to look up past updates, test optional read-only access with one agency before building a portal.

The [ordering brief](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/63eb55d12ff53873a324da889d8c2a4e170dfb4d/problems/3-partner-ordering.md) asks for help answering calls or an update readable without another login. The [rescue brief](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/63eb55d12ff53873a324da889d8c2a4e170dfb4d/problems/1-near-date-food.md) puts placement and safety decisions with staff. Houston Food Bank may receive surplus. That gives it no access to MCFB records.

## Sign in to the synthetic demo

Run `pnpm dev` or `pnpm dev:worker`. By default the first local start generates a 32-byte random password in `.local/demo-password` with mode 0600. On macOS, copy it privately in a second terminal with `pbcopy < .local/demo-password`. The login form supplies `demo@foodbank.example`. Sign in once per server and hostname. Choose **Sign out** in the sidebar, under **Menu** on smaller screens.

For a presentation with the original synthetic files only, an operator can opt in by creating a private mode 0600 file at `.local/synthetic-password` containing 8–128 printable ASCII characters without spaces or a trailing newline. Both local servers use this instead of the generated password. Copy it with `pbcopy < .local/synthetic-password`. Restart after changing or removing it. This mode rejects `ORDER_GUARD_DIR` and checks the original order export digest on each refresh. Anyone who knows the shared password has full demo access. Keep the file out of recordings and version control.

- [Node](scripts/local-auth.ts) listens on loopback and provisions the account in local SQLite at startup. The [Worker](src/worker.ts) uses a separate D1 database and provisions the same fixed account before the first auth request or request carrying a cookie. They share the local demo password and use different cookie prefixes. Both reject public signup.
- The [access policy](src/access.ts) covers the desk, HTML aliases, data bundles, exports and APIs, including AI and approval. Only login resources and the three session endpoints are public. [Worker-first routing](src/routes.ts) checks requests before serving assets. Never serve `public/` directly.
- **This is one shared demo identity with access to both workflows.** There are no agency accounts, tenant boundaries or per-person audit records. Every signed-in user can download all synthetic records in the [bundles](scripts/ui.ts). Signing out revokes the session. Rescue offers persist in local browser storage and order approvals persist in the server ledger. Keep real exports out, including the watched directory.

### Recover a lost password

Stop both servers. If using the presentation override, replace it or remove it to restore the generated credential. If the generated password file is missing, restart them to generate one replacement. To rotate intentionally, move the old file to a private backup first. Node reconciles its account at startup. Open the Worker login page and sign in with the replacement to reconcile D1. [Reconciliation](src/staff.ts) invalidates previous sessions on each database when the password changes. Do not erase the approval ledger or Alchemy state.

## Proposed staff pilot

| Person | Access |
| --- | --- |
| MCFB Programs | Search and review orders across MCFB agencies, draft messages and approve eligible revisions. Grant bulk export separately. |
| MCFB Sourcing and Operations | Review inventory and matches, approve offers, record replies and transport, print confirmed quantities. Give a Programs coordinator this grant only if assigned rescue duties. |
| MCFB access owner | Invite and revoke named users, assign grants and review access history. Operational permissions require a separate grant. |
| Warehouse lead and drivers | Receive only the relevant slip or existing dispatch instructions. No desk account needed. |
| Pantry volunteers, school counselors and other recipients | Receive only their reviewed update or offer. Staff verify the recipient in the approved directory and send manually. |

Use an MCFB-approved identity provider with MFA if available. Require a named invite, disable open registration, expire idle sessions and revoke sessions and grants on departure. Keep neighbor records, private contact details and credentials out of exports, prompts and logs. Disable external AI processing of real comments until MCFB approves it. Primarius remains the source of record.

## When a pantry needs its own view

In the [synthetic directory](sample/shared_partners.csv), 63 agencies place their own orders, 20 use school counselors and 12 rely on Programs. A partner ID identifies an organization. It proves nothing about the person who places or receives an order.

If lookup is valuable, Programs verifies an individual and grants membership for a specific MCFB agency. A person covering two agencies needs two explicit grants and selects one context at a time. Start with a separate read-only list of **staff-published updates** showing order reference, date, changed quantities, confirmed window when available and requested action. Allow correction or withdrawal when a source revision changes. Approval of a hold-free order does not publish an update. Keep phone and email available.

## Server boundary before real data

1. Authenticate each request in Node and the Worker. Resolve active memberships server-side into an Effect request context with user, bank, grants and any permitted agency. Deny by default. Return 401 without a session, 403 without the grant and 404 for records outside the permitted scope. Check trusted origins and CSRF protection on mutations.
2. Select the bank from a trusted import configuration. Join orders by `(bank_id, order_no)` and verify their exported `partner_id`. For agency reads, require a current membership and a published record matching **bank, partner and order** in the query. Never trust an ID in a URL, form or active-organization cookie alone. Keep the staff API inaccessible to agencies.
3. Apply scope before search, counts, paging, export or AI. Protect `/api/orders`, `/api/attention`, `/api/revision`, `/api/holds.csv`, `/api/intent/:id`, `/api/draft` and `/api/approve`, including the Worker's separate intent branch. Replace embedded business data with authorized server reads. Keep replay synthetic and isolated. Use private, no-store responses.
4. Start a clean pilot store. Discard demo state. Partition ledger, inventory, offers and classification caches by bank. Move rescue writes to a server transaction that checks revision and available quantity, releases unused cases and rejects duplicate or stale changes. Record actor, bank, agency, action, revision, time and result without message bodies. Add publication as a separate audited action.

These checks follow [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html). A second food bank would need a separate import, membership, storage and audit boundary before onboarding.

## Alchemy and Better Auth

The [official integration](https://alchemy.run/better-auth/) is pinned to [2.0.0-beta.88](https://registry.npmjs.org/@alchemy.run%2fbetter-auth/2.0.0-beta.88) with [Better Auth 1.7.30](https://registry.npmjs.org/better-auth/1.7.30). [CloudflareD1](https://github.com/alchemy-run/alchemy/blob/v2.0.0-beta.88/packages/better-auth/src/CloudflareD1.ts#L9-L64) binds `AuthDb` and runs schema migrations during apply. [BetterAuth](https://github.com/alchemy-run/alchemy/blob/v2.0.0-beta.88/packages/better-auth/src/BetterAuth.ts#L90-L173) supplies a stable signing secret, the HTTP handler and session checks.

**Local operation needs no public credentials.** Only local Alchemy dev on stage `demo` reads the password file for provisioning. By default a remote `public` stage requires an explicit `DESK_ORIGIN` (exact HTTPS origin, no path or trailing slash) and `DESK_PASSWORD` (a separate 32-byte cryptographically random value encoded as 43 unpadded base64url characters). Inject both from private configuration. Keep `.alchemy/` and `.local/` private, since they can contain secrets. [Preflight](scripts/public-auth.ts) blocks `pnpm deploy:local` when settings are missing, malformed or reuse the current local credential. Other unconfigured stages deny access. Never bypass preflight to deploy a disabled desk. Use synthetic data only.

For the existing synthetic public stack only, set `DESK_SYNTHETIC_DEMO=1`, unset `DESK_PASSWORD` and retain the exact `DESK_ORIGIN` in private deployment settings. Preflight requires the private presentation file and a matching local public stack output. The only migration allowed is from the existing OrderGuard workers.dev URL to `https://pantree.kvnchn.dev`. Alchemy manages that exact Worker custom domain. The old host redirects page GET and HEAD requests to the canonical origin and rejects API calls and login submissions. Sign in again on the new host. Alchemy reads that file at provisioning time and binds its contents as a Worker secret. The deployed Worker uses the binding. To restore normal deployment, remove the flag, supply a separate generated password and redeploy.

## Pilot acceptance checks

- Test anonymous, revoked, wrong-role and authorized access for every endpoint on each enabled runtime. Verify unauthorized requests cannot trigger AI, change records or reveal counts. Inspect public bundles and direct asset aliases for data.
- Seed two agencies and two banks with overlapping order numbers. Verify each invited person can read only their own published updates, including after a context switch or membership removal. Test withdrawn revisions and exports.
- Have two staff members reserve the final cases concurrently. Confirm one succeeds and the other sees updated availability. Retry approval, sign out on a shared device and confirm the next user inherits no data.

Before a pilot, ask MCFB who owns access reviews, which identity system is approved, how agency representatives and substitutes are verified, and how long updates and audit records should be kept. Measure whether repeat calls about already-sent updates justify optional pantry access.
