// A server-side in-app chat adapter over the same read-only allowlist. It is
// deliberately deterministic: no model provider is wired, so it routes a small
// set of staff questions to real tool calls and assembles the answer from the
// returned numbers. It never sends, approves, reserves or decides safety.
import { Effect, Result, Schema as S } from "effect";
import { clip, type DeskDataset } from "./data.ts";
import { verifyDeskSession, type DeskSessionRequest, type VerifyDeskSession } from "./session.ts";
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

export class ChatDenied extends S.TaggedError<ChatDenied>()("ChatDenied", {
  message: S.String,
}) {}

export class ChatInvalid extends S.TaggedError<ChatInvalid>()("ChatInvalid", {
  tool: S.String,
  message: S.String,
}) {}

export class ChatUnknownTool extends S.TaggedError<ChatUnknownTool>()("ChatUnknownTool", {
  name: S.String,
}) {}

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

const isToolName = (value: unknown): value is DeskToolName =>
  typeof value === "string" && deskToolCatalog.some((tool) => tool.name === value);

const requestSession = (options: DeskChatOptions, request: DeskChatRequest) =>
  verifyDeskSession(
    { verify: options.verifySession, staffEmails: options.staffEmails },
    request,
  ).pipe(
    Effect.flatMap((session) =>
      session === null
        ? Effect.fail(new ChatDenied({ message: "A verified staff session is required." }))
        : Effect.succeed(session),
    ),
  );

const decodeArguments = <A>(
  tool: DeskToolName,
  schema: S.Codec<A>,
  args: unknown,
): Effect.Effect<A, ChatInvalid> =>
  Effect.suspend(() => {
    const decoded = S.decodeUnknownResult(schema)(args, {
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
      return decodeArguments(name, OrdersSearchInput, request.arguments).pipe(
        Effect.map((input) => ({
          name,
          result: runOrdersSearch(options.dataset, input),
        })),
      );
    case "desk_orders_by_town":
      return decodeArguments(name, OrdersByTownInput, request.arguments).pipe(
        Effect.map((input) => ({
          name,
          result: runOrdersByTown(options.dataset, input),
        })),
      );
    case "desk_food_inventory":
      return decodeArguments(name, FoodInventoryInput, request.arguments).pipe(
        Effect.map((input) => ({
          name,
          result: runFoodInventory(options.dataset, input),
        })),
      );
    case "desk_food_destinations":
      return decodeArguments(name, FoodDestinationsInput, request.arguments).pipe(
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

interface Routed {
  readonly name: DeskToolName;
  readonly arguments: Record<string, unknown>;
}

const route = (dataset: DeskDataset, message: string): Routed | undefined => {
  const text = message.trim();
  if (!text) return undefined;
  const order = /\b(SO\d{6})\b/i.exec(text);
  if (order)
    return {
      name: "desk_orders_search",
      arguments: { query: order[1]!.toUpperCase(), limit: 5 },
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
      arguments: { itemCode: item[1]!, limit: 4 },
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
          > => {
            if (!isToolName(request.name))
              return Effect.fail(
                new ChatUnknownTool({
                  name: typeof request.name === "string" ? clip(request.name, 64) : "",
                }),
              );
            return execute(options, request, request.name).pipe(
              Effect.map((execution) => ({
                name: request.name as DeskToolName,
                result: execution.result,
              })),
            );
          },
        ),
      ),

    ask: (request: DeskChatAskRequest): Effect.Effect<DeskChatAnswer, ChatDenied | ChatInvalid> =>
      requestSession(options, request).pipe(
        Effect.flatMap((): Effect.Effect<DeskChatAnswer, ChatInvalid> => {
          if (typeof request.message !== "string" || request.message.length > 500)
            return Effect.fail(
              new ChatInvalid({
                tool: "desk_chat",
                message: "Ask a short question about orders, towns or food.",
              }),
            );
          const routed = route(options.dataset, request.message);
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
