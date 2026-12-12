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
export type HoldTask =
  | { task: (typeof simple)[number] }
  | { task: (typeof quantified)[number]; cases: number };
export type OrderAttention =
  | ({ status: "held"; count: number } & HoldTask)
  | { status: "awaitingSchedule" | "ready"; count: number }
  | { status: "none"; count: 0 };

const positive = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n > 0;

export function readAttention(raw: unknown): OrderAttention | undefined {
  if (!raw || typeof raw !== "object" || !("status" in raw) || !("count" in raw)) return;
  const { status, count } = raw;
  if (status === "none" && count === 0) return { status, count };
  if (!positive(count)) return;
  if (status === "ready" || status === "awaitingSchedule") return { status, count };
  if (status !== "held" || !("task" in raw)) return;
  for (const task of simple) if (raw.task === task) return { status, count, task };
  if (!("cases" in raw) || !positive(raw.cases)) return;
  for (const task of quantified)
    if (raw.task === task) return { status, count, task, cases: raw.cases };
}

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
