export const SUPPORTED_LOCALES = { "en": true, "es": true } as const;

export type Locale = keyof typeof SUPPORTED_LOCALES;

const MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    Brightness: "Brightness",
    Presets: "Presets",
    Fix: "Set light",
    Breathe: "Breathe",
    Rainbow: "Rainbow",
    Stop: "Stop",
    Reapply: "Reapply",
    Off: "Turn off",
    Settings: "Settings",
    Effects: "Stage effects",
    EffectsHelp: "Animate the on-screen preview only.",
    RestoreOnLogin: "Reapply color at login",
    RestoreHelp: "Writes restore_policy in saved state.",
    Autostart: "Launch tray at login",
    AutostartHelp: "Requires a user systemd unit when available.",
    AutostartDisabled: "Tray at login unavailable without systemd.",
    SingleKeyShortcuts: "Single-key shortcuts",
    SingleKeyHelp: "When off, only Ctrl combinations work (WCAG 2.1.4).",
    Theme: "Theme",
    ThemeSystem: "System",
    ThemeLight: "Light",
    ThemeDark: "Dark",
    Diagnosis: "Diagnosis",
    RunDiagnosis: "Run checks",
    CopyReport: "Copy report",
    Shortcuts: "Keyboard shortcuts",
    CloseHelp: "Close",
    QuitConfirm: "There is a pending change. Quit anyway?",
    PrefNote: "Color and brightness are a preference, not a measurement.",
    PendingUsesSaved: "Animation uses the saved color while a change is pending.",
    ErrorDetail: "Technical detail",
    Stage: "Stage",
    DeviceUnknown: "Keyboard",
    DeviceConnected: "AERO X16",
    Saving: "Saving…",
    ReducedMotionPreview: "Static preview (reduced motion)",
    StateNoKeyboard: "No keyboard",
    StateNoAccess: "No access",
    StateApplied: "Applied",
    StatePending: "Pending",
    StateApplying: "Applying…",
    StateBreathing: "Breathing",
    StateRainbow: "Rainbow mode",
    StateOff: "Turned off",
    StateSimulation: "Mock device",
    Diag_keyboard: "Keyboard detected",
    Diag_hidraw: "hidraw openable",
    Diag_group: "ilutex group",
    Diag_lockdir: "Lock directory mode",
    Diag_systemd: "User units",
    ShortcutHelp: "? / F1",
    ShortcutQuit: "Ctrl+Q",
    ShortcutFix: "Enter / Space",
    ShortcutPreset: "Ctrl+1…9, Ctrl+0",
    ShortcutBright: "+ / − · Ctrl+↑/↓",
    ShortcutNav: "Arrows · Home · End",
    ShortcutHelpAction: "Show this shortcuts table",
    ShortcutQuitAction: "Quit (asks if a change is pending)",
    ShortcutFixAction: "Set continuous light with the current color",
    ShortcutPresetAction: "Choose preset by position",
    ShortcutBrightAction: "Raise or lower brightness",
    ShortcutNavAction: "Move across presets",
    Err_teclado_no_encontrado_Title: "Keyboard not found",
    Err_teclado_no_encontrado_Cause: "No LampArray device matched the profile.",
    Err_teclado_no_encontrado_Action: "Check the USB cable and run ilutex info",
    Err_acceso_hidraw_denegado_Title: "No permission for the keyboard",
    Err_acceso_hidraw_denegado_Cause: "The session cannot open the hidraw node.",
    Err_acceso_hidraw_denegado_Action: "sudo udevadm trigger, then sign in again",
    Err_acceso_grupo_ausente_Title: "User not in the ilutex group",
    Err_acceso_grupo_ausente_Cause: "Installing the package does not grant write access.",
    Err_acceso_grupo_ausente_Action: "sudo usermod -aG ilutex \"$USER\" and sign in again",
    Err_acceso_directorio_modo_Title: "Control directory has unexpected permissions",
    Err_acceso_directorio_modo_Cause: "/run/ilutex must be 0750 root:ilutex.",
    Err_acceso_directorio_modo_Action: "sudo systemd-tmpfiles --create",
    Err_escritor_ocupado_Title: "Another process is writing",
    Err_escritor_ocupado_Cause: "The writer lock is held.",
    Err_escritor_ocupado_Action: "Wait a few seconds or run ilutex stop",
    Err_animacion_activa_Title: "An animation is running",
    Err_animacion_activa_Cause: "Only one writer may animate at a time.",
    Err_animacion_activa_Action: "Press Stop, then retry",
    Err_estado_ilegible_Title: "Cannot read saved preferences",
    Err_estado_ilegible_Cause: "The state file is damaged or unreadable.",
    Err_estado_ilegible_Action: "The keyboard remains controllable; reset preferences if needed",
    Err_estado_esquema_futuro_Title: "Preferences are from a newer version",
    Err_estado_esquema_futuro_Cause: "This build will not rewrite a future schema.",
    Err_estado_esquema_futuro_Action: "Update iLutex",
    Err_backend_ocupado_Title: "Keyboard is slow to respond",
    Err_backend_ocupado_Cause: "The write did not finish in time.",
    Err_backend_ocupado_Action: "Retry; UI reverts to the last confirmed value",
    Err_dispositivo_desconectado_Title: "Keyboard disconnected",
    Err_dispositivo_desconectado_Cause: "The HID device disappeared.",
    Err_dispositivo_desconectado_Action: "Reconnect the keyboard",
    Err_sistema_sin_systemd_Title: "This host has no systemd user session",
    Err_sistema_sin_systemd_Cause: "Tray autostart needs a user unit or XDG fallback.",
    Err_sistema_sin_systemd_Action: "Tray at login stays disabled here",
    Err_backend_simulado_Title: "Simulation mode",
    Err_backend_simulado_Cause: "No real keyboard is written.",
    Err_backend_simulado_Action: "Unset ILUTEX_BACKEND=mock for hardware",
    Err_desconocido_Title: "Something went wrong",
    Err_desconocido_Cause: "An unclassified backend error occurred.",
    Err_desconocido_Action: "See the technical detail and retry",
  },
  es: {
    Brightness: "Brillo",
    Presets: "Predefinidos",
    Fix: "Fijar",
    Breathe: "Respirar",
    Rainbow: "Arcoíris",
    Stop: "Detener",
    Reapply: "Reaplicar",
    Off: "Apagar",
    Settings: "Ajustes",
    Effects: "Efectos en la vista previa",
    EffectsHelp: "Solo anima la vista previa en pantalla.",
    RestoreOnLogin: "Al iniciar sesión: reaplicar color",
    RestoreHelp: "Escribe restore_policy en el estado guardado.",
    Autostart: "Abrir bandeja al iniciar sesión",
    AutostartHelp: "Requiere unidad systemd de usuario cuando está disponible.",
    AutostartDisabled: "Bandeja al inicio no disponible sin systemd.",
    SingleKeyShortcuts: "Atajos de una tecla",
    SingleKeyHelp: "Si se desactiva, solo valen combinaciones con Ctrl (WCAG 2.1.4).",
    Theme: "Tema",
    ThemeSystem: "Sistema",
    ThemeLight: "Claro",
    ThemeDark: "Oscuro",
    Diagnosis: "Diagnóstico",
    RunDiagnosis: "Ejecutar comprobaciones",
    CopyReport: "Copiar informe",
    Shortcuts: "Atajos de teclado",
    CloseHelp: "Cerrar",
    QuitConfirm: "Hay un cambio pendiente. ¿Salir de todos modos?",
    PrefNote: "El color y el brillo son preferencia, no una medición.",
    PendingUsesSaved: "La animación usa el color guardado mientras hay un pendiente.",
    ErrorDetail: "Detalle técnico",
    Stage: "Estudio",
    DeviceUnknown: "Teclado",
    DeviceConnected: "AERO X16",
    Saving: "Guardando…",
    ReducedMotionPreview: "Vista previa fija (menos movimiento)",
    StateNoKeyboard: "Sin teclado",
    StateNoAccess: "Sin acceso",
    StateApplied: "Aplicado",
    StatePending: "Pendiente",
    StateApplying: "Aplicando…",
    StateBreathing: "Respirando",
    StateRainbow: "Modo arcoíris",
    StateOff: "Apagado",
    StateSimulation: "Dispositivo simulado",
    Diag_keyboard: "Teclado detectado",
    Diag_hidraw: "hidraw usable",
    Diag_group: "Grupo ilutex",
    Diag_lockdir: "Modo del directorio de candado",
    Diag_systemd: "Unidades de usuario",
    ShortcutHelp: "? / F1",
    ShortcutQuit: "Ctrl+Q",
    ShortcutFix: "Enter / Espacio",
    ShortcutPreset: "Ctrl+1…9, Ctrl+0",
    ShortcutBright: "+ / − · Ctrl+↑/↓",
    ShortcutNav: "Flechas · Inicio · Fin",
    ShortcutHelpAction: "Tabla de atajos en pantalla",
    ShortcutQuitAction: "Salir (pregunta si hay un cambio pendiente)",
    ShortcutFixAction: "Fijar luz continua con el color actual",
    ShortcutPresetAction: "Elegir predefinido por posición",
    ShortcutBrightAction: "Subir o bajar el brillo",
    ShortcutNavAction: "Recorrer los predefinidos",
    Err_teclado_no_encontrado_Title: "No encuentro el teclado",
    Err_teclado_no_encontrado_Cause: "Ningún dispositivo LampArray coincide con el perfil.",
    Err_teclado_no_encontrado_Action: "Comprueba el USB y ejecuta ilutex info",
    Err_acceso_hidraw_denegado_Title: "Sin permiso para el teclado",
    Err_acceso_hidraw_denegado_Cause: "La sesión no puede abrir el nodo hidraw.",
    Err_acceso_hidraw_denegado_Action: "sudo udevadm trigger y vuelve a iniciar sesión",
    Err_acceso_grupo_ausente_Title: "Tu usuario no está en el grupo ilutex",
    Err_acceso_grupo_ausente_Cause: "Instalar el paquete no concede permiso de escritura.",
    Err_acceso_grupo_ausente_Action: "sudo usermod -aG ilutex \"$USER\" y vuelve a iniciar sesión",
    Err_acceso_directorio_modo_Title: "El directorio de control no tiene los permisos esperados",
    Err_acceso_directorio_modo_Cause: "/run/ilutex debe ser 0750 root:ilutex.",
    Err_acceso_directorio_modo_Action: "sudo systemd-tmpfiles --create",
    Err_escritor_ocupado_Title: "Otro proceso está escribiendo en el teclado",
    Err_escritor_ocupado_Cause: "El candado del escritor está tomado.",
    Err_escritor_ocupado_Action: "Espera unos segundos o ejecuta ilutex stop",
    Err_animacion_activa_Title: "Hay una animación en curso",
    Err_animacion_activa_Cause: "Solo un escritor puede animar a la vez.",
    Err_animacion_activa_Action: "Pulsa Detener y reintenta",
    Err_estado_ilegible_Title: "No puedo leer tus preferencias guardadas",
    Err_estado_ilegible_Cause: "El fichero de estado está dañado o ilegible.",
    Err_estado_ilegible_Action: "El teclado sigue controlable; restablece preferencias si hace falta",
    Err_estado_esquema_futuro_Title: "Tus preferencias son de una versión más nueva",
    Err_estado_esquema_futuro_Cause: "Esta versión no reescribe un esquema futuro.",
    Err_estado_esquema_futuro_Action: "Actualiza iLutex",
    Err_backend_ocupado_Title: "El teclado tarda en responder",
    Err_backend_ocupado_Cause: "La escritura no terminó a tiempo.",
    Err_backend_ocupado_Action: "Reintenta; se vuelve al último valor confirmado",
    Err_dispositivo_desconectado_Title: "El teclado se desconectó",
    Err_dispositivo_desconectado_Cause: "El dispositivo HID desapareció.",
    Err_dispositivo_desconectado_Action: "Reconecta el teclado",
    Err_sistema_sin_systemd_Title: "Este equipo no usa systemd de usuario",
    Err_sistema_sin_systemd_Cause: "La bandeja al inicio necesita unidad o respaldo XDG.",
    Err_sistema_sin_systemd_Action: "El ajuste de bandeja queda deshabilitado aquí",
    Err_backend_simulado_Title: "Estás en modo simulación",
    Err_backend_simulado_Cause: "No se escribe en ningún teclado real.",
    Err_backend_simulado_Action: "Quita ILUTEX_BACKEND=mock para hardware",
    Err_desconocido_Title: "Algo falló",
    Err_desconocido_Cause: "Error del backend sin clasificar.",
    Err_desconocido_Action: "Mira el detalle técnico y reintenta",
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
  document.documentElement.lang = locale;
  root.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key, locale);
  });
}

/** Ancla claves usadas por plantilla dinámica para `check-i18n`. No llamar. */
export function __catalogAnchors(): void {
  void t("StateNoKeyboard");
  void t("StateNoAccess");
  void t("StateApplied");
  void t("StatePending");
  void t("StateApplying");
  void t("StateBreathing");
  void t("StateRainbow");
  void t("StateOff");
  void t("StateSimulation");
  void t("Diag_keyboard");
  void t("Diag_hidraw");
  void t("Diag_group");
  void t("Diag_lockdir");
  void t("Diag_systemd");
  void t("Err_teclado_no_encontrado_Title");
  void t("Err_teclado_no_encontrado_Cause");
  void t("Err_teclado_no_encontrado_Action");
  void t("Err_acceso_hidraw_denegado_Title");
  void t("Err_acceso_hidraw_denegado_Cause");
  void t("Err_acceso_hidraw_denegado_Action");
  void t("Err_acceso_grupo_ausente_Title");
  void t("Err_acceso_grupo_ausente_Cause");
  void t("Err_acceso_grupo_ausente_Action");
  void t("Err_acceso_directorio_modo_Title");
  void t("Err_acceso_directorio_modo_Cause");
  void t("Err_acceso_directorio_modo_Action");
  void t("Err_escritor_ocupado_Title");
  void t("Err_escritor_ocupado_Cause");
  void t("Err_escritor_ocupado_Action");
  void t("Err_animacion_activa_Title");
  void t("Err_animacion_activa_Cause");
  void t("Err_animacion_activa_Action");
  void t("Err_estado_ilegible_Title");
  void t("Err_estado_ilegible_Cause");
  void t("Err_estado_ilegible_Action");
  void t("Err_estado_esquema_futuro_Title");
  void t("Err_estado_esquema_futuro_Cause");
  void t("Err_estado_esquema_futuro_Action");
  void t("Err_backend_ocupado_Title");
  void t("Err_backend_ocupado_Cause");
  void t("Err_backend_ocupado_Action");
  void t("Err_dispositivo_desconectado_Title");
  void t("Err_dispositivo_desconectado_Cause");
  void t("Err_dispositivo_desconectado_Action");
  void t("Err_sistema_sin_systemd_Title");
  void t("Err_sistema_sin_systemd_Cause");
  void t("Err_sistema_sin_systemd_Action");
  void t("Err_backend_simulado_Title");
  void t("Err_backend_simulado_Cause");
  void t("Err_backend_simulado_Action");
  void t("Err_desconocido_Title");
  void t("Err_desconocido_Cause");
  void t("Err_desconocido_Action");
}
