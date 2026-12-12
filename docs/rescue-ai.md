# Where Claude fits in Food rescue

The Food rescue endpoint lets Sourcing and Operations staff request a tone suggestion for one English or Spanish draft before approval. Claude Haiku 5.5 chooses between two locally written versions, direct or warm. Both keep the original offer question and reply instructions. Claude never sees staff edits and cannot rewrite them. Review the suggestion before using it. Staff approve the batch and send messages through their usual channel.

Ranking, dates, partner eligibility, case allocation, and warehouse release use existing rules and staff decisions. No model determines safety or placement. The draft endpoint neither reserves food nor sends anything. The prototype uses synthetic exports and has no named MCFB owner.

## Request path

1. After sign-in, GET `/api/rescue-ai` reports configuration only. This check costs no model tokens. The Node desk always reports unavailable. The Alchemy Worker uses its existing Workers AI binding.
2. A same-origin JSON POST sends only the filtered group's pallet IDs, match ID, case count and recipient language. The Worker rebuilds the group and checks the individual request with the allocator against the digest-checked sample. Browser-local pending offers and other draft allocations stay in the browser. The full batch still needs the normal allocation and approval checks.
3. The shared Reviews Durable Object allows one attempt every ten seconds and up to 30 per UTC day across all signed-in visitors. A failed call consumes an attempt. No prompts or messages are stored in the budget table.
4. The model receives only audience type, language, whether the distribution is today and fixed instructions. No IDs, dates, quantities, towns, contact details, staff text or CSV rows reach Claude. The request disables Gateway log collection and caching, asks for one attempt and at most eight output tokens, and has a five-second deadline. A timeout does not guarantee a provider billing reversal.
5. Only a complete Anthropic assistant message from `claude-haiku-5-5` containing a single DIRECT or WARM text block selects local wording. A successful response includes `source: "claude"` and `model: "anthropic/claude-haiku-5.5"`. Invalid data, a denied request, exhausted budget, a missing binding, an unexpected answer or a provider failure yields no suggestion. The existing draft remains available.

## Dedicated gateway and release settings

On December 12, 2026, the food-bank Alchemy profile created the account-level `pantree-rescue` gateway through the Cloudflare API. The gateway is managed separately from the Worker stack. Readback confirmed authentication and **Require provider credentials** enabled, a linked Secrets Store, logs and multi-provider expansion off, six requests per minute and one attempt. The provider list was empty. Inference remains disabled until an authorized operator sets up and verifies the credential.

1. In Cloudflare AI Gateway, open only `pantree-rescue`. Add Anthropic as the sole provider with alias `default` and make it the default configuration. Enter the key directly in Cloudflare. Keep [BYOK](https://developers.cloudflare.com/ai-gateway/features/byok/) required so a missing credential cannot fall back to Unified Billing. Do not put a key in the Worker, repository, browser, or deployment output.
2. Before each enablement, verify those settings and the Anthropic credential. The Worker calls [Haiku 5.5](https://developers.cloudflare.com/ai/models/anthropic/claude-haiku-5.5/) through its AI binding with an [Anthropic-only provider header](https://developers.cloudflare.com/ai-gateway/features/routing/multi-provider-routing/).
3. In addition to the existing public desk settings in [AUTH.md](../AUTH.md), set `RESCUE_CLAUDE=1`, `RESCUE_CLAUDE_PUBLIC=1` and `RESCUE_AI_GATEWAY=pantree-rescue`. The shared synthetic desk also requires `RESCUE_CLAUDE_DEMO=1`. Use only the food-bank profile. Run `pnpm check`, review `pnpm plan` and use `pnpm deploy:local` for an authorized release. Omit the opt-ins on the next deployment to disable inference. Local development rejects this dedicated gateway.
4. Sign in, request one suggestion for a synthetic selection and check the returned source, model and unchanged offer facts. Availability alone only confirms configuration. Tests use simulated binding responses and in-memory SQLite. No live inference was verified in the disabled release.

## Lifetime allowance

[Anthropic direct standard pricing](https://platform.claude.com/docs/en/about-claude/pricing) on December 12, 2026 was $0.10 per million input tokens for short prompts and $0.50 per million output tokens. The prompt is fixed apart from three categorical inputs and capped at 1,024 bytes. Allowing 10,000 input tokens including framing and eight output tokens gives $0.001004 per attempt. Recheck rates and bounds before changing the model, prompt or retry policy.

The public Reviews Durable Object named `demo` reserves one cent atomically before each call. The $10 lifetime allowance stops after 1,000 attempts, including failures, timeouts and manual retries. Automatic retries are disabled. The counter survives Worker deployments and UTC midnight. Migration counts any attempts in the previous daily row. Keep the same namespace, object name and database across releases. A new namespace or deleted ledger would start a new allowance. This application limit cannot cover use of the credential outside this desk.
