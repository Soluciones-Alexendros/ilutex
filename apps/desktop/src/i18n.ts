export const SUPPORTED_LOCALES = { "en": true, "es": true } as const;

type Locale = keyof typeof SUPPORTED_LOCALES;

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
    Preferences: "Preferences",
    Effects: "Stage effects",
    RestoreOnLogin: "Restore color on login",
    Autostart: "Launch tray at login",
    Theme: "Theme",
    PermHelp: "Permission help",
    Shortcuts: "Keyboard shortcuts",
    CloseHelp: "Close",
    QuitConfirm: "There is a pending brightness change. Quit anyway?",
    ShortcutHelp: "? / Shift+/",
    ShortcutQuit: "Q",
    ShortcutFix: "Enter / Space",
    ShortcutPreset: "Ctrl+1…9",
    ShortcutBright: "+ / −",
    ShortcutNav: "Arrow keys",
    ShortcutHelpAction: "Show this shortcuts table",
    ShortcutQuitAction: "Quit (asks if a change is pending)",
    ShortcutFixAction: "Fix continuous light with the current color",
    ShortcutPresetAction: "Choose preset by position",
    ShortcutBrightAction: "Raise or lower brightness",
    ShortcutNavAction: "Move across presets",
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
    Preferences: "Preferencias",
    Effects: "Efectos en la vista previa",
    RestoreOnLogin: "Restaurar color al iniciar sesión",
    Autostart: "Abrir bandeja al iniciar sesión",
    Theme: "Tema",
    PermHelp: "Ayuda de permisos",
    Shortcuts: "Atajos de teclado",
    CloseHelp: "Cerrar",
    QuitConfirm: "Hay un cambio de brillo pendiente. ¿Salir de todos modos?",
    ShortcutHelp: "? / Shift+/",
    ShortcutQuit: "Q",
    ShortcutFix: "Enter / Espacio",
    ShortcutPreset: "Ctrl+1…9",
    ShortcutBright: "+ / −",
    ShortcutNav: "Flechas",
    ShortcutHelpAction: "Tabla de atajos en pantalla",
    ShortcutQuitAction: "Salir (pregunta si hay un cambio pendiente)",
    ShortcutFixAction: "Fijar luz continua con el color actual",
    ShortcutPresetAction: "Elegir predefinido por posición",
    ShortcutBrightAction: "Subir o bajar el brillo",
    ShortcutNavAction: "Recorrer los predefinidos",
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
