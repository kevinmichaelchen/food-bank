import {
  chooseLanguage,
  currentLanguage,
  initializeLanguage,
  observeLanguage,
  type Language,
} from "./i18n/language.ts";
import { shared as copy } from "./i18n/shared.ts";
import { themeControl } from "./theme.ts";

// This is the only public script on /login. Keep workflow data out of its imports.
const PAGES = new Set(["/", "/orders", "/rescue", "/replay", "/food"]);
const DEMO_EMAIL = "demo@foodbank.example";

export function safeNext(search: string) {
  const targets = new URLSearchParams(search).getAll("next");
  if (targets.length !== 1) return "/";
  const next = targets[0];
  const path = next.split("?", 1)[0];
  if (!PAGES.has(path)) return "/";
  const params = new URLSearchParams(next.slice(path.length).split("#", 1)[0]);
  const keys =
    path === "/food" ? ["item", "category"] : ["/orders", "/rescue"].includes(path) ? ["q"] : [];
  for (const key of keys) {
    const values = params.getAll(key);
    if (values.length === 1 && values[0] && values[0].length <= 2048 && !/\p{Cc}/u.test(values[0]))
      return path + "?" + new URLSearchParams({ [key]: values[0] });
  }
  return path;
}

type AuthBody = Readonly<Record<string, string>>;
const post = (path: string, body: AuthBody) =>
  fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

type LoginError = "enterPassword" | "wrongPassword" | "signInFailed" | "serverUnreachable";

function signIn(form: HTMLFormElement) {
  const password = form.querySelector<HTMLInputElement>("#password");
  const error = form.querySelector<HTMLElement>("#sign-in-error");
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const fieldset = form.querySelector("fieldset");
  // Leave the server-rendered form disabled if its markup is incomplete.
  if (!password || !error || !button || !fieldset) return;
  let issue: LoginError | undefined;
  const render = () => {
    error.textContent = issue ? copy[issue][currentLanguage()] : "";
  };
  observeLanguage(render);
  const report = (key?: LoginError) => {
    issue = key;
    render();
    if (key) password.setAttribute("aria-invalid", "true");
    else password.removeAttribute("aria-invalid");
  };
  const retry = (key: LoginError) => {
    report(key);
    password.select();
    button.disabled = false;
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    report();
    if (!password.value) {
      report("enterPassword");
      password.focus();
      return;
    }
    button.disabled = true;
    post("/api/auth/sign-in/email", { email: DEMO_EMAIL, password: password.value })
      .then((response) => {
        if (response.ok) location.replace(safeNext(location.search));
        else retry(response.status === 401 ? "wrongPassword" : "signInFailed");
      })
      .catch(() => retry("serverUnreachable"));
  });
  fieldset.disabled = false;
}

function signOut(button: HTMLButtonElement) {
  const label = button.querySelector("span");
  if (!label) return;
  let failed = false;
  const render = (lang: Language) => {
    label.textContent = failed ? copy.signOutFailed[lang] : copy.signOut[lang];
  };
  observeLanguage(render);
  button.addEventListener("click", () => {
    button.disabled = true;
    post("/api/auth/sign-out", {})
      .then((response) => {
        if (!response.ok) throw new Error();
        location.replace("/login");
      })
      .catch(() => {
        button.disabled = false;
        failed = true;
        render(currentLanguage());
      });
  });
}

const text = (selector: string, value: string) => {
  const node = document.querySelector(selector);
  if (node) node.textContent = value;
};
const attr = (selector: string, name: string, value: string) =>
  document.querySelector(selector)?.setAttribute(name, value);
function shell(lang: Language) {
  const select = document.querySelector<HTMLSelectElement>(".staff-language select[data-language]");
  if (select) select.value = lang;
  text(".staff-language span", copy.language[lang]);
  text("#side-theme-label", copy.theme[lang]);
  for (const [choice, name] of [
    ["system", copy.themeSystem[lang]],
    ["light", copy.themeLight[lang]],
    ["dark", copy.themeDark[lang]],
  ] as const) {
    attr(`[data-theme-choice="${choice}"]`, "aria-label", name);
    attr(`[data-theme-choice="${choice}"]`, "title", name);
  }
  text(".side-toggle-label", copy.menu[lang]);
  text(".skip-link", copy.skipContent[lang]);
  attr(".side nav", "aria-label", copy.main[lang]);
  text('.side nav a[href="/"] span', copy.home[lang]);
  text('.side nav a[href="/rescue"] span', copy.foodRescue[lang]);
  text('.side nav a[href="/orders"] span', copy.partnerOrders[lang]);
  text('.side nav a[href="/replay"] span', copy.replay[lang]);
  text('[data-slot="sidebar-footer"] p', copy.sampleDate[lang]("2026-12-11"));
  text(".site-foot [data-built-by]", copy.builtBy[lang]);
  text(".site-foot [data-source-label]", copy.sourceOnGitHub[lang]);
  for (const link of document.querySelectorAll<HTMLAnchorElement>(".site-foot a[data-site]")) {
    const name = link.closest(".site-foot-person")?.firstElementChild?.textContent ?? "";
    const label = link.querySelector(".site-foot-label");
    if (label) label.textContent = copy.profileOn[lang](name, link.dataset.site ?? "");
  }
  const title = (name: string) => {
    document.title = name + " · " + copy.brand[lang];
  };
  if (document.querySelector("#sign-in")) {
    title(copy.signIn[lang]);
    text("#login-title", copy.signIn[lang]);
    text(".login-note", copy.loginNote[lang]);
    text('label[for="password"]', copy.password[lang]);
    text("#sign-in .fluid-content", copy.signIn[lang]);
  } else if (document.querySelector("#desks")) {
    document.title = copy.brand[lang];
    attr('meta[name="description"]', "content", copy.homeDescription[lang]);
    text(".ff-skip", copy.skipDesks[lang]);
    text(".ff-display", copy.attention[lang]);
    attr("#desks", "aria-label", copy.desks[lang]);
    text("#desk-rescue > span:first-child", copy.foodRescue[lang]);
    text("#desk-orders > span:first-child", copy.partnerOrders[lang]);
    text(".ff-foot p", copy.synthetic[lang]);
  } else if (document.querySelector("main#app")) {
    title(copy.partnerOrders[lang]);
    text("#export span:first-child", copy.exportLabel[lang]);
    text("#export .holds-label", "\u00a0" + copy.holdsLabel[lang]);
    attr("#export", "aria-label", copy.exportLabel[lang] + " " + copy.holdsLabel[lang]);
    text("#keys span", copy.shortcuts[lang]);
    attr("#keys", "aria-label", copy.shortcuts[lang]);
    attr("#keys", "title", copy.keyboardShortcuts[lang]);
  } else if (document.querySelector("main#replay")) title(copy.replayOrder[lang]);
  else if (document.querySelector("main#rescue")) title(copy.foodRescue[lang]);
  else if (document.querySelector("main#food")) {
    title(copy.food[lang]);
    attr('meta[name="description"]', "content", copy.foodDescription[lang]);
    if (document.querySelector("[data-food-intro]")) {
      text(".food-head h1", copy.food[lang]);
      text("[data-food-intro]", copy.foodIntro[lang]);
      text("[data-food-or]", copy.or[lang]);
      text('.food-head a[href="/rescue"]', copy.foodRescue[lang]);
      text('.food-head a[href="/orders"]', copy.partnerOrders[lang]);
    }
  }
}

if (typeof document !== "undefined") {
  const form = document.querySelector<HTMLFormElement>("#sign-in");
  addEventListener("pageshow", (event) => {
    if (event.persisted && !form) location.reload();
  });
  initializeLanguage();
  if (form) signIn(form);
  const theme = document.querySelector<HTMLElement>(".side-theme");
  if (theme) themeControl(theme);
  const button = document.querySelector<HTMLButtonElement>("[data-sign-out]");
  if (button) signOut(button);
  const picker = document.querySelector<HTMLSelectElement>(".staff-language select[data-language]");
  if (picker) {
    picker.addEventListener("change", () => chooseLanguage(picker.value));
    observeLanguage(shell);
    const label = picker.closest("label");
    if (label) label.hidden = false;
  }
}
