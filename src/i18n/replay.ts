import { change } from "../changes.ts";
import type { Input, Flag } from "../model.ts";
import type { replay } from "../replay.ts";
import type { Language } from "./language.ts";
import { orders as t } from "./orders.ts";
import { orderDraft, type OrderLine } from "./templates.ts";

type Frame = ReturnType<typeof replay>;

export function replayDraft({ order }: Input, frame: Frame, language: Language) {
  if (language === "en") return frame.draft;
  return orderDraft(
    {
      id: order.order_no,
      date: order.requested_date,
      mode: order.delivery_or_pickup,
      time: order.time_partner_chose,
      window: frame.delivery?.window_given ?? "",
      comment: order.comment_box,
      flags: frame.flags,
      lines: frame.items,
    },
    language,
  ).text;
}

// Render the exact catalog description separately as the link.
export function differenceSuffix(item: OrderLine, lang: Language) {
  switch (change(item)) {
    case "Removed":
      return t.removedDifference[lang]("", item.ordered);
    case "Added from note":
      return t.addedDifference[lang]("", item.quantity);
    case "Reduced":
    case "Increased":
      return t.changedDifference[lang]("", item.ordered, item.quantity);
    case "":
      return "";
  }
}

const values = new Map<string, string>(
  [
    t.delivery,
    t.pickup,
    t.entered,
    t.reviewed,
    t.confirmed,
    t.released,
    t.picked,
    t.yes,
    t.no,
    t.shelter,
    t.marketHost,
    t.communityPantry,
    t.schoolPantry,
    t.seniorHousing,
    t.mealSite,
    t.churchPantry,
    t.partnerPortal,
    t.programsOrders,
    t.schoolPortal,
    t.paper,
    t.otherSoftware,
    t.mealService,
    t.pantryDay,
    t.schoolDay,
    t.seniorDay,
    t.mobileMarket,
    t.schoolBreak,
    t.buildingIssue,
    t.shortStaff,
    t.holiday,
    t.weather,
    t.beforePicking,
    t.stopFrozen,
    t.checkPickup,
    t.pickedDelivery,
    t.verifyLoad,
    t.askFrozen,
    t.outsideAction,
    t.noteAction,
  ].map((pair) => [pair.en, pair.es]),
);
export function displayValue(value: string, lang: Language) {
  return lang === "es" ? (values.get(value) ?? value) : value;
}

function reasonEs(flag: Flag, { order }: Input, frame: Frame) {
  const note = order.comment_box.trim();
  if (flag.code === "time_outside_window" && frame.delivery) {
    const time = order.time_partner_chose.trim(),
      window = frame.delivery.window_given.trim();
    if (flag.reason === t.outsideWindow.en(time, window)) return t.outsideWindow.es(time, window);
  }
  if (flag.code === "handwritten_time_change" && frame.delivery) {
    const text = frame.delivery.handwritten_note.trim();
    if (flag.reason === t.noteTime.en(text)) return t.noteTime.es(text);
  }
  if (flag.code === "freezer_statement_unclear" && flag.reason === t.unclearComment.en(note))
    return t.unclearComment.es(note);
  if (flag.code === "freezer_conflict") {
    const why = t.commentConstraint.en(note);
    if (flag.reason === t.dispatchFrozen.en(why))
      return t.dispatchFrozen.es(t.commentConstraint.es(note));
    const match = /^, but (\d+) frozen case\(s\) are on the order \((.+)\)$/.exec(
      flag.reason.slice(why.length),
    );
    if (match && flag.reason.startsWith(why)) {
      const detail = match[2].split(", ").map((line) => {
        const parts = /^(\S+) (\d+) (ordered|released|picked)$/.exec(line);
        if (!parts) return line;
        const [, code, n, stage] = parts;
        const label =
          stage === "ordered"
            ? n === "1"
              ? t.orderedSingle
              : t.orderedStage
            : stage === "released"
              ? n === "1"
                ? t.releasedSingle
                : t.releasedStage
              : n === "1"
                ? t.pickedSingle
                : t.pickedStage;
        return t.tallyLine.es(code, Number(n), label.es);
      });
      return t.frozenConflict.es(t.commentConstraint.es(note), Number(match[1]), detail.join(", "));
    }
  }
  return flag.reason;
}

export function replayWarning(flag: Flag, input: Input, frame: Frame, lang: Language) {
  if (flag.code === "awaiting_schedule") return t.unconfirmed[lang];
  return (
    (lang === "es" ? reasonEs(flag, input, frame) : flag.reason) +
    " — " +
    displayValue(flag.action, lang)
  );
}

export const draftLanguage = { en: "Message language", es: "Idioma del mensaje" };
export function canReplace(
  edit: string | null,
  lang: Language,
  confirm: (question: string) => boolean,
) {
  return (
    edit === null ||
    confirm(
      lang === "en"
        ? "Discard your edits and load the new draft?"
        : "¿Desea descartar sus cambios y cargar el nuevo borrador?",
    )
  );
}
