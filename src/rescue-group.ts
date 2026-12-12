import { discovery as copy } from "./i18n/discovery.ts";
import { rescue as t } from "./i18n/rescue.ts";
import { discoveryLanguage, labelFor, productLabel } from "./i18n/search.ts";
import type { Language } from "./i18n/language.ts";
import type { Html } from "effect/ui/html";
import catalog from "../sample/catalog.json" with { type: "json" };
import { Badge, Button } from "./components/index.ts";
import { categoryLink, foodLink } from "./food-link.ts";
import { photoUrl } from "./photos.ts";
import { TODAY, type Food, type FoodCard, type Lot } from "./rescue.ts";

export function thumb<Msg>(h: Html.H<Msg>, lot: Lot) {
  const product = catalog[lot.p.item_code as keyof typeof catalog];
  const photo =
    product?.original === lot.p.item_description &&
    product.storage === lot.p.storage &&
    photoUrl(lot.p.item_code);
  return photo
    ? h.img.attrs({ alt: "", src: photo, loading: "lazy" })
    : h.span.class("r-placeholder").children(lot.p.item_code);
}

export function thumbLink<Msg>(
  h: Html.H<Msg>,
  lot: Lot,
  stopRow = false,
  lang = discoveryLanguage(),
) {
  return foodLink(h, lot.p.item_code, thumb(h, lot), { label: lotName(lot, lang), stopRow });
}

const lotName = (lot: Lot, lang: Language) =>
  productLabel(lot.p.item_code, lot.p.item_description, lot.p.storage, lot.name, lang);
const estimated = (d: Food["dates"][number]) => d.basis.startsWith("Category estimate");

function when(d: Food["dates"][number], lang: Language, full = false) {
  if (d.days === null) return copy.unknownDate[lang];
  if (estimated(d)) {
    if (d.days < 0) return copy.pastEstimate[lang];
    if (d.days === 0) return copy.estimateToday[lang];
    if (d.days === 1) return copy.estimateTomorrow[lang];
    return copy.estimateDays[lang](d.days);
  }
  if (!full && d.days === 0) return copy.labelToday[lang];
  if (!full && d.days === 1) return copy.labelTomorrow[lang];
  const iso = d.basis.slice("Label · ".length);
  const date = new Date(iso + "T12:00:00").toLocaleDateString(lang === "es" ? "es-US" : "en-US", {
    month: "short",
    day: "numeric",
    year: full || !iso.startsWith(TODAY.slice(0, 4)) ? "numeric" : undefined,
  });
  return copy.shortLabel[lang](date);
}

export function groupOption(g: Food, compact: boolean, lang = discoveryLanguage()) {
  const name = lotName(g.lots[0], lang);
  const n = g.remaining || g.review;
  return compact
    ? copy.compactPick[lang](name, n, !g.remaining)
    : copy.fullPick[lang](name, n, !g.remaining, g.lots.length);
}

export function groupRow<Msg>(
  h: Html.H<Msg>,
  g: Food,
  selected: boolean,
  onPick: Msg,
  lang = discoveryLanguage(),
) {
  const lot = g.lots[0];
  return h.div
    .key(g.id)
    .class("r-row")
    .attr("aria-current", selected ? "true" : "false")
    .on("click", onPick)
    .children(
      thumbLink(h, lot, true, lang),
      h.span(
        h.strong(foodLink(h, lot.p.item_code, lotName(lot, lang), { stopRow: true })),
        h.small(
          (g.remaining ? when(g.dates[0], lang) : copy.checkDates[lang]) +
            " · " +
            copy.palletCount[lang](g.lots.length),
        ),
      ),
      Button(h, {
        className: "r-count",
        variant: "tertiary",
        label: copy.selectNamed[lang](lotName(lot, lang), g.remaining || g.review, !g.remaining),
        onPress: onPick,
        children: [
          String(g.remaining || g.review),
          h.small(g.remaining ? copy.cases[lang] : copy.toCheck[lang]),
        ],
      }),
    );
}

export function groupHeader<Msg>(
  h: Html.H<Msg>,
  g: Food,
  first: boolean,
  lang = discoveryLanguage(),
  options: { focusable?: boolean } = {},
) {
  const lot = g.lots[0];
  const earliest = g.dates[0];
  const estimates = g.dates
    .filter((d) => estimated(d) && d.days !== null && d.days >= 0)
    .reduce((n, d) => n + d.remaining, 0);
  return h.div.class("r-lot").children(
    thumbLink(h, lot, false, lang),
    h.div(
      h.small(labelFor(lot.p.storage, lang) + " · " + lot.p.item_code),
      h.h2
        .attrs(options.focusable ? { tabindex: "-1", "data-focus": "" } : {})
        .children(foodLink(h, lot.p.item_code, lotName(lot, lang))),
      h.div.class("r-status").children(
        Badge(h, {
          children: g.remaining
            ? when(earliest, lang) +
              (earliest.remaining < g.remaining
                ? " · " + copy.caseCount[lang](earliest.remaining)
                : "")
            : copy.staffReview[lang],
          color: g.remaining === 0 ? "red" : first || lot.priority !== "later" ? "amber" : "gray",
          variant: "dot",
        }),
        lot.p.category && categoryLink(h, lot.p.category, { language: lang }),
      ),
    ),
    h.div
      .class("r-available")
      .children(h.strong(String(g.remaining)), copy.availableSuffix[lang](g.remaining)),
    (estimates > 0 || g.review > 0) &&
      h.small
        .class("r-stock-note")
        .children(
          estimates > 0 &&
            (estimates === g.remaining
              ? copy.allEstimates[lang]
              : copy.someEstimates[lang](estimates)),
          g.review > 0 && copy.excludedDates[lang](g.review),
        ),
    h.details
      .key(g.id)
      .class("r-about r-pallet")
      // Review-only foods have nothing to offer yet; show where the racks are.
      .attrs(g.remaining ? {} : { open: "" })
      .children(
        h.summary(copy.rackSummary[lang](g.lots.length)),
        g.dates.map((d) =>
          h.div.class("r-date").children(
            h.div(
              h.strong(when(d, lang, true)),
              h.strong(
                copy.caseCount[lang](d.remaining) +
                  (d.days === null || d.days < 0 ? " " + copy.toCheck[lang] : ""),
              ),
            ),
            g.lots
              .filter((l) => l.basis === d.basis && l.days === d.days)
              .map((l) => {
                const held = l.free - l.remaining;
                return h.div
                  .class("r-lot-line")
                  .children(
                    h.span(l.p.pallet_id + " · " + l.p.location),
                    h.span(
                      copy.stockMath[lang](
                        l.p.cases_on_hand,
                        l.p.cases_on_open_orders,
                        held,
                        l.remaining,
                      ),
                    ),
                  );
              }),
          ),
        ),
      ),
  );
}

const urgency = {
  today: { text: t.urgencyToday, color: "amber" },
  soon: { text: t.urgencySoon, color: "amber" },
  later: { text: t.urgencyLater, color: "gray" },
  check: { text: t.urgencyCheck, color: "red" },
} as const;

/** Date and basis of the earliest bucket, and its share when it is not all the stock. */
export function cardWhen(g: Food, c: FoodCard, lang: Language) {
  const d = c.first;
  return [
    when(d, lang),
    estimated(d) && d.days !== null && d.days >= 0 && t.verifyLabel[lang],
    c.cases > 0 && d.remaining < c.cases && copy.caseCount[lang](d.remaining),
  ]
    .filter(Boolean)
    .join(" · ");
}

// One grid card per grouped food. Two tab stops: the food link and one
// button. The photo is decorative here; the title link opens the food page.
export function groupCard<Msg>(
  h: Html.H<Msg>,
  g: Food,
  c: FoodCard,
  onOpen: Msg,
  first: boolean,
  lang = discoveryLanguage(),
) {
  const lot = g.lots[0];
  const name = lotName(lot, lang);
  const action = !c.cases ? t.cardCheck : c.agencies ? t.cardSuggest : t.cardDetails;
  const stat = (n: number, label: string) => h.div.children(h.dt(label), h.dd(String(n)));
  return h.article
    .class("r-card")
    .attrs({ "data-food": g.id, "data-priority": c.priority })
    .on("click", onOpen)
    .children(
      h.div.class("r-card-photo").children(thumb(h, lot)),
      h.div.class("r-card-body").children(
        h.div.class("r-status").children(
          Badge(h, {
            children: urgency[c.priority].text[lang],
            color: urgency[c.priority].color,
            variant: "dot",
          }),
          first && h.small.class("r-card-first").children(t.suggestedFirst[lang]),
        ),
        h.h3(foodLink(h, lot.p.item_code, name, { stopRow: true })),
        h.p.class("r-card-when").children(cardWhen(g, c, lang)),
        h.dl
          .class("r-card-stats")
          .children(
            c.cases > 0 && stat(c.cases, t.statCases[lang](c.cases)),
            c.review > 0 && stat(c.review, t.statReview[lang](c.review)),
            stat(c.pallets, t.statPallets[lang](c.pallets)),
            c.cases > 0 && stat(c.agencies, t.statAgencies[lang](c.agencies)),
          ),
        Button(h, {
          className: "r-card-open",
          variant: c.cases && c.agencies ? "primary" : "secondary",
          label: t.cardAction[lang](action[lang], name),
          onPress: onOpen,
          children: action[lang],
        }),
      ),
    );
}
