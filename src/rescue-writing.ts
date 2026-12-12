type Language = "en" | "es";
type Facts = { template: string; language: Language };

// Only a server-built partner draft has these boundaries. Keep every character
// of the load, distribution schedule and reply instructions outside generation.
export function agencyWriting({ template, language }: Facts) {
  const en = language === "en";
  const parts = en
    ? /^Hi (P-[0-9]+) team, could you distribute ([^?\n]+)\? (Please reply .+)$/.exec(template)
    : /^Hola, equipo de (P-[0-9]+): ¿pueden repartir ([^?\n]+)\? (Por favor, respondan .+)$/.exec(
        template,
      );
  if (!parts || (!en && language !== "es")) return null;
  const [, id, details, reply] = parts;
  const prompt = [
    "Write a short, friendly yes/no question to a food bank partner about receiving food.",
    en
      ? 'Write in English. Start with Can, Could, Would, Are or Is. Address "you" or "your team". Ask about ability or interest. End with "receive this food?" or "receive these items?"'
      : 'Write in Spanish for a group (ustedes). Begin with ¿Pueden, ¿Podrían or ¿Les gustaría. End with "recibir estos alimentos?"',
    "Return just the question on one line with no quotation marks, explanation, greeting, timing, conditions or other details.",
  ].join("\n");
  return {
    prompt,
    compose(question: string) {
      if (!validQuestion(question, language)) return null;
      const period = details.endsWith(".") ? "" : ".";
      const offer = en
        ? `Hi ${id} team, we can offer the following for distribution: ${details}${period}`
        : `Hola, equipo de ${id}. Les ofrecemos lo siguiente para repartir: ${details}${period}`;
      return [offer, question, reply].join("\n\n");
    },
  };
}

// Positive grammar for the whole utterance. The subject must be the recipient,
// the predicate ability or interest, and the object the offer just described.
// No arbitrary modifiers or trailing clauses. Render the model's own wording.
function validQuestion(text: string, language: Language) {
  if (text.length > 120 || /[\r\n]/.test(text)) return false;
  if (language === "en") {
    const subject = "(?:you|your team|your agency|your organization)";
    const modal = `(?:Can|Could) ${subject}`;
    const interest = `Would ${subject} (?:like to|be (?:able|willing) to|be interested in)`;
    const present =
      "(?:Are you|Is your (?:team|agency|organization)) (?:able to|willing to|interested in)";
    const object = "(?:this food|these items|this offer|these food items)";
    const request = "(?:Can|Could) you (?:please )?confirm (?:if|whether) you can";
    const predicate = `(?:${modal}|${interest}|${present}|${request})`;
    const action = text.includes("interested in")
      ? "(?:receiving|accepting)"
      : "(?:receive|accept)";
    return new RegExp(`^${predicate} ${action} ${object}\\?$`).test(text);
  }
  const ability = "(?:Pueden|Podrían)(?: ustedes)?";
  const interest = "(?:Les (?:gustaría|interesa|interesaría)|Desean|Quieren)";
  const confirmation = "(?:Pueden|Podrían) confirmar si pueden";
  const predicate = `(?:${ability}|${interest}|${confirmation})`;
  return new RegExp(
    `^¿${predicate} (?:recibir|aceptar) (?:estos alimentos|esta oferta|estos productos)\\?$`,
  ).test(text);
}
