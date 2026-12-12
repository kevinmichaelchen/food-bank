// The MCP registration layer. Tools are a fixed allowlist; every request first
// passes a trusted-session gate that runs before discovery and before calls.
import { Effect, Layer } from "effect";
import { McpProtocol, McpServer, Tool, Toolkit } from "effect/ai";
import type { DeskDataset } from "./data.ts";
import { DeskSession, Unauthorized, verifyDeskSession, type VerifyDeskSession } from "./session.ts";
import {
  FoodDestinationsInput,
  FoodDestinationsResult,
  FoodInventoryInput,
  FoodInventoryResult,
  OrdersByTownInput,
  OrdersByTownResult,
  OrdersSearchInput,
  OrdersSearchResult,
  runFoodDestinations,
  runFoodInventory,
  runOrdersByTown,
  runOrdersSearch,
} from "./tools.ts";

export interface DeskMcpOptions {
  readonly dataset: DeskDataset;
  readonly verifySession: VerifyDeskSession;
  readonly staffEmails: readonly string[];
  readonly allowedOrigins?: readonly string[] | undefined;
  readonly path?: `/${string}` | undefined;
}

const OrdersSearch = Tool.make("desk_orders_search", {
  description:
    "Search open order records by order ID, partner ID, town, date, mode, export status or hold code. Read-only; returns IDs, hold codes and bounded totals, never notes or names.",
  parameters: OrdersSearchInput,
  success: OrdersSearchResult,
  dependencies: [DeskSession],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.Idempotent, true)
  .annotate(Tool.OpenWorld, false)
  .annotate(Tool.Strict, true);

const OrdersByTown = Tool.make("desk_orders_by_town", {
  description:
    "Count orders and queue groups by partner-directory town. Read-only aggregate totals; no partner names or addresses.",
  parameters: OrdersByTownInput,
  success: OrdersByTownResult,
  dependencies: [DeskSession],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.Idempotent, true)
  .annotate(Tool.OpenWorld, false)
  .annotate(Tool.Strict, true);

const FoodInventory = Tool.make("desk_food_inventory", {
  description:
    "Summarize free pallet cases as food groups with offerable and review case totals. Read-only; review is not a food-safety decision.",
  parameters: FoodInventoryInput,
  success: FoodInventoryResult,
  dependencies: [DeskSession],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.Idempotent, true)
  .annotate(Tool.OpenWorld, false)
  .annotate(Tool.Strict, true);

const FoodDestinations = Tool.make("desk_food_destinations", {
  description:
    "List candidate partner destinations for one item code using the shared eligibility rules. Advisory only; no offer is created, reserved or sent.",
  parameters: FoodDestinationsInput,
  success: FoodDestinationsResult,
  dependencies: [DeskSession],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.Idempotent, true)
  .annotate(Tool.OpenWorld, false)
  .annotate(Tool.Strict, true);

export const deskToolkit = Toolkit.make(
  OrdersSearch,
  OrdersByTown,
  FoodInventory,
  FoodDestinations,
);

const createSessionGate = (options: DeskMcpOptions) => {
  const auth = McpServer.middleware<{ provides: DeskSession }>()((effect, { headers, sessionId }) =>
    verifyDeskSession(
      { verify: options.verifySession, staffEmails: options.staffEmails },
      { headers, sessionId },
    ).pipe(
      Effect.flatMap((session) =>
        session === null
          ? Effect.fail(new Unauthorized({ message: "A verified staff session is required." }))
          : Effect.provideService(effect, DeskSession, session),
      ),
    ),
  );
  // The visibility check reads DeskSession, so tools/list also fails closed.
  const visible = McpServer.visibility(() => Effect.map(DeskSession, () => true));
  return visible.combine(auth);
};

// Requiring DeskSession in each handler proves the gate ran for this call.
const gated = <A>(effect: Effect.Effect<A>) =>
  Effect.gen(function* () {
    yield* DeskSession;
    return yield* effect;
  });

export const deskMcpRegistrations = (options: DeskMcpOptions) =>
  McpServer.toolkit(deskToolkit).pipe(
    Layer.provide(createSessionGate(options).layer),
    Layer.provide(
      deskToolkit.toLayer({
        desk_orders_search: (input) =>
          gated(Effect.succeed(runOrdersSearch(options.dataset, input))),
        desk_orders_by_town: (input) =>
          gated(Effect.succeed(runOrdersByTown(options.dataset, input))),
        desk_food_inventory: (input) =>
          gated(Effect.succeed(runFoodInventory(options.dataset, input))),
        desk_food_destinations: (input) =>
          gated(Effect.succeed(runFoodDestinations(options.dataset, input))),
      }),
    ),
  );

// A request-scoped Streamable HTTP endpoint suitable for a Cloudflare Worker.
// The Worker should build the handler once at module scope.
export const deskMcpLayer = (options: DeskMcpOptions) =>
  McpServer.layerHttpRequestScoped({
    name: "food-bank-desk",
    version: "0.1.0",
    instructions:
      "Read-only Montgomery County Food Bank export queries for staff. IDs, codes and case totals only. These tools never approve, send, reserve or decide food safety; a named staff member does that outside this server.",
    path: options.path ?? "/api/mcp",
    protocols: [McpProtocol.v2026_07_28],
    registrations: deskMcpRegistrations(options),
    ...(options.allowedOrigins ? { allowedOrigins: options.allowedOrigins } : {}),
  });
