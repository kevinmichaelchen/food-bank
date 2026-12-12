// Plain US Spanish glossary for MCFB partner drafts (Houston / Montgomery County).
// Register: formal "usted" to one reader, "ustedes" to a partner team. Short
// sentences, everyday words, no regional slang. Drafted by a model for staff
// review; no native Spanish-speaking MCFB staff member has checked it yet.

export type Term = {
  readonly en: string;
  readonly es: string;
  /** Why this word, or where it is used. */
  readonly note: string;
  /** Words to avoid in partner text and why. */
  readonly avoid?: readonly string[];
};

export const glossary = {
  case: {
    en: "case",
    es: "caja",
    note: "Singular «1 caja», plural «N cajas». Number stays as digits.",
    avoid: ["estuche", "bulto (unclear in Houston)"],
  },
  order: {
    en: "order",
    es: "pedido",
    note: "Always follow with the ID: «pedido SO900143».",
    avoid: ["orden (reads as a command)"],
  },
  delivery: { en: "delivery", es: "entrega", note: "Lowercase in a sentence." },
  pickup: {
    en: "pickup",
    es: "recogida",
    note: "Verb: recoger.",
    avoid: ["pick-up (Spanglish)", "pickup"],
  },
  driver: {
    en: "driver",
    es: "chofer",
    note: "Common US/Mexican usage.",
    avoid: ["conductor (fine, but less common here)"],
  },
  window: {
    en: "delivery window",
    es: "horario de entrega",
    note: "«de 7 a.m. a 9 a.m.»",
    avoid: ["ventana"],
  },
  frozen: { en: "frozen", es: "congelado", note: "Storage label." },
  refrigerated: { en: "refrigerated", es: "refrigerado", note: "Storage label." },
  dry: { en: "dry", es: "seco", note: "Storage label for shelf-stable food." },
  freezer: { en: "freezer", es: "congelador", avoid: ["freezer", "frízer"], note: "" },
  partner_team: { en: "team", es: "equipo", note: "«Hola, equipo de P-041»." },
  mobile_market: {
    en: "mobile market",
    es: "mercado móvil",
    note: "Internal Transportation message.",
  },
  transportation_team: {
    en: "Transportation team",
    es: "Equipo de Transporte",
    note: "MCFB internal team.",
  },
  drop: { en: "drop", es: "entrega", note: "«la entrega de las 4 p.m.»" },
  distribute: {
    en: "distribute",
    es: "repartir",
    note: "Plainer than «distribuir» for volunteers.",
  },
  yes: {
    en: "YES",
    es: "SÍ",
    note: "Reply keyword. Staff must accept «SI», «SÍ», «si» and «YES» as the same answer.",
  },
  no: { en: "NO", es: "NO", note: "Same in both languages." },
  am: {
    en: "AM",
    es: "a.m.",
    note: "«8:30 a.m.», «9 a.m.». Keep 12-hour clock; partners read it that way.",
  },
  pm: { en: "PM", es: "p.m.", note: "«4 p.m.»" },
  today: { en: "today", es: "hoy", note: "" },
  tomorrow: { en: "tomorrow", es: "mañana", note: "" },
  questions: {
    en: "Please let us know if you have questions.",
    es: "Si tiene preguntas, avísenos.",
    note: "",
  },
  thanks: { en: "Thank you!", es: "¡Gracias!", note: "" },
} as const satisfies Record<string, Term>;

export type GlossaryKey = keyof typeof glossary;

/** Product names, IDs and partner notes are never translated. */
export const neverTranslate = [
  "Order IDs (SO…), partner IDs (P-…), pallet IDs (PID…), item codes",
  "Product label text from the export (it matches the warehouse label and the portal). A Spanish rescue draft may add the Spanish catalog label from discovery.ts, but only for an exact sample/catalog.json match, and keeps the label text beside it",
  "The partner's original comment and the driver's handwritten note",
  "ISO dates in parentheses (2026-12-07) next to the Spanish date",
] as const;

export const storageEs: Record<string, string> = {
  Dry: glossary.dry.es,
  Refrigerated: glossary.refrigerated.es,
  Frozen: glossary.frozen.es,
};

export const weekdaysEs = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
] as const;
export const monthsEs = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;
