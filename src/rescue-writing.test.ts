import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtures } from "../scripts/fixtures.ts";
import { rescueDraft } from "./i18n/templates.ts";
import { matches, morning, TODAY } from "./rescue.ts";
import { agencyWriting, choose, combinations, phrases, render } from "./rescue-writing.ts";
import { jsonText, must } from "./rescue-test-fixtures.ts";

const data = await fixtures();
function offer(language: "en" | "es", mobile = false, cases = 12) {
  const palletId = mobile ? "PID487307" : "PID487706";
  const lot = must(
    morning(data).find((l) => l.p.pallet_id === palletId),
    `lot ${palletId}`,
  );
  const match = must(
    matches(data, lot).find((m) =>
      mobile ? m.event.distribution_type === "Mobile market" : m.partner.partner_id === "P-041",
    ),
    mobile ? "a mobile market match" : "the P-041 match",
  );
  return { language, template: rescueDraft({ lot, match, cases, today: TODAY }, language).text };
}

// Words that would add facts, timing, conditions, safety claims or actions.
const forbidden =
  /\d|today|tomorrow|tonight|hoy|mañana|safe|segur|expir|venc|free|gratis|send|envi|call|llam|deliver|entreg|pickup|recog|refrigerat|frozen|congel|P-|PID/i;

for (const language of ["en", "es"] as const) {
  test(`every ${language} combination is one well-formed question with no offer facts`, () => {
    const seen = new Set<string>();
    let count = 0;
    for (const choice of combinations(language)) {
      const q = render(language, choice);
      count += 1;
      seen.add(q);
      assert.doesNotMatch(q, forbidden, q);
      assert.doesNotMatch(q, / {2}|^ | $|\n|[.!]/, q);
      assert.match(q, /\?$/, q);
      assert.equal(must(q.match(/\?/g), q).length, 1, q);
      if (language === "en") {
        assert.match(q, /^(?:If [^,]+, )?(?:can|could|would) /i, q);
        assert.match(q, /^\p{Lu}/u, q);
      } else {
        assert.match(q, /^(?:Si [^,¿]+, ¿\p{Ll}|¿\p{Lu})/u, q);
        assert.equal(must(q.match(/¿/g), q).length, 1, q);
        assert.doesNotMatch(q, /\b(?:the|this|these|your|you)\b/i, q);
      }
      assert.ok(q.length <= 100, q);
    }
    assert.equal(seen.size, count, "each choice renders differently");
    assert.ok(count >= 100, "enough variety: " + count);
  });

  test(`${language} composition preserves the selected distribution and reply facts`, () => {
    const input = offer(language);
    const writing = must(agencyWriting(input), "agency writing");
    assert.equal(agencyWriting(offer(language, true)), null);
    assert.equal(agencyWriting({ language, template: "staff edit" }), null);
    assert.equal(
      writing.prompt,
      must(agencyWriting(offer(language, false, 1)), "one-case agency writing").prompt,
    );
    assert.ok(Buffer.byteLength(writing.prompt) <= 1024);
    assert.doesNotMatch(
      writing.prompt,
      /P-041|PID|deli|comidas|Magnolia|today|same-day|upcoming|12 |17:30|DIRECT or WARM/i,
    );
    const [original, reply] = input.template.split("? ");
    const details = original.split(language === "en" ? "distribute " : "repartir ")[1];
    for (const choice of combinations(language)) {
      const code = `A${choice.A} B${choice.B} C${choice.C} D${choice.D}`;
      const result = writing.compose(code);
      assert.ok("text" in result, code);
      const [facts, generated, instructions] = result.text.split("\n\n");
      assert.ok(facts.includes("P-041"));
      assert.ok(facts.endsWith(details + (details.endsWith(".") ? "" : ".")));
      assert.equal(generated, render(language, choice));
      assert.equal(generated, result.question);
      assert.equal(instructions, reply);
    }
  });

  test(`${language} answers tolerate formatting but only codes or a vetted sentence count`, () => {
    const expected = { A: 1, B: 2, C: 0, D: 3 };
    for (const answer of [
      "A1 B2 C0 D3",
      "a1 b2 c0 d3",
      "A1, B2, C0, D3.",
      "A=1 B-2 C:0 D 3",
      "  B2 D3 C0 A1\n",
      "Here you go: A1 B2 C0 D3",
      "A1 B2 C0 D3 A1",
      "**A1** **B2** **C0** **D3**",
    ])
      assert.deepEqual(choose(language, answer), expected, answer);
    assert.deepEqual(choose(language, "B2 C0 D3"), { ...expected, A: 0 }, "opener optional");
    const sentence = render(language, expected);
    assert.deepEqual(choose(language, sentence), expected);
    assert.deepEqual(choose(language, `“${sentence.normalize("NFD")} ”`), expected);
  });

  test(`${language} rejections name a fixed reason`, () => {
    const p = phrases[language];
    for (const [answer, reason] of [
      ["", "question-empty"],
      ["   \n", "question-empty"],
      ["A1 B2 C0 D3 ".repeat(40), "question-length"],
      ["Can you receive this food today?", "question-format"],
      ["¿Pueden recibir estos alimentos mañana?", "question-format"],
      ["WARM. Send now", "question-format"],
      [`A1 B${p.B.length} C0 D0`, "question-range"],
      ["A1 B12 C0 D0", "question-range"],
      ["A1 B2 B3 C0 D0", "question-conflict"],
      ["A1 B2 D0", "question-incomplete"],
      ["A1", "question-incomplete"],
    ] as const)
      assert.equal(choose(language, answer), reason, jsonText(answer));
    const writing = must(agencyWriting(offer(language)), "agency writing");
    assert.deepEqual(writing.compose("A1 B2 C9 D0"), { error: "question-range" });
  });
}

test("a sentence from the other language is not accepted", () => {
  const en = render("en", { A: 0, B: 0, C: 0, D: 0 });
  const es = render("es", { A: 0, B: 0, C: 0, D: 0 });
  assert.equal(choose("es", en), "question-format");
  assert.equal(choose("en", es), "question-format");
});
