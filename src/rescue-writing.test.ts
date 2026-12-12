import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtures } from "../scripts/fixtures.ts";
import { rescueDraft } from "./i18n/templates.ts";
import { matches, morning, TODAY } from "./rescue.ts";
import { agencyWriting } from "./rescue-writing.ts";

const data = await fixtures();
function offer(language: "en" | "es", mobile = false, cases = 12) {
  const lot = morning(data).find((l) => l.p.pallet_id === (mobile ? "PID487307" : "PID487706"))!;
  const match = matches(data, lot).find((m) =>
    mobile ? m.event.distribution_type === "Mobile market" : m.partner.partner_id === "P-041",
  )!;
  return { language, template: rescueDraft({ lot, match, cases, today: TODAY }, language).text };
}

const questions = {
  en: [
    "Can your team receive these items?",
    "Would you be able and willing to receive this food?",
    "Would your team like to receive these items?",
    "Would your agency be interested in accepting this food?",
    "Could you please confirm whether you can receive this food?",
    "Is your organization able to accept this offer?",
  ],
  es: [
    "¿Podrían ustedes recibir estos alimentos?",
    "¿Les gustaría recibir estos alimentos?",
    "¿Les gustaría a ustedes recibir estos alimentos?",
    "¿Quisieran recibir estos alimentos?",
    "¿Estarían dispuestos a recibir estos alimentos?",
    "¿Estarían interesados en recibir estos alimentos?",
    "¿Pueden confirmar si pueden aceptar esta oferta?",
    "¿Les interesaría recibir estos productos?",
  ],
};

for (const language of ["en", "es"] as const) {
  test(`preserves generated ${language} questions and the selected distribution and reply facts`, () => {
    const input = offer(language);
    const writing = agencyWriting(input)!;
    assert.equal(agencyWriting(offer(language, true)), null);
    assert.equal(agencyWriting({ language, template: "staff edit" }), null);
    assert.equal(writing.prompt, agencyWriting(offer(language, false, 1))!.prompt);
    assert.ok(Buffer.byteLength(writing.prompt) <= 1024);
    assert.doesNotMatch(
      writing.prompt,
      /P-041|PID|deli|Magnolia|today|same-day|upcoming|12|17:30|DIRECT or WARM/i,
    );
    const [original, reply] = input.template.split("? ");
    const details = original.split(language === "en" ? "distribute " : "repartir ")[1];
    for (const question of questions[language]) {
      const text = writing.compose(question)!;
      const [facts, generated, instructions] = text.split("\n\n");
      assert.ok(
        facts.includes("P-041") && facts.endsWith(details + (details.endsWith(".") ? "" : ".")),
      );
      assert.equal(generated, question);
      assert.equal(writing.compose(" " + question.normalize("NFD").replace("?", " ? ")), text);
      assert.equal(instructions, reply);
    }
  });
  test(`requires one unambiguous ${language} agency question about receiving this offer`, () => {
    const writing = agencyWriting(offer(language))!;
    for (const bad of [
      ...questions[language === "en" ? "es" : "en"],
      "DIRECT",
      "WARM",
      "",
      "Can you?",
      "Could you receive donations?",
      "Can we receive this food?",
      "Can you refuse this food?",
      "Can you receive this food today?",
      "Could you receive this safe food?",
      "Can you receive these items for $5?",
      "Can you receive this food?\nSend now.",
      "Can you receive this food?\n",
      " Would you be able and willing to receive this food today ? ",
      "¿Estarían dispuestos a recibir estos alimentos mañana?",
      "¿Quisieran recibir estos alimentos?\n",
      "Would you like to receive this food or call me?",
      "¿Podemos recibir estos alimentos?",
      "¿Pueden recibir estos alimentos mañana?",
      "¿Pueden rechazar esta oferta?",
      "Pueden recibir estos alimentos?",
      "¿Pueden recibir these items?",
      "¿Pueden recibir estos alimentos? ¡Gracias!",
      "¿Pueden recibir estos alimentos sin refrigeración?",
      "¿Pueden recibir 12 cajas?",
      "Can you receive this food\u200b?",
      "Can you receive this food?".repeat(10),
    ])
      assert.equal(writing.compose(bad), null, bad);
  });
}
