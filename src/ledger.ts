import { Event } from "@alchemy.run/domain";
import { Predicate, Schema as S } from "effect";
import type { Snapshot } from "./ingest.ts";

export class SnapshotChecked extends Event("SnapshotChecked", {
  revision: S.String,
  at: S.String,
  count: S.Int,
  held: S.Int,
}) {}
export class OrderApproved extends Event("OrderApproved", {
  revision: S.String,
  at: S.String,
  id: S.String,
}) {}
export type Entry = SnapshotChecked | OrderApproved;
// Synchronous inside one Durable Object or the single local SQLite writer.
export interface Store {
  list: (revision: string) => Entry[];
  append: (event: Entry) => void;
}
export function ledger(snapshot: Snapshot, store: Store) {
  const { revision, orders } = snapshot;
  const history = store.list(revision);
  if (!history.some(Predicate.isTagged("SnapshotChecked")))
    store.append(
      new SnapshotChecked({
        revision,
        at: new Date().toISOString(),
        count: orders.length,
        held: orders.filter((o) => o.flags.length).length,
      }),
    );
  const approved = new Set(
    history.flatMap((e) => (Predicate.isTagged(e, "OrderApproved") ? [e.id] : [])),
  );
  return {
    read: () => ({
      revision,
      orders: orders.map((o) => ({ ...o, approved: !o.flags.length && approved.has(o.id) })),
    }),
    approve(id: string, expected: string) {
      const order = orders.find((o) => o.id === id);
      if (expected !== revision || !order || order.flags.length) return false;
      if (!approved.has(id)) {
        store.append(new OrderApproved({ revision, id, at: new Date().toISOString() }));
        approved.add(id);
      }
      return true;
    },
  };
}
