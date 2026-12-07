import { t, type Locale } from "./i18n";

export type GuiError = { code: string; detail: string };

const KNOWN = [
  "teclado.no_encontrado",
  "acceso.hidraw_denegado",
  "acceso.grupo_ausente",
  "acceso.directorio_modo",
  "escritor.ocupado",
  "animacion.activa",
  "estado.ilegible",
  "estado.esquema_futuro",
  "backend.ocupado",
  "dispositivo.desconectado",
  "sistema.sin_systemd",
  "backend.simulado",
] as const;

function codeKey(code: string, part: "Title" | "Cause" | "Action"): string {
  const slug = code.replace(/\./g, "_");
  return `Err_${slug}_${part}`;
}

export function parseInvokeError(err: unknown): GuiError {
  if (err && typeof err === "object" && "code" in err && "detail" in err) {
    const o = err as { code: unknown; detail: unknown };
    return { code: String(o.code), detail: String(o.detail) };
  }
  const raw = typeof err === "string" ? err : String(err ?? "");
  try {
    const parsed = JSON.parse(raw) as GuiError;
    if (parsed && typeof parsed.code === "string") {
      return { code: parsed.code, detail: parsed.detail ?? raw };
    }
  } catch {
    /* no JSON */
  }
  // Prefijo "code: detail" del Display Rust.
  const m = raw.match(/^([a-z0-9_.]+):\s([\s\S]+)$/);
  if (m && (KNOWN as readonly string[]).includes(m[1])) {
    return { code: m[1], detail: m[2] };
  }
  return { code: "desconocido", detail: raw };
}

export function errorCopy(code: string, locale?: Locale) {
  const known = (KNOWN as readonly string[]).includes(code);
  const safe = known ? code : "desconocido";
  return {
    title: t(codeKey(safe, "Title"), locale),
    cause: t(codeKey(safe, "Cause"), locale),
    action: t(codeKey(safe, "Action"), locale),
  };
}
