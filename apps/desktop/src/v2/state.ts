/** Modelo puro de la mesa v2: draft/applied, sin efectos secundarios. */

export type Effect = "solid" | "breathe" | "rainbow";
export type DeviceState = "unknown" | "connected" | "missing" | "no-permission";
export type LinkState = "idle" | "applying" | "busy-waiting";

const UI_ERROR_CODES = [
  "NO_DEVICE",
  "PERMISSION_DENIED",
  "WRITER_BUSY",
  "IO_ERROR",
  "INVALID_INPUT",
  "UNKNOWN",
] as const;

export type UiErrorCode = (typeof UI_ERROR_CODES)[number];

export type Settings = {
  color: string;
  brightness: number;
  effect: Effect;
};

export type UiError = { code: UiErrorCode; retryable: boolean };

export type Prefs = {
  glow: boolean;
  restoreOnLogin: boolean;
  trayOnLogin: boolean;
};

export type UiState = {
  device: DeviceState;
  link: LinkState;
  draft: Settings;
  applied: Settings | null;
  lastAppliedAt: number | null;
  error: UiError | null;
  prefs: Prefs;
  externalConflict: Settings | null;
};

export type UiEvent =
  | { type: "status"; device: DeviceState; applied: Settings; at?: number }
  | { type: "draft"; patch: Partial<Settings> }
  | { type: "apply_start" }
  | { type: "apply_ok"; applied: Settings; at: number }
  | { type: "apply_err"; error: UiError }
  | { type: "busy_wait" }
  | { type: "clear_error" }
  | { type: "prefs"; prefs: Partial<Prefs> }
  | { type: "external"; applied: Settings }
  | { type: "keep_draft" }
  | { type: "take_external" };

const RETRYABLE: Record<UiErrorCode, boolean> = {
  NO_DEVICE: true,
  PERMISSION_DENIED: false,
  WRITER_BUSY: true,
  IO_ERROR: true,
  INVALID_INPUT: false,
  UNKNOWN: false,
};

/** Códigos de backend → UiErrorCode (un solo mapa de decisión). */
const BACKEND_CODE: Record<string, UiErrorCode> = {
  "teclado.no_encontrado": "NO_DEVICE",
  "dispositivo.desconectado": "NO_DEVICE",
  "acceso.hidraw_denegado": "PERMISSION_DENIED",
  "acceso.grupo_ausente": "PERMISSION_DENIED",
  "acceso.directorio_modo": "PERMISSION_DENIED",
  "escritor.ocupado": "WRITER_BUSY",
  "backend.ocupado": "WRITER_BUSY",
  desconocido: "UNKNOWN",
};

/** Vocabulario de modos reportado por Rust; animar = arcoíris o respirar. */
const RAINBOW_MODES = new Set(["rainbow"]);
const BREATHE_MODES = new Set(["breathe", "breathing", "animacion"]);
const ANIMATED_EFFECTS = new Set<Effect>(["breathe", "rainbow"]);

/** Código de catálogo i18n (errors.ts) para un UiErrorCode. */
const CATALOG_CODE: Record<UiErrorCode, string> = {
  NO_DEVICE: "teclado.no_encontrado",
  PERMISSION_DENIED: "acceso.grupo_ausente",
  WRITER_BUSY: "escritor.ocupado",
  IO_ERROR: "desconocido",
  INVALID_INPUT: "desconocido",
  UNKNOWN: "desconocido",
};

export function settingsEqual(a: Settings, b: Settings): boolean {
  return (
    a.color === b.color &&
    a.brightness === b.brightness &&
    a.effect === b.effect
  );
}

export function dirty(state: UiState): boolean {
  return !state.applied || !settingsEqual(state.draft, state.applied);
}

/** Falla si falta un código en RETRYABLE (prueba de exhaustividad). */
export function assertErrorTableComplete(): void {
  for (const code of UI_ERROR_CODES) {
    if (typeof RETRYABLE[code] !== "boolean") {
      throw new Error(`falta RETRYABLE[${code}]`);
    }
  }
}

export function mapBackendCode(code: string): UiError {
  const uiCode = mapToUiCode(code);
  return { code: uiCode, retryable: RETRYABLE[uiCode] };
}

/** Código vacío → UNKNOWN; código no tabulado → IO_ERROR (reintentable). */
function mapToUiCode(code: string): UiErrorCode {
  if (!code) return "UNKNOWN";
  return BACKEND_CODE[code] ?? "IO_ERROR";
}

export function catalogCodeFor(error: UiError): string {
  return CATALOG_CODE[error.code];
}

export function normalizeHex(raw: string): string {
  return raw.replace(/^#/, "").toLowerCase();
}

export function modeToEffect(mode: string, power: string): Effect {
  if (power === "off") return "solid";
  const m = mode.toLowerCase();
  if (RAINBOW_MODES.has(m)) return "rainbow";
  if (BREATHE_MODES.has(m)) return "breathe";
  return "solid";
}

export function isAnimationMode(mode: string | undefined): boolean {
  if (!mode) return false;
  const m = mode.toLowerCase();
  return RAINBOW_MODES.has(m) || BREATHE_MODES.has(m);
}

export function isAnimatedEffect(effect: Effect): boolean {
  return ANIMATED_EFFECTS.has(effect);
}

const BRIGHTNESS_MAX = 100;

/** Contrato de brillo: porcentaje entero en [0, 100]. */
export function clampBrightness(value: number): number {
  return Math.max(0, Math.min(BRIGHTNESS_MAX, value));
}

export function initialState(): UiState {
  return {
    device: "unknown",
    link: "idle",
    draft: { color: "ff7800", brightness: BRIGHTNESS_MAX, effect: "solid" },
    applied: null,
    lastAppliedAt: null,
    error: null,
    prefs: { glow: true, restoreOnLogin: true, trayOnLogin: false },
    externalConflict: null,
  };
}

export function reduce(state: UiState, event: UiEvent): UiState {
  switch (event.type) {
    case "status": {
      const next: UiState = {
        ...state,
        device: event.device,
        applied: event.applied,
        error: event.device === "connected" ? null : state.error,
        link: "idle",
      };
      if (!state.applied || !dirty(state)) {
        next.draft = { ...event.applied };
      }
      if (event.at != null) next.lastAppliedAt = event.at;
      return next;
    }
    case "draft":
      return {
        ...state,
        draft: { ...state.draft, ...event.patch },
        externalConflict: null,
      };
    case "apply_start":
      return { ...state, link: "applying", error: null };
    case "apply_ok":
      return {
        ...state,
        link: "idle",
        applied: event.applied,
        draft: { ...event.applied },
        lastAppliedAt: event.at,
        error: null,
        externalConflict: null,
      };
    case "apply_err":
      return {
        ...state,
        link: event.error.code === "WRITER_BUSY" ? "busy-waiting" : "idle",
        error: event.error,
      };
    case "busy_wait":
      return { ...state, link: "busy-waiting" };
    case "clear_error":
      return { ...state, error: null, link: "idle" };
    case "prefs":
      return { ...state, prefs: { ...state.prefs, ...event.prefs } };
    case "external": {
      if (!dirty(state)) {
        return {
          ...state,
          applied: event.applied,
          draft: { ...event.applied },
          externalConflict: null,
        };
      }
      return { ...state, externalConflict: event.applied };
    }
    case "keep_draft":
      return { ...state, externalConflict: null };
    case "take_external": {
      if (!state.externalConflict) return state;
      return {
        ...state,
        applied: state.externalConflict,
        draft: { ...state.externalConflict },
        externalConflict: null,
      };
    }
    default:
      return state;
  }
}

/** Opacidad de la vista aproximada (contrato v2). */
export function previewOpacity(brightness: number): number {
  const b = clampBrightness(brightness) / BRIGHTNESS_MAX;
  return 0.15 + 0.85 * b ** (1 / 2.2);
}

/** Validación sintáctica inmediata (no sustituye a parse_color en Rust). */
export function hexSyntaxOk(raw: string): boolean {
  const digits = raw.trim().replace(/^#/, "");
  return digits.length > 0 && /^[0-9a-fA-F]{6}$/.test(digits);
}
