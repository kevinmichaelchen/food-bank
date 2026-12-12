// A deliberately narrow, read-only view of the MCFB exports for the desk MCP
// server. Raw partner comments and hold reasons stay out: callers get record
// IDs, hold codes, case totals and food facts, never notes or names.
import type { Reviewed } from "../ingest.ts";
import type { Data } from "../rescue.ts";
import { TODAY } from "../rescue.ts";

export interface DeskOrderLine {
  readonly itemCode: string;
  readonly description: string;
  readonly storage: string;
  readonly ordered: string;
  readonly quantity: string;
  readonly stage: string;
}

export interface DeskOrder {
  readonly id: string;
  readonly partnerId: string;
  readonly date: string;
  readonly mode: string;
  readonly status: string;
  readonly holdCodes: readonly string[];
  readonly lines: readonly DeskOrderLine[];
}

export interface DeskDataset extends Data {
  readonly revision: string;
  readonly asOf: string;
  readonly orders: readonly DeskOrder[];
}

export const toDeskOrder = (order: Reviewed): DeskOrder => ({
  id: order.id,
  partnerId: order.partner,
  date: order.date,
  mode: order.mode,
  status: order.status,
  holdCodes: order.flags.map((flag) => flag.code),
  lines: order.lines.map((line) => ({
    itemCode: line.code,
    description: line.description,
    storage: line.storage,
    ordered: line.ordered,
    quantity: line.quantity,
    stage: line.stage,
  })),
});

// Keep the revision opaque but bounded before it reaches a tool result.
export const clip = (value: string, maximum = 96) =>
  value.length > maximum ? value.slice(0, maximum) : value;

export const deskAsOf = TODAY;
