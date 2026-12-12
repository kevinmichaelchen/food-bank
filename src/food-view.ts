import { observeLanguage, type Language } from "./i18n/language.ts";
import { discovery as copy } from "./i18n/discovery.ts";
import { discoveryLanguage, labelFor, productLabel } from "./i18n/search.ts";
import { Effect, Schema as S } from "effect";
import { UiSchema } from "effect/ui";
import { BrowserHost, Html } from "effect/ui/html";
import { rescueStorageKey } from "./attention.ts";
import { rescue } from "./i18n/rescue.ts";
import { transportNote, restore, OfferSchema, type Offer } from "./rescue.ts";
import {
  TODAY,
  categories,
  category,
  categoryHref,
  item,
  itemHref,
  priorityLabel,
  selection,
  type Column,
  type FoodData,
  type Item,
  type LineSummary,
  ordersSearch,
} from "./food.ts";

declare const HOUSTON: FoodData;

const displayName = (it: Pick<Item, "code" | "name" | "original" | "storage">, lang: Language) =>
  productLabel(it.code, it.original, it.storage, it.name, lang);

export const FoodMessage = UiSchema.TaggedEnum({
  LanguageChanged: { language: S.Literals(["en", "es"]) },
  Reload: { local: S.Array(OfferSchema), locked: S.Boolean },
});
type H = Html.H<typeof FoodMessage.Type>;

const link = (h: H, href: string, text: string, label?: string) =>
  h.a
    .class("food-action")
    .attrs(label ? { href, "aria-label": label } : { href })
    .children(text);
const foodLink = (h: H, href: string, text: string) =>
  h.a.class("food-link").attr("href", href).children(text);
// A keyboard user can scroll a wide table on a phone.
const scroll = (h: H, lang: Language) =>
  h.div
    .class("food-scroll")
    .attrs({ tabindex: "0", role: "region", "aria-label": copy.scrollableTable[lang] });
const sourceNote = (h: H, text: string) => h.p.class("food-source").children(text);

function quantity(c: Column, lang: Language) {
  return copy.quantity[lang](c.cases, c.blank);
}
const cell = (v: string) => (v === "" ? "—" : v);

const offerStatus = {
  pending: copy.pending,
  accepted: copy.acceptedStatus,
  ready: copy.ready,
  declined: copy.declined,
};

function index(data: FoodData, h: H, lang: Language, heading: string, note?: string) {
  return h.section
    .class("food-panel")
    .children(
      h.h2(heading),
      note && h.p(note),
      h.ul
        .class("food-index")
        .children(
          categories(data).map(({ value, items }) =>
            h.li(
              foodLink(h, categoryHref(value), labelFor(value, lang)),
              " · " + copy.itemCodeCount[lang](items),
            ),
          ),
        ),
      sourceNote(h, copy.categorySource[lang]),
    );
}

function linesTable(h: H, lang: Language, caption: string, lines: LineSummary["lines"]) {
  return scroll(h, lang).children(
    h.table
      .class("food-table")
      .children(
        h.caption(caption),
        h.thead(
          h.tr(
            h.th.attr("scope", "col").children(copy.order[lang]),
            h.th.attr("scope", "col").children(copy.agency[lang]),
            h.th.attr("scope", "col").children(copy.requested[lang]),
            h.th.attr("scope", "col").children(copy.exportStatus[lang]),
            h.th.attr("scope", "col").class("num").children(copy.ordered[lang]),
            h.th.attr("scope", "col").class("num").children(copy.released[lang]),
            h.th.attr("scope", "col").class("num").children(copy.picked[lang]),
            h.th.attr("scope", "col").children(copy.lineResult[lang]),
          ),
        ),
        h.tbody(
          lines.map((l) =>
            h.tr(
              h.th
                .attr("scope", "row")
                .children(
                  link(
                    h,
                    ordersSearch(["order", l.order]),
                    l.order,
                    copy.reviewOrder[lang](l.order),
                  ),
                ),
              h.td(l.partner),
              h.td(l.date + " · " + l.mode),
              h.td(l.status),
              h.td.class("num").children(cell(l.ordered)),
              h.td.class("num").children(cell(l.released)),
              h.td.class("num").children(cell(l.picked)),
              h.td(l.result ? l.result + (l.reason ? " · " + l.reason : "") : "—"),
            ),
          ),
        ),
      ),
  );
}

function stages(h: H, lang: Language, s: LineSummary) {
  return h.dl
    .class("food-facts")
    .children(
      h.div(h.dt(copy.ordered[lang]), h.dd(quantity(s.ordered, lang))),
      h.div(h.dt(copy.released[lang]), h.dd(quantity(s.released, lang))),
      h.div(h.dt(copy.picked[lang]), h.dd(quantity(s.picked, lang))),
    );
}

function destination(h: H, lang: Language, it: Item, d: Item["destinations"][number]) {
  return h.li
    .class("food-destination")
    .children(
      h.h3(copy.destination[lang](d.partner, labelFor(d.type, lang), d.town)),
      h.p(
        [labelFor(d.event, lang), d.date + " " + d.time, copy.reachable[lang](d.cases)].join(" · "),
      ),
      h.p
        .class("food-muted")
        .children(
          [
            rescue[d.storageKey][lang],
            rescue[d.availabilityKey][lang],
            transportNote(d.transportInfo, lang),
          ]
            .map((t) => t.replace(/\.$/, ""))
            .join(" · ") + ".",
        ),
      d.orders &&
        h.p
          .class("food-actions")
          .children(
            link(
              h,
              d.orders,
              copy.itemOrders[lang](d.pastOrders),
              copy.partnerItemOrders[lang](d.partner, d.pastOrders, displayName(it, lang)),
            ),
          ),
    );
}

const SHOWN = 5;

function destinations(h: H, lang: Language, it: Item) {
  const offerable = it.near.today + it.near.soon + it.near.later;
  const agencies = new Set(it.destinations.map((d) => d.partner)).size;
  const rest = it.destinations.slice(SHOWN);
  return h.section
    .class("food-panel")
    .attr("aria-labelledby", "food-where")
    .children(
      h.h2.attr("id", "food-where").children(copy.where[lang]),
      it.destinations.length
        ? [
            h.p(copy.eligibleSummary[lang](agencies)),
            it.rescue &&
              h.p
                .class("food-actions")
                .children(
                  link(
                    h,
                    it.rescue,
                    copy.offerRescue[lang],
                    copy.offerNamed[lang](displayName(it, lang)),
                  ),
                ),
            h.ul
              .class("food-destinations")
              .children(it.destinations.slice(0, SHOWN).map((d) => destination(h, lang, it, d))),
            rest.length > 0 &&
              h.details
                .class("food-more")
                .children(
                  h.summary(copy.showMore[lang](rest.length)),
                  h.ul
                    .class("food-destinations")
                    .children(rest.map((d) => destination(h, lang, it, d))),
                ),
          ]
        : h.p(offerable ? copy.noEligible[lang] : copy.noUsable[lang]),
      it.review > 0 && h.p.class("food-flag").children(copy.reviewDates[lang](it.review)),
      sourceNote(h, copy.destinationSource[lang]),
    );
}

function supply(h: H, lang: Language, it: Item) {
  const l = it.listing;
  return h.section
    .class("food-panel")
    .attr("aria-labelledby", "food-now")
    .children(
      h.h2.attr("id", "food-now").children(copy.supply[lang]),
      h.dl
        .class("food-facts")
        .children(
          h.div(
            h.dt(copy.availableList[lang]),
            h.dd(
              l
                ? copy.listedCases[lang](Number(l.cases_available), l.limit_per_agency_cases)
                : copy.notListed[lang],
            ),
          ),
          h.div(
            h.dt(copy.palletsOnHand[lang]),
            h.dd(
              copy.palletCount[lang](it.pallets.count) +
                " · " +
                copy.caseCount[lang](it.pallets.onHand),
            ),
          ),
          h.div(h.dt(copy.onOpenOrders[lang]), h.dd(copy.caseCount[lang](it.pallets.openOrders))),
          h.div(
            h.dt(copy.freeAfterOffers[lang]),
            h.dd(
              copy.remaining[lang](
                it.near.today + it.near.soon + it.near.check + it.near.later,
                it.pallets.free,
              ),
            ),
          ),
        ),
      it.pallets.lots.length > 0 &&
        scroll(h, lang).children(
          h.table
            .class("food-table")
            .children(
              h.caption(copy.palletCaption[lang]),
              h.thead(
                h.tr(
                  h.th.attr("scope", "col").children(copy.palletRack[lang]),
                  h.th.attr("scope", "col").children(copy.dateBasis[lang]),
                  h.th.attr("scope", "col").children(copy.priority[lang]),
                  h.th.attr("scope", "col").class("num").children(copy.free[lang]),
                  h.th.attr("scope", "col").class("num").children(copy.notOffered[lang]),
                ),
              ),
              h.tbody(
                it.pallets.lots.map((lot) =>
                  h.tr(
                    h.th.attr("scope", "row").children(lot.p.pallet_id + " · " + lot.p.location),
                    h.td(
                      (lot.days !== null && lot.p.date_on_label
                        ? copy.labelDate[lang](lot.p.date_on_label)
                        : labelFor(lot.basis, lang)) +
                        (lot.days === null ? "" : " · " + copy.daysFrom[lang](lot.days)),
                    ),
                    h.td(labelFor(priorityLabel[lot.priority], lang)),
                    h.td.class("num").children(String(lot.free)),
                    h.td.class("num").children(String(lot.remaining)),
                  ),
                ),
              ),
            ),
        ),
      h.h3(copy.requestsHeading[lang]),
      it.current.lines.length
        ? [
            h.p(copy.requests[lang](it.current.orders, it.current.agencies)),
            stages(h, lang, it.current),
            linesTable(h, lang, copy.openLines[lang], it.current.lines),
          ]
        : h.p(copy.noCurrent[lang]),
      sourceNote(h, copy.supplySource[lang]),
    );
}

function localOffers(h: H, lang: Language, it: Item, locked: boolean) {
  return h.section
    .class("food-panel")
    .attr("aria-labelledby", "food-offers")
    .children(
      h.h2.attr("id", "food-offers").children(copy.localOffers[lang]),
      locked
        ? h.p.class("food-flag").children(copy.locked[lang])
        : it.local.length
          ? [
              h.p(copy.acceptanceNote[lang]),
              scroll(h, lang).children(
                h.table
                  .class("food-table")
                  .children(
                    h.caption(copy.offersCaption[lang]),
                    h.thead(
                      h.tr(
                        h.th.attr("scope", "col").children(copy.offer[lang]),
                        h.th.attr("scope", "col").children(copy.agencyDistribution[lang]),
                        h.th.attr("scope", "col").children(copy.status[lang]),
                        h.th.attr("scope", "col").class("num").children(copy.offered[lang]),
                        h.th.attr("scope", "col").class("num").children(copy.accepted[lang]),
                        h.th.attr("scope", "col").class("num").children(copy.held[lang]),
                      ),
                    ),
                    h.tbody(
                      it.local.map((o) =>
                        h.tr(
                          h.th.attr("scope", "row").children("#" + o.id),
                          h.td(o.partner + " · " + o.date),
                          h.td(
                            offerStatus[o.status][lang] + (o.transport ? " · " + o.transport : ""),
                          ),
                          h.td.class("num").children(String(o.cases)),
                          h.td
                            .class("num")
                            .children(o.status === "pending" ? "—" : String(o.accepted)),
                          h.td.class("num").children(String(o.held)),
                        ),
                      ),
                    ),
                  ),
              ),
            ]
          : h.p(copy.noOffers[lang]),
      sourceNote(h, copy.offersSource[lang]),
    );
}

function history(h: H, lang: Language, it: Item) {
  const s = it.history;
  const changed = s.lines.filter((l) => l.result && l.result !== "ok");
  return h.section
    .class("food-panel")
    .attr("aria-labelledby", "food-history")
    .children(
      h.h2.attr("id", "food-history").children(copy.history[lang]),
      s.lines.length
        ? [
            h.p(
              copy.historySummary[lang](
                s.orders,
                s.agencies,
                s.statuses.map(([k, v]) => k + " " + v).join(", "),
              ),
            ),
            stages(h, lang, s),
            h.p(copy.stops[lang](s.scheduled, s.pickups)),
            changed.length
              ? linesTable(h, lang, copy.changedLines[lang], changed)
              : h.p(copy.noChanges[lang]),
          ]
        : h.p(copy.noHistory[lang]),
      sourceNote(h, copy.historySource[lang]),
    );
}

function itemPage(h: H, lang: Language, it: Item, locked: boolean) {
  const soon = it.near.today + it.near.soon;
  const agencies = new Set(it.destinations.map((d) => d.partner)).size;
  return [
    h.header.class("food-head").children(
      h.p
        .class("food-crumb")
        .children(
          foodLink(h, "/food", copy.allFood[lang]),
          it.category && [
            " / ",
            foodLink(h, categoryHref(it.category), labelFor(it.category, lang)),
          ],
        ),
      h.h1(displayName(it, lang)),
      h.p
        .class("food-muted")
        .children(
          [it.code, it.original, labelFor(it.storage, lang), it.pack].filter(Boolean).join(" · "),
        ),
      h.p
        .class("food-summary")
        .attr("role", "status")
        .children(copy.itemSummary[lang](soon, agencies, it.current.ordered.cases)),
      h.p
        .class("food-actions")
        .children(
          it.rescue && link(h, it.rescue, copy.openRescue[lang]),
          it.orders && link(h, it.orders, copy.openOrders[lang]),
        ),
    ),
    destinations(h, lang, it),
    supply(h, lang, it),
    localOffers(h, lang, it, locked),
    history(h, lang, it),
  ];
}

function categoryPage(
  data: FoodData,
  h: H,
  lang: Language,
  value: string,
  local: readonly Offer[],
) {
  const c = category(data, value, local);
  if (!c)
    return index(data, h, lang, copy.categoryNotFound[lang], copy.unknownCategory[lang](value));
  return [
    h.header.class("food-head").children(
      h.p.class("food-crumb").children(foodLink(h, "/food", copy.allFood[lang])),
      h.h1(labelFor(c.value, lang)),
      h.p
        .class("food-summary")
        .attr("role", "status")
        .children(
          copy.categorySummary[lang](
            c.items.length,
            c.items.reduce((t, i) => t + i.near, 0),
            c.items.reduce((t, i) => t + i.open, 0),
          ),
        ),
      c.rescue && h.p.class("food-actions").children(link(h, c.rescue, copy.openRescue[lang])),
    ),
    h.section
      .class("food-panel")
      .children(
        h.h2(copy.itemsHeading[lang]),
        scroll(h, lang).children(
          h.table
            .class("food-table")
            .children(
              h.caption(copy.itemsCaption[lang]),
              h.thead(
                h.tr(
                  h.th.attr("scope", "col").children(copy.item[lang]),
                  h.th.attr("scope", "col").class("num").children(copy.listed[lang]),
                  h.th.attr("scope", "col").class("num").children(copy.freeOnPallets[lang]),
                  h.th.attr("scope", "col").class("num").children(copy.withinThree[lang]),
                  h.th.attr("scope", "col").class("num").children(copy.openRequests[lang]),
                  h.th.attr("scope", "col").class("num").children(copy.pickedBefore[lang]),
                  h.th.attr("scope", "col").class("num").children(copy.eligibleAgencies[lang]),
                ),
              ),
              h.tbody(
                c.items.map((i) =>
                  h.tr(
                    h.th
                      .attr("scope", "row")
                      .children(
                        foodLink(h, itemHref(i.code), displayName(i, lang)),
                        h.span
                          .class("food-muted")
                          .children(" " + i.code + " · " + labelFor(i.storage, lang)),
                        i.offers > 0 &&
                          h.span
                            .class("food-muted")
                            .children(" · " + copy.offerCount[lang](i.offers)),
                      ),
                    h.td.class("num").children(cell(i.listed)),
                    h.td.class("num").children(String(i.free)),
                    h.td.class("num").children(String(i.near)),
                    h.td.class("num").children(String(i.open)),
                    h.td.class("num").children(String(i.picked)),
                    h.td.class("num").children(String(i.destinations)),
                  ),
                ),
              ),
            ),
        ),
        sourceNote(h, copy.itemsSource[lang]),
      ),
  ];
}

export function foodComponent(data: FoodData, search: string) {
  const chosen = selection(search);
  return Html.component({
    name: "Food",
    props: S.Struct({ local: S.Array(OfferSchema), locked: S.Boolean }),
    model: S.Struct({
      language: S.Literals(["en", "es"]),
      local: S.Array(OfferSchema),
      locked: S.Boolean,
    }),
    message: FoodMessage,
  }).make({
    init: ($) => ({ language: discoveryLanguage(), local: $.props.local, locked: $.props.locked }),
    update: {
      LanguageChanged: ($, { language }) => $.evolve({ language }),
      Reload: ($, next) => $.evolve({ local: next.local, locked: next.locked }),
    },
    view: (h, m) => {
      const lang = m.language;
      const local = m.locked ? [] : m.local;
      if (chosen.kind === "item") {
        const it = item(data, chosen.code, local);
        return h.div
          .class("food")
          .children(
            it
              ? itemPage(h, lang, it, m.locked)
              : index(data, h, lang, copy.itemNotFound[lang], copy.unknownItem[lang](chosen.code)),
          );
      }
      if (chosen.kind === "category")
        return h.div.class("food").children(categoryPage(data, h, lang, chosen.value, local));
      return h.div
        .class("food")
        .children(
          h.header
            .class("food-head")
            .children(
              h.h1(copy.food[lang]),
              h.p.class("food-muted").children(copy.sampleDay[lang](TODAY)),
            ),
          index(data, h, lang, copy.chooseCategory[lang]),
        );
    },
  });
}
const parseJson = S.decodeSync(S.fromJsonString(S.Unknown));
function read(data: FoodData) {
  try {
    return {
      local: restore(data, parseJson(localStorage.getItem(rescueStorageKey) ?? "[]")),
      locked: false,
    };
  } catch {
    return { local: [], locked: true };
  }
}
if (typeof document !== "undefined")
  Effect.gen(function* () {
    const data = HOUSTON;
    const Food = foodComponent(data, location.search);
    // The static fallback is only for browsers that never run this script.
    const main = document.getElementById("food");
    if (!main) return yield* Effect.die(Error("The food page has no #food to mount into"));
    main.replaceChildren();
    const root = yield* BrowserHost.mountEffect(Food, read(data), main, { head: false });
    const stop = observeLanguage((language) =>
      root.send(FoodMessage.LanguageChanged({ language })),
    );
    yield* Effect.addFinalizer(() => Effect.sync(stop));
    // The listeners end with this scope.
    const signal = yield* Effect.abortSignal;
    window.addEventListener(
      "storage",
      (e) => {
        if (e.key === rescueStorageKey || e.key === null) root.send(FoodMessage.Reload(read(data)));
      },
      { signal },
    );
    window.addEventListener("pageshow", () => root.send(FoodMessage.Reload(read(data))), {
      signal,
    });
    return yield* Effect.never;
  }).pipe(Effect.scoped, Effect.runFork);
