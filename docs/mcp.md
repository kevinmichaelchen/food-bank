# pantree MCP server

**Status:** built and tested in the shared checkout, _not_ wired into `src/worker.ts`, not deployed, and not connected to a live MCP client or model provider. Everything below is read-only and uses the synthetic `sample/` fixtures.

This is a minimal MCP (Model Context Protocol) server for Montgomery County Food Bank desk questions, plus a reusable server-side chat adapter over the same tools. It exists to make the export data queryable by an assistant without handing the assistant a database, a write path or private partner data.

## Files

| File                  | Purpose                                                                               |
| --------------------- | ------------------------------------------------------------------------------------- |
| `src/mcp/data.ts`     | Narrow read model: orders with hold codes and line facts, no comments or flag reasons |
| `src/mcp/fixtures.ts` | Node/test-only loader for the real `sample/` CSVs                                     |
| `src/mcp/session.ts`  | Fail-closed session verification and the MCP `Unauthorized` error                     |
| `src/mcp/tools.ts`    | Explicit four-tool allowlist, Effect Schema inputs/outputs and pure handlers          |
| `src/mcp/server.ts`   | MCP toolkit registration, session gate, request-scoped Streamable HTTP layer          |
| `src/mcp/handler.ts`  | Fetch-style `Request → Response` adapter for a Cloudflare Worker                      |
| `src/mcp/chat.ts`     | Deterministic server-side chat adapter over the same allowlist                        |
| `src/mcp.test.ts`     | Offline end-to-end MCP, auth, invalid/unknown and chat tests                          |

## Tools

The toolkit is a fixed allowlist. There is no dynamic tool source, developer tool, filesystem tool, shell, mutation or send.

| Tool                     | Input (all bounded)                      | Output                                                                                                           |
| ------------------------ | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `desk_orders_search`     | `query`, `town`, `group`, `limit` (1–20) | Up to 20 orders: ID, partner ID, town, date, mode, export status, queue group, hold codes, picked frozen cases   |
| `desk_orders_by_town`    | `limit` (1–30)                           | Total orders and on-hold / awaiting-schedule / ready-to-approve counts, by partner-directory town                |
| `desk_food_inventory`    | `storage`, `limit` (1–20)                | Up to 20 food groups: item code, description, storage, lot count, offerable cases, review cases, date bases      |
| `desk_food_destinations` | `itemCode`, `storage`, `limit` (1–20)    | Up to 20 candidate partner destinations with date, distribution type, advisory availability and a transport plan |

Each order includes up to 20 hold codes and each inventory group includes up to 20 date buckets. The flags `holdCodesTruncated` and `dateBasesTruncated` identify partial lists. Totals use all rows.

Tools are annotated `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`.

The handlers reuse the repo's shared domain code:

- `queue.ts`: `bucket`, `compareAttention`, `orderTown`, `pickedConflict`
- `rescue.ts`: `morning`, `foods`, `foodMatches`
- `ingest.ts` / `exports.ts`: the validated export schemas and reviewed order shape

The sample data behind the tests is 325 orders, 298 morning lots, 55 food groups, 8,816 offerable cases, 641 review cases and 9 towns. The tests recompute those numbers through the shared modules.

## Authentication

Both paths verify a trusted **server-side** session before doing anything:

1. **MCP:** `McpServer.middleware` verifies the session and provides `DeskSession`. A `McpServer.visibility` check reads `DeskSession`, so a `tools/list` discovery request fails closed as well as `tools/call`. There is no `initialize` step because the endpoint uses the stateless `2026-07-28` protocol.
2. **Chat:** every `catalog`, `call` and `ask` begins with the same `verifyDeskSession` check.

`verifyDeskSession` returns `null`, which becomes an `Unauthorized` JSON-RPC error (`-32001`) or `ChatDenied`, when:

- the verifier returns `null` or an empty/invalid email
- the email is not on the explicit `staffEmails` allowlist (case-insensitive exact match)
- the allowlist is empty
- the verifier throws, defects or exceeds 10 seconds

No tool argument, header such as `x-staff: true`, `authenticated: true` argument or client-supplied email can grant access. Only the injected server verifier can.

## Worker glue (still to add)

`src/worker.ts` already owns BetterAuth and the `demoEmail` check. The missing pieces are:

1. A bundled `DeskDataset` for the Worker. `.local/demo.json` contains orders only; the food tools also need partners, the calendar, pallets and delivery stops. Generate a bundled read dataset at build time (or import the sample text the way `scripts/ui.ts` does). Do not import `src/mcp/fixtures.ts` into the Worker; it uses `node:fs`.
2. A route **before** the generic `/api/` fallback:

```ts
// inside the Worker fetch Effect, after `const req = yield* HttpServerRequest`
if (path === "/api/mcp") {
  const request = yield* Request.toWeb(req);
  const response = yield* Effect.promise(() => desk.fetch(request));
  return Response.fromWeb(response);
}
```

3. Build the MCP handler once per isolate, after BetterAuth is available:

```ts
const instance = yield* auth.auth; // raw BetterAuth instance, not the Effect wrapper
const desk = createDeskMcpHandler({
  dataset: deskDataset,
  staffEmails: [demoEmail],
  allowedOrigins: [baseURL],
  verifySession: ({ headers }) =>
    Effect.tryPromise(async () => {
      const clean = new Headers();
      for (const [name, value] of Object.entries(headers))
        if (value !== undefined) clean.set(name, value);
      const session = await instance.api.getSession({ headers: clean });
      return session?.user.email === demoEmail ? { email: demoEmail } : null;
    }).pipe(Effect.catch(() => Effect.succeed(null))),
});
```

The raw instance is used because the handler runs outside the Worker's ambient request context. The session is still checked by BetterAuth on the server from the request cookie, then checked against `demoEmail`.

On Workers, follow the `HttpRouter.toWebHandler` guidance: build outside a request and provide a sync scheduler if shared fibers are used. This endpoint is request-scoped, so it starts no background fiber, but verify on the target runtime before claiming it works.

MCP clients must send a `2026-07-28` stateless request:

```http
POST /api/mcp
Content-Type: application/json
Accept: application/json, text/event-stream
MCP-Protocol-Version: 2026-07-28
Mcp-Method: tools/list
Mcp-Name: desk_orders_search   # only for tools/call, prompts/get, resources/read
```

and a JSON-RPC `params._meta` with `io.modelcontextprotocol/protocolVersion` and `io.modelcontextprotocol/clientCapabilities`. The tests use this exact wire format. The `Mcp-Name` header must match `params.name` for `tools/call`.

## Chat adapter

`createDeskChatAdapter` is server-side and transport-agnostic. It is deliberately **deterministic**: no model provider is wired. It routes a small set of questions to real tool calls and assembles the answer from the returned numbers.

```ts
const chat = createDeskChatAdapter({ dataset, staffEmails: [demoEmail], verifySession });

// From a POST /api/chat handler after reading the request headers:
const answer = yield* chat.ask({ headers, message: body.message });
```

Recognized questions:

- an order ID, e.g. `SO900581`
- `orders by town`
- a town plus `orders`, e.g. `orders in Conroe`
- an item code plus a destination word, e.g. `eligible destinations for M3000`
- `food inventory`

Anything else returns `kind: "unsupported"` with the supported examples. `call` accepts `{ name, arguments }`, checks the allowlist and decodes the same Effect Schema before running the same pure handler. `catalog` returns the four tool descriptions.

If a model is added later, it should call `catalog` and `call` through this adapter, not read the dataset directly. Keep the allowlist and the session check in front of every call.

## Limits and honesty

- **Read-only.** Nothing writes to Primarius, Raiser's Edge, Airtable, Link2Feed, the ledger or a browser store.
- **No approvals.** The injected dataset has no ledger events, so the tools never report an order as approved. `ready_to_approve` is the queue group derived from hold codes, not an approval.
- **No browser offers.** Pending/accepted offers live only in browser state. `desk_food_destinations` passes `[]` for offers, sets `offersVisible: false`, and says no offer was created, reserved or sent. It does not claim that no reservation exists.
- **No safety calls.** `reviewCases` means no usable label date or a past date. It is not a judgment that food is unsafe. The destination rows say staff confirm quantity, food safety and transport.
- **No names or notes.** Results use order IDs, partner IDs, towns, item codes and case totals. Raw `comment_box` text and hold `reason`/`action` text (which can quote a driver note) are dropped when the dataset is built. Partner labels, phone numbers and addresses are never returned.
- **No sending.** There is no message, email, SMS or partner app integration.
- **Sample data only.** All fixtures are synthetic. `p3_partner_calls_ILLUSTRATIVE.csv` is not used.
- **Not deployed.** No Cloudflare deployment, live MCP client, Workers AI binding or model call was exercised. The test verifier is a bearer-token stand-in for the real BetterAuth cookie check.

## Tests

```sh
npx tsx --test src/mcp.test.ts
pnpm check
```

The offline tests cover:

- actual `tools/list` and `tools/call` over the Streamable HTTP JSON-RPC wire format
- discovery and calls denied with `-32001` before any tool is listed or run
- invalid input, unknown tool, client auth flags and cross-origin rejection
- real order search, town aggregates, food inventory and destinations
- no partner labels, comments, hold reasons or driver notes in results
- chat denial, unsupported questions, real answers, unknown/invalid calls, empty allowlist and verifier defects
- the injected dataset is unchanged after read-only calls
