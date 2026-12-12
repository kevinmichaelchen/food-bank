import assert from "node:assert/strict";
import { test } from "node:test";
import {
  catalog,
  chooseLanguage,
  currentLanguage,
  day,
  initializeLanguage,
  languageKey,
  languagePatch,
  observeLanguage,
  type Language,
} from "./language.ts";
import { shared } from "./shared.ts";
import { Schema } from "effect";

const isText = Schema.is(Schema.String);

test("domain contracts preserve exact keys and argument types", () => {
  const orders = { hold: { en: (n: number) => String(n), es: (n: number) => String(n) } } as const;
  const messages = { shared, orders: catalog(orders) };
  assert.equal(messages.orders.hold.es(4), "4");
  function invalidCalls() {
    // @ts-expect-error missing Spanish
    catalog({ wrong: { en: "x" } });
    // @ts-expect-error mismatched signatures
    catalog({ wrong: { en: (n: number) => String(n), es: (n: string) => n } });
    // @ts-expect-error missing parameter
    catalog({ wrong: { en: (n: number) => String(n), es: () => "x" } });
    // @ts-expect-error mixed shapes
    catalog({ wrong: { en: "x", es: () => "x" } });
    // @ts-expect-error call site must use a number
    messages.orders.hold.es("4");
    // @ts-expect-error no arbitrary keys
    assert.ok(messages.shared.unknown);
  }
  assert.ok(invalidCalls);
});

const denied = () => {
  throw Error("blocked");
};
const page = () => Object.assign(new EventTarget(), { documentElement: { lang: "en" } });
test("saved preference, HTML language, same-document changes and cleanup", () => {
  const store = new Map([
    [languageKey, "es"],
    ["rescue", "untouched"],
  ]);
  const storage = () => ({
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  });
  const doc = page();
  const seen: Language[] = [];
  const dispose = observeLanguage((lang) => seen.push(lang), doc);
  assert.equal(initializeLanguage(doc, storage), "es");
  assert.equal(doc.documentElement.lang, "es");
  chooseLanguage("es", doc, storage);
  chooseLanguage("fr", doc, storage);
  chooseLanguage("en", doc, storage);
  assert.equal(currentLanguage(doc), "en");
  assert.deepEqual(
    [...store],
    [
      [languageKey, "en"],
      ["rescue", "untouched"],
    ],
  );
  dispose();
  chooseLanguage("es", doc, storage);
  assert.deepEqual(seen, ["en", "es", "en"]);
  assert.equal(initializeLanguage(page(), storage), "es");
  store.set(languageKey, "ES");
  assert.equal(initializeLanguage(page(), storage), "en");
});

test("blocked persistence leaves the in-page language switch usable", () => {
  const doc = page();
  assert.equal(initializeLanguage(doc, denied), "en");
  const progress = {
    selected: "P1",
    draft: "Borrador",
    quantity: "",
    checked: true,
    modal: true,
    rows: [1],
    pending: true,
  };
  let model = { ...progress, language: currentLanguage(doc) };
  const dispose = observeLanguage((lang) => {
    model = { ...model, ...languagePatch(lang) };
  }, doc);
  chooseLanguage("es", doc, denied);
  assert.deepEqual(model, { ...progress, language: "es" });
  assert.equal(model.rows, progress.rows);
  assert.equal(doc.documentElement.lang, "es");
  dispose();
});

test("locale-sensitive day formatting preserves invalid and non-date source values", () => {
  assert.equal(day("en", "2026-12-11"), "Dec 11");
  assert.match(day("es", "2026-12-11"), /11.*dic/i);
  assert.match(day("es", "2026-12-11", "weekday"), /vie.*11/i);
  assert.match(day("es", "2024-02-29", "year"), /29.*feb.*2024/i);
  for (const raw of ["", "unknown", "2026-02-29", "2026-13-01", "2026-01-01T00:00Z"])
    assert.equal(day("es", raw), raw);
});

test("shared text, account errors and attention summaries", () => {
  for (const entry of Object.values(shared)) {
    assert.equal(isText(entry.en), isText(entry.es));
    for (const text of [entry.en, entry.es]) if (isText(text)) assert.ok(text.trim());
  }
  assert.equal(shared.sampleDate.en("2026-12-11"), "Sample data · Dec 11");
  assert.equal(shared.wrongPassword.es, "La contraseña es incorrecta.");
  assert.match(shared.ordersFailed.es(502), /502/);
  assert.match(shared.timeout.es(10), /10 segundos/);
  assert.equal(
    shared.transport.en(1, 1),
    "Arrange transport for 1 accepted offer. 1 awaiting reply.",
  );
  assert.equal(shared.transport.es(2, 0), "Organice el transporte para 2 ofertas aceptadas.");
  assert.match(shared.followUp.es(1), /1 oferta sin/);
  assert.match(shared.ready.es(2), /2 pedidos listos/);
  assert.match(
    shared.opening.es({
      due: 1,
      total: 3,
      labeled: false,
      today: true,
      partnerType: "despensa",
      town: "Conroe",
    }),
    /1 de 3 cajas con fecha estimada para hoy.*Conroe/,
  );
});
