// Light/dark preference. CSS does the work: absent data-theme follows the OS
// (`:root { color-scheme: light dark }` plus light-dark() tokens); data-theme
// "light" or "dark" on <html> overrides it. The inline <head> script on every
// page applies a saved choice before any stylesheet, so there is no flash.
// src/theme.test.ts runs that inline copy against the same rule as applyTheme.

export type ThemeChoice = "system" | "light" | "dark";
export type Theme = "light" | "dark";
export const themeKey = "pantree-theme";
export const themeChoices: readonly ThemeChoice[] = ["system", "light", "dark"];
const change = "pantree:theme";

type StorageAccess = () => Pick<Storage, "getItem" | "setItem" | "removeItem">;
const local: StorageAccess = () => window.localStorage;
type Root = { dataset: DOMStringMap };
/** The only part of the color-scheme <meta> that applyTheme touches. */
type Meta = { setAttribute: (name: string, value: string) => void };
type Page = EventTarget & {
  documentElement: Root;
  querySelector: (selector: string) => Meta | null;
};

export const isThemeChoice = (value: unknown): value is ThemeChoice =>
  value === "system" || value === "light" || value === "dark";

/** A stored value, or System when it is missing, unknown or unreadable. */
export function storedTheme(storage: StorageAccess = local): ThemeChoice {
  try {
    const value = storage().getItem(themeKey);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

/** Normalize untrusted input once before passing it to a theme operation. */
function withChoice<Input, Choice extends Input, Args extends Array<unknown>, Output>(
  accepts: (value: Input) => value is Choice,
  fallback: Choice,
  operation: (choice: Choice, ...args: Args) => Output,
) {
  return (value: Input, ...args: Args) => operation(accepts(value) ? value : fallback, ...args);
}

/** What the page actually shows for a choice, given the OS preference. */
export const resolveTheme = withChoice(
  isThemeChoice,
  "system",
  (choice, systemDark: boolean): Theme => {
    if (choice === "light" || choice === "dark") return choice;
    return systemDark ? "dark" : "light";
  },
);

/** Same rule the inline head script uses: only light or dark set the attribute. */
export function applyTheme(choice: ThemeChoice, page: Page = document) {
  const root = page.documentElement;
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
  page
    .querySelector('meta[name="color-scheme"]')
    ?.setAttribute("content", choice === "system" ? "light dark" : choice);
}

export const chooseTheme = withChoice(
  isThemeChoice,
  "system",
  (choice, page: Page = document, storage: StorageAccess = local): ThemeChoice => {
    try {
      if (choice === "system") storage().removeItem(themeKey);
      else storage().setItem(themeKey, choice);
    } catch {
      /* still switch this document */
    }
    applyTheme(choice, page);
    page.dispatchEvent(new Event(change));
    return choice;
  },
);

export function currentTheme(page: Page = document): ThemeChoice {
  const value = page.documentElement.dataset.theme;
  return value === "light" || value === "dark" ? value : "system";
}

/** Wire a System / Light / Dark radio group (roving tabindex, arrow keys). */
export function themeControl(group: HTMLElement, page: Document = document) {
  const radios = Array.from(group.querySelectorAll<HTMLButtonElement>("[data-theme-choice]"));
  const render = () => {
    const current = currentTheme(page);
    for (const radio of radios) {
      const on = radio.dataset.themeChoice === current;
      radio.setAttribute("aria-checked", String(on));
      radio.tabIndex = on ? 0 : -1;
    }
  };
  const pick = (radio: HTMLButtonElement) => {
    chooseTheme(radio.dataset.themeChoice, page);
    radio.focus();
  };
  for (const radio of radios) radio.addEventListener("click", () => pick(radio));
  group.addEventListener("keydown", (event) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    const index = radios.findIndex((radio) => radio === page.activeElement);
    if (index < 0) return;
    let next = index;
    if (step) next = (index + step + radios.length) % radios.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = radios.length - 1;
    else return;
    event.preventDefault();
    pick(radios[next]);
  });
  page.addEventListener(change, render);
  // Another tab changed the choice.
  addEventListener("storage", (event) => {
    if (event.key === themeKey || event.key === null) {
      applyTheme(storedTheme(), page);
      render();
    }
  });
  render();
  group.hidden = false;
}
