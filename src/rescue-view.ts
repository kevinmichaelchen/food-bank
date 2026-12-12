import { productLabel } from "./i18n/search.ts";
import { rescue as t } from "./i18n/rescue.ts";
import { currentLanguage, day, observeLanguage } from "./i18n/language.ts";
import { clockEn, clockEs, languageName, languages } from "./i18n/templates.ts";
import {
  edit,
  choose,
  resolve,
  settleStale,
  approve,
  text as draftText,
  type Recipient,
} from "./i18n/recipient-language.ts";
import {
  LanguageSchema,
  Note,
  recipient,
  remember,
  failure,
  display,
  agency,
  distribution,
  label,
} from "./rescue-language.ts";
import { Effect, Match as Matcher, Schema as S } from "effect";
import { UiSchema } from "effect/ui";
import { BrowserHost, Html } from "effect/ui/html";
import {
  morning,
  TODAY,
  foods,
  foodMatches,
  firstFood,
  suggestForFood,
  foodCard,
  type FoodCard,
  type Suggestion,
  availableFor,
  allocate,
  heldPicks,
  type Food,
  offerQueue,
  matches,
  transportNote,
  transition,
  restore,
  OfferSchema,
  type Offer,
  type Lot,
  InvalidOffer,
  type Match,
  type Data,
} from "./rescue.ts";
import { groupCard, groupHeader, thumbLink } from "./rescue-group.ts";
import { categoryLink, foodLink } from "./food-link.ts";
import { partnerMap } from "./town-map.ts";
import { searchInput } from "./search-input.ts";
import { readSearch, searchHistory } from "./search-history.ts";
import { setFilter } from "./search-query.ts";
import {
  rescueChoices,
  rescueSearch,
  searchState,
  priorities,
  changePriority,
  lotMatcher,
} from "./search-data.ts";
import { rescueStorageKey as key } from "./attention.ts";
import { refineRescueDraft, rescueAiAvailable } from "./rescue-ai-client.ts";
import { ButtonDecoration } from "./components/button.ts";
import { Badge, Button } from "./components/index.ts";
import type { Color } from "./components/colors.ts";

declare const HOUSTON: Data;
const data = HOUSTON;

const list = morning(data);
const product = (lot: Lot, m: State) =>
  productLabel(lot.p.item_code, lot.p.item_description, lot.p.storage, lot.name, m.language);
const status = {
  pending: t.awaitingReply,
  accepted: t.arrangeTransport,
  ready: t.onPullSheet,
  declined: t.declined,
};
const statusColors: Record<Offer["status"], Color> = {
  ready: "green",
  declined: "gray",
  accepted: "blue",
  pending: "amber",
};
const switchLabels = { keep: t.keepSwitch, discard: t.discardSwitch, cancel: t.cancel };
const Feedback = S.Struct({ en: S.String, es: S.String });
// A Claude wording suggestion for one draft. `key` pins the facts it was
// requested for, so a reply for an older selection or language is ignored.
const AiNote = S.Struct({
  key: S.String,
  status: S.Literals(["loading", "ready", "failed"]),
  text: S.String,
  prior: S.optionalKey(S.String),
});
const blank = { en: "", es: "" };
const Model = S.Struct({
  language: LanguageSchema,
  offers: S.Array(OfferSchema),
  view: S.Literals(["list", "draft", "history", "sheet"]),
  pid: S.String,
  assignedFood: S.String,
  amounts: S.Record(S.String, S.String),
  offerId: S.String,
  query: S.String,
  caret: S.Finite,
  amount: S.String,
  notes: S.Record(S.String, Note),
  checked: S.Boolean,
  transport: S.String,
  error: Feedback,
  notice: Feedback,
  locked: S.Boolean,
  busy: S.Boolean,
  // The grid is the default; true shows the one food in `pid`.
  focus: S.Boolean,
  aiAvailable: S.Boolean,
  ai: S.Record(S.String, AiNote),
});
type State = typeof Model.Type;
export const M = UiSchema.TaggedEnum({
  Language: { language: LanguageSchema },
  DraftLanguage: { match: S.String, language: LanguageSchema },
  Resolve: { match: S.String, choice: S.Literals(["keep", "discard", "cancel"]) },
  Stale: { match: S.String, choice: S.Literals(["keep", "replace"]) },
  Open: { view: Model.fields.view },
  Suggest: {},
  Back: {},
  AiReady: { available: S.Boolean },
  Refine: { match: S.String },
  Refined: { match: S.String, key: S.String, text: S.String },
  UseRefined: { match: S.String },
  KeepDraft: { match: S.String },
  RestoreDraft: { match: S.String },
  Pick: { pid: S.String },
  Search: { query: S.String, caret: S.Finite },
  MapOpened: {},
  Assign: { match: S.String, amount: S.String },
  Edit: { match: S.String, note: S.String },
  Quantity: { amount: S.String },
  Check: {},
  Transport: { transport: S.String },
  Inspect: { offerId: S.String },
  Save: {},
  Copy: {},
  Reset: {},
  Print: {},
  Blocked: {},
  Failed: { error: Feedback },
  Message: { notice: Feedback },
  Sync: { offers: Model.fields.offers },
  Reload: { offers: S.Array(OfferSchema), offerId: S.String, notice: Feedback },
});
const Event = UiSchema.TaggedEnum({
  Query: { query: S.String, typing: S.Boolean },
  Focus: {},
  Back: { pid: S.String },
  Refine: {
    match: S.String,
    key: S.String,
    palletIds: S.Array(S.String),
    cases: S.Finite,
    language: LanguageSchema,
  },
  MapOpened: {},
  Save: {},
  Copy: {},
  Print: {},
  Reset: {},
});
type H = Html.H<typeof M.Type>;
const fields = {
  assignedFood: "",
  amounts: {},
  notes: {},
  amount: "",
  checked: false,
  transport: "",
  error: blank,
  notice: blank,
  ai: {},
};
const filters = rescueChoices(list, data.partners);
type RescueSearch = ReturnType<typeof rescueSearch>;
const searchFor = (m: State) => rescueSearch(m.query, filters, m.caret);
const changedSearch = (query: string) => M.Search({ query, caret: -1 });
const locate = (m: State, town: string) => changedSearch(setFilter(m.query, "town", town));
function visibleLots(m: State, active: RescueSearch = searchFor(m)) {
  if (active.problem) return [];
  const match = lotMatcher(active.inventory || "priority:urgent");
  const lots = m.offers.length ? morning(data, m.offers) : list;
  return lots.filter((l) => l.remaining > 0 && match(l));
}
function current(m: State, active: RescueSearch = searchFor(m)) {
  const groups = foods(visibleLots(m, active));
  const first =
    active.priority === "urgent" && !m.locked ? firstFood(data, groups, m.offers) : undefined;
  const food = groups.find((f) => f.id === m.pid) ?? first ?? groups[0];
  const choices = food ? foodMatches(data, food, m.offers) : [];
  return { groups, food, choices, first };
}
type CurrentState = ReturnType<typeof current>;
const townAccept = (active: RescueSearch) =>
  active.town ? (c: Match) => c.partner.town === active.town : undefined;
// The food the focused view shows, or undefined for the grid. A focused food
// that a search or another tab's offer removed falls back to the grid.
function focused(m: State, state?: CurrentState) {
  if (m.view === "draft") return (state ?? current(m)).food;
  if (m.view !== "list" || !m.focus) return undefined;
  return (state ?? current(m)).groups.find((f) => f.id === m.pid);
}
// The suggestion uses the same filtered group the panel shows, so the
// reviewed batch never pulls pallets staff cannot see.
function suggestionFor(m: State, food: Food | undefined, active: RescueSearch = searchFor(m)) {
  if (m.locked || !food) return undefined;
  return suggestForFood(data, food, m.offers, townAccept(active));
}
// Card figures depend only on the offers, the visible pallets and the town.
const cards = new WeakMap<readonly Offer[], Map<string, FoodCard>>();
function cardFor(m: State, food: Food, active: RescueSearch = searchFor(m)) {
  let cache = cards.get(m.offers);
  if (!cache) cards.set(m.offers, (cache = new Map<string, FoodCard>()));
  const id = allocationKey(food) + "|" + (active.town ?? "");
  const hit = cache.get(id);
  if (hit) return hit;
  const card = foodCard(data, food, m.offers, townAccept(active));
  cache.set(id, card);
  return card;
}
// Pallet IDs, match IDs and language codes never contain a NUL, so joining
// on it keeps distinct requests distinct.
const aiKey = (food: Food, match: string, cases: number, language: string) =>
  [allocationKey(food), match, String(cases), language].join("\u0000");
function aiRequest(m: State, match: string) {
  if (m.view !== "draft") return undefined;
  const { food, choices } = current(m);
  if (!food || allocationKey(food) !== m.assignedFood) return undefined;
  const request = proposal(m, food, choices).requests.find((r) => r.matchId === match);
  if (!request || choices.find((c) => c.id === match)?.event.distribution_type === "Mobile market")
    return undefined;
  return { food, request, key: aiKey(food, match, request.cases, request.draft.lang) };
}
function entry(m: State) {
  const offer = m.offers.find((o) => o.id === m.offerId) ?? m.offers.at(-1);
  return offer;
}
// Restore validates against this snapshot. Check the complete set before
// rendering so a missing reference can never produce a partial pick sheet.
const lotsById = new Map(list.map((lot) => [lot.p.pallet_id, lot]));
function pair(o: Offer) {
  const lot = lotsById.get(o.palletId);
  const candidate = lot && matches(data, lot).find((c) => c.id === o.matchId);
  return lot && candidate ? { lot, candidate } : undefined;
}
function primary(h: H, text: string, blocked: boolean) {
  return Button(h, { children: text, onPress: M.Save(), disabled: blocked });
}
function confirmBox(h: H, m: State, text: string) {
  return h.label
    .class("r-check")
    .children(h.input.attr("type", "checkbox").checked(m.checked).on("change", M.Check()), text);
}
function caseField(h: H, m: State, title: string, max: number, min: number) {
  return h.label.class("r-number").children(
    title,
    h.input
      .attrs({
        type: "number",
        min: String(min),
        max: String(max),
        step: "1",
        inputmode: "numeric",
        placeholder: min + "–" + max,
      })
      .value(m.amount)
      .on("input", ({ value }) => M.Quantity({ amount: value })),
  );
}
function valid(m: State, max: number, min = 1) {
  return /^\d+$/.test(m.amount) && Number(m.amount) >= min && Number(m.amount) <= max;
}
function filterBar(h: H, m: State, count: number, active: RescueSearch) {
  const priority = active.priority;
  return h.div.class("r-filters").children(
    searchInput(h, {
      query: m.query,
      choices: filters,
      kind: "foods",
      caret: m.caret,
      onChange: (query, caret) => M.Search({ query, caret }),
    }),
    h.select
      .attr("aria-label", t.foodPriority[m.language])
      .value(priority)
      .on("change", ({ value }) => changedSearch(changePriority(m.query, value)))
      .children(
        Object.entries(priorities).map(([v, name]) =>
          h.option
            .attr("value", v)
            .children(display(name, m.language) + (v === priority ? " (" + count + ")" : "")),
        ),
      ),
  );
}
// Default view: one card per grouped food, in the morning ranking order.
function grid(h: H, m: State, state: CurrentState, active: RescueSearch) {
  const l = m.language;
  const { groups, first } = state;
  const searching = m.query.trim() !== "";
  return h.section
    .class("r-browse")
    .attr("aria-labelledby", "r-foods-head")
    .children(
      h.div.class("r-toolbar").children(filterBar(h, m, groups.length, active)),
      h.div
        .class("r-grid-head")
        .children(
          h.h2.attr("id", "r-foods-head").children(t.foodsHeading[l](groups.length)),
          h.small(t.gridNote[l]),
        ),
      groups.length
        ? h.ul
            .class("r-cards")
            .children(
              groups.map((g) =>
                h.li
                  .key(g.id)
                  .children(
                    groupCard(h, g, cardFor(m, g, active), M.Pick({ pid: g.id }), g === first, l),
                  ),
              ),
            )
        : h.div.class("r-panel r-empty").children(
            h.p(t.noMatchingFoods[l]),
            Button(h, {
              children: searching ? t.clearSearch[l] : t.openStaffChecks[l],
              variant: "secondary",
              onPress: changedSearch(searching ? "" : changePriority(m.query, "check")),
            }),
          ),
    );
}

const sentence = (x: string) => x.replace(/\.$/, "");
function suggestionBlock(h: H, m: State, s: Suggestion, choices: Match[], active: RescueSearch) {
  const l = m.language;
  const lot = s.lots[0];
  const c = s.match;
  const when = t.suggestWhen[l](
    day(l, c.event.date, "weekday"),
    (l === "en" ? clockEn : clockEs)(c.event.food_drop_time || c.event.start_time),
  );
  const date =
    label(lot, l) + (lot.basis.startsWith("Category estimate") ? " · " + t.verifyLabel[l] : "");
  const others = choices.length - 1;
  const cold = lot.p.storage !== "Dry";
  const mobile = c.event.distribution_type === "Mobile market";
  const pallets = cold ? c.partner.cold_storage_pallets : c.partner.dry_storage_pallets;
  return h.section
    .class("r-suggest")
    .attr("aria-labelledby", "r-suggest-head")
    .children(
      h.small.class("r-eyebrow").children(t.suggestedOffer[l]),
      h.h3
        .attr("id", "r-suggest-head")
        .children(
          t.suggestHeadline[l](
            t.cases[l](s.cases),
            product(lot, m),
            agency(c, l),
            c.partner.partner_id,
            when,
          ),
        ),
      h.p
        .class("r-why")
        .children(
          [
            date,
            t.earliestPlaceable[l],
            t[c.storageKey][l],
            sentence(t[c.availabilityKey][l]),
          ].join(" · "),
        ),
      h.p
        .class("r-capacity")
        .children(t.capacityNote[l](mobile && !cold ? "" : cold ? "cold" : "dry", pallets ?? "")),
      h.div.class("r-suggest-actions").children(
        Button(h, {
          children: t.reviewOffers[l](1),
          onPress: M.Suggest(),
          disabled: m.busy || active.pending,
        }),
        h.a.class("r-split-link").attr("href", "#r-split").children(t.splitInstead[l]),
      ),
      h.details
        .key(s.food.id + c.id)
        .class("r-about")
        .children(
          h.summary(t.suggestionDetails[l]),
          s.lots.map((x) =>
            h.p(
              x.p.pallet_id +
                " · " +
                x.p.location +
                " · " +
                label(x, l) +
                " · " +
                t.stockEquation[l](
                  x.p.cases_on_hand,
                  x.p.cases_on_open_orders,
                  x.free - x.remaining,
                  x.remaining,
                ),
            ),
          ),
          h.p(
            distribution(c, l) +
              " · " +
              t.households[l](c.event.expected_households) +
              " · " +
              transportNote(c.transportInfo, l),
          ),
          h.p(t.suggestLeft[l](s.food.remaining - s.cases, Math.max(0, others))),
          h.p(t.suggestionRule[l]),
        ),
    );
}
function proposal(m: State, food: Food, choices: Match[]) {
  const requests = choices.flatMap((c) => {
    const amount = m.amounts[c.id];
    if (!amount || Number(amount) === 0) return [];
    const cases = Number(amount);
    const draft = recipient(food.lots[0], c, cases, m.notes[c.id]);
    return [
      {
        matchId: c.id,
        choice: c,
        cases,
        text: draftText(draft),
        language: draft.lang,
        draft,
        approval: approve(draft),
      },
    ];
  });
  const total = requests.reduce((n, r) => n + r.cases, 0);
  let problem = "";
  if (requests.length) {
    try {
      allocate(data, food, m.offers, requests);
    } catch (e) {
      if (!(e instanceof InvalidOffer)) throw e;
      problem = failure(e)[m.language];
    }
  }
  return { requests, total, problem };
}

function changeDraft(m: State, match: string, change: (r: Recipient) => Recipient) {
  const { food, choices } = current(m);
  const c = choices.find((x) => x.id === match);
  // A control for a partner no longer listed changes nothing.
  if (!c) return {};
  const cases = Number(m.amounts[match]);
  const draft = recipient(food.lots[0], c, cases, m.notes[match]);
  return {
    notes: { ...m.notes, [match]: remember(change(draft), cases) },
    checked: false,
    error: blank,
  };
}
function canLeave(m: State) {
  return (
    !Object.values(m.notes).some((n) => Object.keys(n.edits).length) ||
    window.confirm(t.discard[m.language])
  );
}
function destinations(h: H, m: State, food: Food, choices: Match[], active: RescueSearch) {
  const { requests, total, problem } = proposal(m, food, choices);
  const { town, hasTown, query } = active;
  const visible = !hasTown
    ? choices
    : choices.filter((c) =>
        town ? c.partner.town === town : food.lots.some(lotMatcher(query, c.partner.town)),
      );
  const townLabel = town || t.townFilters[m.language];
  const left = food.remaining - total;
  const tomorrow = choices
    .filter((c) => c.event.date !== TODAY)
    .reduce((n, c) => n + Math.max(0, Number(m.amounts[c.id] || 0)), 0);
  const hidden = total - visible.reduce((n, c) => n + Number(m.amounts[c.id] || 0), 0);
  return h.div.class("r-destinations").children(
    h.div.class("r-end").children(
      h.h3
        .attrs({ id: "r-split", tabindex: "-1" })
        .children(t.casesByAgency[m.language](visible.length)),
      Button(h, {
        children: t.mapButton[m.language],
        variant: "secondary",
        "aria-haspopup": "dialog",
        onPress: M.MapOpened(),
      }),
    ),
    hasTown &&
      Button(h, {
        className: "r-town",
        children: townLabel + " ×",
        label: t.clearTown[m.language](townLabel),
        variant: "secondary",
        onPress: locate(m, ""),
      }),
    h.div
      .class("r-allocations")
      .key(food.id + town)
      .children(
        visible.map((c) => {
          const amount = m.amounts[c.id] ?? "";
          const assigned = Math.max(0, Number(amount));
          const max = Math.max(
            0,
            Math.min(
              left + assigned,
              availableFor(food, c) - (c.event.date === TODAY ? 0 : tomorrow - assigned),
            ),
          );
          const name = agency(c, m.language) + " · " + c.partner.partner_id;
          return h.label
            .key(c.id)
            .class("r-allocation")
            .attr("data-assigned", String(Number(amount) > 0))
            .children(
              h.span(
                h.strong(h.span(c.partner.partner_id), " · " + agency(c, m.language)),
                h.small(
                  distribution(c, m.language) +
                    " · " +
                    t.households[m.language](c.event.expected_households),
                ),
                h.small(
                  t[c.storageKey][m.language] +
                    " · " +
                    t[c.availabilityKey][m.language] +
                    (max < left + assigned || assigned > max
                      ? " · " + t.upTo[m.language](max)
                      : ""),
                ),
              ),
              h.input
                .attrs({
                  type: "number",
                  min: "0",
                  max: String(max),
                  step: "1",
                  inputmode: "numeric",
                  placeholder: "0",
                  "aria-label": t.casesFor[m.language](name),
                })
                .value(amount)
                .on("input", ({ value }) => M.Assign({ match: c.id, amount: value })),
            );
        }),
      ),
    h.div.class("r-end").children(
      h.span
        .class("r-total")
        .attr("role", "status")
        .children(
          h.strong(t.allocated[m.language](total)),
          h.small(
            (left < 0 ? t.over[m.language](-left) : t.left[m.language](left)) +
              (hidden > 0
                ? " · " + t.outside[m.language](hidden, town || t.thisFilter[m.language])
                : ""),
          ),
        ),
      Button(h, {
        children: t.reviewOffers[m.language](requests.length),
        onPress: M.Open({ view: "draft" }),
        disabled: m.locked || m.busy || active.pending || !requests.length || !!problem,
      }),
    ),
    problem && h.small.class("r-caution").attr("role", "alert").children(problem),
    h.details
      .class("r-about")
      .children(h.summary(t.rankingQuestion[m.language]), h.p(t.rankingExplanation[m.language])),
  );
}
function draftControls(h: H, m: State, match: string, draft: Recipient) {
  const l = m.language;
  const review = approve(draft);
  return h.div.class("r-language").children(
    h.label(
      t.draftLanguage[l],
      h.select
        .value(draft.lang)
        .on("change", ({ value }) =>
          M.DraftLanguage({ match, language: value === "es" ? "es" : "en" }),
        )
        .children(
          languages.map((lang) =>
            h.option.attrs({ value: lang, lang }).children(languageName[lang]),
          ),
        ),
    ),
    draft.pending
      ? h.div.class("r-end").children(
          h.small.attr("role", "alert").children(t.switchPrompt[l]),
          (["keep", "discard", "cancel"] as const).map((choice) =>
            Button(h, {
              variant: "secondary",
              children: switchLabels[choice][l],
              onPress: M.Resolve({ match, choice }),
            }),
          ),
        )
      : draft.stale.includes(draft.lang)
        ? h.div.class("r-end").children(
            h.small.attr("role", "alert").children(t.stale[l]),
            (["keep", "replace"] as const).map((choice) =>
              Button(h, {
                variant: "secondary",
                children: (choice === "keep" ? t.keep : t.replace)[l],
                onPress: M.Stale({ match, choice }),
              }),
            ),
          )
        : !review.ok
          ? h.small.attr("role", "alert").children(t.invalidDraft[l])
          : review.missing.length > 0 &&
            h.small
              .attr("role", "status")
              .children(t.missing[l] + " · " + review.missing.map((f) => f.value).join(" · ")),
    draft.lang === "es" && h.small(t.spanishReview[l]),
    draft.base[draft.lang].blanks.length > 0 && h.small(t.missingTime[l]),
  );
}
// Claude wording stays beside the staff draft until staff choose it. Hidden
// unless the server reports the feature is configured.
function aiPanel(h: H, m: State, food: Food, match: string, cases: number, draft: Recipient) {
  const l = m.language;
  if (!m.aiAvailable || draft.pending || draft.stale.includes(draft.lang)) return null;
  const note = m.ai[match];
  const live = note && note.key === aiKey(food, match, cases, draft.lang) ? note : undefined;
  const ask = (retry: boolean) =>
    Button(h, {
      children: retry ? t.aiRetry[l] : t.aiSuggest[l],
      variant: "secondary",
      onPress: M.Refine({ match }),
    });
  if (!live || (live.prior !== undefined && draftText(draft) !== live.text))
    return h.div.class("r-ai").children(ask(false));
  if (live.status === "loading")
    return h.div.class("r-ai").children(
      ButtonDecoration(h, h.button.attr("type", "button").attr("aria-disabled", "true"), {
        children: t.aiLoading[l],
        variant: "secondary",
        loading: true,
      }),
    );
  if (live.status === "failed")
    return h.div
      .class("r-ai")
      .children(ask(true), h.small.attr("role", "status").children(t.aiFailed[l]));
  if (live.prior !== undefined)
    return h.div.class("r-ai").children(
      h.small.attr("role", "status").children(t.aiUsed[l] + " " + t.aiSource[l]),
      // Offer a restore only while the text is exactly what Claude suggested,
      // so later staff edits are never replaced.
      draftText(draft) === live.text &&
        Button(h, {
          children: t.aiRestore[l],
          variant: "secondary",
          onPress: M.RestoreDraft({ match }),
        }),
    );
  return h.div
    .class("r-ai r-ai-ready")
    .attr("role", "group")
    .attr("aria-label", t.aiHeading[l])
    .children(
      h.strong(t.aiHeading[l]),
      h.p.class("r-message").attr("lang", draft.lang).children(live.text),
      h.small(t.aiSource[l]),
      h.div.class("r-end").children(
        Button(h, {
          children: t.aiUse[l],
          variant: "secondary",
          onPress: M.UseRefined({ match }),
        }),
        Button(h, { children: t.aiKeep[l], variant: "ghost", onPress: M.KeepDraft({ match }) }),
      ),
    );
}
function compose(h: H, m: State, food: Food, choices: Match[]) {
  const { requests, problem } = proposal(m, food, choices);
  return h.div.class("r-compose").children(
    requests.map((r, i) => {
      const c = r.choice;
      const held = m.offers
        .filter((o) => o.matchId === c.id)
        .reduce((sum, o) => sum + (o.status === "pending" ? o.cases : o.accepted), 0);
      return h.section
        .key(c.id)
        .class("r-draft")
        .attr("data-match", c.id)
        .children(
          h.h3
            .attrs(i === 0 ? { tabindex: "-1", "data-focus": "" } : {})
            .children(agency(c, m.language) + " · " + t.cases[m.language](r.cases)),
          h.small(c.partner.partner_id + " · " + distribution(c, m.language)),
          held > 0 && h.small(t.alreadyHeld[m.language](t.cases[m.language](held))),
          h.p.class("r-sub").children(transportNote(c.transportInfo, m.language)),
          draftControls(h, m, c.id, r.draft),
          h.label(
            c.event.distribution_type === "Mobile market"
              ? t.messageTransportation[m.language]
              : t.messagePartner[m.language](c.partner.partner_id),
            h.textarea
              .attrs({ rows: "5", lang: r.language })
              .value(r.text)
              .on("input", ({ value }) => M.Edit({ match: c.id, note: value })),
          ),
          c.event.distribution_type !== "Mobile market" &&
            aiPanel(h, m, food, c.id, r.cases, r.draft),
        );
    }),
    confirmBox(h, m, t.verifyOffers[m.language]),
    h.div.class("r-end").children(
      Button(h, {
        children: t.backToAgencies[m.language],
        onPress: M.Open({ view: "list" }),
        variant: "secondary",
      }),
      primary(
        h,
        t.approveOffers[m.language](requests.length),
        m.locked ||
          m.busy ||
          !!problem ||
          !requests.length ||
          !m.checked ||
          requests.some((r) => !r.approval.ok),
      ),
    ),
    h.small(t.localOnly[m.language]),
  );
}
const allocationKey = (food: Food) => food.lots.map((l) => l.p.pallet_id).join(",");
function focusPanel(h: H, model: State, food: Food, state: CurrentState, active: RescueSearch) {
  const l = model.language;
  const { groups, choices } = state;
  // Transient input such as "to" on the way to "town:" can hide a food.
  // Never apply its allocations to another selection.
  const m =
    model.assignedFood && allocationKey(food) !== model.assignedFood
      ? { ...model, amounts: {}, notes: {} }
      : model;
  const assigned = Object.values(m.amounts).some((a) => Number(a || 0) !== 0);
  const s = m.view === "list" && !assigned ? suggestionFor(m, food, active) : undefined;
  return h.div.class("r-focus").children(
    h.div.class("r-focus-bar").children(
      Button(h, {
        className: "r-back",
        children: "← " + t.backToFoods[l],
        label: t.backToFoods[l] + " (" + groups.length + ")",
        variant: "secondary",
        onPress: M.Back(),
      }),
    ),
    h.article
      .class("r-panel r-focus-panel")
      .children(
        groupHeader(h, food, false, l, { focusable: m.view === "list" }),
        !food.remaining
          ? h.p.class("r-caution").children(t.reviewRequired[l])
          : !choices.length
            ? h.p(t.noCandidates[l])
            : m.view === "draft"
              ? compose(h, m, food, choices)
              : [
                  s && suggestionBlock(h, m, s, choices, active),
                  destinations(h, m, food, choices, active),
                ],
      ),
  );
}
function record(h: H, m: State, offer: Offer) {
  const found = pair(offer);
  if (!found) return undefined;
  const { lot, candidate: c } = found;
  const pending = offer.status === "pending";
  return h.article.class("r-panel r-record").children(
    h.div.class("r-status").children(
      Badge(h, {
        children: status[offer.status][m.language],
        color: statusColors[offer.status],
        variant: "dot",
      }),
      lot.p.category && categoryLink(h, lot.p.category, { language: m.language }),
    ),
    h.h2(foodLink(h, lot.p.item_code, product(lot, m)), " · " + t.offered[m.language](offer.cases)),
    h.h3(agency(c, m.language) + " · " + c.partner.partner_id),
    h.p(distribution(c, m.language)),
    pending
      ? h.div.class("r-compose").children(
          h.p
            .class("r-message")
            .attr("lang", offer.language ?? "en")
            .children(offer.text),
          Button(h, {
            children: t.copyApproved[m.language],
            onPress: M.Copy(),
            variant: "secondary",
          }),
          h.small(t.sendManually[m.language]),
          h.h3(t.partnerReply[m.language]),
          caseField(h, m, t.casesAccepted[m.language], offer.cases, 0),
          h.small(t.declineHelp[m.language]),
          primary(
            h,
            m.amount === "0" ? t.recordDecline[m.language] : t.recordReply[m.language],
            m.locked || m.busy || !valid(m, offer.cases, 0),
          ),
        )
      : offer.status === "accepted"
        ? h.div.class("r-compose").children(
            h.h3(t.accepted[m.language](offer.accepted)),
            h.p(transportNote(c.transportInfo, m.language)),
            h.label(
              t.confirmedTransport[m.language],
              h.input
                .attrs({
                  type: "text",
                  placeholder: t.transportPlaceholder[m.language],
                  maxlength: "160",
                })
                .value(m.transport)
                .on("input", ({ value }) => M.Transport({ transport: value })),
            ),
            confirmBox(h, m, t.verifyRelease[m.language]),
            primary(
              h,
              t.addToSheet[m.language],
              m.locked || m.busy || !m.checked || !m.transport.trim(),
            ),
          )
        : offer.status === "ready"
          ? h.div.class("r-compose").children(
              h.p(t.confirmed[m.language](offer.accepted, offer.transport)),
              Button(h, {
                children: t.viewSheet[m.language],
                disabled: m.locked,
                onPress: M.Open({ view: "sheet" }),
              }),
            )
          : h.p.class("r-sub").children(t.casesReleased[m.language]),
  );
}
function history(h: H, m: State, ordered: readonly Offer[]) {
  const selected = entry(m);
  if (!selected)
    return h.article.class("r-panel").children(
      h.h2(t.noOffers[m.language]),
      Button(h, {
        children: t.chooseFood[m.language],
        onPress: M.Open({ view: "list" }),
        variant: "secondary",
      }),
    );
  return h.div.class("r-grid").children(
    h.aside.class("r-list r-history").children(
      ordered.flatMap((o) => {
        const found = pair(o);
        if (!found) return [];
        const { lot, candidate } = found;
        const amount = t.cases[m.language](o.status === "pending" ? o.cases : o.accepted);
        return h.div
          .key(o.id)
          .class("r-row")
          .attr("aria-current", o === selected ? "true" : "false")
          .on("click", M.Inspect({ offerId: o.id }))
          .children(
            thumbLink(h, lot, true, m.language),
            h.span(
              h.strong(foodLink(h, lot.p.item_code, product(lot, m), { stopRow: true })),
              h.small(agency(candidate, m.language) + " · " + candidate.partner.partner_id),
              h.small(status[o.status][m.language]),
            ),
            Button(h, {
              className: "r-count",
              variant: "tertiary",
              size: "compact",
              label: t.inspectOffer[m.language](
                product(lot, m),
                agency(candidate, m.language),
                amount,
              ),
              onPress: M.Inspect({ offerId: o.id }),
              children: amount,
            }),
          );
      }),
    ),
    record(h, m, selected),
  );
}
function sheet(h: H, m: State, ready: readonly Offer[]) {
  return h.article.class("r-panel r-sheet").children(
    h.div
      .class("r-end")
      .children(
        h.h2(t.warehouseSheet[m.language]),
        Button(h, { children: t.printSheet[m.language], onPress: M.Print() }),
      ),
    h.p(t.sheetSnapshot[m.language]),
    h.p(t.sheetInstructions[m.language]),
    ready.flatMap((o) => {
      const c = pair(o)?.candidate;
      if (!c) return [];
      return heldPicks(o).flatMap(({ palletId, cases }) => {
        const l = lotsById.get(palletId);
        if (!l) return [];
        return h.section(
          h.h3(
            l.p.location + " · ",
            foodLink(h, l.p.item_code, product(l, m)),
            " · " + t.cases[m.language](cases),
          ),
          h.p(
            palletId + " · " + display(l.p.storage, m.language),
            l.p.category ? [" · ", categoryLink(h, l.p.category, { language: m.language })] : "",
            " · " + label(l, m.language),
          ),
          h.p(
            agency(c, m.language) +
              " · " +
              c.partner.partner_id +
              " · " +
              distribution(c, m.language),
          ),
          h.p(t.sheetTransport[m.language](o.transport)),
          h.p(t.sheetSignoff[m.language]),
        );
      });
    }),
  );
}
export const Rescue = Html.component({
  name: "Rescue",
  props: S.Struct({
    query: S.String,
    language: LanguageSchema,
    offers: Model.fields.offers,
    locked: S.Boolean,
    // A food this tab had open before a reload, if it is still visible.
    focus: S.optionalKey(S.String),
  }),
  model: Model,
  message: M,
  events: Event,
}).make({
  init: ($) => {
    const base: State = {
      ...fields,
      language: $.props.language,
      offers: $.props.offers,
      view: "list" as const,
      pid: "",
      offerId: "",
      query: $.props.query,
      caret: -1,
      locked: $.props.locked,
      busy: false,
      focus: false,
      aiAvailable: false,
    };
    // Reopen the food this tab had open, or the only food a shared search
    // (such as a /food page link) points to. Otherwise start on the grid.
    const { groups } = current(base);
    const reopen = $.props.focus;
    const pid =
      reopen !== undefined && groups.some((f) => f.id === reopen)
        ? reopen
        : base.query && groups.length === 1
          ? groups[0].id
          : "";
    return { ...base, pid, focus: pid !== "" };
  },
  update: {
    Language: ($, { language }) => $.evolve({ language }),
    DraftLanguage: ($, { match, language }) =>
      $.evolve(changeDraft($.model, match, (r) => choose(r, language))),
    Resolve: ($, { match, choice }) =>
      $.evolve(changeDraft($.model, match, (r) => resolve(r, choice))),
    Stale: ($, { match, choice }) =>
      $.evolve(changeDraft($.model, match, (r) => settleStale(r, choice))),
    Open: ($, { view }) =>
      (view === "sheet" && $.model.locked) ||
      (view !== "draft" && view !== "list" && !canLeave($.model))
        ? $
        : $.evolve({
            ...(view === "draft" || (view === "list" && $.model.view === "draft")
              ? { checked: false, error: blank, notice: blank }
              : fields),
            // Back from review shows the agency split the staff member was
            // editing; the morning list from offers or the sheet is the grid.
            ...Matcher.value(view).pipe(
              Matcher.when("draft", () => ({ focus: true, pid: current($.model).food?.id ?? "" })),
              Matcher.when("list", () => ({ focus: $.model.view === "draft" })),
              Matcher.orElse(() => ({})),
            ),
            view,
          }),
    Suggest: ($) => {
      const m = $.model;
      const s = suggestionFor(m, focused(m));
      if (!s || m.busy || !canLeave(m)) return $;
      return $.evolve({
        ...fields,
        pid: s.food.id,
        focus: true,
        assignedFood: allocationKey(s.food),
        amounts: { [s.match.id]: String(s.cases) },
        view: "draft",
      }).emit(Event.Focus());
    },
    // The grid keeps the split and drafts, so reopening the food resumes them;
    // choosing a different food asks before discarding edited drafts.
    Back: ($) => {
      const m = $.model;
      const pid = focused(m)?.id ?? m.pid;
      return $.evolve({ focus: false, view: "list", checked: false, error: blank }).emit(
        Event.Back({ pid }),
      );
    },
    AiReady: ($, { available }) => $.evolve({ aiAvailable: available }),
    Refine: ($, { match }) => {
      const m = $.model;
      const live = m.aiAvailable ? aiRequest(m, match) : undefined;
      if (!live || (m.ai[match]?.key === live.key && m.ai[match].status === "loading")) return $;
      return $.evolve({
        ai: { ...m.ai, [match]: { key: live.key, status: "loading", text: "" } },
      }).emit(
        Event.Refine({
          match,
          key: live.key,
          palletIds: live.food.lots.map((l) => l.p.pallet_id),
          cases: live.request.cases,
          language: live.request.draft.lang,
        }),
      );
    },
    Refined: ($, { match, key: asked, text }) => {
      const m = $.model;
      const note = m.ai[match];
      // Drop replies for an older request, selection, quantity or language.
      if (note?.key !== asked || note.status !== "loading" || aiRequest(m, match)?.key !== asked)
        return $;
      const result = text.trim() ? ("ready" as const) : ("failed" as const);
      return $.evolve({ ai: { ...m.ai, [match]: { key: asked, status: result, text } } });
    },
    UseRefined: ($, { match }) => {
      const m = $.model;
      const note = m.ai[match];
      const live = aiRequest(m, match);
      if (!note || note.status !== "ready" || note.prior !== undefined || live?.key !== note.key)
        return $;
      return $.evolve({
        ...changeDraft(m, match, (r) => edit(r, note.text)),
        ai: { ...m.ai, [match]: { ...note, prior: draftText(live.request.draft) } },
      });
    },
    KeepDraft: ($, { match }) => {
      const { [match]: _, ...ai } = $.model.ai;
      return $.evolve({ ai });
    },
    RestoreDraft: ($, { match }) => {
      const m = $.model;
      const note = m.ai[match];
      const prior = note?.prior;
      const live = aiRequest(m, match);
      if (prior === undefined || !live || draftText(live.request.draft) !== note.text) return $;
      const { [match]: _, ...ai } = m.ai;
      return $.evolve({ ...changeDraft(m, match, (r) => edit(r, prior)), ai });
    },
    Pick: ($, { pid }) => {
      const m = $.model;
      const state = current(m);
      const food = state.groups.find((f) => f.id === pid);
      if (!food || focused(m, state)?.id === pid) return $;
      const keep = m.assignedFood === allocationKey(food);
      if (!keep && !canLeave(m)) return $;
      return $.evolve({ ...(keep ? {} : fields), pid, focus: true, view: "list" }).emit(
        Event.Focus(),
      );
    },
    MapOpened: ($) => $.emit(Event.MapOpened()),
    Assign: ($, { match, amount }) => {
      const assignedFood = allocationKey(current($.model).food);
      const same = assignedFood === $.model.assignedFood;
      const notes = { ...(same && $.model.notes) };
      if (!same && !canLeave($.model)) return $;
      return $.evolve({
        assignedFood,
        amounts: { ...(same && $.model.amounts), [match]: amount },
        notes,
        checked: false,
        error: blank,
        notice: blank,
      });
    },
    Search: ($, { query, caret }) => {
      if (query === $.model.query) {
        if (caret === $.model.caret || !query.trim()) return $;
        const before = searchState(query, filters, $.model.caret, $.model.language);
        if (!before.problem && !before.pending) return $;
        const after = searchState(query, filters, caret, $.model.language);
        if (
          before.query === after.query &&
          before.problem === after.problem &&
          before.pending === after.pending
        )
          return $;
        return $.evolve({ caret });
      }
      const pid = $.model.pid || current($.model).food?.id || "";
      // A focused food stays open (with its amounts) while it is still in
      // the results, for example after choosing a town on the map.
      const next = { ...$.model, query, caret, pid };
      const focus =
        ($.model.focus || $.model.view === "draft") &&
        current(next).groups.some((f) => f.id === pid);
      return $.evolve({
        view: "list",
        query,
        caret,
        pid,
        focus,
        checked: false,
        error: blank,
        notice: blank,
      }).emit(Event.Query({ query, typing: caret >= 0 }));
    },
    Quantity: ($, { amount }) => $.evolve({ amount, checked: false, error: blank }),
    Edit: ($, { match, note }) => $.evolve(changeDraft($.model, match, (r) => edit(r, note))),
    Check: ($) => $.evolve({ checked: !$.model.checked }),
    Transport: ($, { transport }) => $.evolve({ transport, checked: false }),
    Inspect: ($, { offerId }) =>
      !canLeave($.model) ? $ : $.evolve({ ...fields, offerId, view: "history" }),
    Save: ($) => ($.model.locked || $.model.busy ? $ : $.evolve({ busy: true }).emit(Event.Save())),
    Print: ($) => ($.model.locked || $.model.view !== "sheet" ? $ : $.emit(Event.Print())),
    Copy: ($) => $.emit(Event.Copy()),
    Reset: ($) => $.emit(Event.Reset()),
    Blocked: ($) =>
      $.evolve({
        locked: true,
        busy: false,
        view: $.model.view === "sheet" ? "history" : $.model.view,
      }),
    Failed: ($, { error }) => $.evolve({ busy: false, error, notice: blank }),
    Message: ($, { notice }) => $.evolve({ notice, error: blank }),
    Sync: ($, { offers }) => {
      const m = $.model;
      const old = entry(m);
      const selected = offers.find((o) => o.id === old?.id);
      const keep = m.view === "history" && old && selected && sameOffers([old], [selected]);
      return $.evolve({
        ...(keep ? {} : fields),
        offers,
        locked: false,
        busy: false,
        notice: t.offersChanged,
        error: blank,
        offerId: m.view === "history" && selected ? selected.id : "",
        view: m.view === "history" && selected ? "history" : "list",
      });
    },
    Reload: ($, { offers, offerId, notice }) =>
      $.evolve({
        ...fields,
        offers,
        offerId,
        notice,
        view: offerId ? "history" : "list",
        focus: false,
        locked: false,
        busy: false,
      }),
  },
  view: (h, m) => {
    if (m.offers.some((o) => !pair(o) || o.picks?.some((pick) => !lotsById.has(pick.palletId))))
      return h.div.attr("role", "alert").class("r-caution").children(t.readOnly[m.language]);
    const ready = m.offers.filter((o) => o.status === "ready");
    const queue = offerQueue(data, m.offers);
    const active = m.view === "list" || m.view === "draft" ? searchFor(m) : undefined;
    const state = active ? current(m, active) : undefined;
    const focusedFood = state ? focused(m, state) : undefined;
    return h.div.class("r-desk").children(
      h.div.class("r-top").children(
        h.div(h.h1(t.morningRescue[m.language]), h.small(t.snapshot[m.language])),
        h.div.class("r-tools").children(
          m.view !== "list" &&
            m.view !== "draft" &&
            Button(h, {
              children: t.morningList[m.language],
              onPress: M.Open({ view: "list" }),
              variant: "secondary",
            }),
          m.view !== "history" &&
            m.offers.length > 0 &&
            Button(h, {
              children: t.offersCount[m.language](m.offers.length),
              onPress: queue.history.length
                ? M.Inspect({ offerId: queue.history[0].id })
                : M.Open({ view: "history" }),
              variant: "secondary",
            }),
          m.view !== "sheet" &&
            ready.length > 0 &&
            Button(h, {
              children: t.sheetCount[m.language](ready.length),
              disabled: m.locked || !ready.length,
              onPress: M.Open({ view: "sheet" }),
              variant: "secondary",
            }),
        ),
      ),
      h.div.attr("role", "status").class("r-notice").children(m.notice[m.language]),
      m.locked && h.div.attr("role", "alert").class("r-caution").children(t.readOnly[m.language]),
      m.error[m.language] &&
        h.div.attr("role", "alert").class("r-caution").children(m.error[m.language]),
      m.view === "list" &&
        !focusedFood &&
        (queue.transport.length > 0 || queue.reply.length > 0) &&
        h.nav
          .class("r-followups")
          .attr("aria-label", t.openOffers[m.language])
          .children(
            queue.transport.length > 0 &&
              Button(h, {
                children: t.transportCount[m.language](queue.transport.length),
                onPress: M.Inspect({ offerId: queue.transport[0].id }),
                variant: "secondary",
              }),
            queue.reply.length > 0 &&
              Button(h, {
                children: t.replyCount[m.language](queue.reply.length),
                onPress: M.Inspect({ offerId: queue.reply[0].id }),
                variant: "secondary",
              }),
          ),
      // The list and draft views have a search state; history and sheet do not.
      state && active
        ? focusedFood
          ? focusPanel(h, m, focusedFood, state, active)
          : grid(h, m, state, active)
        : m.view === "history"
          ? history(h, m, queue.history)
          : sheet(h, m, ready),
      h.footer(
        t.footer[m.language],
        Button(h, { children: t.resetDemo[m.language], onPress: M.Reset(), variant: "ghost" }),
      ),
    );
  },
});
function save(m: State) {
  if (m.view === "draft") {
    const { food, choices } = current(m);
    const { requests } = proposal(m, food, choices);
    if (requests.some((r) => !r.approval.ok) || allocationKey(food) !== m.assignedFood)
      throw new InvalidOffer({ message: t.reviewMessages.en, problem: { code: "reviewMessages" } });
    return transition(data, m.offers, {
      type: "approveBatch",
      palletIds: food.lots.map((l) => l.p.pallet_id),
      requests,
      checked: m.checked,
    });
  }
  const o = entry(m);
  if (!o) throw new InvalidOffer({ message: t.offerMissing.en, problem: { code: "offerMissing" } });
  return transition(
    data,
    m.offers,
    o.status === "pending"
      ? { type: "reply", id: o.id, accepted: Number(m.amount) }
      : { type: "handoff", id: o.id, transport: m.transport, checked: m.checked },
  );
}
const sameOffers = S.toEquivalence(Model.fields.offers);
// Both codecs throw like JSON.parse and JSON.stringify; callers catch and lock.
const parseStored = S.decodeUnknownSync(S.fromJsonString(S.Unknown));
const encodeOffers = S.encodeSync(S.fromJsonString(S.Array(OfferSchema)));
const read = () => restore(data, parseStored(localStorage.getItem(key) ?? "[]"));
// Per-tab convenience only: the open food survives a reload of this tab.
const focusKey = key + ".focus";
function readFocus() {
  try {
    // Only a reload or Back/Forward resumes; a fresh visit starts on the grid.
    const nav = performance.getEntriesByType("navigation")[0];
    if (!(nav instanceof PerformanceNavigationTiming)) return "";
    if (nav.type !== "reload" && nav.type !== "back_forward") return "";
    return sessionStorage.getItem(focusKey) ?? "";
  } catch {
    return "";
  }
}
function focusTarget() {
  // The pressed card or button leaves the page; land on the food's
  // heading, or the first draft under review.
  requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>("#rescue [data-focus]");
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
  });
}
function writeFocus(pid: string) {
  try {
    if (pid) sessionStorage.setItem(focusKey, pid);
    else sessionStorage.removeItem(focusKey);
  } catch {
    // Storage can be blocked; the grid still works.
  }
}
if (typeof document !== "undefined")
  Effect.gen(function* () {
    // Unreadable storage opens the desk read-only with no offers.
    const { offers, locked } = yield* Effect.try({
      try: () => read(),
      catch: (cause) =>
        cause instanceof InvalidOffer
          ? cause
          : new InvalidOffer({ message: t.invalidFormat.en, problem: { code: "invalidFormat" } }),
    }).pipe(
      Effect.match({
        onFailure: () => ({ offers: [], locked: true }),
        onSuccess: (restored) => ({ offers: restored, locked: false }),
      }),
    );
    const host = document.getElementById("rescue");
    if (!host) return;
    const root = yield* BrowserHost.mountEffect(
      Rescue,
      { offers, locked, query: readSearch(), language: currentLanguage(), focus: readFocus() },
      host,
      { head: false, onEmit: (event) => void handle(event) },
    );
    // Aborted when the scope closes, which removes every listener below.
    const signal = yield* Effect.abortSignal;
    window.addEventListener(
      "beforeunload",
      (event) => {
        if (Object.values(root.model()?.notes ?? {}).some((n) => Object.keys(n.edits).length)) {
          event.preventDefault();
          event.returnValue = true;
        }
      },
      { signal },
    );
    window.addEventListener(
      "pagehide",
      () => {
        const m = root.model();
        writeFocus(m ? (focused(m)?.id ?? "") : "");
      },
      { signal },
    );
    // Remember where the grid was scrolled so Back returns to the same card.
    let gridScroll = 0;
    window.addEventListener(
      "scroll",
      () => {
        if (document.querySelector("#rescue .r-cards")) gridScroll = window.scrollY;
      },
      { passive: true, signal },
    );
    // Opening a card records the position before the grid is replaced.
    document.addEventListener(
      "click",
      (event) => {
        if (event.target instanceof Element && event.target.closest("#rescue .r-card"))
          gridScroll = window.scrollY;
      },
      { capture: true, signal },
    );
    const stopLanguage = observeLanguage((language) => root.send(M.Language({ language })));
    void rescueAiAvailable().then(
      (available) => available && !signal.aborted && root.send(M.AiReady({ available })),
    );
    signal.addEventListener("abort", stopLanguage);
    const writeSearch = searchHistory((query) => {
      document.querySelector<HTMLDialogElement>("dialog.partner-dialog")?.close();
      root.send(changedSearch(query));
    }, signal);
    document.addEventListener(
      "keydown",
      (e) => {
        if (
          e.key === "Escape" &&
          !e.defaultPrevented &&
          !e.isComposing &&
          e.target instanceof HTMLElement &&
          e.target.matches("rich-input")
        ) {
          e.preventDefault();
          root.send(changedSearch(""));
          e.target.blur();
        }
      },
      { signal },
    );
    function sync() {
      try {
        const latest = read();
        const m = root.model();
        if (!m) return;
        if (!canLeave(m)) {
          root.send(M.Failed({ error: t.offersChanged }));
          return;
        }
        root.send(M.Sync({ offers: latest }));
      } catch {
        root.send(M.Blocked());
      }
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) sync();
    };
    yield* Effect.acquireRelease(
      Effect.sync(() => window.addEventListener("storage", onStorage)),
      () => Effect.sync(() => window.removeEventListener("storage", onStorage)),
    );
    function returnToGrid(pid: string) {
      // Return to the same scroll position and the card that was opened.
      requestAnimationFrame(() => {
        window.scrollTo(0, gridScroll);
        document
          .querySelector<HTMLElement>(
            `#rescue .r-card[data-food="${CSS.escape(pid)}"] .r-card-open`,
          )
          ?.focus({ preventScroll: true });
      });
    }
    async function refine(event: typeof Event.cases.Refine.Type) {
      // Only selection IDs, the case count and the draft language leave
      // the browser. Staff text is never sent.
      const text = await refineRescueDraft({
        palletIds: event.palletIds,
        matchId: event.match,
        cases: event.cases,
        language: event.language,
      });
      // Follow the loading button only if staff have not moved to another control.
      const panel = document.activeElement?.closest<HTMLElement>(".r-ai");
      const follow = panel?.closest<HTMLElement>(".r-draft")?.dataset.match === event.match;
      root.send(M.Refined({ match: event.match, key: event.key, text: text ?? "" }));
      if (follow && panel)
        requestAnimationFrame(() => {
          if (document.activeElement === document.body)
            panel.querySelector<HTMLButtonElement>("button")?.focus();
        });
    }
    function openMap(m: State) {
      const { town } = searchFor(m);
      const { choices } = current(m);
      const dialog = document.createElement("dialog");
      dialog.className = "partner-dialog";
      dialog.setAttribute("aria-labelledby", "partner-heading");
      const heading = document.createElement("h2");
      heading.id = "partner-heading";

      const actions = document.createElement("div");
      actions.className = "dialog-actions";
      const close = document.createElement("button");
      close.className = "btn";

      close.autofocus = true;
      close.addEventListener("click", () => dialog.close());
      const clear = document.createElement("button");
      const stop = observeLanguage((l) => {
        heading.textContent = t.filterByTown[l];
        close.textContent = t.closeDialog[l];
        clear.textContent = t.clearTownFilter[l];
      });
      if (searchFor(m).hasTown) {
        clear.className = "btn";

        clear.addEventListener("click", () => {
          dialog.close();
          root.send(locate(m, ""));
        });
        actions.append(clear);
      }
      actions.append(close);
      dialog.append(
        heading,
        partnerMap(
          choices.map((c) => c.partner),
          town,
          (name) => {
            dialog.close();
            root.send(locate(m, name));
          },
        ),
        actions,
      );
      dialog.addEventListener(
        "close",
        () => {
          stop();
          dialog.remove();
        },
        { once: true },
      );
      document.body.append(dialog);
      dialog.showModal();
    }
    async function copy(m: State) {
      const offer = entry(m);
      // The clipboard can be missing (insecure context) or refuse the write.
      let copied = false;
      try {
        if (offer) {
          await navigator.clipboard.writeText(offer.text);
          copied = true;
        }
      } catch {
        copied = false;
      }
      root.send(copied ? M.Message({ notice: t.copied }) : M.Failed({ error: t.copyUnavailable }));
    }
    async function commit(m: State, kind: "Save" | "Reset") {
      if (kind === "Reset" && (!canLeave(m) || !window.confirm(t.confirmReset[m.language]))) return;
      if (
        kind === "Save" &&
        m.view === "draft" &&
        Object.entries(m.notes).some(([id, n]) =>
          Object.keys(n.edits).some((lang) => lang !== n.lang || !Number(m.amounts[id])),
        ) &&
        !window.confirm(t.unused[m.language])
      ) {
        root.send(M.Failed({ error: blank }));
        return;
      }
      function persist() {
        // A pending lock may outlive the form it was requested for. A staff
        // language switch alone never changes what was reviewed.
        const active = root.model();
        if (
          kind === "Save" &&
          (!active ||
            !active.busy ||
            active.view !== m.view ||
            active.offerId !== m.offerId ||
            active.assignedFood !== m.assignedFood ||
            active.amounts !== m.amounts ||
            active.notes !== m.notes ||
            active.checked !== m.checked ||
            active.amount !== m.amount ||
            active.transport !== m.transport)
        ) {
          root.send(M.Failed({ error: t.saveFailed }));
          return;
        }
        let next: Offer[];
        try {
          next = kind === "Reset" ? [] : save(m);
        } catch (e) {
          root.send(M.Failed({ error: failure(e) }));
          return;
        }
        try {
          if (kind === "Reset") {
            localStorage.removeItem(key);
            root.send(M.Reload({ offers: [], offerId: "", notice: t.demoReset }));
            return;
          }
          if (!sameOffers(read(), m.offers)) {
            sync();
            return;
          }

          const selectedId = entry(m)?.id;
          const updated =
            m.view === "draft" ? next.at(m.offers.length) : next.find((o) => o.id === selectedId);
          if (!updated) {
            root.send(M.Blocked());
            return;
          }
          localStorage.setItem(key, encodeOffers(next));
          root.send(
            M.Reload({
              offers: next,
              offerId: updated.id,
              notice: Matcher.value(updated.status).pipe(
                Matcher.when("pending", () => ({
                  en: t.approvedLocally.en(next.length - m.offers.length),
                  es: t.approvedLocally.es(next.length - m.offers.length),
                })),
                Matcher.when("ready", () => t.sheetAdded),
                Matcher.orElse(() => t.replyRecorded),
              ),
            }),
          );
        } catch {
          root.send(M.Blocked());
        }
      }
      if (navigator.locks) await navigator.locks.request(key, persist);
      else persist();
    }
    async function handle(event: typeof Event.Type) {
      const m = root.model();
      if (!m) return;
      try {
        await Event.match(event, {
          Query: (e) => writeSearch(e.query, e.typing),
          Focus: focusTarget,
          Back: (e) => returnToGrid(e.pid),
          Refine: refine,
          MapOpened: () => openMap(m),
          Print: () => window.print(),
          Copy: () => copy(m),
          Reset: () => commit(m, "Reset"),
          Save: () => commit(m, "Save"),
        });
      } catch (e) {
        root.send(M.Failed({ error: failure(e) }));
      }
    }
    return yield* Effect.never;
  }).pipe(Effect.scoped, Effect.runFork);
