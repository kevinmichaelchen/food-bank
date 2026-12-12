import { Option, Schema as S } from "effect";
import { rescueAttention, rescueStorageKey, type OpeningRescue } from "./attention.ts";
import { currentLanguage, observeLanguage, type Language } from "./i18n/language.ts";
import { shared } from "./i18n/shared.ts";
import { readAttention, describeAttention, type OrderAttention } from "./order-attention.ts";

declare const OPENING_RESCUE: OpeningRescue | null;
const rescue = document.getElementById("desk-rescue-desc");
const orders = document.getElementById("desk-orders-desc");
const opening = OPENING_RESCUE;
const parseJson = S.decodeSync(S.fromJsonString(S.Unknown));
// The API's envelope. readAttention checks what it holds.
const readPayload = S.decodeUnknownOption(S.Struct({ attention: S.optionalKey(S.Unknown) }));

function showRescue(lang: Language) {
  if (!rescue) return;
  try {
    const raw = parseJson(localStorage.getItem(rescueStorageKey) ?? "[]");
    if (opening && Array.isArray(raw) && raw.length === 0) {
      const link = document.createElement("a");
      link.className = "food-link";
      link.href = opening.href;
      link.textContent = opening.name[lang];
      rescue.replaceChildren(
        link,
        document.createTextNode(
          shared.opening[lang]({ ...opening, partnerType: opening.partnerType[lang] }),
        ),
      );
      return;
    }
    rescue.textContent =
      rescueAttention(raw, shared.morning[lang], lang) ?? shared.rescueFallback[lang];
  } catch {
    rescue.textContent = shared.rescueFallback[lang];
  }
}

let attention: OrderAttention | undefined;
let request = 0;
function showOrders(lang: Language) {
  if (!orders) return;
  orders.textContent = attention ? describeAttention(attention, lang) : shared.ordersFallback[lang];
}
async function refreshOrders() {
  request += 1;
  const id = request;
  attention = undefined;
  showOrders(currentLanguage());
  try {
    const response = await fetch("/api/attention", {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return;
    const payload: unknown = await response.json();
    if (id !== request) return;
    attention = readAttention(
      readPayload(payload).pipe(
        Option.map((p) => p.attention),
        Option.getOrUndefined,
      ),
    );
    showOrders(currentLanguage());
  } catch {
    // The static links and descriptions work even if the exports are unavailable.
  }
}
observeLanguage((lang) => {
  showRescue(lang);
  showOrders(lang);
});
window.addEventListener("pageshow", () => {
  showRescue(currentLanguage());
  void refreshOrders();
});
window.addEventListener("storage", (event) => {
  if (event.key === rescueStorageKey || event.key === null) showRescue(currentLanguage());
});
