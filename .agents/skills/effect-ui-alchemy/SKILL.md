---
name: effect-ui-alchemy
description: House rules for writing Effect 4.2.1 effect/ui views, Effect Schema export contracts and the Alchemy 2 beta Cloudflare Worker in this food-bank repo. Use when editing src/*-view.ts, src/review.ts, src/exports.ts, src/worker.ts, src/routes.ts, scripts/ui.ts, scripts/bundle.ts or alchemy.run.ts.
---

# Effect UI and Alchemy house rules

The versions are pinned in `package.json`: `effect@4.2.1`, `alchemy@2.0.0-beta.88`, `@alchemy.run/cloudflare@2.0.0-beta.88`. Both libraries are pre-release and their APIs move, so **check them against `node_modules`, not blog posts or memory.** For deeper Effect guidance, load the global `effect` or `kitlangton-effect` skill.

## Effect UI (experimental)

- Import from `effect/ui`, `effect/ui/html` and `effect/ui/testing` (these are subpaths inside `effect`). Do **not** add `@effect/ui`. Blog posts describe that separate preview package; this repo doesn't use it.
- Follow the existing pattern in `src/review.ts`, `src/replay-view.ts` and `src/rescue-view.ts`: a `Schema.Struct` model, messages as `UiSchema.TaggedEnum`, and mounting with `BrowserHost.mount` / `mountEffect` into `<main>`.
- `scripts/ui.ts` bundles each view with esbuild. Fixture data goes in through `define: { HOUSTON: … }` from `scripts/fixtures.ts`, which checks a digest of the original files. A new route needs a view entry here, a page in `public/`, and an entry in `src/routes.ts` (`pages` and `publicFiles`). Add a check to `src/routes.test.ts`.
- `public/*.js` build outputs are gitignored. Run `pnpm bundle` after editing view TypeScript, and restart `pnpm dev`.
- Keep rules and ranking in plain, tested modules (`rules.ts`, `rescue.ts`, `replay.ts`). Views render; they don't decide.

## Shared controls and homepage

- Use the local `Button` and `Badge` in `src/components/` for workflow actions and status. They come from the [pinned Effect UI registry](https://github.com/timhanlon/fluid-functionalism-foldkit/tree/de465d94592b1a0289004a75bef01a5d693890b5/registry/effect-ui). Preserve the original license and record any adaptation when copying source. Use the repo’s `effect/ui/kit` entry point.
- Load `/app.css` then `/components.css` before workflow-specific CSS. Verify hover, focus, disabled state, dark mode and narrow widths with the real content.
- **Sidebar.** Every page except `/login` starts with the same `<aside class="side">`. It is a static copy in each `public/*.html`, adapted from the registry's `sidebar`, `sidebar-app`, `sidebar-menu` and `mobile-drawer` recipes into `public/sidebar.css`. Order: brand (→ `/`, the pantree mark and lowercase "pantree" wordmark only; the mark's colours live in `public/app.css`, and each page carries the same inline SVG favicon), then the Menu button (narrow screens; after the brand so Tab goes brand → Menu → links), then one flat list: Home, Food rescue, Partner orders, Replay. The footer holds one sample-date line and Sign out. No group labels or team subtitles. Only the current page gets `aria-current="page"`, and `src/routes.test.ts` fails if the copies drift. Edit one copy, paste it into the other three, then move `aria-current`. Don't add account, workspace or search controls. Page tools (Export, Shortcuts) stay in `.app-header`, and links never go there.
  - ≥1100px: a fixed 15rem rail, with `body.with-side` setting `padding-left` and recentring `--gutter`.
  - <1100px: one top bar. With scripting on, `src/sidebar.ts` (bundled to the gitignored `/sidebar.js`) runs a non-modal Menu disclosure: Escape closes it and returns focus, and a click or focus outside closes it. With scripting off, the links show as a row and Sign out is hidden. Print hides the sidebar.
  - `/session.js` (plain JS, tracked) handles sign-in on `/login` (allowlisted `?next=`) and Sign out. It also reloads pages restored from the back/forward cache.
- Keep `/` a 200 rewrite to `public/home.html` in both Node and Alchemy. Serve `/home.css` and the lightweight `/home.js` directly. Build the first rescue suggestion with `firstRescue`, prefer local follow-ups once offers exist, and fetch only the aggregate `/api/attention` for order status. Avoid importing full datasets into the homepage. The homepage uses static links to `/rescue`, `/orders` and `/replay`. Test that they work with JavaScript disabled and that each workflow logo links back home.

## Schema and data

- Every CSV header is mirrored by an Effect Schema in `src/exports.ts`. Validate on load. Invalid batches pause review rather than guessing.
- Keep blank distinct from zero in quantities and flags.

## Model calls: local opt-in versus the Worker

- **Local Node (`pnpm dev`, `scripts/local.ts`, `scripts/ai.ts`)** makes no model calls by default. Two settings turn them on:
  - `ORDER_GUARD_CLAUDE=1` with `ANTHROPIC_API_KEY` lets Claude rewrite a partner draft on request. The model is `CLAUDE_MODEL`, defaulting to `claude-haiku-4-5`. On failure it falls back to the labelled template.
  - `ORDER_GUARD_CLEF=1` with `CLOUDFLARE_ACCOUNT_ID` and `ORDER_GUARD_AI_TOKEN` calls Clef-2 over the Workers AI REST API. In `src/ingest.ts`, a score of 0.9 or more adds a freezer hold, and a score strictly between 0.1 and 0.9 (or unavailable) means review.
- **The Cloudflare Worker (`src/worker.ts`)** binds Workers AI (`CF.Workers.AI`) and runs `@cf/cloudflare/clef-2` on the selected comment. It caches the result in the Durable Object, and a failed call is cached as "failed". `src/intent.ts` shows labels scoring 0.85 or more. Labels are advisory and appear next to the original note. The Worker uses template drafts, not Claude.
- Model output never clears a rule. Before a demo, check the source label on screen before saying a model was used.

## Alchemy and Cloudflare

- `alchemy.run.ts` refuses any profile other than `food-bank`. Use the package scripts (`pnpm plan`, `pnpm dev:worker`, `pnpm deploy:local`), never bare `alchemy` commands with another profile.
- `pnpm deploy:local` publishes a shared, unauthenticated demo, so deploy only when the user asks. Claim a deployment, or that the deployed site is current, only if you checked it in this session.
- Static routing goes through `src/routes.ts` (`htmlHandling: "none"`, with explicit redirects). Don't add a catch-all SPA fallback, because it would swallow assets and API routes.
- Secrets stay in environment variables and `.dev.vars*`, which are gitignored, and never in source, browser bundles or `.local` notes.

## Gate

`pnpm check` runs typecheck (after bundling), oxlint, the oxfmt check and the `tsx --test` suites. It must pass before you call a change done. Use `pnpm format` to fix formatting.
