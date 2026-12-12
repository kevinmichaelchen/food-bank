import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtures } from "../scripts/fixtures.ts";
import { difference } from "./changes.ts";
import { available, replay } from "./replay.ts";
import { languagePatch } from "./i18n/language.ts";
import {
  canReplace,
  differenceSuffix,
  displayValue,
  replayDraft,
  replayWarning,
} from "./i18n/replay.ts";

const data = await fixtures();

test("staff changes retain the replay frame, recipient, preview and even empty edits", () => {
  for (const edit of [null, "", "  revisado\n"]) {
    const state = {
      id: "SO900464",
      stage: 1,
      sheet: false,
      compact: true,
      preview: !!edit,
      recipient: "es",
      edit,
      language: "en",
    };
    const spanish = { ...state, ...languagePatch("es") };
    assert.deepEqual(spanish, { ...state, language: "es" });
    assert.deepEqual({ ...spanish, ...languagePatch("en") }, state);
    assert.equal(
      canReplace(edit, "es", (question) => {
        assert.match(question, /descartar/);
        return false;
      }),
      edit === null,
    );
    assert.ok(canReplace(edit, "en", () => true));
  }
});

test("SO900464 Spanish update follows only revealed columns and sheet", () => {
  const input = data.orders.find((x) => x.order.order_no === "SO900464");
  assert.ok(input, "SO900464");
  const early = replayDraft(input, replay(input, 1, false), "es");
  assert.doesNotMatch(early, /5 a 4|7 a\.m\./);
  const latest = replayDraft(input, replay(input, 2, true), "es");
  assert.match(latest, /5 a 4 cajas/);
  assert.match(latest, /7 a\.m\. a 9 a\.m\./);
  assert.doesNotMatch(latest, /bread|P-041/);
});

test("sample replay preserves source text and translates recognized changes and warnings", () => {
  assert.equal(displayValue("unmapped", "es"), "unmapped");
  for (const input of data.orders) {
    for (const [stage, supported] of available(input).entries()) {
      if (!supported) continue;
      for (const sheet of [true, false]) {
        const frame = replay(input, stage, sheet);
        assert.equal(replayDraft(input, frame, "en"), frame.draft);
        const draft = replayDraft(input, frame, "es");
        assert.ok(draft.includes(input.order.order_no));
        for (const item of frame.changed) {
          assert.equal(item.description + differenceSuffix(item, "en"), difference(item));
          assert.ok(draft.includes(item.description));
          assert.notEqual(differenceSuffix(item, "es"), differenceSuffix(item, "en"));
        }
        for (const flag of frame.flags) {
          const warning = replayWarning(flag, input, frame, "es");
          assert.ok(!warning.includes(flag.reason), flag.reason);
          assert.ok(!warning.includes(flag.action), flag.action);
          if (flag.code.startsWith("freezer"))
            assert.ok(warning.includes(input.order.comment_box.trim()));
          if (flag.code === "handwritten_time_change") {
            assert.ok(frame.delivery, flag.code);
            assert.ok(warning.includes(frame.delivery.handwritten_note.trim()));
          }
        }
      }
    }
  }
});
