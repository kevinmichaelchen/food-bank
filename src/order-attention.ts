import { flow, Option, Schema as S } from "effect";
import type { Language } from "./i18n/language.ts";
import { orderAttention } from "./i18n/order-attention.ts";
import { shared } from "./i18n/shared.ts";

const simple = [
  "confirmDelivery",
  "confirmChange",
  "confirmSpace",
  "verifyPallets",
  "checkData",
] as const;
const quantified = ["pickedVerify", "pickedNoSpace", "pickedNoFrozen", "holdFrozen"] as const;
const Count = S.Int.check(S.isBetween({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }));
const SimpleTask = S.Struct({ task: S.Literals(simple) });
const QuantifiedTask = S.Struct({ task: S.Literals(quantified), cases: Count });
export type HoldTask = typeof SimpleTask.Type | typeof QuantifiedTask.Type;
// A simple task comes first so stray cases on it are dropped, not trusted.
const Attention = S.Union([
  S.Struct({ status: S.Literal("none"), count: S.Literal(0) }),
  S.Struct({ status: S.Literals(["awaitingSchedule", "ready"]), count: Count }),
  S.Struct({ status: S.Literal("held"), count: Count, ...SimpleTask.fields }),
  S.Struct({ status: S.Literal("held"), count: Count, ...QuantifiedTask.fields }),
]);
export type OrderAttention = typeof Attention.Type;

// The API envelope is untrusted; keep only a valid structured task.
export const readAttention = flow(S.decodeUnknownOption(Attention), Option.getOrUndefined);

export function describeAttention(data: OrderAttention, lang: Language) {
  switch (data.status) {
    case "none":
      return shared.noReview[lang];
    case "held": {
      const task =
        "cases" in data
          ? orderAttention[data.task][lang](data.cases)
          : orderAttention[data.task][lang];
      return shared.onHold[lang](data.count, task);
    }
    case "awaitingSchedule":
      return shared.awaitingSchedule[lang](data.count);
    case "ready":
      return shared.ready[lang](data.count);
    default: {
      const _: never = data;
      return _;
    }
  }
}
