import { Effect, Schema as S } from "effect";
import { UiSchema } from "effect/ui";
import { BrowserHost, Html, HtmlSubscription } from "effect/ui/html";
import { available, latestFrame, replay } from "./replay.ts";
import type { Input } from "./model.ts";
import { clock } from "./queue.ts";
import { currentLanguage, observeLanguage, languagePatch, isLanguage } from "./i18n/language.ts";
import { orders as t } from "./i18n/orders.ts";
import { languages, languageName, clockEs } from "./i18n/templates.ts";
import {
  displayValue,
  differenceSuffix,
  replayWarning,
  replayDraft,
  canReplace,
  draftLanguage,
} from "./i18n/replay.ts";
import { categoryLink, foodLink } from "./food-link.ts";

export type ReplayPartner = {
  partner_id: string;
  type: string;
  town: string;
  has_freezer: string;
  has_cooler: string;
  orders_placed_by: string;
  pantry_software: string;
};

export type ReplayEvent = {
  partner_id: string;
  date: string;
  cancelled: string;
  distribution_type: string;
  start_time: string;
  cancel_reason: string;
};

export type ReplayData = {
  orders: ReadonlyArray<Input>;
  partners: ReadonlyArray<ReplayPartner>;
  calendar: ReadonlyArray<ReplayEvent>;
  offerCases: Readonly<Record<string, string>>;
  palletCounts: Readonly<Record<string, number>>;
  callCount: number;
};

declare const HOUSTON: ReplayData;
const data = HOUSTON;
const partners = new Map(data.partners.map((p) => [p.partner_id, p]));
const eventsByKey = new Map<string, ReplayEvent[]>();
for (const e of data.calendar) {
  const key = e.partner_id + "\0" + e.date;
  const list = eventsByKey.get(key);
  if (list) list.push(e);
  else eventsByKey.set(key, [e]);
}
const offerCases = new Map(Object.entries(data.offerCases));
const palletCounts = new Map(Object.entries(data.palletCounts));
const options = ["SO900464", "SO900430", "SO900431", "SO900201", "SO900198"];
const ordered = [...data.orders].toSorted(
  (a, b) => priority(a.order.order_no) - priority(b.order.order_no),
);
function priority(id: string) {
  const i = options.indexOf(id);
  return i < 0 ? options.length : i;
}
// Each sample order with its directory row. An order without one cannot be shown.
type Sample = { readonly input: Input; readonly partner: ReplayPartner };
const samples = ordered.flatMap((input): Sample[] => {
  const partner = partners.get(input.order.partner_id);
  return partner ? [{ input, partner }] : [];
});
const [firstSample] = samples;
if (firstSample === undefined) throw Error("The replay export has no order with a directory row");
// Unknown ids fall back to the first sample, as the picker only offers exported orders.
const sample = (id: string): Sample =>
  samples.find((x) => x.input.order.order_no === id) ?? firstSample;
const Language = S.Literals(languages);
const M = UiSchema.TaggedEnum({
  LanguageChanged: { language: Language },
  RecipientChanged: { recipient: Language },
  Compact: { compact: S.Boolean },
  Chose: { id: S.String },
  Revealed: { stage: S.Finite },
  Reset: {},
  Sheet: {},
  Edited: { text: S.NullOr(S.String) },
  Preview: {},
});
const initial = { stage: 0, sheet: false, edit: null, preview: false };
const opening = (id: string) => {
  const { input } = sample(id);
  return {
    ...initial,
    recipient: "en" as const,
    id: input.order.order_no,
    ...latestFrame(input),
  };
};

const Replay = Html.component({
  name: "Replay",
  props: S.Struct({}),
  model: S.Struct({
    id: S.String,
    language: Language,
    recipient: Language,
    compact: S.Boolean,
    stage: S.Finite,
    sheet: S.Boolean,
    edit: S.NullOr(S.String),
    preview: S.Boolean,
  }),
  message: M,
}).make({
  init: () => ({ ...opening(options[0]), compact: false, language: currentLanguage() }),
  subscriptions: () => [
    HtmlSubscription.onMediaQuery("(max-width: 480px)", (compact) => M.Compact({ compact })),
  ],
  update: {
    LanguageChanged: ($, { language }) => $.evolve(languagePatch(language)),
    RecipientChanged: ($, { recipient }) => $.evolve({ recipient, edit: null, preview: false }),
    Compact: ($, { compact }) => $.evolve({ compact }),
    Chose: ($, { id }) => $.evolve(opening(id)),
    Reset: ($) => $.evolve(initial),
    Revealed: ($, { stage }) => $.evolve({ stage, preview: false, edit: null }),
    Sheet: ($) => $.evolve({ sheet: !$.model.sheet, preview: false, edit: null }),
    Edited: ($, { text }) => $.evolve({ edit: text, preview: false }),
    Preview: ($) => $.evolve({ preview: !$.model.preview }),
  },
  view: (h, m) => {
    const { input, partner: p } = sample(m.id);
    const { order: o } = input;
    const events = eventsByKey.get(o.partner_id + "\0" + o.requested_date) ?? [];
    const frame = replay(input, m.stage, m.sheet);
    const { lines, items, changed, delivery, flags } = frame;
    const supported = available(input);
    const lang = m.language;
    const stages = [t.ordered[lang], t.released[lang], t.picked[lang]];
    const show = (value: string) => displayValue(value, lang);
    const time = lang === "es" ? clockEs : clock;
    const windowText = delivery?.window_given.split("-").map(time).join("–") ?? "";
    const draft = replayDraft(input, frame, m.recipient);
    const message = m.edit ?? draft;
    const replace = (selectId?: string, previous?: string) => {
      if (canReplace(m.edit, lang, (question) => window.confirm(question))) return true;
      // The native select has already changed when its change event fires.
      const select = selectId ? document.getElementById(selectId) : null;
      if (previous && select instanceof HTMLSelectElement) select.value = previous;
      return false;
    };
    const pickup = o.delivery_or_pickup === "Pickup";
    return h.div(
      h.div.class("intro").children(
        h.div(h.small(t.simulation[lang]), h.h1(t.replayOrder[lang])),
        h.label(
          t.sampleOrder[lang],
          h.select
            .attr("id", "sample-order")
            .value(m.id)
            .on("change", ({ value }) =>
              replace("sample-order", m.id) ? M.Chose({ id: value }) : undefined,
            )
            .children(
              samples.map(({ input: { order }, partner }) => {
                const { town } = partner;
                const full = order.order_no + " · " + t.agencyTown[lang](show(partner.type), town);
                return h.option
                  .attrs({ value: order.order_no, "aria-label": full, title: full })
                  .children(m.compact && town ? order.order_no + " · " + town : full);
              }),
            ),
        ),
      ),
      h.div
        .class("changes replay-summary")
        .attr("role", "status")
        .children(
          h.strong(
            changed.length
              ? t.itemsChanged[lang](changed.length)
              : m.stage === 0
                ? t.originalOrder[lang]
                : t.noChanges[lang],
          ),
          changed
            .slice(0, 2)
            .map((item) =>
              h.p(foodLink(h, item.code, item.description), differenceSuffix(item, lang)),
            ),
          changed.length > 2 && h.p(t.seeChanges[lang]),
          delivery &&
            h.p(
              t.summaryWindow[lang](windowText) +
                (delivery.handwritten_note ? t.checkNote[lang] : ""),
            ),
          h.a.attr("href", "#update").children(t.reviewUpdate[lang]),
        ),
      h.div.class("layout").children(
        h.section(
          h.h2(t.agencyTown[lang](show(p.type), p.town)),
          h.p
            .class("muted")
            .children(
              [
                show(o.delivery_or_pickup),
                o.requested_date,
                t.requestedTime[lang](time(o.time_partner_chose)),
              ].join(" · "),
            ),
          o.comment_box && h.blockquote("“" + o.comment_box + "”"),
          h.h3(t.orderLines[lang]),
          h.div.class("controls").children(
            h.button
              .on("click", () => (replace() ? M.Reset() : undefined))
              .children(t.startOver[lang]),
            stages.map((name, i) =>
              h.button
                .disabled(!supported[i])
                .attr("aria-pressed", i === m.stage ? "true" : "false")
                .on("click", () =>
                  i !== m.stage && replace() ? M.Revealed({ stage: i }) : undefined,
                )
                .children(name),
            ),
          ),
          h.table(
            h.thead(
              h.tr(
                h.th(t.item[lang]),
                stages.map((s) => h.th(s)),
              ),
            ),
            h.tbody(
              items.map((item, i) => {
                const line = lines[i];
                const values = [line.cases_ordered, line.cases_released, line.cases_picked];
                return h.tr(
                  h.td(
                    foodLink(h, item.code, item.description),
                    item.category && h.div(categoryLink(h, item.category, { language: lang })),
                  ),
                  values.map((v, j) =>
                    h.td
                      .class(
                        j <= m.stage && v !== "" && v !== values[j - 1] && j > 0 ? "delta" : "",
                      )
                      .children(
                        j > m.stage || v === ""
                          ? "—"
                          : line.line_result.startsWith("placeholder:") && j !== 2
                            ? t.note[lang]
                            : v,
                      ),
                  ),
                );
              }),
            ),
          ),
          h.p.class("muted").children(t.caseLegend[lang]),
          !pickup &&
            h.div
              .class("dispatch")
              .children(
                h.h3(t.driverSheet[lang]),
                input.delivery
                  ? h.button
                      .on("click", () => (replace() ? M.Sheet() : undefined))
                      .children(m.sheet ? t.hideSheet[lang] : t.addSheet[lang])
                  : h.span(t.noRow[lang]),
              ),
          delivery &&
            h.p(
              t.sheetWindow[lang](windowText) +
                (delivery.handwritten_note ? t.sheetNote[lang](delivery.handwritten_note) : ""),
            ),
          flags.map((f) => h.p.class("warn").children(replayWarning(f, input, frame, lang))),
          events
            .filter((e) => e.cancelled === "yes")
            .map((e) =>
              h.p
                .class("warn")
                .children(
                  t.cancelled[lang](
                    show(e.distribution_type),
                    time(e.start_time),
                    show(e.cancel_reason),
                  ),
                ),
            ),
          h.details(
            h.summary(t.sources[lang]),
            h.p(t.sourceIds[lang](p.partner_id, o.order_no)),
            events
              .filter((e) => e.cancelled !== "yes")
              .map((e) =>
                h.p(t.calendarMatch[lang](show(e.distribution_type), time(e.start_time))),
              ),
            h.p(t.exportStatus[lang](show(o.status), o.placed_at)),
            h.p(t.directory[lang](show(p.has_freezer), show(p.has_cooler))),
            h.p(t.ordering[lang](show(p.orders_placed_by), show(p.pantry_software))),
            !events.length && h.p(t.noDistribution[lang]),
            h.p(t.referenceOnly[lang]),
            h.ul(
              items.map((l) => {
                const casesAvailable = offerCases.get(l.code);
                const matchingPallets = palletCounts.get(l.code) ?? 0;
                return h.li(
                  foodLink(h, l.code, l.code),
                  l.category ? [" ", categoryLink(h, l.category, { language: lang })] : "",
                  " · " +
                    (casesAvailable !== undefined
                      ? t.listedCases[lang](casesAvailable)
                      : t.noListing[lang]) +
                    " · " +
                    t.matchingPallets[lang](matchingPallets),
                );
              }),
            ),
            h.p(t.illustrativeCalls[lang](data.callCount)),
          ),
        ),
        h.section
          .class("handoff")
          .attr("id", "update")
          .attr("tabindex", "-1")
          .children(
            h.h2(m.preview ? t.pantryView[lang] : t.prepareUpdate[lang]),
            h.label(
              draftLanguage[lang],
              h.select
                .attr("id", "message-language")
                .value(m.recipient)
                .disabled(m.preview)
                .on("change", ({ value }) =>
                  isLanguage(value) && replace("message-language", m.recipient)
                    ? M.RecipientChanged({ recipient: value })
                    : undefined,
                )
                .children(
                  languages.map((language) =>
                    h.option
                      .attrs({ value: language, lang: language })
                      .children(languageName[language]),
                  ),
                ),
            ),
            m.preview
              ? h.div.attr("lang", m.recipient).class("message").children(message)
              : h.textarea
                  .attr("lang", m.recipient)
                  .attr("aria-label", t.editUpdate[lang])
                  .value(message)
                  .on("input", ({ value }) => M.Edited({ text: value === draft ? null : value })),
            h.button
              .class("primary")
              .disabled(!message.trim())
              .on("click", M.Preview())
              .children(m.preview ? t.backToEditing[lang] : t.previewPantry[lang]),
            h.p.class("muted").children(t.draftOnly[lang]),
          ),
      ),
    );
  },
});
Effect.gen(function* () {
  const root = yield* BrowserHost.mountEffect(Replay, {}, document.querySelector("main")!, {
    head: false,
  });
  const stop = observeLanguage((language) => root.send(M.LanguageChanged({ language })));
  yield* Effect.addFinalizer(() => Effect.sync(stop));
  return yield* Effect.never;
}).pipe(Effect.scoped, Effect.runFork);
