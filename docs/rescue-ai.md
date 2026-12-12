# Where Claude fits in Food rescue

This backend prepares for a future Food rescue control where Sourcing and Operations staff can request a tone suggestion for one English or Spanish draft before approval. Claude Haiku 4.5 chooses between two locally written versions, direct or warm. Both keep the original offer question and reply instructions. Claude never sees staff edits and cannot rewrite them. Review the suggestion before using it. Staff approve the batch and send messages through their usual channel.

Ranking, dates, partner eligibility, case allocation, and warehouse release use existing rules and staff decisions. No model determines safety or placement. The draft endpoint neither reserves food nor sends anything. The prototype uses synthetic exports and has no named MCFB owner.

## Request path

1. After sign-in, GET `/api/rescue-ai` reports configuration only. This check costs no model tokens. The Node desk always reports unavailable. The Alchemy Worker uses its existing Workers AI binding.
2. A same-origin JSON POST sends only the filtered group's pallet IDs, match ID, case count and recipient language. The Worker rebuilds the group and checks the individual request with the allocator against the digest-checked sample. Browser-local pending offers and other draft allocations stay in the browser. The full batch still needs the normal allocation and approval checks.
3. The shared Reviews Durable Object allows one attempt every ten seconds and up to 30 per UTC day per deployment. A failed call consumes an attempt. No prompts or messages are stored in the budget table.
4. The model receives only audience type, language, whether the distribution is today and fixed instructions. No IDs, dates, quantities, towns, contact details, staff text or CSV rows reach Claude. The request disables Gateway log collection and caching, asks for one attempt and at most eight output tokens, and has a five-second deadline. A timeout does not guarantee a provider billing reversal.
5. Only a complete DIRECT or WARM answer selects local wording. Invalid data, a denied request, exhausted budget, a missing binding, an unexpected answer or a provider failure yields no suggestion. The existing draft remains available.

## Configuration for an authorized operator

Leave `RESCUE_CLAUDE` unset to keep inference disabled. The separate order-review Claude settings have no effect here. Only use the food-bank Alchemy profile.

Before enabling, confirm an authenticated, approved AI Gateway with spending controls, logging policy and an authorized payment source. Cloudflare documents [Haiku 4.5 through the binding](https://developers.cloudflare.com/ai/models/anthropic/claude-haiku-4.5/) and [Unified Billing and credential precedence](https://developers.cloudflare.com/ai-gateway/features/unified-billing/). An existing provider key on the gateway may take precedence over credits. This code supplies no Anthropic key. A configured gateway can incur real charges, including during development if a remote binding is available.

At Alchemy provisioning time set `RESCUE_CLAUDE=1` and `RESCUE_AI_GATEWAY` to the approved gateway ID. Public provisioning additionally requires `RESCUE_CLAUDE_PUBLIC=1` and disables this feature for `DESK_SYNTHETIC_DEMO=1`. Everyone with the shared desk login shares the budget. Removing the opt-in takes effect on the next Worker build and rollout. No gateway, billing setting or provider credential is provisioned here.

## Verification

Run `pnpm check`. Tests use the published fixture, simulated binding responses and in-memory SQLite. They do not establish live provider access. A read-only account check on December 12, 2026 found three authenticated gateways, none clearly named for this project. The account had no positive AI Gateway credit balance and the three provider configuration lists were empty. No gateway was selected and no live Claude inference was verified. The public synthetic demo keeps inference disabled.
