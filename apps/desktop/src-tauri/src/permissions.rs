//! Ayuda guiada de permisos (grupo `ilutex` + uaccess) sin pkexec ni sudo en la GUI.

/// Traduce errores del núcleo/CLI a texto legible en español (D6).
pub fn explain_error(raw: &str) -> String {
    let lower = raw.to_lowercase();
    if is_permission_related(&lower) {
        return permission_help();
    }
    if lower.contains("desconect") || lower.contains("ENODEV") || lower.contains("enxio") {
        return "El teclado parece desconectado. Reenchufa el AERO X16 y vuelve a intentarlo."
            .into();
    }
    if lower.contains("animación") && lower.contains("viva") {
        return "Hay una animación en marcha. Pulsa «Fijar» o «Detener» y reintenta.".into();
    }
    raw.to_string()
}

fn is_permission_related(lower: &str) -> bool {
    lower.contains("permission denied")
        || lower.contains("permiso")
        || lower.contains("eacces")
        || lower.contains("access denied")
        || lower.contains("writer.lock")
        || lower.contains("hidraw")
        || lower.contains("grupo ilutex")
}

/// Mensaje fijo: el instalador no concede permisos solo; sin pkexec en la app.
pub fn permission_help() -> String {
    [
        "No puedo escribir en el teclado: falta permiso sobre /dev/hidraw.",
        "",
        "1. Pide a un administrador que instale la regla udev (paquete ilutex o scripts/install-cli.sh).",
        "2. Añade tu usuario al grupo ilutex: sudo usermod -aG ilutex $USER y reinicia sesión.",
        "3. Comprueba: groups | grep ilutex y ls -l /dev/hidraw* (debe verse el grupo ilutex).",
        "",
        "La regla udev usa TAG+=uaccess; en algunas sesiones basta con volver a iniciar sesión tras instalar.",
    ]
    .join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detecta_permiso_denegado() {
        assert!(explain_error("Permission denied (os error 13)").contains("grupo ilutex"));
    }

    #[test]
    fn sin_pkexec_ni_sudo_en_codigo_ejecutable() {
        let src = include_str!("permissions.rs");
        assert!(!src.contains("Command::new(\"pkexec\")"));
        assert!(!src.contains("Command::new(\"sudo\")"));
        assert!(!src.contains(".arg(\"pkexec\")"));
    }
}
