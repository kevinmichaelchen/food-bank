type Language = "en" | "es";
type Facts = { template: string; language: Language };

// Claude composes the partner question by choosing one fixed phrase for each
// slot. The server renders the chosen phrases itself, so no model wording is
// ever shown and every combination is checked offline (see the tests). Claude
// never sees the offer, so the choice is about wording only, not facts.
//
// Slots: A courtesy opener (optional), B the ask with its subject (ability or
// interest), C the verb and D what is being received. Each phrase is written to
// fit any phrase of the next slot.
type Slots = {
  A: readonly string[];
  B: readonly string[];
  C: readonly string[];
  D: readonly string[];
};
export const phrases: Record<Language, Slots> = {
  en: {
    A: ["", "If it works for you,", "If it would help,", "If you have room,"],
    B: [
      "can your team",
      "could your team",
      "could you",
      "would your team be able to",
      "would you be able to",
      "would your team like to",
    ],
    C: ["receive", "take", "accept"],
    D: ["this food", "these items", "the food we’re offering", "the food listed above"],
  },
  es: {
    A: ["", "Si les conviene,", "Si les sirve,", "Si tienen espacio,"],
    B: [
      "¿pueden",
      "¿podrían",
      "¿les gustaría",
      "¿les sería posible",
      "¿tendrían la posibilidad de",
    ],
    C: ["recibir", "aceptar"],
    D: [
      "estos alimentos",
      "los alimentos que les ofrecemos",
      "estos productos",
      "los alimentos indicados",
    ],
  },
};
const slots = ["A", "B", "C", "D"] as const;
type Slot = (typeof slots)[number];
export type Choice = Record<Slot, number>;

export function render(language: Language, choice: Choice) {
  const p = phrases[language];
  const opener = p.A[choice.A];
  const ask = `${p.B[choice.B]} ${p.C[choice.C]} ${p.D[choice.D]}?`;
  if (opener) return `${opener} ${ask}`;
  // Capitalize the first letter, after "¿" in Spanish.
  return ask.replace(
    /^(¿?)(\p{Ll})/u,
    (_, mark: string, letter: string) => mark + letter.toUpperCase(),
  );
}

// Fixed, content-free reasons for a rejected answer. Never return model text.
export type Rejection =
  | "question-empty"
  | "question-length"
  | "question-format"
  | "question-range"
  | "question-conflict"
  | "question-incomplete";

const maxAnswer = 400;
const list = (language: Language, slot: Slot) =>
  phrases[language][slot].map((text, i) => `${slot}${i} ${text || "(none)"}`).join("\n");

// Read an answer like "A1 B3 C0 D2". Tolerate spacing, separators, case and
// surrounding words; only the slot codes are used. A sentence that exactly
// matches one rendered combination is also accepted.
export function choose(language: Language, answer: string): Choice | Rejection {
  const result = parseChoice(language, answer);
  return "error" in result ? result.error : result.choice;
}

function parseChoice(
  language: Language,
  answer: string,
): { choice: Choice } | { error: Rejection } {
  const text = answer.normalize("NFC").trim();
  if (!text) return { error: "question-empty" };
  if (text.length > maxAnswer) return { error: "question-length" };
  const found: Partial<Record<Slot, number>> = {};
  let range = false;
  for (const [, letter, digits] of text.matchAll(
    /(?<![\p{L}\d])([ABCD])\s*[-=:.]?\s*(\d+)(?!\d)/giu,
  )) {
    // The pattern only captures A-D in either case, so every match has a slot.
    const slot = slots.find((s) => s === letter.toUpperCase());
    if (!slot) continue;
    const index = Number(digits);
    if (index >= phrases[language][slot].length) range = true;
    else if (found[slot] !== undefined && found[slot] !== index)
      return { error: "question-conflict" };
    else found[slot] = index;
  }
  if (range) return { error: "question-range" };
  if (!Object.keys(found).length) {
    const choice = sentence(language, text);
    return choice ? { choice } : { error: "question-format" };
  }
  // The opener is optional; an omitted one means none.
  const { A = 0, B, C, D } = found;
  if (B === undefined || C === undefined || D === undefined)
    return { error: "question-incomplete" };
  return { choice: { A, B, C, D } };
}

const fold = (s: string) =>
  s
    .normalize("NFC")
    .replace(/^["“'«]|["”'»]$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/ \?$/, "?")
    .toLowerCase();
const sentences = new Map<Language, Map<string, Choice>>();
function sentence(language: Language, text: string) {
  let all = sentences.get(language);
  if (!all) {
    all = new Map<string, Choice>();
    for (const choice of combinations(language)) all.set(fold(render(language, choice)), choice);
    sentences.set(language, all);
  }
  return all.get(fold(text));
}

export function* combinations(language: Language): Generator<Choice> {
  const p = phrases[language];
  for (let A = 0; A < p.A.length; A += 1)
    for (let B = 0; B < p.B.length; B += 1)
      for (let C = 0; C < p.C.length; C += 1)
        for (let D = 0; D < p.D.length; D += 1) yield { A, B, C, D };
}

// Only a server-built partner draft has these boundaries. Keep every character
// of the load, distribution schedule and reply instructions outside generation.
export function agencyWriting({ template, language }: Facts) {
  if (language !== "en" && language !== "es") return null;
  const en = language === "en";
  const parts = en
    ? /^Hi (P-[0-9]+) team, could you distribute ([^?\n]+)\? (Please reply .+)$/.exec(template)
    : /^Hola, equipo de (P-[0-9]+): ¿pueden repartir ([^?\n]+)\? (Por favor, respondan .+)$/.exec(
        template,
      );
  if (!parts) return null;
  const [, id, details, reply] = parts;
  const prompt = [
    "Compose a short, friendly yes/no question asking a food bank partner team whether they can receive food we are offering.",
    `The question is in ${en ? "English" : "Spanish for a group (ustedes)"}. Build it by picking one phrase from each list. Vary the choice; any combination is acceptable.`,
    "Openers:",
    list(language, "A"),
    "Asks:",
    list(language, "B"),
    "Verbs:",
    list(language, "C"),
    "Objects:",
    list(language, "D"),
    "Reply with only the four codes on one line, like A1 B2 C0 D3.",
  ].join("\n");
  return {
    prompt,
    compose(answer: string): { text: string; question: string } | { error: Rejection } {
      const parsed = parseChoice(language, answer);
      if ("error" in parsed) return { error: parsed.error };
      const question = render(language, parsed.choice);
      const period = details.endsWith(".") ? "" : ".";
      const offer = en
        ? `Hi ${id} team, we can offer the following for distribution: ${details}${period}`
        : `Hola, equipo de ${id}. Les ofrecemos lo siguiente para repartir: ${details}${period}`;
      return { text: [offer, question, reply].join("\n\n"), question };
    },
  };
}
