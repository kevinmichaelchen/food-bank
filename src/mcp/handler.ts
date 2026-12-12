// Fetch-style adapter for the MCFB desk MCP server. A Cloudflare Worker can
// build this once at module scope:
//
//   const desk = createDeskMcpHandler(options);
//   return { fetch: (request) => desk.fetch(request) };
import { HttpRouter } from "effect/http";
import { deskMcpLayer, type DeskMcpOptions } from "./server.ts";

export interface DeskMcpHandler {
  readonly fetch: (request: globalThis.Request) => Promise<globalThis.Response>;
  readonly ready: () => Promise<void>;
  readonly dispose: () => Promise<void>;
}

export function createDeskMcpHandler(options: DeskMcpOptions): DeskMcpHandler {
  const app = HttpRouter.toWebHandler(deskMcpLayer(options), { disableLogger: true });
  return {
    fetch: (request) => app.handler(request),
    ready: () => app.ready(),
    dispose: () => app.dispose(),
  };
}
