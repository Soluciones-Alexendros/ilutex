/** Estados visibles de la mesa (contrato + plan §6). */
export type UiState =
  | "no_keyboard"
  | "no_access"
  | "applied"
  | "pending"
  | "applying"
  | "breathing"
  | "rainbow"
  | "off"
  | "simulation";

export type StatusDto = {
  base_hex: string;
  brightness: number;
  power: string;
  mode: string;
  backend: string;
};

export function deriveUiState(opts: {
  status: StatusDto | null;
  errorCode: string | null;
  pending: boolean;
  applying: boolean;
}): UiState {
  const { status, errorCode, pending, applying } = opts;
  if (errorCode === "teclado.no_encontrado" || errorCode === "dispositivo.desconectado") {
    return "no_keyboard";
  }
  if (
    errorCode === "acceso.hidraw_denegado" ||
    errorCode === "acceso.grupo_ausente" ||
    errorCode === "acceso.directorio_modo"
  ) {
    return "no_access";
  }
  if (!status) {
    return errorCode ? "no_access" : "no_keyboard";
  }
  if (status.backend === "mock") {
    return "simulation";
  }
  if (applying) return "applying";
  if (pending) return "pending";
  if (status.power === "off") return "off";
  const mode = status.mode.toLowerCase();
  if (mode === "rainbow") return "rainbow";
  if (mode === "breathe" || mode === "breathing" || mode === "animacion") {
    return "breathing";
  }
  return "applied";
}

export function stateI18nKey(state: UiState): string {
  const map: Record<UiState, string> = {
    no_keyboard: "StateNoKeyboard",
    no_access: "StateNoAccess",
    applied: "StateApplied",
    pending: "StatePending",
    applying: "StateApplying",
    breathing: "StateBreathing",
    rainbow: "StateRainbow",
    off: "StateOff",
    simulation: "StateSimulation",
  };
  return map[state];
}
