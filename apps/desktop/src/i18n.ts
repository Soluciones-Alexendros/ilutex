type Locale = "en" | "es";

const MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    Brightness: "Brightness",
    Presets: "Presets",
    Fix: "Fix",
    Breathe: "Breathe",
    Rainbow: "Rainbow",
    Restore: "Restore",
    Off: "Off",
    Backend: "Backend",
    Mode: "Mode",
    Power: "Power",
  },
  es: {
    Brightness: "Brillo",
    Presets: "Predefinidos",
    Fix: "Fijar",
    Breathe: "Respirar",
    Rainbow: "Arcoíris",
    Restore: "Restaurar",
    Off: "Apagar",
    Backend: "Backend",
    Mode: "Modo",
    Power: "Encendido",
  },
};

export function resolveLocale(): Locale {
  const lang = (navigator.language || "es").slice(0, 2);
  return lang === "en" ? "en" : "es";
}

export function t(key: string, locale = resolveLocale()): string {
  return MESSAGES[locale][key] ?? key;
}

export function applyI18n(root: ParentNode, locale = resolveLocale()): void {
  root.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key, locale);
  });
}