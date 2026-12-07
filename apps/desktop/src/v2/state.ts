/** Modelo puro de la mesa v2: draft/applied, sin efectos secundarios. */

export type Effect = "solid" | "breathe" | "rainbow";
export type DeviceState = "unknown" | "connected" | "missing" | "no-permission";
export type LinkState = "idle" | "applying" | "busy-waiting";

export type UiErrorCode =
  | "NO_DEVICE"
  | "PERMISSION_DENIED"
  | "WRITER_BUSY"
  | "IO_ERROR"
  | "INVALID_INPUT"
  | "UNKNOWN";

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

export function dirty(state: UiState): boolean {
  if (!state.applied) return true;
  return (
    state.draft.color !== state.applied.color ||
    state.draft.brightness !== state.applied.brightness ||
    state.draft.effect !== state.applied.effect
  );
}

export const ERROR_TABLE: Record<
  UiErrorCode,
  { retryable: boolean; i18n: string }
> = {
  NO_DEVICE: { retryable: true, i18n: "ErrUi_NO_DEVICE" },
  PERMISSION_DENIED: { retryable: false, i18n: "ErrUi_PERMISSION_DENIED" },
  WRITER_BUSY: { retryable: true, i18n: "ErrUi_WRITER_BUSY" },
  IO_ERROR: { retryable: true, i18n: "ErrUi_IO_ERROR" },
  INVALID_INPUT: { retryable: false, i18n: "ErrUi_INVALID_INPUT" },
  UNKNOWN: { retryable: false, i18n: "ErrUi_UNKNOWN" },
};

/** Falla si falta un código en la tabla (prueba de exhaustividad). */
export function assertErrorTableComplete(): void {
  const codes: UiErrorCode[] = [
    "NO_DEVICE",
    "PERMISSION_DENIED",
    "WRITER_BUSY",
    "IO_ERROR",
    "INVALID_INPUT",
    "UNKNOWN",
  ];
  for (const c of codes) {
    if (!ERROR_TABLE[c]) throw new Error(`falta ERROR_TABLE[${c}]`);
  }
}

export function mapBackendCode(code: string): UiError {
  if (
    code === "teclado.no_encontrado" ||
    code === "dispositivo.desconectado"
  ) {
    return { code: "NO_DEVICE", retryable: true };
  }
  if (
    code === "acceso.hidraw_denegado" ||
    code === "acceso.grupo_ausente" ||
    code === "acceso.directorio_modo"
  ) {
    return { code: "PERMISSION_DENIED", retryable: false };
  }
  if (code === "escritor.ocupado" || code === "backend.ocupado") {
    return { code: "WRITER_BUSY", retryable: true };
  }
  if (code === "desconocido" || !code) {
    return { code: "UNKNOWN", retryable: false };
  }
  return { code: "IO_ERROR", retryable: true };
}

export function modeToEffect(mode: string, power: string): Effect {
  if (power === "off") return "solid";
  const m = mode.toLowerCase();
  if (m === "rainbow") return "rainbow";
  if (m === "breathe" || m === "breathing" || m === "animacion") return "breathe";
  return "solid";
}

export function initialState(): UiState {
  return {
    device: "unknown",
    link: "idle",
    draft: { color: "ff7800", brightness: 100, effect: "solid" },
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
  const b = Math.max(0, Math.min(100, brightness)) / 100;
  return 0.15 + 0.85 * b ** (1 / 2.2);
}

/** Validación sintáctica inmediata (no sustituye a parse_color en Rust). */
export function hexSyntaxOk(raw: string): boolean {
  const t = raw.trim().replace(/^#/, "");
  if (!t) return false;
  return /^[0-9a-fA-F]{6}$/.test(t);
}
