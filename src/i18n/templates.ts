// English / US Spanish partner draft templates.
//
// Rules:
// - Deterministic templates only. No model call, no external translation.
// - IDs, digits, product names and partner notes are copied verbatim. Spanish
//   rescue drafts may show the catalog's Spanish label for a pallet that maps
//   exactly to sample/catalog.json, with the export label kept beside it.
// - A blank source value never renders as "undefined", "NaN", "12 AM" or "()".
// - Every draft is `sent: false` and needs staff review before it is sent.
import { change as changeKind, difference } from "../changes.ts";
import { monthsEs, storageEs, weekdaysEs } from "./glossary.ts";
import { verifiedSpanishProduct } from "./search.ts";

export const languages = ["en", "es"] as const;
export type Lang = (typeof languages)[number];
export const languageName: Record<Lang, string> = { en: "English", es: "Español (EE. UU.)" };

// ---------- Inputs (structural, so src types fit without importing them) ----------

export type OrderLine = {
  readonly description: string;
  readonly ordered: string;
  readonly quantity: string;
  readonly stage: string;
};
export type OrderInput = {
  readonly id: string;
  readonly date: string;
  readonly mode: string;
  readonly time: string;
  readonly window: string;
  readonly comment: string;
  readonly flags: readonly { readonly code: string }[];
  readonly lines: readonly OrderLine[];
};
export type RescueInput = {
  readonly lot: {
    readonly name: string;
    readonly p: {
      readonly storage: string;
      /** Needed to trace a Spanish product name back to sample/catalog.json. */
      readonly item_code?: string;
      readonly item_description?: string;
    };
  };
  readonly match: {
    readonly partner: { readonly partner_id: string; readonly town: string };
    readonly event: {
      readonly date: string;
      readonly distribution_type: string;
      readonly start_time: string;
      readonly food_drop_time: string;
    };
  };
  readonly cases: number;
  /** Snapshot day. src/rescue.ts uses TODAY = 2026-12-11. */
  readonly today: string;
};

// ---------- Output ----------

export type FactKind = "id" | "date" | "time" | "quantity" | "note";
/** A string that must appear verbatim in the final text. */
export type Fact = { readonly kind: FactKind; readonly value: string; readonly label: string };

export type Draft = {
  readonly lang: Lang;
  readonly text: string;
  readonly source: "Template";
  readonly facts: readonly Fact[];
  /** Source values that were blank or unreadable and were left out or softened. */
  readonly blanks: readonly string[];
  readonly review: {
    readonly required: true;
    readonly sent: false;
    readonly notes: readonly string[];
  };
};

export type OrderOptions = {
  /** Quote the partner's own comment, verbatim and untranslated. Default false (parity). */
  readonly quoteNote?: boolean;
  /** List lines whose quantity is not a number ("See note", "Unknown", blank). Default false (parity). */
  readonly listUnconfirmed?: boolean;
};

// ---------- Formatting ----------

const isClock = (s: string) => /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(s);
const isIso = (s: string) =>
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s + "T00:00:00Z")) &&
  new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;

/** Same as src/queue.ts `clock`: non-HH:MM text is returned unchanged. */
export function clockEn(s: string) {
  if (!isClock(s)) return s;
  const [hour, min] = s.split(":");
  const h = Number(hour);
  return (h % 12 || 12) + (min === "00" ? "" : ":" + min) + (h < 12 ? " AM" : " PM");
}
export function clockEs(s: string) {
  if (!isClock(s)) return s;
  const [hour, min] = s.split(":");
  const h = Number(hour);
  return (h % 12 || 12) + (min === "00" ? "" : ":" + min) + (h < 12 ? " a.m." : " p.m.");
}
const clockFor = (lang: Lang) => (lang === "en" ? clockEn : clockEs);

/** «lunes 7 de diciembre (2026-12-07)». Non-ISO input is returned unchanged. */
export function dateEs(iso: string) {
  if (!isIso(iso)) return iso;
  const d = new Date(iso + "T00:00:00Z");
  return `${weekdaysEs[d.getUTCDay()]} ${d.getUTCDate()} de ${monthsEs[d.getUTCMonth()]} (${iso})`;
}
// Cached UTC formatter: avoid re-allocating `Intl.DateTimeFormat` per draft.
const shortMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const shortEn = (iso: string) => {
  const d = new Date(iso + "T00:00:00Z");
  return shortMonth.format(d) + " " + d.getUTCDate();
};
const addDay = (iso: string) =>
  new Date(Date.parse(iso + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);

/** End a sentence without doubling the period after "a.m." / "p.m.". */
const stop = (s: string) => (s.endsWith(".") ? s : s + ".");
const casesEn = (n: string) => n + (n === "1" ? " case" : " cases");
const casesEs = (n: string) => n + (n === "1" ? " caja" : " cajas");
const isCount = (s: string) => /^\d+$/.test(s);

// ---------- Order (Problem 3) ----------

type Change = { kind: Exclude<ReturnType<typeof changeKind>, "">; line: OrderLine };
function change(line: OrderLine): Change | undefined {
  const kind = changeKind(line);
  return kind ? { kind, line } : undefined;
}
function changeText(c: Change, lang: Lang) {
  const l = c.line;
  if (lang === "en") return difference(l);
  if (c.kind === "Removed")
    return l.description + " — se quitó (pidió " + casesEs(l.ordered) + ").";
  if (c.kind === "Added from note")
    return l.description + " — se agregó por su nota (" + casesEs(l.quantity) + ").";
  return l.description + " — cambió de " + l.ordered + " a " + casesEs(l.quantity) + ".";
}

const has = (o: OrderInput, test: (code: string) => boolean) => o.flags.some((f) => test(f.code));

export function orderDraft(o: OrderInput, lang: Lang, opts: OrderOptions = {}): Draft {
  const clock = clockFor(lang);
  const facts: Fact[] = [{ kind: "id", value: o.id, label: "Order ID" }];
  const blanks: string[] = [];
  const en = lang === "en";
  const mode = o.mode.trim();
  const modeWord = en
    ? mode.toLowerCase()
    : mode === "Pickup"
      ? "recogida"
      : mode === "Delivery"
        ? "entrega"
        : "";
  if (!modeWord) blanks.push("delivery_or_pickup");

  let when: string;
  if (!o.date.trim()) {
    blanks.push("requested_date");
    when = en ? "a date we still need to confirm" : "una fecha por confirmar";
  } else {
    when = en ? o.date : dateEs(o.date);
    facts.push({ kind: "date", value: o.date, label: "Requested date" });
  }
  const opening = en
    ? "Hello! Here’s an update on your " +
      (modeWord || "order") +
      " for " +
      when +
      " (order " +
      o.id +
      ")."
    : modeWord
      ? "¡Hola! Le compartimos una actualización de su " +
        modeWord +
        " del pedido " +
        o.id +
        " para el " +
        when +
        "."
      : "¡Hola! Le compartimos una actualización de su pedido " + o.id + " para el " + when + ".";

  const changes = o.lines.map(change).filter((c): c is Change => !!c);
  for (const c of changes) {
    if (c.kind !== "Added from note")
      facts.push({
        kind: "quantity",
        value: c.line.ordered,
        label: c.line.description + " requested",
      });
    if (c.kind !== "Removed")
      facts.push({ kind: "quantity", value: c.line.quantity, label: c.line.description + " now" });
  }
  const changeBlock = changes.length
    ? (en ? "Changes to your order:\n" : "Cambios en su pedido:\n") +
      changes.map((c) => "• " + changeText(c, lang)).join("\n")
    : "";

  const unconfirmed = o.lines.filter((l) => !isCount(l.quantity));
  if (unconfirmed.length)
    blanks.push(
      ...unconfirmed.map(
        (l) => "quantity: " + l.description + " (" + (l.quantity || "blank") + ")",
      ),
    );
  const unconfirmedBlock =
    opts.listUnconfirmed && unconfirmed.length
      ? (en ? "Still to confirm:\n" : "Falta confirmar:\n") +
        unconfirmed
          .map(
            (l) =>
              "• " +
              l.description +
              (en ? " — quantity to be confirmed." : " — cantidad por confirmar."),
          )
          .join("\n")
      : "";

  let timing = "";
  if (has(o, (c) => c === "handwritten_time_change")) {
    timing = en
      ? "The driver’s note mentions a time change. Please confirm when you can receive the delivery."
      : "La nota del chofer menciona un cambio de hora. Por favor, confírmenos a qué hora puede recibir la entrega.";
  } else if (o.window && !has(o, (c) => c === "missing_data")) {
    const parts = o.window.split("-").map(clock);
    const outside = has(o, (c) => c === "time_outside_window");
    if (en) {
      timing =
        "The driver’s delivery window is " +
        parts.join("–") +
        "." +
        (outside ? " You requested " + clock(o.time) + ". Does this window work for you?" : "");
    } else {
      timing =
        stop(
          parts.length === 2
            ? "El horario de entrega del chofer es de " + parts[0] + " a " + parts[1]
            : "El horario de entrega del chofer es " + parts.join("–"),
        ) +
        (outside ? " Usted pidió las " + stop(clock(o.time)) + " ¿Le funciona este horario?" : "");
    }
    for (const p of parts) facts.push({ kind: "time", value: p, label: "Driver window" });
    if (outside && o.time)
      facts.push({ kind: "time", value: clock(o.time), label: "Requested time" });
  } else if (mode === "Pickup" && o.time) {
    timing = en
      ? "Requested pickup time: " + clock(o.time) + "."
      : stop("Hora de recogida que pidió: " + clock(o.time));
    facts.push({ kind: "time", value: clock(o.time), label: "Requested pickup time" });
  } else if (mode === "Delivery") {
    timing = en
      ? "We’re still checking your delivery time."
      : "Todavía estamos revisando la hora de su entrega.";
  }
  if (mode === "Pickup" && !o.time) blanks.push("time_partner_chose");

  const freezer = has(o, (c) => c.startsWith("freezer") || c === "uncertain")
    ? en
      ? "Can you accept frozen items? We can discuss alternatives."
      : "¿Puede recibir productos congelados? Podemos hablar de otras opciones."
    : "";

  const comment = o.comment.trim();
  let noteBlock = "";
  if (opts.quoteNote && comment) {
    noteBlock =
      (en ? "Your note to us: “" : "Su nota original (sin traducir): “") + o.comment + "”";
    facts.push({ kind: "note", value: o.comment, label: "Partner comment (verbatim)" });
  }

  const text = [
    opening,
    changeBlock,
    unconfirmedBlock,
    timing,
    freezer,
    noteBlock,
    en
      ? "Please let us know if you have questions. Thank you!"
      : "Si tiene preguntas, avísenos. ¡Gracias!",
  ]
    .filter(Boolean)
    .join("\n\n");

  const notes = [
    "Not sent. Staff check every line, then send it through their usual email or text.",
    ...(comment
      ? [
          opts.quoteNote
            ? "Partner comment quoted verbatim, untranslated."
            : "Partner comment not included; read it in the review panel.",
        ]
      : []),
    ...(lang === "es"
      ? [
          "Fixed Spanish template, not machine translation. Have a Spanish reader check edited text before sending.",
        ]
      : []),
    ...(unconfirmed.length && !opts.listUnconfirmed
      ? [unconfirmed.length + " line(s) with no numeric quantity are not mentioned."]
      : []),
  ];
  return {
    lang,
    text,
    source: "Template",
    facts,
    blanks,
    review: { required: true, sent: false, notes },
  };
}

// ---------- Rescue offer (Problem 1) ----------

export function rescueDraft(r: RescueInput, lang: Lang): Draft {
  const { lot, match, cases } = r;
  const e = match.event;
  const en = lang === "en";
  const clock = clockFor(lang);
  const blanks: string[] = [];
  const facts: Fact[] = [{ kind: "quantity", value: String(cases), label: "Cases offered" }];
  const tomorrow = isIso(r.today) ? addDay(r.today) : undefined;

  let when: string;
  if (isIso(e.date) && e.date === r.today)
    when = en ? "today, " + shortEn(e.date) : "hoy, " + dateEs(e.date).replace(/ \(.*\)$/, "");
  else if (e.date === tomorrow)
    when = en
      ? "tomorrow, " + shortEn(e.date)
      : "mañana, " + dateEs(e.date).replace(/ \(.*\)$/, "");
  else if (isIso(e.date))
    when = en ? "on " + shortEn(e.date) : "el " + dateEs(e.date).replace(/ \(.*\)$/, "");
  else {
    blanks.push("event date");
    when = en ? "on a date to be confirmed" : "en una fecha por confirmar";
  }
  if (isIso(e.date))
    facts.push({
      kind: "date",
      value: en
        ? shortEn(e.date)
        : String(new Date(e.date + "T00:00:00Z").getUTCDate()) +
          " de " +
          monthsEs[new Date(e.date + "T00:00:00Z").getUTCMonth()],
      label: "Event date",
    });

  const n = String(cases);
  const storage = en
    ? lot.p.storage.toLowerCase()
    : (storageEs.get(lot.p.storage) ?? lot.p.storage.toLowerCase());
  // Spanish uses the catalog's Spanish label only when the pallet maps to exactly
  // one catalog entry, and keeps the export's label text beside it so staff and
  // partners can match the pallet. Anything else stays as on the label.
  const product = en
    ? null
    : verifiedSpanishProduct(lot.p.item_code, lot.p.item_description, lot.p.storage, lot.name);
  const load = en
    ? casesEn(n) + " of " + lot.name.toLowerCase() + " (" + storage + ")"
    : product
      ? casesEs(n) +
        " de " +
        product.es.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase()) +
        " (" +
        storage +
        "; etiqueta: " +
        product.original +
        ")"
      : casesEs(n) + " de " + lot.name.toLowerCase() + " (" + storage + ")";
  const productNote = product
    ? "Spanish product name from the app catalog (" +
      product.code +
      "), not yet checked by a native Spanish-speaking MCFB staff member. The export label follows in parentheses."
    : undefined;

  if (e.distribution_type === "Mobile market") {
    const town = match.partner.town.trim();
    if (!town) blanks.push("partner town");
    const t = isClock(e.food_drop_time) ? clock(e.food_drop_time) : "";
    if (!t) blanks.push("food_drop_time");
    else facts.push({ kind: "time", value: t, label: "Food drop" });
    const text = en
      ? "Transportation team, can the " +
        (town ? town + " " : "") +
        "mobile market take " +
        load +
        " for the " +
        (t ? t + " drop " : "drop ") +
        when +
        "? Please confirm space, quantity and transport."
      : "Equipo de Transporte: ¿el mercado móvil" +
        (town ? " de " + town : "") +
        " puede recibir " +
        load +
        " para la entrega" +
        (t ? " de las " + t : "") +
        " " +
        when +
        "? Por favor, confirmen espacio, cantidad y transporte.";
    return finish(lang, text, facts, blanks, "Internal Transportation message.", productNote);
  }

  const id = match.partner.partner_id;
  facts.unshift({ kind: "id", value: id, label: "Partner ID" });
  const t = isClock(e.start_time) ? clock(e.start_time) : "";
  if (!t) blanks.push("start_time");
  else facts.push({ kind: "time", value: t, label: "Distribution start" });
  const text = en
    ? "Hi " +
      id +
      " team, could you distribute " +
      load +
      " " +
      when +
      (t ? " at " + t : "") +
      "? Please reply YES, YES with a smaller case count, or NO. We'll confirm pickup or delivery separately."
    : "Hola, equipo de " +
      id +
      ": ¿pueden repartir " +
      load +
      " " +
      when +
      (t ? " a las " + t : "") +
      "? Por favor, respondan SÍ, SÍ con menos cajas, o NO. Les confirmaremos aparte si es recogida o entrega.";
  return finish(
    lang,
    text,
    facts,
    blanks,
    "Record the reply by hand: SÍ / SI / YES all mean accepted.",
    productNote,
  );
}

function finish(
  lang: Lang,
  text: string,
  facts: Fact[],
  blanks: string[],
  extra: string,
  productNote = "Product name stays as on the label.",
): Draft {
  const notes = [
    "Not sent. Staff verify product, date and condition, approve, then send it themselves.",
    extra,
    ...(lang === "es" ? ["Fixed Spanish template, not machine translation. " + productNote] : []),
  ];
  return {
    lang,
    text,
    source: "Template",
    facts,
    blanks,
    review: { required: true, sent: false, notes },
  };
}

// ---------- Review check on final (possibly edited) text ----------

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Facts missing from `text`. Quantities must stand alone as numbers. Warns; never blocks. */
export function missingFacts(text: string, facts: readonly Fact[]): Fact[] {
  return facts.filter((f) =>
    f.kind === "quantity"
      ? !new RegExp("(^|[^\\d])" + escape(f.value) + "([^\\d]|$)").test(text)
      : !text.includes(f.value),
  );
}
const scan = (text: string, rules: readonly (readonly [string, RegExp])[]) =>
  rules.flatMap(([label, re]) => (re.test(text) ? [label] : []));
/** Template leaks that must never reach a partner. Blocks approval. */
export const junk = (text: string) =>
  scan(text, [
    ["undefined", /undefined/],
    ["null", /\bnull\b/],
    ["NaN", /NaN/],
    ["empty parentheses", /\(\s*\)/],
  ]);
/** Cosmetic issues in template output. A verbatim partner note may have them, so never blocks. */
export const lint = (text: string) =>
  scan(text, [
    ["double space", / {2}/],
    ["space before punctuation", / [.,?!:]/],
    ["double period", /(?<!\.)\.\.(?!\.)/],
  ]);
