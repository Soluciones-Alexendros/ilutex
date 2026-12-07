/** Preferencias de UI en localStorage (Q-03 / Q-07). */

const THEME_KEY = "visualmanual-theme";
const EFFECTS_KEY = "ilutex-effects";
const SINGLE_KEY = "ilutex-single-key-shortcuts";
const RECENT_KEY = "ilutex-recent-colors";

export type ThemeChoice = "system" | "light" | "dark";

export function loadTheme(): ThemeChoice {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    /* ignore */
  }
  return "system";
}

export function saveTheme(theme: ThemeChoice): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* ignore */
  }
  applyTheme(theme);
}

export function applyTheme(theme: ThemeChoice): void {
  const root = document.documentElement;
  root.dataset.themeChoice = theme;
  if (theme === "system") {
    const dark =
      typeof matchMedia === "function" &&
      matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "dark" : "light";
  } else {
    root.dataset.theme = theme;
  }
}

export function loadEffects(defaultValue = true): boolean {
  try {
    const raw = localStorage.getItem(EFFECTS_KEY);
    if (raw === null) {
      if (
        typeof matchMedia === "function" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return false;
      }
      return defaultValue;
    }
    return raw === "1" || raw === "true";
  } catch {
    return defaultValue;
  }
}

export function saveEffects(on: boolean): void {
  try {
    localStorage.setItem(EFFECTS_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export function loadSingleKeyShortcuts(defaultValue = true): boolean {
  try {
    const raw = localStorage.getItem(SINGLE_KEY);
    if (raw === null) return defaultValue;
    return raw === "1" || raw === "true";
  } catch {
    return defaultValue;
  }
}

export function saveSingleKeyShortcuts(on: boolean): void {
  try {
    localStorage.setItem(SINGLE_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export function loadRecentColors(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === "string")
      .map((h) => h.replace(/^#/, "").toLowerCase())
      .slice(0, 5);
  } catch {
    return [];
  }
}

export function pushRecentColor(hex: string): string[] {
  const h = hex.replace(/^#/, "").toLowerCase();
  const next = [h, ...loadRecentColors().filter((x) => x !== h)].slice(0, 5);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

/** Migra una vez tema/efectos desde prefs Rust si localStorage está vacío. */
export function migrateFromLegacy(theme: string, effects: boolean): void {
  try {
    if (localStorage.getItem(THEME_KEY) === null) {
      if (theme === "light" || theme === "dark" || theme === "system") {
        saveTheme(theme);
      }
    }
    if (localStorage.getItem(EFFECTS_KEY) === null) {
      saveEffects(effects);
    }
  } catch {
    /* ignore */
  }
}
