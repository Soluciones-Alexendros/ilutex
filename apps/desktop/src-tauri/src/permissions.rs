//! Códigos estables de error para la mesa (sin scrapear texto en la UI).

use serde::Serialize;

/// Error tipado que Tauri serializa hacia el frontend.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct GuiError {
    pub code: String,
    pub detail: String,
}

impl GuiError {
    pub fn new(code: &'static str, detail: impl Into<String>) -> Self {
        Self {
            code: code.to_owned(),
            detail: detail.into(),
        }
    }
}

impl std::fmt::Display for GuiError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.code, self.detail)
    }
}

impl From<GuiError> for String {
    fn from(value: GuiError) -> Self {
        // Compat: algunos caminos aún esperan String; el frontend parsea JSON si puede.
        serde_json::to_string(&value).unwrap_or_else(|_| value.to_string())
    }
}

/// Clasifica un mensaje crudo del núcleo/CLI en un código estable (sección 6.4).
pub fn map_error(raw: &str) -> GuiError {
    let lower = raw.to_lowercase();
    let code = classify(&lower, raw);
    GuiError::new(code, raw)
}

fn classify(lower: &str, raw: &str) -> &'static str {
    // El núcleo dice «esquema no soportado» (state.rs), no «esquema futuro».
    if lower.contains("esquema")
        && (lower.contains("futuro") || lower.contains("newer") || lower.contains("no soportado"))
    {
        return "estado.esquema_futuro";
    }
    if lower.contains("ilegible")
        || lower.contains("corrupt")
        || (lower.contains("estado") && lower.contains("leer"))
    {
        return "estado.ilegible";
    }
    if lower.contains("sin systemd") || lower.contains("no systemd") {
        return "sistema.sin_systemd";
    }
    if lower.contains("simula") || lower.contains("backend mock") || lower.contains("mock") {
        // Solo si el mensaje habla de simulación; no el nombre del backend en status.
        if lower.contains("simula") {
            return "backend.simulado";
        }
    }
    if lower.contains("desconect")
        || lower.contains("enodev")
        || lower.contains("enxio")
        || lower.contains("device gone")
    {
        return "dispositivo.desconectado";
    }
    if (lower.contains("animación") || lower.contains("animacion") || lower.contains("animation"))
        && (lower.contains("viva") || lower.contains("curso") || lower.contains("activa"))
    {
        return "animacion.activa";
    }
    if lower.contains("writer.lock")
        || lower.contains("flock")
        || lower.contains("ocupado")
        || lower.contains("resource temporarily")
        || lower.contains("would block")
    {
        if lower.contains("tard") || lower.contains("timeout") || lower.contains("busy") {
            return "backend.ocupado";
        }
        return "escritor.ocupado";
    }
    if lower.contains("0750")
        || lower.contains("0770")
        || lower.contains("modo") && (lower.contains("/run/ilutex") || lower.contains("directorio"))
        || lower.contains("debe ser modo")
    {
        return "acceso.directorio_modo";
    }
    if lower.contains("grupo ilutex") || lower.contains("not in group") {
        return "acceso.grupo_ausente";
    }
    if lower.contains("permission denied")
        || lower.contains("permiso")
        || lower.contains("eacces")
        || lower.contains("access denied")
        || lower.contains("hidraw")
    {
        return "acceso.hidraw_denegado";
    }
    if lower.contains("no encontr")
        || lower.contains("not found")
        || lower.contains("ausente")
        || lower.contains("no device")
        || lower.contains("sin teclado")
    {
        return "teclado.no_encontrado";
    }
    if lower.contains("tard") || lower.contains("timeout") || lower.contains("busy") {
        return "backend.ocupado";
    }
    let _ = raw;
    "desconocido"
}

/// Mensaje fijo de ayuda (también expuesto como comando).
pub fn permission_help() -> String {
    [
        "No puedo escribir en el teclado: falta permiso sobre /dev/hidraw.",
        "",
        "1. Pide a un administrador que instale la regla udev (paquete ilutex o scripts/install-cli.sh).",
        "2. Añade tu usuario al grupo ilutex: sudo usermod -aG ilutex $USER y reinicia sesión.",
        "3. Comprueba: groups | grep ilutex y ls -l /dev/hidraw* (debe verse el grupo ilutex).",
        "",
        "La regla udev usa TAG+=uaccess; en algunas sesiones basta con volver a iniciar sesión tras instalar.",
        "",
        "El directorio /run/ilutex debe ser 0750 root:ilutex (contrato tmpfiles + escritor).",
    ]
    .join("\n")
}

/// Traduce a texto legible (CLI/tray); la mesa usa [`map_error`].
#[cfg_attr(not(test), allow(dead_code))]
pub fn explain_error(raw: &str) -> String {
    let mapped = map_error(raw);
    match mapped.code.as_str() {
        "acceso.hidraw_denegado" | "acceso.grupo_ausente" | "acceso.directorio_modo" => {
            permission_help()
        }
        "dispositivo.desconectado" => {
            "El teclado parece desconectado. Reenchufa el AERO X16 y vuelve a intentarlo.".into()
        }
        "animacion.activa" => {
            "Hay una animación en marcha. Pulsa «Fijar» o «Detener» y reintenta.".into()
        }
        "teclado.no_encontrado" => {
            "No encuentro el teclado. Comprueba el USB y ejecuta `ilutex info`.".into()
        }
        "escritor.ocupado" => {
            "Otro proceso escribe en el teclado. Espera o ejecuta `ilutex stop`.".into()
        }
        "backend.ocupado" => "El teclado tarda en responder. Reintenta.".into(),
        _ => raw.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mapea_permiso_a_codigo_estable() {
        let e = map_error("Permission denied (os error 13)");
        assert_eq!(e.code, "acceso.hidraw_denegado");
        assert!(e.detail.contains("Permission denied"));
    }

    #[test]
    fn mapea_directorio_0750() {
        let e = map_error("/run/ilutex debe ser modo 0750 (contrato tmpfiles + escritor)");
        assert_eq!(e.code, "acceso.directorio_modo");
    }

    #[test]
    fn mapea_grupo() {
        assert_eq!(
            map_error("falta el grupo ilutex").code,
            "acceso.grupo_ausente"
        );
    }

    #[test]
    fn mapea_desconexion_y_animacion() {
        assert_eq!(
            map_error("dispositivo desconectado ENODEV").code,
            "dispositivo.desconectado"
        );
        assert_eq!(
            map_error("animación viva en curso").code,
            "animacion.activa"
        );
    }

    #[test]
    fn mapea_writer_lock() {
        assert_eq!(
            map_error("no se pudo tomar writer.lock").code,
            "escritor.ocupado"
        );
    }

    #[test]
    fn mapea_mensajes_reales_del_nucleo() {
        assert_eq!(
            map_error(
                "estado con esquema no soportado en /tmp/ilutex-state; se conserva el original (schema_version=9)"
            )
            .code,
            "estado.esquema_futuro"
        );
        assert_eq!(
            map_error(
                "estado corrupto en /tmp/ilutex-state; se conserva el original (contenido irreconocible)"
            )
            .code,
            "estado.ilegible"
        );
        assert_eq!(map_error("xdg ilegible").code, "estado.ilegible");
        assert_eq!(
            map_error("ya hay una animación en curso").code,
            "animacion.activa"
        );
        assert_eq!(
            map_error("la animación anterior sigue viva; no se abre el dispositivo").code,
            "animacion.activa"
        );
        assert_eq!(
            map_error("timeout H10 pre-lock en set").code,
            "backend.ocupado"
        );
        assert_eq!(map_error("writer.lock timeout").code, "backend.ocupado");
        assert_eq!(
            map_error("sin systemd de usuario").code,
            "sistema.sin_systemd"
        );
        assert_eq!(
            map_error("teclado no encontrado").code,
            "teclado.no_encontrado"
        );
        assert_eq!(
            map_error("arranque simulado falló").code,
            "backend.simulado"
        );
        // El nombre del backend no es un error de simulación.
        assert_eq!(map_error("backend mock").code, "desconocido");
        assert_eq!(map_error("algo raro").code, "desconocido");
    }

    #[test]
    fn explain_sigue_siendo_texto_humano() {
        assert!(explain_error("Permission denied").contains("grupo ilutex"));
    }

    #[test]
    fn sin_pkexec_ni_sudo_en_codigo_ejecutable() {
        let src = include_str!("permissions.rs");
        assert!(!src.contains("Command::new(\"pkexec\")"));
        assert!(!src.contains("Command::new(\"sudo\")"));
        assert!(!src.contains(".arg(\"pkexec\")"));
    }
}
