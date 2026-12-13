// A server-side in-app chat adapter over the same read-only allowlist. It is
// deliberately deterministic: no model provider is wired, so it routes a small
// set of staff questions to real tool calls and assembles the answer from the
// returned numbers. It never sends, approves, reserves or decides safety.
import { Effect, Option, Result, Schema as S } from "effect";
import { clip, type DeskDataset } from "./data.ts";
import {
  verifyDeskSession,
  type DeskSessionRequest,
  type DeskStaffSession,
  type VerifyDeskSession,
} from "./session.ts";
import {
  deskToolCatalog,
  FoodDestinationsInput,
  FoodInventoryInput,
  OrdersByTownInput,
  OrdersSearchInput,
  runFoodDestinations,
  runFoodInventory,
  runOrdersByTown,
  runOrdersSearch,
  type DeskToolName,
  type FoodDestinations,
  type FoodInventory,
  type OrdersByTown,
  type OrdersSearch,
} from "./tools.ts";

export interface DeskChatOptions {
  readonly dataset: DeskDataset;
  readonly verifySession: VerifyDeskSession;
  readonly staffEmails: readonly string[];
}

export interface DeskChatRequest extends DeskSessionRequest {}

export interface DeskChatCallRequest extends DeskChatRequest {
  readonly name: unknown;
  readonly arguments: unknown;
}

export interface DeskChatAskRequest extends DeskChatRequest {
  readonly message: unknown;
}

export class ChatDenied extends S.TaggedError<ChatDenied, { readonly brand: unique symbol }>()(
  "ChatDenied",
  {
    message: S.String,
  },
) {}

export class ChatInvalid extends S.TaggedError<ChatInvalid, { readonly brand: unique symbol }>()(
  "ChatInvalid",
  {
    tool: S.String,
    message: S.String,
  },
) {}

export class ChatUnknownTool extends S.TaggedError<
  ChatUnknownTool,
  { readonly brand: unique symbol }
>()("ChatUnknownTool", {
  tool: S.String,
}) {
  // The original adapter exposed the clipped tool identifier as Error.name.
  override get name() {
    return this.tool;
  }

  override toJSON() {
    return { _tag: this._tag, name: this.name };
  }
}

/** Use this codec for legacy { _tag, name } records. Construct the error with
 * { tool } and use toJSON() instead of spreading its internal fields. */
export const ChatUnknownToolJson = ChatUnknownTool.pipe(S.encodeKeys({ tool: "name" }));

type DeskChatExecution =
  | { readonly name: "desk_orders_search"; readonly result: OrdersSearch }
  | { readonly name: "desk_orders_by_town"; readonly result: OrdersByTown }
  | { readonly name: "desk_food_inventory"; readonly result: FoodInventory }
  | { readonly name: "desk_food_destinations"; readonly result: FoodDestinations };

export interface DeskChatCatalog {
  readonly engine: "deterministic";
  readonly note: string;
  readonly tools: ReadonlyArray<{
    readonly name: DeskToolName;
    readonly description: string;
    readonly arguments: readonly string[];
  }>;
}

export type DeskChatAnswer =
  | {
      readonly kind: "answer";
      readonly engine: "deterministic";
      readonly tool: { readonly name: DeskToolName; readonly arguments: unknown };
      readonly reply: string;
    }
  | {
      readonly kind: "unsupported";
      readonly engine: "deterministic";
      readonly reply: string;
    };

const ToolName = S.Literals(deskToolCatalog.map((tool) => tool.name));
const ChatMessage = S.String.check(S.isMaxLength(500));

const requestSession = (options: DeskChatOptions, request: DeskChatRequest) =>
  verifyDeskSession(
    { verify: options.verifySession, staffEmails: options.staffEmails },
    request,
  ).pipe(
    Effect.filterOrFail(
      (session): session is DeskStaffSession => session !== null,
      () => new ChatDenied({ message: "A verified staff session is required." }),
    ),
  );

const decodeArguments = <A>(
  tool: DeskToolName,
  schema: S.Codec<A>,
  request: DeskChatCallRequest,
): Effect.Effect<A, ChatInvalid> =>
  Effect.suspend(() => {
    const decoded = S.decodeUnknownResult(schema)(request.arguments, {
      onExcessProperty: "error",
    });
    return Result.isFailure(decoded)
      ? Effect.fail(new ChatInvalid({ tool, message: "Invalid arguments for " + tool + "." }))
      : Effect.succeed(decoded.success);
  });

const execute = (
  options: DeskChatOptions,
  request: DeskChatCallRequest,
  name: DeskToolName,
): Effect.Effect<DeskChatExecution, ChatInvalid> => {
  switch (name) {
    case "desk_orders_search":
      return decodeArguments(name, OrdersSearchInput, request).pipe(
        Effect.map((input) => ({
          name,
          result: runOrdersSearch(options.dataset, input),
        })),
      );
    case "desk_orders_by_town":
      return decodeArguments(name, OrdersByTownInput, request).pipe(
        Effect.map((input) => ({
          name,
          result: runOrdersByTown(options.dataset, input),
        })),
      );
    case "desk_food_inventory":
      return decodeArguments(name, FoodInventoryInput, request).pipe(
        Effect.map((input) => ({
          name,
          result: runFoodInventory(options.dataset, input),
        })),
      );
    case "desk_food_destinations":
      return decodeArguments(name, FoodDestinationsInput, request).pipe(
        Effect.map((input) => ({
          name,
          result: runFoodDestinations(options.dataset, input),
        })),
      );
  }
};

const searchReply = (result: OrdersSearch) => {
  if (result.totalMatching === 0)
    return "No order matched that search in revision " + result.revision + ".";
  const rows = result.orders.map(
    (order) =>
      order.id +
      " · " +
      order.partnerId +
      " · " +
      order.town +
      " · " +
      order.date +
      " · " +
      order.mode +
      " · " +
      order.exportStatus +
      " · " +
      order.queueGroup +
      (order.holdCodes.length
        ? " · holds: " +
          order.holdCodes.join(", ") +
          (order.holdCodesTruncated ? " (partial list)" : "")
        : "") +
      (order.pickedFrozenCases ? " · " + order.pickedFrozenCases + " frozen cases picked" : ""),
  );
  return (
    "Found " +
    result.totalMatching +
    " matching order" +
    (result.totalMatching === 1 ? "" : "s") +
    (result.truncated ? " (showing " + result.returned + ")" : "") +
    ". " +
    rows.join("; ") +
    ". Staff decide the next step; nothing was changed."
  );
};

const townReply = (result: OrdersByTown) => {
  const towns = result.towns
    .slice(0, 4)
    .map((town) => town.town + " " + town.orders)
    .join("; ");
  return (
    result.totalOrders +
    " orders across " +
    result.townCount +
    (result.townCount === 1 ? " town" : " towns") +
    " in revision " +
    result.revision +
    ". On hold " +
    result.totals.onHold +
    ", awaiting schedule " +
    result.totals.awaitingSchedule +
    ", ready to approve " +
    result.totals.readyToApprove +
    ". Top towns: " +
    towns +
    ". Town comes from the partner directory, not a delivery address."
  );
};

const inventoryReply = (result: FoodInventory) => {
  if (result.groups === 0) return "No open food stock matched that filter.";
  const foods = result.foods
    .slice(0, 4)
    .map(
      (food) =>
        food.itemCode +
        " " +
        food.storage +
        " " +
        food.offerableCases +
        " cases" +
        (food.reviewCases ? " (" + food.reviewCases + " need review)" : ""),
    )
    .join("; ");
  return (
    result.groups +
    " food groups: " +
    result.offerableCases +
    " offerable cases and " +
    result.reviewCases +
    " cases need review. Largest: " +
    foods +
    ". Staff review missing or past dates and estimates. These export totals exclude browser-local reservations from the calculation."
  );
};

const destinationReply = (result: FoodDestinations) => {
  if (!result.found)
    return (
      "No eligible destinations found for " +
      result.itemCode +
      (result.storage ? " " + result.storage : "") +
      " in revision " +
      result.revision +
      "."
    );
  const rows = result.destinations
    .slice(0, 4)
    .map(
      (destination) =>
        destination.partnerId +
        " in " +
        destination.town +
        " on " +
        destination.date +
        " (" +
        destination.distributionType +
        ")",
    )
    .join("; ");
  return (
    result.itemCode +
    (result.storage ? " " + result.storage : "") +
    " has " +
    result.total +
    " candidate destination" +
    (result.total === 1 ? "" : "s") +
    " for staff review" +
    (result.truncated ? " (showing " + result.returned + ")" : "") +
    ": " +
    rows +
    ". No offer was created, reserved or sent, and browser-local offers are not visible here."
  );
};

const replyFor = (execution: DeskChatExecution) => {
  switch (execution.name) {
    case "desk_orders_search":
      return searchReply(execution.result);
    case "desk_orders_by_town":
      return townReply(execution.result);
    case "desk_food_inventory":
      return inventoryReply(execution.result);
    case "desk_food_destinations":
      return destinationReply(execution.result);
  }
};

type Routed =
  | { readonly name: "desk_orders_search"; readonly arguments: typeof OrdersSearchInput.Encoded }
  | { readonly name: "desk_orders_by_town"; readonly arguments: typeof OrdersByTownInput.Encoded }
  | { readonly name: "desk_food_inventory"; readonly arguments: typeof FoodInventoryInput.Encoded }
  | {
      readonly name: "desk_food_destinations";
      readonly arguments: typeof FoodDestinationsInput.Encoded;
    };

const route = (dataset: DeskDataset, message: string): Routed | undefined => {
  const text = message.trim();
  if (!text) return undefined;
  const order = /\b(SO\d{6})\b/i.exec(text);
  if (order)
    return {
      name: "desk_orders_search",
      arguments: { query: order[1].toUpperCase(), limit: 5 },
    };
  if (/\btowns?\b/i.test(text) && /\b(orders?|count|by)\b/i.test(text))
    return { name: "desk_orders_by_town", arguments: { limit: 10 } };
  const lower = text.toLowerCase();
  const town = dataset.partners.find(
    (partner) => partner.town.length > 0 && lower.includes(partner.town.toLowerCase()),
  )?.town;
  if (town && /\borders?\b/i.test(text))
    return { name: "desk_orders_search", arguments: { town, limit: 10 } };
  const item = /\b([A-Z]\d{4})\b/.exec(text.toUpperCase());
  if (item && /(destination|who can|eligible|take|match)/i.test(text))
    return {
      name: "desk_food_destinations",
      arguments: { itemCode: item[1], limit: 4 },
    };
  if (/(food|inventory|stock|available)/i.test(text))
    return { name: "desk_food_inventory", arguments: { limit: 10 } };
  return undefined;
};

export function createDeskChatAdapter(options: DeskChatOptions) {
  return {
    catalog: (request: DeskChatRequest): Effect.Effect<DeskChatCatalog, ChatDenied> =>
      requestSession(options, request).pipe(
        Effect.as({
          engine: "deterministic" as const,
          note: "Read-only tools. No model provider is wired; replies are assembled from tool results. A staff member still decides and sends.",
          tools: deskToolCatalog.map((tool) => ({
            name: tool.name,
            description: tool.description,
            arguments: tool.arguments,
          })),
        }),
      ),

    call: (
      request: DeskChatCallRequest,
    ): Effect.Effect<
      { readonly name: DeskToolName; readonly result: DeskChatExecution["result"] },
      ChatDenied | ChatInvalid | ChatUnknownTool
    > =>
      requestSession(options, request).pipe(
        Effect.flatMap(
          (): Effect.Effect<
            { readonly name: DeskToolName; readonly result: DeskChatExecution["result"] },
            ChatUnknownTool | ChatInvalid
          > =>
            Option.match(S.decodeUnknownOption(ToolName)(request.name), {
              onNone: () =>
                Effect.fail(
                  new ChatUnknownTool({
                    tool: Option.match(S.decodeUnknownOption(S.String)(request.name), {
                      onNone: () => "",
                      onSome: (name) => clip(name, 64),
                    }),
                  }),
                ),
              onSome: (name) =>
                execute(options, request, name).pipe(
                  Effect.map((execution) => ({
                    name: execution.name,
                    result: execution.result,
                  })),
                ),
            }),
        ),
      ),

    ask: (request: DeskChatAskRequest): Effect.Effect<DeskChatAnswer, ChatDenied | ChatInvalid> =>
      requestSession(options, request).pipe(
        Effect.flatMap((): Effect.Effect<DeskChatAnswer, ChatInvalid> => {
          const message = S.decodeUnknownOption(ChatMessage)(request.message);
          if (Option.isNone(message))
            return Effect.fail(
              new ChatInvalid({
                tool: "desk_chat",
                message: "Ask a short question about orders, towns or food.",
              }),
            );
          const routed = route(options.dataset, message.value);
          if (routed === undefined)
            return Effect.succeed({
              kind: "unsupported" as const,
              engine: "deterministic" as const,
              reply:
                "I can answer questions about an order ID (SO900581), orders by town, food inventory, or eligible destinations for an item code such as M3000.",
            });
          return execute(
            options,
            { ...request, name: routed.name, arguments: routed.arguments },
            routed.name,
          ).pipe(
            Effect.map((execution) => ({
              kind: "answer" as const,
              engine: "deterministic" as const,
              tool: { name: execution.name, arguments: routed.arguments },
              reply: replyFor(execution),
            })),
          );
        }),
      ),
  };
}
