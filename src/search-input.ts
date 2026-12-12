import "rich-input";
import { discovery as copy } from "./i18n/discovery.ts";
import { discoveryLanguage, labelFor } from "./i18n/search.ts";
import { shareable } from "./search-history.ts";
import catalog from "../sample/catalog.json" with { type: "json" };
import { photoUrl } from "./photos.ts";
import { Mount } from "effect/ui";
import { Effect, Schema as S, Stream } from "effect";
import { Html } from "effect/ui/html";
import { suggestion, searchState, type Choices } from "./search-data.ts";

declare global {
  interface HTMLElementTagNameMap {
    "rich-input": HTMLElement & {
      value: string;
      selectionStart: number;
      select(): void;
      inputElement: HTMLElement;
      updateSuggestions(trigger: string): void;
    };
  }
}

const images = new Map(
  Object.entries(catalog).map(([code, c]) => [c.name, photoUrl(code)] as const),
);

// rich-input 1.4 exposes an open shadow root. Its generated title resets
// on every suggestion render and it only forwards aria-label to the editor.
function localizeEditor(node: HTMLElementTagNameMap["rich-input"]) {
  const shadow = node.shadowRoot;
  const title = shadow?.querySelector('[part~="suggestions-title"]') ?? null;
  const list = shadow?.querySelector('[part~="suggestions-list"]') ?? null;
  const clear = shadow?.querySelector('[part~="clear-button"]') ?? null;
  const sync = () => {
    const lang = discoveryLanguage();
    clear?.setAttribute("aria-label", copy.clearQuery[lang]);
    node.inputElement.setAttribute("aria-invalid", node.getAttribute("aria-invalid") ?? "false");
    if (
      title &&
      (title.textContent === copy.suggestions.en || title.textContent === copy.suggestions.es)
    ) {
      if (title.textContent !== copy.suggestions[lang]) title.textContent = copy.suggestions[lang];
    }
  };
  const observer = new MutationObserver((changes) => {
    sync();
    // The option label is a search alias, not a second display name.
    if (list && changes.some((c) => c.target === list)) {
      for (const alias of list.querySelectorAll(
        '[part~="suggestion-value"] + [part~="suggestion-label"]',
      ))
        alias.remove();
    }
    // The component reloads datalists on mutation but leaves an open list stale.
    if (
      changes.some((c) => c.attributeName === "lang") &&
      node.inputElement.getAttribute("aria-expanded") === "true"
    ) {
      queueMicrotask(() => {
        if (node.isConnected) node.updateSuggestions("language");
      });
    }
  });
  if (list) observer.observe(list, { childList: true });
  if (title) observer.observe(title, { childList: true });
  observer.observe(node, { attributes: true, attributeFilter: ["lang", "aria-invalid"] });
  sync();
  return observer;
}

// The package emits plain input events, not CustomEvents with a detail payload.
const changes = Mount.makeStream(
  "SearchChanged",
  {},
  (node: HTMLElementTagNameMap["rich-input"]) => {
    const observer = localizeEditor(node);
    return Stream.mergeAll(
      ["input", "blur", "focus", "click", "keyup"].map((type) =>
        Stream.fromEventListener<Event>(node, type),
      ),
      { concurrency: "unbounded" },
    ).pipe(
      Stream.filter((event) => !(event instanceof InputEvent)),
      Stream.map(() => ({
        q: node.value,
        caret: node.matches(":focus-within") ? node.selectionStart : -1,
      })),
      Stream.changesWith((a, b) => a.q === b.q && a.caret === b.caret),
      Stream.ensuring(Effect.sync(() => observer.disconnect())),
    );
  },
);

// Keep the native editing surface and caret in Bramus's custom element.
// The Effect model owns the query and controls resets from outside the field.
const RichInput = Html.customElement({
  tag: "rich-input",
  properties: { value: S.String, disabled: S.Boolean },
});

export function searchInput<Msg>(
  h: Html.H<Msg>,
  options: {
    query: string;
    choices: Choices;
    kind: "orders" | "foods";
    caret: number;
    onChange: (q: string, caret: number) => Msg;
    disabled?: boolean;
    loading?: boolean;
  },
) {
  const lang = discoveryLanguage();
  const orders = options.kind === "orders";
  const problem = options.loading
    ? ""
    : searchState(options.query, options.choices, options.caret).problem;
  return h.div.class(orders ? "desk-search search" : "desk-search").children(
    RichInput(h)
      .attrs({
        lang,
        placeholder: orders ? copy.searchOrders[lang] : copy.searchFood[lang],
        "aria-label": orders ? copy.searchAllOrders[lang] : copy.searchAllFoods[lang],
        ...(orders ? { "aria-keyshortcuts": "/" } : {}),
        "aria-invalid": problem ? "true" : "false",
        combinators: "AND OR",
        operators: "",
        delimiters: "",
      })
      .value(options.query)
      .disabled(!!options.disabled)
      .onMount(changes().pipe(Mount.map(({ q, caret }) => options.onChange(q, caret))))
      .children(
        Object.entries(options.choices).map(([id, { label, values }]) =>
          h.datalist.attrs({ id, label: labelFor(label, lang) }).children(
            values.map((value) => {
              const { display, alias } = suggestion(id, value, options.choices[id], lang);
              const src =
                options.choices[id].products?.has(value) &&
                options.choices[id].products.get(value) !== value &&
                images.get(value);
              return h.option
                .attrs({ value, label: alias })
                .children(
                  src
                    ? h.img.attrs({ src, loading: "lazy", height: "24", width: "24", alt: "" })
                    : null,
                  display,
                );
            }),
          ),
        ),
      ),
    problem && h.small.class("search-error").attr("role", "status").children(problem),
    !shareable(options.query.trim()) &&
      h.small.attr("role", "status").children(copy.localSearch[lang]),
  );
}
