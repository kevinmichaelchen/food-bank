import { Badge, Button } from "./components/index.ts";
import { readSearch, searchHistory } from "./search-history.ts";
import { pollPause } from "./poll.ts";
import { parseQuery, selectedFilter, setFilter } from "./search-query.ts";
import { foldText, productLabel } from "./i18n/search.ts";
import { change } from "./changes.ts";
import { Effect, Option, Schema as S } from "effect";
import { UiSchema } from "effect/ui";
import { BrowserHost, Html } from "effect/ui/html";
import {
  Order,
  bucket,
  compareAttention,
  isCold,
  pickedConflict,
  changedCount,
  inGroup,
  groups,
  queueOrders,
  changeQueue,
  selectedQueue,
  orderChoices,
  frozenLines,
  driverNote,
  limitComparison,
  lineSearchText,
} from "./queue.ts";
import { searchState } from "./search-data.ts";
import { caretOnlyChanges } from "./review-caret.ts";
import { queueGroupCounts } from "./review-groups.ts";
import { remainingItems } from "./review-items.ts";
import { searchInput } from "./search-input.ts";
import { townMap } from "./town-map.ts";
import { photos } from "./photos.ts";
import { catalogCategory, categoryLink, foodLink } from "./food-link.ts";
import { currentLanguage, observeLanguage, type Language } from "./i18n/language.ts";
import { orderDraft, junk } from "./i18n/templates.ts";
import {
  approve,
  choose as chooseLanguage,
  edit as editDraft,
  refresh as refreshDraft,
  resolve as resolveDraft,
  settleStale,
  start as startDraft,
  text as draftText,
  type Choice,
  type Recipient,
} from "./i18n/recipient-language.ts";
import {
  t as copy,
  actionText,
  agencyText,
  badgeLabel,
  casesText,
  changeText,
  clockText,
  dayText,
  errorText,
  frozenStepsText,
  groupLabel,
  headingText,
  limitAlertText,
  limitText,
  modeText,
  noNotice,
  noticeText,
  pickedReasonText,
  printStamp,
  reasonText,
  rowReason,
  stageText,
  statusText,
  storageText,
  suggestionText,
  windowText,
} from "./review-text.ts";

const Snapshot = S.Struct({ orders: S.Array(Order), revision: S.String });
// Hoisted decoders (P9 idiom): construct once, reuse on every poll and intent call.
const decodeSnapshot = S.decodeUnknownSync(Snapshot);
const decodeLabels = S.decodeUnknownSync(S.Array(S.String));
// Typed so a late async result still renders in the current staff language.
const NoticeData = S.Struct({ kind: S.String, id: S.String, group: S.Finite });
const LanguageData = S.Literals(["en", "es"]);
const Model = S.Struct({
  ...Snapshot.fields,
  q: S.String,
  caret: S.Finite,
  id: S.String,
  notice: NoticeData,
  language: LanguageData,
  busy: S.Boolean,
  error: S.String,
  suggestion: S.String,
  browsing: S.Boolean,
});
type State = typeof Model.Type;
const M = UiSchema.TaggedEnum({
  Tagged: { id: S.String, revision: S.String, label: S.String },
  Loaded: { data: Snapshot, notice: NoticeData },
  Failed: { error: S.String },
  Selected: { id: S.String, browsing: S.Boolean },
  Searched: { q: S.String, caret: S.Finite },
  Browsed: { open: S.Boolean },
  MapOpened: {},

  Requested: { action: S.String },
  Finished: { notice: NoticeData },
  // Staff screen language only. Never touches selection, search or requests.
  LanguageChanged: { language: LanguageData },
});
const Event = UiSchema.TaggedEnum({
  Query: { q: S.String, typing: S.Boolean },
  Request: { action: S.String, id: S.String },
});
function searchContext(h: H, lang: Language, o: Order, words: string[]) {
  const hit = (s: string) => {
    const folded = foldText(s);
    return words.some((word) => folded.includes(word));
  };
  const line = o.lines.find((l) => hit(lineSearchText(l)));
  if (line)
    return foodLink(
      h,
      line.code,
      productLabel(line.code, line.original, line.storage, line.description, lang),
      { className: "match" },
    );
  return hit(o.comment) && h.span.class("match").children(copy.noteMatch[lang](o.comment));
}
const searchFor = (m: State) => searchState(m.q, orderChoices(m.orders), m.caret);
const townFor = (m: State) => selectedFilter(m.q, "town", orderChoices(m.orders).town.values);
const changedSearch = (q: string) => M.Searched({ q, caret: -1 });
function visible(m: State) {
  const { query, problem } = searchFor(m);
  return problem ? [] : queueOrders(m.orders, 0, query);
}
function selection(m: State) {
  const list = visible(m);
  const index = Math.max(
    0,
    list.findIndex((o) => o.id === m.id),
  );
  return { list, index, o: list[index] };
}
type H = Html.H<typeof M.Type>;
const schedule = (f: Order["flags"][number]) =>
  f.code === "time_outside_window" || f.code === "handwritten_time_change";
function advisory(h: H, lang: Language, text: string) {
  const comparison = limitComparison(text);
  if (!comparison) return h.small.class("warn").children(limitAlertText(lang, text));
  const { requested, limit, extra } = comparison;
  const label = limitText(lang, requested, limit, extra);
  return h.details.class("advisory").children(
    h.summary(
      requested <= 12 &&
        h.span
          .class("meter")
          .attr("aria-hidden", "true")
          .children(
            Array.from({ length: requested }, (_, i) =>
              h.i.class(i < limit ? "base" : "extra").children(),
            ),
          ),
      label.summary,
    ),
    h.p(label.detail),
    h.p(label.advice),
  );
}
function item(h: H, lang: Language, l: Order["lines"][number]) {
  const photo = !l.contentsUnknown && Object.hasOwn(photos, l.code) && photos[l.code];
  const kind = change(l);
  const numeric = /^\d+$/.test(l.quantity);
  const category = catalogCategory(l.code, l.original, l.storage);
  return h.div
    .class(kind ? "item diff" : "item")
    .children(
      photo
        ? foodLink(
            h,
            l.code,
            h.img.attrs({ src: "/food/" + photo + ".jpg", alt: "", loading: "lazy" }),
            { className: "thumb " + photo, label: l.description },
          )
        : foodLink(h, l.code, "", { className: "thumb none", label: l.description }),
      h.div(
        h.strong(foodLink(h, l.code, l.description)),
        category && categoryLink(h, category, { language: lang }),
        kind && h.small.class("change").children(changeText(lang, l)),
        l.contentsUnknown && h.small.class("warn").children(copy.unknownContents[lang]),
        l.overLimit && advisory(h, lang, l.overLimit),
      ),
      h.span
        .class("qty")
        .children(
          casesText(lang, l.quantity),
          numeric && l.stage && h.small(stageText(lang, l.stage, l.quantity)),
        ),
    );
}
function partnerNote(h: H, lang: Language, o: Order, suggestion: string) {
  return (
    o.comment &&
    h.blockquote(
      h.small(copy.partnerNote[lang]),
      "“" + o.comment + "”",
      suggestion &&
        h.p.class("ai").children(copy.aiSuggestion[lang](suggestionText(lang, suggestion))),
    )
  );
}
function timing(h: H, lang: Language, o: Order) {
  const note = driverNote(o);
  const outside = o.flags.some((f) => f.code === "time_outside_window");
  const field = (title: string, value: string, accent = false) =>
    h.div.class(accent ? "changed" : "").children(h.small(title), h.strong(value));
  return h.li
    .class("issue")
    .children(
      h.h2(note ? copy.confirmChange[lang] : copy.confirmDelivery[lang]),
      h.div
        .class("times")
        .children(
          field(copy.partnerAsked[lang], clockText(lang, o.time) || copy.unknown[lang]),
          field(copy.driverWindow[lang], windowText(lang, o) || copy.unknown[lang]),
          note && field(copy.driverNote[lang], "“" + note + "”", true),
        ),
      h.p.class("do").children(note ? copy.callNewTime[lang] : copy.checkWindow[lang]),
      note && outside && h.p.class("why-text").children(copy.alsoOutside[lang]),
    );
}
function issue(h: H, lang: Language, o: Order, f: Order["flags"][number], suggestion: string) {
  const cold = isCold(f.code);
  const lines = cold ? frozenLines(o) : [];
  const picked = cold ? pickedConflict(o) : 0;
  const steps = picked ? frozenStepsText(lang, o) : [];
  const storage = f.code.startsWith("freezer") || f.code === "uncertain";
  const reason = cold
    ? lines.length
      ? ""
      : copy.dispatchMismatch[lang]
    : f.code === "awaiting_schedule"
      ? copy.autoRecheck[lang]
      : f.code === "freezer_statement_unclear"
        ? ""
        : reasonText(lang, f.reason.replace(o.id + ": ", ""));
  return h.li
    .class(f.code === "awaiting_schedule" ? "issue wait" : "issue")
    .children(
      h.h2(picked ? pickedReasonText(lang, o) : headingText(lang, o, f.code)),
      storage && partnerNote(h, lang, o, suggestion),
      steps.length
        ? h.ol.class("steps").children(steps.map((step) => h.li(step)))
        : f.code !== "awaiting_schedule" && h.p.class("do").children(actionText(lang, f.action)),
      reason && h.p.class("why-text").children(reason),
      lines.length > 0 && h.div.class("items").children(lines.map((l) => item(h, lang, l))),
    );
}
function facts(h: H, lang: Language, o: Order) {
  const timed = o.flags.some(schedule);
  return h.p
    .class("when")
    .children(
      [
        (o.mode ? modeText(lang, o.mode) + " " : "") + dayText(lang, o.date, true),
        !timed && o.time && copy.asked[lang](clockText(lang, o.time)),
        !timed && o.window && copy.windowLabel[lang](windowText(lang, o)),
        statusText(lang, o.status),
      ]
        .filter(Boolean)
        .join(" · "),
    );
}
// IDs, SKU, storage and pack stay one click away: staff need them to look the
// order up in Primarius, not to decide what to do.
const meta = (lang: Language, l: Order["lines"][number]) =>
  [l.code, storageText(lang, l.storage), l.pack].filter(Boolean).join(" · ");
function orderDetails(h: H, lang: Language, o: Order, k: number) {
  return h.details.class("block more").children(
    h.summary(copy.orderDetails[lang]),
    h.dl
      .class("facts")
      .children(
        h.div(h.dt(copy.order[lang]), h.dd(o.id)),
        h.div(h.dt(copy.agencyId[lang]), h.dd(o.partner)),
      ),
    h.ul.class("meta").children(
      o.lines.map((l) => {
        const category = catalogCategory(l.code, l.original, l.storage);
        return h.li(
          h.span(foodLink(h, l.code, l.description)),
          h.small(
            meta(lang, l),
            category ? [" ", categoryLink(h, category, { language: lang })] : "",
          ),
        );
      }),
    ),
    k === 0 && h.p.class("muted").children(copy.fixSource[lang]),
  );
}
function reviewBody(h: H, lang: Language, o: Order, suggestion: string) {
  const storage = o.flags.some((f) => f.code.startsWith("freezer") || f.code === "uncertain");
  const others = o.flags.filter((f) => !schedule(f));
  const hasTiming = o.flags.some(schedule);
  const total = others.length + Number(hasTiming);
  const k = bucket(o);
  return h.div(
    total
      ? h.ol
          .class("todo")
          .attr("aria-label", total === 1 ? copy.issue[lang] : copy.issues[lang](total))
          .children(
            others.map((f) => issue(h, lang, o, f, suggestion)),
            hasTiming && timing(h, lang, o),
          )
      : k === 3 && h.p.class("clear").attr("role", "status").children(copy.approvedHere[lang]),
    !storage && o.comment && h.div.class("block").children(partnerNote(h, lang, o, suggestion)),
  );
}
const Review = Html.component({
  name: "Review",
  props: S.Struct({}),
  model: Model,
  message: M,
  events: Event,
}).make({
  init: () => ({
    orders: [],
    revision: "",
    id: "",
    q: readSearch(),
    caret: -1,
    notice: noNotice,
    language: currentLanguage(),
    busy: false,
    error: "",
    suggestion: "",
    browsing: false,
  }),
  update: {
    Tagged: ($, { id, revision, label }) =>
      selection($.model).o?.id === id && $.model.revision === revision
        ? $.evolve({ suggestion: label })
        : $,
    Loaded: ($, { data, notice }) => {
      const m = $.model;
      const { index, o } = selection(m);
      const list = visible({ ...m, ...data });
      const current = data.orders.find((x) => x.id === o?.id);
      const same = list.find((x) => x.id === (o?.id ?? m.id));
      const moved =
        current && !same && !inGroup(current, selectedQueue(m.q)) && selectedQueue(m.q) !== 4;
      return $.evolve({
        ...data,
        id: (same ?? list[Math.min(index, list.length - 1)])?.id ?? "",
        notice: notice.kind
          ? notice
          : moved
            ? { kind: "moved", id: current.id, group: bucket(current) }
            : noNotice,
        error: "",
        busy: false,
        suggestion: "",
      });
    },
    Failed: ($, { error }) => $.evolve({ error, busy: false }),
    Selected: ($, { id, browsing }) => $.evolve({ id, suggestion: "", notice: noNotice, browsing }),
    Searched: ($, { q, caret }) => {
      if (q === $.model.q) {
        if (!caretOnlyChanges(q, orderChoices($.model.orders), $.model.caret, caret)) return $;
        return $.evolve({ caret });
      }
      const id = $.model.id || selection($.model).o?.id || "";
      return $.evolve({ q, caret, id, suggestion: "", notice: noNotice }).emit(
        Event.Query({ q, typing: caret >= 0 }),
      );
    },
    Browsed: ($, { open }) => $.evolve({ browsing: open }),
    MapOpened: ($) => $.emit(Event.Request({ action: "map", id: "" })),

    Requested: ($, { action }) =>
      $.evolve({ busy: true, notice: noNotice }).emit(
        Event.Request({ action, id: selection($.model).o?.id ?? "" }),
      ),
    Finished: ($, { notice }) => $.evolve({ busy: false, notice }),
    LanguageChanged: ($, { language }) => $.evolve({ language }),
  },
  view: (h, m) => {
    const { list, index, o } = selection(m),
      k = o ? bucket(o) : 0;
    const counts = queueGroupCounts(m.orders);
    const remaining = o ? remainingItems(o) : [];
    const L = m.language;
    const notice = noticeText(L, m.notice);
    const search = searchFor(m);
    const town = townFor(m);
    const disabled = m.busy || !!m.error || search.pending;
    const searching = !!search.query || !!search.problem;
    const matchWords = parseQuery(search.query, Object.keys(orderChoices(m.orders)))
      .tokens.filter((t) => t.kind === "text" || t.field === "item")
      .map((t) => foldText(t.value))
      .filter((word) => word.length > 2);
    const step = (delta: number) =>
      Button(h, {
        label: delta < 0 ? copy.previousOrder[L] : copy.nextOrder[L],
        size: "icon",
        variant: "tertiary",
        disabled: !list[index + delta] || m.busy,
        onPress: M.Selected({ id: list[index + delta]?.id ?? "", browsing: false }),
        children: delta < 0 ? "‹" : "›",
      });
    const mapButton = (className: string) =>
      Button(h, {
        className,
        variant: "secondary",
        "aria-haspopup": "dialog",
        disabled: m.busy || !m.revision || search.pending || !!search.problem,
        onPress: M.MapOpened(),
        children: copy.map[L],
      });
    const clearTown = (className: string) =>
      town &&
      Button(h, {
        className,
        variant: "tertiary",
        size: "compact",
        disabled: m.busy,
        label: copy.clearTownFor[L](town),
        onPress: changedSearch(setFilter(m.q, "town", "")),
        children: copy.townChip[L](town),
      });
    return h.div.class(m.browsing ? "orders browsing" : "orders").children(
      h.aside
        .class("queue")
        .attr("aria-label", copy.orderQueue[L])
        .children(
          h.div.class("queue-tools").children(
            h.select
              .class("queue-select")
              .attr("aria-label", copy.orderQueue[L])
              .disabled(m.busy)
              .value(String(selectedQueue(m.q)))
              .on("change", ({ value }) => changedSearch(changeQueue(m.q, Number(value))))
              .children(
                [0, 1, 2, 3, 5, 4].map((i) =>
                  h.option
                    .attr("value", String(i))
                    .children(copy.groupCount[L](groupLabel(L, i), counts[i])),
                ),
              ),
            mapButton("queue-map"),
            searchInput(h, {
              query: m.q,
              choices: orderChoices(m.orders),
              kind: "orders",
              loading: !m.revision,
              disabled: m.busy,
              caret: m.caret,
              onChange: (q, caret) => M.Searched({ q, caret }),
            }),
          ),
          town &&
            h.div
              .class("source town-summary")
              .children(
                clearTown("clear-town"),
                h.span.attr("role", "status").children(copy.orderCount[L](list.length)),
              ),
          h.a.attr("href", "#review").class("skip").children(copy.skipToReview[L]),
          h.div.class("list").children(
            list.length
              ? list.map((x) =>
                  h.div
                    .class("row")
                    .key(x.id)
                    .attr("aria-current", x.id === o?.id ? "true" : "false")
                    .children(
                      h.button
                        .class("select-order")
                        .attr("aria-current", x.id === o?.id ? "true" : "false")
                        .disabled(m.busy)
                        .on("click", M.Selected({ id: x.id, browsing: false }))
                        .children(
                          h.strong(agencyText(L, x.partner)),
                          h.span.class("when").children(dayText(L, x.date, true)),
                          h.span.class("why t" + bucket(x)).children(rowReason(L, x)),
                          searching &&
                            h.span
                              .class("sub")
                              .children(
                                [modeText(L, x.mode), statusText(L, x.status), x.id, x.partner]
                                  .filter(Boolean)
                                  .join(" · "),
                              ),
                        ),
                      matchWords.length > 0 && searchContext(h, L, x, matchWords),
                    ),
                )
              : h.p
                  .class("empty-list")
                  .children(
                    !m.revision
                      ? copy.loadingOrders[L]
                      : searching
                        ? copy.noMatches[L]
                        : copy.emptyList[L],
                  ),
          ),
        ),
      h.div
        .attr("id", "review")
        .attr("tabindex", "-1")
        .class("detail")
        .children(
          h.div.class("bar").children(
            Button(h, {
              className: "back",
              variant: "secondary",
              disabled: m.busy,
              onPress: M.Browsed({ open: true }),
              children: copy.backToList[L],
            }),
            mapButton("detail-map"),
            h.span
              .class("status")
              .attr("role", "status")
              .children(
                m.busy ? copy.working[L] : o ? copy.position[L](index + 1, list.length) : "",
                notice ? (o ? " · " : "") + notice : "",
              ),
            step(-1),
            step(1),
          ),
          (town || searching) &&
            h.div
              .class("mobile-town")
              .children(
                clearTown("clear-town"),
                searching && h.span.children(copy.searchScope[L](m.q)),
              ),
          m.error &&
            h.div
              .class("error")
              .attr("role", "alert")
              .children(
                errorText(L, m.error),
                Button(h, {
                  variant: "secondary",
                  disabled: m.busy,
                  onPress: M.Requested({ action: "retry" }),
                  children: copy.retry[L],
                }),
              ),
          o
            ? h.article
                .class("doc")
                .key(o.id)
                .attr("data-order", o.id)
                .attr("data-revision", m.revision)
                .attr("aria-labelledby", "order-title")
                .children(
                  h.div.class("head").children(
                    h.h1.attr("id", "order-title").children(agencyText(L, o.partner)),
                    Badge(h, {
                      children: badgeLabel(L, k),
                      color: (["red", "amber", "blue", "green"] as const)[k],
                      variant: "dot",
                      radius: "pill",
                      className: "tag s" + k,
                    }),
                  ),
                  facts(h, L, o),
                  reviewBody(h, L, o, m.suggestion),
                  h.div.class("actions").children(
                    k === 2 && h.span.class("hint").children(copy.approvalScope[L]),
                    Button(h, {
                      variant: k === 2 ? "secondary" : "primary",
                      disabled,
                      "aria-keyshortcuts": "d",
                      onPress: M.Requested({ action: "draft" }),
                      children: copy.draftMessage[L],
                    }),
                    k === 2 &&
                      Button(h, {
                        disabled,
                        onPress: M.Requested({ action: "approve" }),
                        children: copy.approve[L],
                      }),
                  ),
                  h.section
                    .class("block")
                    .attr("aria-labelledby", "items-title")
                    .children(
                      h.p
                        .class("section-title")
                        .attr("id", "items-title")
                        .children(
                          o.flags.some((f) => isCold(f.code)) && frozenLines(o).length
                            ? copy.otherItems[L]
                            : copy.items[L],
                          " · " + remaining.length,
                          changedCount(o) ? " · " + copy.changedCount[L](changedCount(o)) : "",
                        ),
                      h.div.class("items").children(remaining.map((l) => item(h, L, l))),
                    ),
                  orderDetails(h, L, o, k),
                )
            : !m.error &&
                h.article.class("doc").children(
                  h.h1(
                    !m.revision
                      ? copy.loadingOrders[L]
                      : m.q
                        ? copy.noMatchingOrders[L]
                        : copy.emptyQueue[L],
                  ),
                  m.revision &&
                    h.p.class("block").children(
                      Button(h, {
                        variant: "secondary",
                        onPress: changedSearch(changeQueue("", 4)),
                        children: copy.showAll[L],
                      }),
                    ),
                ),
        ),
      h.p.class("foot").children(copy.footer[L]),
    );
  },
});

// The page shell always renders these; a missing one is a broken deploy, so
// fail at mount with the selector instead of later with a null dereference.
function required<T>(node: T | null, selector: string): T {
  if (node === null) throw new Error("Missing " + selector);
  return node;
}
const modal = required(document.querySelector("dialog"), "dialog");
const exportButton = required(document.querySelector<HTMLButtonElement>("#export"), "#export");
function element<K extends keyof HTMLElementTagNameMap>(tag: K, text: string) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
// Dialogs live outside Effect UI. A staff language change updates their text
// and labels in place, so the textarea, its selection, focus and copy result
// survive. Each dialog starts a fresh list.
type Label = (lang: Language) => string;
let relabels: ((lang: Language) => void)[] = [];
function localize(update: (lang: Language) => void) {
  relabels.push(update);
  update(currentLanguage());
}
function localized<K extends keyof HTMLElementTagNameMap>(tag: K, text: Label) {
  const node = document.createElement(tag);
  localize((lang) => (node.textContent = text(lang)));
  return node;
}
const SHORTCUTS = "food-bank-desk:shortcuts";
let shortcuts = true;
try {
  shortcuts = localStorage.getItem(SHORTCUTS) !== "off";
} catch {}
function button(text: Label, primary = false) {
  const node = localized("button", text);
  node.type = "button";
  node.className = primary ? "btn primary" : "btn";
  return node;
}
function popup(title: Label, children: HTMLElement[], actions: HTMLElement[] = []) {
  const dialogHeading = localized("h2", title);
  dialogHeading.id = "heading";
  const close = button((l) => copy.close[l]);
  close.autofocus = children.some((child) => child.classList.contains("town-map"));
  close.addEventListener("click", () => modal.close());
  const row = document.createElement("div");
  row.className = "dialog-actions";
  row.append(...actions, close);
  modal.replaceChildren(dialogHeading, ...children, row);
  modal.showModal();
}

// Partner language is per order and separate from the staff screen language.
// English is the default; nothing infers a preference. Edits stay with the
// order (and language) after the dialog closes, and a changed order marks an
// edit stale instead of replacing it.
const recipients = new Map<string, Recipient>();
const sourceKeys = new Map<string, "templateSource" | "claudeSource">([
  ["Template", "templateSource"],
  ["Claude", "claudeSource"],
]);
function sourceText(lang: Language, partner: Language, source: string) {
  if (partner === "es") return copy.spanishTemplateSource[lang];
  if (source === copy.fallbackSource.en) return copy.fallbackSource[lang];
  const key = sourceKeys.get(source);
  return key ? copy[key][lang] : source;
}
function blocker(lang: Language, r: Recipient) {
  if (r.pending) return copy.pendingBlock[lang];
  if (r.stale.includes(r.lang)) return copy.staleBlock[lang];
  const final = draftText(r).trim();
  if (!final) return copy.emptyBlock[lang];
  return copy.junkBlock[lang](
    junk(final)
      .map((word) => (word === "empty parentheses" ? copy.emptyParentheses[lang] : word))
      .join(", "),
  );
}
const DraftResult = S.Struct({ source: S.String, text: S.String });
function draft(o: Order, data: typeof DraftResult.Type) {
  relabels = [];
  // English keeps the server's text exactly; Spanish is the fixed template.
  const base = { en: { ...orderDraft(o, "en"), text: data.text }, es: orderDraft(o, "es") };
  const prior = recipients.get(o.id);
  let r = prior ? refreshDraft({ ...prior, pending: undefined }, base) : startDraft(base);
  const kept = !!prior && Object.keys(r.edits).length > 0;
  const save = (next: Recipient) => {
    r = next;
    recipients.set(o.id, r);
  };
  save(r);

  const field = document.createElement("textarea");
  field.value = draftText(r);
  field.lang = r.lang;
  field.autofocus = true;
  localize((l) => (field.ariaLabel = copy.partnerDraft[l]));

  // Copy result is state, so a language change keeps "Copied" as "Copiado".
  let copied: "idle" | "copied" | "selected" = "idle";
  const copyLabels = { idle: copy.copyDraft, copied: copy.copied, selected: copy.copySelected };
  const copyButton = button((l) => copyLabels[copied][l], true);
  const block = document.createElement("p");
  block.className = "meta draft-guard";
  block.setAttribute("role", "status");
  const draftMeta = localized("p", (l) =>
    copy.draftMeta[l](o.id, o.partner, sourceText(l, r.lang, data.source)),
  );
  draftMeta.className = "meta";

  const picker = document.createElement("fieldset");
  picker.className = "draft-language";
  const legend = localized("legend", (l) => copy.partnerLanguage[l]);
  const options = (["en", "es"] as const).map((value) => {
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "partner-language";
    radio.value = value;
    radio.checked = r.lang === value;
    const name = document.createElement("span");
    // Each language names itself to the partner-facing choice, not the screen.
    name.lang = value;
    localize(
      (l) => (name.textContent = value === "en" ? copy.partnerEnglish[l] : copy.partnerSpanish[l]),
    );
    label.append(radio, name);
    radio.addEventListener("change", () => {
      if (radio.checked) switchTo(value);
    });
    return { radio, label };
  });
  const radios = options.map((option) => option.radio);
  const pickerNote = localized("small", (l) => copy.partnerLanguageNote[l]);
  picker.append(legend, ...options.map((option) => option.label), pickerNote);

  // An unsaved edit makes a language switch wait for an explicit choice.
  const pending = document.createElement("div");
  pending.className = "draft-confirm";
  pending.setAttribute("role", "group");
  const pendingText = localized("p", (l) => copy.unsavedEdit[l]);
  pendingText.id = "draft-pending";
  pending.setAttribute("aria-labelledby", pendingText.id);
  const choices: [Choice, Label][] = [
    ["keep", (l) => copy.keepEditSwitch[l]],
    ["discard", (l) => copy.discardEditSwitch[l]],
    ["cancel", (l) => copy.cancel[l]],
  ];
  const pendingButtons = choices.map(([choice, label]) => {
    const node = button(label, choice === "keep");
    node.addEventListener("click", () => {
      save(resolveDraft(r, choice));
      sync(true);
      ((choice === "cancel" && radios.find((x) => x.value === r.lang)) || field).focus();
    });
    return node;
  });
  const pendingRow = document.createElement("div");
  pendingRow.className = "dialog-actions";
  pendingRow.append(...pendingButtons);
  pending.append(pendingText, pendingRow);

  // A changed order after an edit: keep the edit on purpose or take the new text.
  const stale = document.createElement("div");
  stale.className = "draft-confirm";
  stale.setAttribute("role", "group");
  const staleText = localized("p", (l) => copy.staleEdit[l]);
  staleText.id = "draft-stale";
  stale.setAttribute("aria-labelledby", staleText.id);
  const keepStale = button((l) => copy.keepEdit[l]);
  const replaceStale = button((l) => copy.useNewText[l]);
  keepStale.addEventListener("click", () => {
    save(settleStale(r, "keep"));
    sync(false);
    field.focus();
  });
  replaceStale.addEventListener("click", () => {
    save(settleStale(r, "replace"));
    sync(true);
    field.focus();
  });
  const staleRow = document.createElement("div");
  staleRow.className = "dialog-actions";
  staleRow.append(keepStale, replaceStale);
  stale.append(staleText, staleRow);

  const keptNote = localized("p", (l) => copy.editKept[l]);
  keptNote.className = "meta";
  keptNote.hidden = !kept || r.stale.includes(r.lang);

  // Only writes the partner text when the language or the chosen text changed.
  function sync(writeText: boolean) {
    if (writeText && field.value !== draftText(r)) {
      field.value = draftText(r);
      copied = "idle";
    }
    field.lang = r.lang;
    for (const radio of radios) radio.checked = radio.value === r.lang;
    pending.hidden = !r.pending;
    stale.hidden = !!r.pending || !r.stale.includes(r.lang);
    if (!stale.hidden) keptNote.hidden = true;
    for (const f of relabels) f(currentLanguage());
  }
  function switchTo(to: Language) {
    save(chooseLanguage(r, to));
    sync(!r.pending);
    if (r.pending) pendingButtons[0].focus();
  }
  localize((l) => {
    const result = approve(r);
    const message = !result.ok
      ? blocker(l, r)
      : result.missing.length
        ? copy.missingDraftFacts[l]([...new Set(result.missing.map((f) => f.value))].join(" · "))
        : "";
    block.textContent = message;
    block.hidden = !message;
    copyButton.disabled = !result.ok;
  });

  field.addEventListener("input", () => {
    save(editDraft(r, field.value));
    copied = "idle";
    sync(false);
  });
  const selectDraft = () => {
    field.select();
    copied = "selected";
  };
  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(field.value);
      copied = "copied";
    } catch {
      selectDraft();
    }
  };
  // Keep the listener synchronous; any rejection falls back to selecting the draft.
  copyButton.addEventListener("click", () => {
    if (!approve(r).ok) return;
    void copyDraft()
      .catch(selectDraft)
      .finally(() => {
        for (const f of relabels) f(currentLanguage());
      })
      .catch(() => undefined);
  });
  const note = localized("p", (l) => copy.copyInstructions[l]);
  note.className = "meta";
  popup(
    (l) => copy.draftFor[l](agencyText(l, o.partner)),
    [draftMeta, picker, pending, stale, keptNote, field, block, note],
    [copyButton],
  );
  sync(false);
}
function keyHelp() {
  relabels = [];
  const rows: [Label, Label][] = [
    [() => "/", (l) => copy.searchAll[l]],
    [(l) => copy.moveKeys[l], (l) => copy.moveHelp[l]],
    [() => "Enter", (l) => copy.reviewHelp[l]],
    [() => "D", (l) => copy.draftHelp[l]],
    [() => "Esc", (l) => copy.escapeHelp[l]],
    [() => "?", (l) => copy.showHelp[l]],
  ];
  const list = document.createElement("div");
  list.className = "keys";
  for (const [keys, what] of rows) list.append(localized("kbd", keys), localized("span", what));
  const label = document.createElement("label");
  label.className = "toggle";
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = shortcuts;
  box.addEventListener("change", () => {
    shortcuts = box.checked;
    try {
      localStorage.setItem(SHORTCUTS, shortcuts ? "on" : "off");
    } catch {}
  });
  const toggleText = document.createTextNode("");
  localize((l) => (toggleText.data = copy.singleKeys[l]));
  label.append(box, toggleText);
  const info = localized("p", (l) => copy.keysAdvice[l]);
  info.className = "meta";
  popup((l) => copy.keyboardShortcuts[l], [label, list, info]);
}
const TIMEOUT = 10_000;
class RevisionUnavailable extends S.TaggedError<
  RevisionUnavailable,
  { readonly brand: unique symbol }
>()("RevisionUnavailable", {
  cause: S.Defect(),
}) {}
const RevisionData = S.Struct({ revision: S.String });
const encodeCommand = S.encodeSync(
  S.fromJsonString(S.Struct({ revision: S.String, id: S.String })),
);
const decodeErrorBody = S.decodeUnknownOption(S.Struct({ error: S.String }));

async function send(path: string, body?: { revision: string; id: string }) {
  const signal = AbortSignal.timeout(TIMEOUT);
  try {
    return await fetch(
      "/api/" + path,
      body
        ? {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: encodeCommand(body),
            signal,
          }
        : { cache: "no-store", signal },
    );
  } catch (e) {
    // The model keeps the canonical English text; the view localizes it.
    throw Error(
      e instanceof DOMException && e.name === "TimeoutError"
        ? copy.timeout.en(TIMEOUT / 1000)
        : copy.offline.en,
      { cause: e },
    );
  }
}
// The body stays `unknown` here; each caller decodes it with its own schema. A
// failed request surfaces the server's `error` text, or the status without one.
async function api(path: string, body?: { revision: string; id: string }) {
  const res = await send(path, body);
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const failure = decodeErrorBody(data);
    throw Error(
      Option.isSome(failure) && failure.value.error
        ? failure.value.error
        : copy.loadError.en(res.status),
    );
  }
  return data;
}
const decodeDraft = S.decodeUnknownSync(DraftResult);
const decodeRevision = S.decodeUnknownSync(RevisionData);
Effect.gen(function* () {
  const main = required(document.querySelector("main"), "main");
  // This line keeps its original text: the mandated effect/ui mount carries a
  // baselined experimental-API finding whose fingerprint includes the line.
  const root = yield* BrowserHost.mountEffect(Review, {}, document.querySelector("main")!, {
    head: false,
    onEmit: (event) =>
      Event.match(event, {
        Query: ({ q, typing }) => writeSearch(q, typing),
        Request: ({ action, id }) => void request(action, id),
      }),
  });
  // The mounted host always holds a model; keep the last one in case a read
  // lands after teardown instead of asserting it is present.
  const initial = root.model();
  if (!initial) throw new Error("Review mounted without a model");
  let latest = initial;
  const state = () => {
    latest = root.model() ?? latest;
    return latest;
  };
  // Aborted when this scope closes, which removes every listener below.
  const signal = yield* Effect.abortSignal;
  const writeSearch = searchHistory((q) => {
    if (modal.open) modal.close();
    root.send(changedSearch(q));
  }, signal);
  // Same mounted component: only the language field changes. Open dialogs,
  // the header and the print sheet follow without refetching or reopening.
  const stopLanguage = observeLanguage((language) => {
    if (state().language !== language) root.send(M.LanguageChanged({ language }));
    for (const update of relabels) update(language);
  });
  async function request(action: string, id: string) {
    try {
      const { revision, orders } = state();
      if (action === "map") {
        const town = townFor(state());
        const group = selectedQueue(state().q);
        const q = setFilter(state().q, "town", "");
        const results = queueOrders(orders, group, q);
        const choose = (name: string) => {
          modal.close();
          const scope = !q && group === 0 && name ? changeQueue("", 0) : q;
          root.send(changedSearch(setFilter(scope, "town", name)));
          if (name) root.send(M.Browsed({ open: false }));
          requestAnimationFrame(() =>
            document.getElementById("review")?.focus({ preventScroll: true }),
          );
        };
        relabels = [];
        const clear = button((l) => copy.clearTown[l]);
        clear.addEventListener("click", () => choose(""));
        // Canonical English scope; the map localizes it and follows language changes.
        popup(
          (l) => copy.filterTown[l],
          [townMap(results, q.trim() ? copy.searchScope.en(q) : groups[group], town, choose)],
          parseQuery(state().q, ["town"]).tokens.some((t) => t.field === "town") ? [clear] : [],
        );
        return;
      }
      if (action === "draft") {
        const result = decodeDraft(await api(action, { revision, id }));
        root.send(M.Finished({ notice: noNotice }));
        const order = orders.find((x) => x.id === id);
        if (!order) throw Error(copy.genericError.en);
        draft(order, result);
        return;
      }
      if (action === "approve") await api(action, { revision, id });
      const snapshot = decodeSnapshot(await api("orders"));
      const data = {
        ...snapshot,
        orders: snapshot.orders.toSorted(compareAttention),
      };
      root.send(
        M.Loaded({
          data,
          notice: action === "approve" ? { kind: "approved", id, group: 0 } : noNotice,
        }),
      );
    } catch (e) {
      root.send(
        M.Failed({
          error: e instanceof Error && !S.isSchemaError(e) ? e.message : copy.genericError.en,
        }),
      );
    }
  }
  exportButton.addEventListener(
    "click",
    () => {
      const { orders } = state();
      relabels = [];
      // The CSV schema and values stay English for Primarius lookups.
      const link = localized("a", (l) => copy.downloadCsv[l]);
      link.href = "/api/holds.csv";
      link.className = "btn primary";
      const print = button((l) => copy.printHolds[l]);
      print.addEventListener("click", () => {
        modal.close();
        window.print();
      });
      const counts = localized("p", (l) =>
        [0, 1]
          .map((i) =>
            copy.exportCount[l](groupLabel(l, i), orders.filter((o) => bucket(o) === i).length),
          )
          .join(" · "),
      );
      popup((l) => copy.exportAll[l], [counts], [link, print]);
    },
    { signal },
  );
  document.querySelector("#keys")?.addEventListener("click", keyHelp, { signal });
  window.addEventListener(
    "beforeprint",
    () => {
      // Built from the current model and staff language: all towns, every flag.
      const lang = state().language;
      const sheet: HTMLElement[] = [
        element("h1", copy.printTitle[lang]),
        element("p", printStamp(lang, new Date())),
      ];
      for (const i of [0, 1]) {
        const rows = state().orders.filter((o) => bucket(o) === i);
        sheet.push(element("h2", copy.groupCount[lang](groupLabel(lang, i), rows.length)));
        const table = document.createElement("table");
        const head = document.createElement("tr");
        head.append(element("th", copy.printWho[lang]), element("th", copy.printWhat[lang]));
        table.createTHead().append(head);
        for (const o of rows) {
          const tr = document.createElement("tr");
          const who = element("td", agencyText(lang, o.partner));
          who.append(
            document.createElement("br"),
            document.createTextNode(
              o.partner +
                " · " +
                o.id +
                " · " +
                modeText(lang, o.mode) +
                " " +
                dayText(lang, o.date, true),
            ),
          );
          const what = document.createElement("td");
          for (const f of o.flags) {
            const line = element("strong", headingText(lang, o, f.code));
            const steps = isCold(f.code) ? frozenStepsText(lang, o) : [];
            what.append(
              line,
              document.createTextNode(
                " — " + (steps.length ? steps.join(" ") : actionText(lang, f.action)),
              ),
              document.createElement("br"),
            );
          }
          tr.append(who, what);
          table.append(tr);
        }
        sheet.push(table);
      }
      required(document.querySelector("#print"), "#print").replaceChildren(...sheet);
    },
    { signal },
  );
  document.addEventListener(
    "change",
    (e) => {
      if (e.target instanceof HTMLSelectElement) e.target.blur();
    },
    { signal },
  );
  const search = required(document.querySelector("rich-input"), "rich-input");
  // rich-input emits search only for a committed Enter, never when selecting
  // a suggestion. This also works with its contenteditable fallback.
  search.addEventListener(
    "search",
    () => {
      const current = state();
      search.blur();
      if (searchFor(current).pending || !selection(current).o) return;
      if (current.browsing) root.send(M.Browsed({ open: false }));
      requestAnimationFrame(() => document.getElementById("review")?.focus());
    },
    { signal },
  );
  // Closed suggestions leave up/down to the queue. An open listbox handles
  // its own arrow keys and Escape inside the component.
  search.addEventListener(
    "keydown",
    (e) => {
      if (
        e.isComposing ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        (e.key !== "ArrowDown" && e.key !== "ArrowUp") ||
        search.inputElement.ariaExpanded === "true"
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      const m = state(),
        { list, index } = selection(m);
      const next = list[index + (e.key === "ArrowDown" ? 1 : -1)];
      if (next && !m.busy) root.send(M.Selected({ id: next.id, browsing: m.browsing }));
    },
    { capture: true, signal },
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (
        modal.open ||
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        state().busy
      )
        return;
      const input = search;
      const typing = e.target === input;
      if (
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      )
        return;
      const key = e.key;
      if (key === "Escape" && (state().q || typing)) {
        e.preventDefault();
        root.send(M.Searched({ q: "", caret: -1 }));
        input.blur();
        return;
      }
      if (typing) return;
      if (!shortcuts) return;
      if (key === "?") {
        e.preventDefault();
        keyHelp();
        return;
      }
      if (e.shiftKey) return;
      if (key === "/") {
        e.preventDefault();
        if (!input.getClientRects().length) root.send(M.Browsed({ open: true }));
        const focusSearch = () => {
          input.focus();
          input.select();
        };
        if (input.getClientRects().length) focusSearch();
        else requestAnimationFrame(focusSearch);
        return;
      }
      const m = state(),
        { list, index, o } = selection(m);
      if (key === "d" && o && !searchFor(m).pending && !m.error && !e.repeat) {
        e.preventDefault();
        root.send(M.Requested({ action: "draft" }));
        return;
      }
      const step = ["ArrowUp", "ArrowLeft", "k"].includes(key)
        ? -1
        : ["ArrowDown", "ArrowRight", "j"].includes(key)
          ? 1
          : 0;
      if (!step) return;
      e.preventDefault();
      const next = list[index + step];
      if (!next) return;
      root.send(M.Selected({ id: next.id, browsing: typing && m.browsing }));
      const bar = document.querySelector("#review .bar");
      if (!typing && bar && bar.getBoundingClientRect().top < 0) bar.scrollIntoView();
    },
    { signal },
  );
  // Up to three tries in order: a 202 means the labels are still being made,
  // so wait and ask again while the same order and revision stay selected.
  async function suggest(o: Order, revision: string, attempt = 0): Promise<void> {
    if (attempt >= 3) return;
    if (selection(state()).o?.id !== o.id || state().revision !== revision) return;
    const response = await fetch("/api/intent/" + encodeURIComponent(o.id), {
      signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 202) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return suggest(o, revision, attempt + 1);
    }
    if (response.ok) {
      const labels = decodeLabels(await response.json());
      root.send(M.Tagged({ id: o.id, revision, label: labels.join(" · ") }));
    }
  }
  let pending: ReturnType<typeof setTimeout> | undefined;
  function syncSelection() {
    const m = state(),
      { o } = selection(m);
    const selected = document.querySelector<HTMLElement>('.row[aria-current="true"]');
    if (selected && selected.parentElement) {
      const list = selected.parentElement,
        box = list.getBoundingClientRect(),
        row = selected.getBoundingClientRect();
      if (row.top < box.top || row.bottom > box.bottom) list.scrollTop += row.top - box.top;
      if (row.left < box.left || row.right > box.right) list.scrollLeft += row.left - box.left;
    }
    clearTimeout(pending);
    if (o?.comment && !m.revision.includes("."))
      pending = setTimeout(() => void suggest(o, m.revision).catch(() => {}), 300);
  }
  const observer = new MutationObserver(syncSelection);
  observer.observe(main, {
    subtree: true,
    attributes: true,
    attributeFilter: ["data-order", "data-revision", "aria-current"],
  });
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      stopLanguage();
      observer.disconnect();
      clearTimeout(pending);
    }),
  );
  root.send(M.Requested({ action: "load" }));
  while (true) {
    yield* pollPause(
      () => (typeof document === "undefined" ? false : document.hidden),
      (handler) => {
        document.addEventListener("visibilitychange", handler);
        return () => document.removeEventListener("visibilitychange", handler);
      },
    );
    if (modal.open || state().busy) continue;
    const revision = yield* Effect.tryPromise({
      try: async () => decodeRevision(await api("revision")),
      catch: (cause) => new RevisionUnavailable({ cause }),
    }).pipe(Effect.catchTag("RevisionUnavailable", () => Effect.succeed(null)));
    if (modal.open || state().busy) continue;
    if (!revision) root.send(M.Failed({ error: copy.reconnecting.en }));
    else if (state().error || revision.revision !== state().revision)
      root.send(M.Requested({ action: "load" }));
  }
}).pipe(Effect.scoped, Effect.runFork);
