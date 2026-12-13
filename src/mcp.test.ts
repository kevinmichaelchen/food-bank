import { test, after } from "node:test";
import assert from "node:assert/strict";
import { Effect, Schema as S } from "effect";
import { foodMatches, foods, morning } from "./rescue.ts";
import { demoEmail } from "./access.ts";
import { ChatUnknownTool, ChatUnknownToolJson, createDeskChatAdapter } from "./mcp/chat.ts";
import { loadDeskFixtureDataset } from "./mcp/fixtures.ts";
import { createDeskMcpHandler } from "./mcp/handler.ts";
import { verifyDeskSession, type VerifyDeskSession } from "./mcp/session.ts";
import {
  FoodDestinationsResult,
  FoodInventoryResult,
  OrdersByTownResult,
  OrdersSearchResult,
} from "./mcp/tools.ts";

const dataset = await loadDeskFixtureDataset();
const staffToken = "test-staff-session";
const verifySession: VerifyDeskSession = ({ headers }) =>
  Effect.succeed(headers["authorization"] === "Bearer " + staffToken ? { email: demoEmail } : null);
const chat = createDeskChatAdapter({
  dataset,
  verifySession,
  staffEmails: [demoEmail],
});
const desk = createDeskMcpHandler({
  dataset,
  verifySession,
  staffEmails: [demoEmail],
  allowedOrigins: ["http://desk.test"],
});
await desk.ready();
after(async () => {
  await desk.dispose();
});

const meta = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientCapabilities": {},
  "io.modelcontextprotocol/clientInfo": { name: "desk-test", version: "1.0.0" },
};

// The JSON-RPC envelope fields these tests read. Struct decoding ignores the
// other wire fields, so the raw JSON is kept separately for privacy checks.
const McpResponse = S.Struct({
  result: S.optionalKey(
    S.Struct({
      tools: S.optionalKey(
        S.Array(
          S.Struct({
            name: S.String,
            annotations: S.Struct({
              readOnlyHint: S.Boolean,
              destructiveHint: S.Boolean,
              openWorldHint: S.Boolean,
            }),
          }),
        ),
      ),
      structuredContent: S.optionalKey(S.Unknown),
      content: S.optionalKey(S.Array(S.Struct({ text: S.optionalKey(S.String) }))),
      isError: S.optionalKey(S.Boolean),
    }),
  ),
  error: S.optionalKey(S.Struct({ code: S.Int })),
});
type McpResponse = typeof McpResponse.Type;

const JsonText = S.fromJsonString(S.Unknown);
const parseJson = S.decodeSync(JsonText);
const toJson = S.encodeSync(JsonText);
const decodeResponse = S.decodeUnknownSync(McpResponse);

let requestId = 0;

const parse = (text: string) => {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("{")) return parseJson(trimmed);
  const data = trimmed.split("\n").findLast((line) => line.startsWith("data: "));
  return data ? parseJson(data.slice(6)) : undefined;
};

interface RpcParams {
  readonly name?: string;
  readonly arguments?: S.JsonObject;
}

async function rpc(
  method: string,
  params: RpcParams,
  options: { auth?: boolean; origin?: string } = {},
) {
  requestId += 1;
  const { name } = params;
  const response = await desk.fetch(
    new Request("http://desk.test/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": method,
        ...(name ? { "mcp-name": name } : {}),
        ...(options.auth === false ? {} : { authorization: "Bearer " + staffToken }),
        ...(options.origin ? { origin: options.origin } : {}),
      },
      body: toJson({
        jsonrpc: "2.0",
        id: requestId,
        method,
        params: { ...params, _meta: meta },
      }),
    }),
  );
  const text = await response.text();
  const json = parse(text);
  const body = json === undefined ? undefined : decodeResponse(json);
  return { status: response.status, text, json, body };
}

const structured = <T>(schema: S.ConstraintDecoder<T>, body: McpResponse | undefined): T => {
  const text = body?.result?.content?.[0]?.text;
  return S.decodeUnknownSync(schema)(
    body?.result?.structuredContent ?? (text ? parseJson(text) : undefined),
  );
};

const listedTools = (body: McpResponse | undefined) => {
  const tools = body?.result?.tools;
  assert.ok(tools, "tools/list returned no tools");
  return tools;
};

test("MCP discovery and calls fail closed without a trusted server session", async () => {
  const listed = await rpc("tools/list", {}, { auth: false });
  assert.equal(listed.body?.result, undefined);
  assert.equal(listed.body?.error?.code, -32001);
  assert.match(listed.text, /verified staff session/i);
  assert.doesNotMatch(listed.text, /desk_orders_search/);

  const called = await rpc(
    "tools/call",
    { name: "desk_orders_search", arguments: { query: "SO900581" } },
    { auth: false },
  );
  assert.equal(called.body?.result, undefined);
  assert.equal(called.body?.error?.code, -32001);
});

test("MCP discovery lists only the explicit read-only allowlist", async () => {
  const { body } = await rpc("tools/list", {}, { auth: true });
  const tools = listedTools(body);
  assert.deepEqual(tools.map((tool) => tool.name).toSorted(), [
    "desk_food_destinations",
    "desk_food_inventory",
    "desk_orders_by_town",
    "desk_orders_search",
  ]);
  assert.ok(tools.every((tool) => !/delete|write|approve|send/i.test(tool.name)));
  assert.ok(
    tools.every(
      (tool) =>
        tool.annotations.readOnlyHint &&
        !tool.annotations.destructiveHint &&
        !tool.annotations.openWorldHint,
    ),
  );
});

test("order search returns bounded IDs and hold codes, never names or notes", async () => {
  const { body, json } = await rpc(
    "tools/call",
    {
      name: "desk_orders_search",
      arguments: { query: "SO900581", limit: 5 },
    },
    { auth: true },
  );
  const result = structured(OrdersSearchResult, body);
  assert.equal(result.totalMatching, 1);
  const [order] = result.orders;
  assert.ok(order);
  assert.equal(order.id, "SO900581");
  assert.equal(order.partnerId, "P-011");
  assert.equal(order.town, "Conroe");
  assert.ok(order.holdCodes.includes("freezer_conflict"));
  assert.equal(order.pickedFrozenCases, 1);
  const serialized = toJson(json);
  const label = dataset.partners.find((partner) => partner.partner_id === "P-011")?.label;
  assert.ok(label && !serialized.includes(label));
  assert.doesNotMatch(serialized, /"comment"|"reason"|"action"|handwritten_note/i);
});

test("town counts come from the shared queue groups and partner towns", async () => {
  const { body } = await rpc(
    "tools/call",
    { name: "desk_orders_by_town", arguments: { limit: 10 } },
    { auth: true },
  );
  const result = structured(OrdersByTownResult, body);
  assert.equal(result.totalOrders, 325);
  assert.deepEqual(result.totals, {
    onHold: 28,
    awaitingSchedule: 67,
    readyToApprove: 230,
  });
  assert.equal(result.towns.length, 9);
  assert.deepEqual(
    result.towns.find((town) => town.town === "Conroe"),
    {
      town: "Conroe",
      orders: 134,
      onHold: 11,
      awaitingSchedule: 38,
      readyToApprove: 85,
    },
  );
});

test("food inventory uses morning and foods from the shared rescue flow", async () => {
  const { body } = await rpc(
    "tools/call",
    { name: "desk_food_inventory", arguments: { limit: 5 } },
    { auth: true },
  );
  const result = structured(FoodInventoryResult, body);
  assert.equal(result.groups, 55);
  assert.equal(result.offerableCases, 8816);
  assert.equal(result.reviewCases, 641);
  const [first] = result.foods;
  assert.ok(first);
  assert.equal(first.itemCode, "B3001");
  assert.equal(first.offerableCases, 376);
  assert.equal(result.foods.length, 5);
  assert.equal(result.truncated, true);
});

test("food destinations are advisory candidates and never offer or reserve", async () => {
  const { body, json } = await rpc(
    "tools/call",
    {
      name: "desk_food_destinations",
      arguments: { itemCode: "M3000", storage: "Refrigerated", limit: 5 },
    },
    { auth: true },
  );
  const result = structured(FoodDestinationsResult, body);
  assert.equal(result.found, true);
  assert.equal(result.offersVisible, false);
  assert.equal(result.returned, 5);
  const food = foods(morning(dataset)).find(
    (group) => group.lots[0]?.p.item_code === "M3000" && group.lots[0].p.storage === "Refrigerated",
  );
  assert.ok(food);
  assert.deepEqual(
    result.destinations.map((row) => row.matchId),
    foodMatches(dataset, food, [])
      .slice(0, 5)
      .map((match) => match.id),
  );
  assert.equal(result.truncated, true);
  assert.ok(
    result.destinations.every(
      (destination) =>
        destination.partnerId.startsWith("P-") && /Staff confirm/.test(destination.review),
    ),
  );
  assert.match(result.notice, /No offer was created, reserved or sent/);
  const serialized = toJson(json);
  assert.doesNotMatch(serialized, /"comment"|handwritten_note|families_per_week/i);
});

test("invalid arguments, unknown tools and client auth flags are denied or rejected", async () => {
  const invalid = await rpc(
    "tools/call",
    { name: "desk_orders_search", arguments: { limit: 500 } },
    { auth: true },
  );
  assert.equal(invalid.body?.result?.structuredContent, undefined);
  assert.ok(invalid.body?.error || invalid.body?.result?.isError === true);

  const excess = await rpc(
    "tools/call",
    { name: "desk_orders_search", arguments: { query: "SO900581", authenticated: true } },
    { auth: true },
  );
  assert.equal(excess.body?.result?.structuredContent, undefined);
  assert.ok(excess.body?.error || excess.body?.result?.isError === true);

  const unknown = await rpc(
    "tools/call",
    { name: "desk_delete_order", arguments: { id: "SO900581" } },
    { auth: true },
  );
  assert.equal(unknown.body?.result, undefined);
  assert.ok(unknown.body?.error);

  const flags = await rpc(
    "tools/call",
    {
      name: "desk_orders_search",
      arguments: { query: "SO900581", authenticated: true, staff: true },
    },
    { auth: false },
  );
  assert.equal(flags.body?.result, undefined);
  assert.equal(flags.body?.error?.code, -32001);
});

test("cross-origin MCP requests are rejected at the transport", async () => {
  const { status } = await rpc("tools/list", {}, { auth: true, origin: "http://evil.test" });
  assert.equal(status, 403);
});

test("chat adapter fails closed, routes real tools and refuses unknown or invalid calls", async () => {
  const denied = await Effect.runPromise(
    Effect.flip(chat.ask({ headers: {}, message: "orders by town" })),
  );
  assert.equal(denied._tag, "ChatDenied");

  const deniedCatalog = await Effect.runPromise(Effect.flip(chat.catalog({ headers: {} })));
  assert.equal(deniedCatalog._tag, "ChatDenied");

  const deniedFlag = await Effect.runPromise(
    Effect.flip(
      chat.call({
        headers: {},
        name: "desk_orders_search",
        arguments: { authenticated: true, staff: true },
      }),
    ),
  );
  assert.equal(deniedFlag._tag, "ChatDenied");

  const towns = await Effect.runPromise(
    chat.ask({ headers: { authorization: "Bearer " + staffToken }, message: "orders by town" }),
  );
  assert.equal(towns.kind, "answer");
  assert.equal(towns.kind === "answer" && towns.tool.name, "desk_orders_by_town");
  assert.match(towns.reply, /325 orders across 9 towns/);
  assert.match(towns.reply, /Conroe 134/);

  const order = await Effect.runPromise(
    chat.ask({
      headers: { authorization: "Bearer " + staffToken },
      message: "what about SO900581?",
    }),
  );
  assert.equal(order.kind, "answer");
  assert.match(order.reply, /SO900581/);
  assert.match(order.reply, /freezer_conflict/);
  const label = dataset.partners.find((partner) => partner.partner_id === "P-011")?.label;
  assert.ok(label && !order.reply.includes(label));

  const inventory = await Effect.runPromise(
    chat.ask({
      headers: { authorization: "Bearer " + staffToken },
      message: "food inventory",
    }),
  );
  assert.equal(inventory.kind, "answer");
  assert.match(inventory.reply, /55 food groups/);
  assert.match(inventory.reply, /8816 offerable cases/);

  const destinations = await Effect.runPromise(
    chat.ask({
      headers: { authorization: "Bearer " + staffToken },
      message: "eligible destinations for M3000",
    }),
  );
  assert.equal(destinations.kind, "answer");
  assert.match(destinations.reply, /candidate destination/);
  assert.match(destinations.reply, /showing 4/);
  assert.match(destinations.reply, /No offer was created, reserved or sent/);

  const unsupported = await Effect.runPromise(
    chat.ask({
      headers: { authorization: "Bearer " + staffToken },
      message: "tell me a joke",
    }),
  );
  assert.equal(unsupported.kind, "unsupported");

  const unknown = await Effect.runPromise(
    Effect.flip(
      chat.call({
        headers: { authorization: "Bearer " + staffToken },
        name: "desk_delete_order",
        arguments: {},
      }),
    ),
  );
  assert.equal(unknown._tag, "ChatUnknownTool");
  const decoded = S.decodeSync(ChatUnknownToolJson)(unknown.toJSON());
  assert.ok(S.is(ChatUnknownTool)(decoded));
  assert.equal(decoded.tool, "desk_delete_order");
  assert.deepEqual(S.encodeSync(ChatUnknownToolJson)(decoded), unknown.toJSON());
  assert.equal(unknown.name, "desk_delete_order");
  assert.equal(String(unknown), "desk_delete_order");
  assert.equal(unknown.toJSON().name, "desk_delete_order");
  assert.equal(unknown.toJSON()._tag, "ChatUnknownTool");
  assert.deepEqual(Object.keys(unknown.toJSON()).toSorted(), ["_tag", "name"]);

  const clipped = await Effect.runPromise(
    Effect.flip(
      chat.call({
        headers: { authorization: "Bearer " + staffToken },
        name: "x".repeat(80),
        arguments: {},
      }),
    ),
  );
  assert.equal(clipped._tag, "ChatUnknownTool");
  assert.equal(clipped.name, "x".repeat(64));

  const invalid = await Effect.runPromise(
    Effect.flip(
      chat.call({
        headers: { authorization: "Bearer " + staffToken },
        name: "desk_orders_search",
        arguments: { limit: 0 },
      }),
    ),
  );
  assert.equal(invalid._tag, "ChatInvalid");

  const excess = await Effect.runPromise(
    Effect.flip(
      chat.call({
        headers: { authorization: "Bearer " + staffToken },
        name: "desk_orders_search",
        arguments: { query: "SO900581", authenticated: true },
      }),
    ),
  );
  assert.equal(excess._tag, "ChatInvalid");

  const catalog = await Effect.runPromise(
    chat.catalog({ headers: { authorization: "Bearer " + staffToken } }),
  );
  assert.equal(catalog.engine, "deterministic");
  assert.equal(catalog.tools.length, 4);
});

test("session verification denies an empty allowlist, a foreign email and a defect", async () => {
  const allowed = await Effect.runPromise(
    verifyDeskSession(
      { verify: () => Effect.succeed({ email: demoEmail }), staffEmails: [] },
      { headers: {} },
    ),
  );
  assert.equal(allowed, null);

  const foreign = await Effect.runPromise(
    verifyDeskSession(
      { verify: () => Effect.succeed({ email: "someone@example.com" }), staffEmails: [demoEmail] },
      { headers: {} },
    ),
  );
  assert.equal(foreign, null);

  const defect = await Effect.runPromise(
    verifyDeskSession(
      { verify: () => Effect.die(new Error("auth store unavailable")), staffEmails: [demoEmail] },
      { headers: {} },
    ),
  );
  assert.equal(defect, null);

  const accepted = await Effect.runPromise(
    verifyDeskSession(
      {
        verify: () => Effect.succeed({ email: demoEmail.toUpperCase() }),
        staffEmails: [demoEmail],
      },
      { headers: {} },
    ),
  );
  assert.deepEqual(accepted, { email: demoEmail });
});

test("read-only calls leave the injected fixture dataset unchanged", async () => {
  const before = toJson(dataset);
  await rpc(
    "tools/call",
    { name: "desk_orders_search", arguments: { town: "Conroe", limit: 20 } },
    { auth: true },
  );
  await rpc(
    "tools/call",
    { name: "desk_food_inventory", arguments: { storage: "Frozen", limit: 20 } },
    { auth: true },
  );
  assert.equal(toJson(dataset), before);
});

test("chat rejects malformed tool requests and bounds nested output", async () => {
  const headers = { authorization: "Bearer " + staffToken };
  const adapter = createDeskChatAdapter({
    dataset: {
      ...dataset,
      orders: [{ ...dataset.orders[0], holdCodes: Array(25).fill("awaiting_schedule") }],
    },
    verifySession,
    staffEmails: [demoEmail],
  });
  const name = "desk_orders_search";
  const bad = await Effect.runPromise(
    Effect.flip(adapter.call({ headers, name, arguments: null })),
  );
  assert.equal(bad._tag, "ChatInvalid");
  const reply = await Effect.runPromise(adapter.call({ headers, name, arguments: {} }));
  assert.ok("orders" in reply.result);
  assert.equal(reply.result.orders[0]?.holdCodes.length, 20);
  assert.equal(reply.result.orders[0]?.holdCodesTruncated, true);
});
