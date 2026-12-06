//! Autostart de bandeja: unidad systemd de usuario o respaldo XDG.
//! Un solo mecanismo por sesión; un fallo de systemctl no se disfraza de éxito XDG.

use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Mutex;

pub const AUTOSTART_NAME: &str = "ilutex-tray.desktop";
pub const AUTOSTART_EXEC: &str = "ilutex-gui --tray";
pub const TRAY_UNIT: &str = "ilutex-tray.service";

/// Mecanismo efectivo de autostart en esta sesión.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mechanism {
    /// Unidad de usuario presente (fichero o `systemctl cat`).
    Systemd,
    /// Respaldo `.desktop` bajo XDG autostart.
    XdgDesktop,
}

fn config_home() -> PathBuf {
    std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
        .unwrap_or_else(|| PathBuf::from("/tmp/ilutex-autostart"))
}

fn autostart_file() -> PathBuf {
    config_home().join("autostart").join(AUTOSTART_NAME)
}

fn autostart_content() -> String {
    format!(
        "[Desktop Entry]\nType=Application\nName=iLutex\nExec={AUTOSTART_EXEC}\nHidden=false\nX-GNOME-Autostart-enabled=true\n"
    )
}

type SystemctlFn = fn(&[&str]) -> (bool, String);

fn systemctl_real(args: &[&str]) -> (bool, String) {
    let output = Command::new("systemctl").arg("--user").args(args).output();
    match output {
        Ok(o) => (
            o.status.success(),
            String::from_utf8_lossy(&o.stdout).trim().to_string(),
        ),
        Err(_) => (false, String::new()),
    }
}

static SYSTEMCTL_OVERRIDE: Mutex<Option<SystemctlFn>> = Mutex::new(None);

fn systemctl(args: &[&str]) -> (bool, String) {
    if let Ok(guard) = SYSTEMCTL_OVERRIDE.lock() {
        if let Some(f) = *guard {
            return f(args);
        }
    }
    systemctl_real(args)
}

fn unit_file_present() -> bool {
    config_home()
        .join("systemd")
        .join("user")
        .join(TRAY_UNIT)
        .is_file()
}

fn unit_visible_to_systemctl() -> bool {
    let (ok, _) = systemctl(&["cat", TRAY_UNIT]);
    ok
}

/// Resuelve el mecanismo una sola vez: unidad presente → systemd; si no, XDG.
pub fn resolve_mechanism() -> Mechanism {
    if unit_file_present() || unit_visible_to_systemctl() {
        Mechanism::Systemd
    } else {
        Mechanism::XdgDesktop
    }
}

fn remove_desktop_autostart() {
    let _ = fs::remove_file(autostart_file());
}

fn systemd_is_enabled_output(out: &str) -> bool {
    matches!(
        out.trim(),
        "enabled" | "enabled-runtime" | "static" | "alias"
    )
}

/// ¿Arranca la bandeja al iniciar sesión? (estado efectivo del mecanismo activo).
pub fn is_enabled() -> bool {
    match resolve_mechanism() {
        Mechanism::Systemd => {
            let (ok, out) = systemctl(&["is-enabled", TRAY_UNIT]);
            ok && systemd_is_enabled_output(&out)
        }
        Mechanism::XdgDesktop => match fs::read_to_string(autostart_file()) {
            Ok(content) => {
                !content.contains("Hidden=true")
                    && content.contains(&format!("Exec={AUTOSTART_EXEC}"))
            }
            Err(_) => false,
        },
    }
}

fn systemd_error(action: &str, out: &str) -> String {
    let detail = out.trim();
    if detail.contains("masked") || detail == "masked" {
        return format!("unidad {TRAY_UNIT} enmascarada; no se puede {action}");
    }
    if detail.is_empty() {
        format!("systemctl --user {action} {TRAY_UNIT} falló")
    } else {
        format!("systemctl --user {action} {TRAY_UNIT} falló: {detail}")
    }
}

/// Activa o desactiva autostart según el mecanismo resuelto.
///
/// Con systemd no hay fallback silencioso a XDG: un fallo de `enable`/`disable`
/// se propaga como error.
pub fn set_enabled(enabled: bool) -> Result<bool, String> {
    match resolve_mechanism() {
        Mechanism::Systemd => {
            let action = if enabled { "enable" } else { "disable" };
            let (ok, out) = systemctl(&[action, TRAY_UNIT]);
            if !ok {
                let (_, status) = systemctl(&["is-enabled", TRAY_UNIT]);
                if status.trim() == "masked" {
                    return Err(systemd_error(action, "masked"));
                }
                return Err(systemd_error(action, &out));
            }
            remove_desktop_autostart();
            Ok(enabled)
        }
        Mechanism::XdgDesktop => {
            if !enabled {
                remove_desktop_autostart();
                return Ok(false);
            }
            let path = autostart_file();
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            fs::write(&path, autostart_content()).map_err(|e| e.to_string())?;
            Ok(true)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    static TEST_LOCK: Mutex<()> = Mutex::new(());

    struct OverrideGuard;
    impl Drop for OverrideGuard {
        fn drop(&mut self) {
            *SYSTEMCTL_OVERRIDE.lock().unwrap() = None;
        }
    }

    fn with_systemctl(f: SystemctlFn) -> OverrideGuard {
        *SYSTEMCTL_OVERRIDE.lock().unwrap() = Some(f);
        OverrideGuard
    }

    #[test]
    fn autostart_content_incluye_exec() {
        assert!(autostart_content().contains(AUTOSTART_EXEC));
    }

    #[test]
    fn sin_systemd_usa_xdg_y_refleja_estado() {
        let _t = TEST_LOCK.lock().unwrap();
        let _ov = with_systemctl(|_args| (false, String::new()));
        let pid = std::process::id();
        let cfg = PathBuf::from(format!("/tmp/ilutex-autostart-xdg-{pid}"));
        let _ = fs::remove_dir_all(&cfg);
        let prev = std::env::var_os("XDG_CONFIG_HOME");
        std::env::set_var("XDG_CONFIG_HOME", &cfg);

        assert_eq!(resolve_mechanism(), Mechanism::XdgDesktop);
        assert!(!is_enabled());
        assert!(set_enabled(true).unwrap());
        assert!(is_enabled());
        assert!(!set_enabled(false).unwrap());
        assert!(!is_enabled());

        match prev {
            Some(v) => std::env::set_var("XDG_CONFIG_HOME", v),
            None => std::env::remove_var("XDG_CONFIG_HOME"),
        }
        let _ = fs::remove_dir_all(&cfg);
    }

    #[test]
    fn systemd_habilitada_sin_fallback_xdg() {
        let _t = TEST_LOCK.lock().unwrap();
        let _ov = with_systemctl(|args| {
            if args.first() == Some(&"cat") || args.first() == Some(&"is-enabled") {
                (true, "enabled".into())
            } else if args.first() == Some(&"enable") || args.first() == Some(&"disable") {
                (true, String::new())
            } else {
                (false, String::new())
            }
        });
        let pid = std::process::id();
        let cfg = PathBuf::from(format!("/tmp/ilutex-autostart-sd-{pid}"));
        let _ = fs::remove_dir_all(&cfg);
        let prev = std::env::var_os("XDG_CONFIG_HOME");
        std::env::set_var("XDG_CONFIG_HOME", &cfg);

        assert_eq!(resolve_mechanism(), Mechanism::Systemd);
        assert!(is_enabled());
        assert!(set_enabled(true).unwrap());
        assert!(
            !autostart_file().is_file(),
            "systemd no debe dejar .desktop de respaldo"
        );

        match prev {
            Some(v) => std::env::set_var("XDG_CONFIG_HOME", v),
            None => std::env::remove_var("XDG_CONFIG_HOME"),
        }
        let _ = fs::remove_dir_all(&cfg);
    }

    #[test]
    fn systemd_enmascarada_no_es_exito() {
        let _t = TEST_LOCK.lock().unwrap();
        let _ov = with_systemctl(|args| match args.first().copied() {
            Some("cat") => (true, "[Unit]".into()),
            Some("enable") | Some("disable") => (false, "Failed: Unit is masked".into()),
            Some("is-enabled") => (false, "masked".into()),
            _ => (false, String::new()),
        });
        let pid = std::process::id();
        let cfg = PathBuf::from(format!("/tmp/ilutex-autostart-mask-{pid}"));
        let _ = fs::remove_dir_all(&cfg);
        let prev = std::env::var_os("XDG_CONFIG_HOME");
        std::env::set_var("XDG_CONFIG_HOME", &cfg);

        let err = set_enabled(true).unwrap_err();
        assert!(err.contains("enmascarada") || err.contains("masked"));
        assert!(!autostart_file().is_file());

        match prev {
            Some(v) => std::env::set_var("XDG_CONFIG_HOME", v),
            None => std::env::remove_var("XDG_CONFIG_HOME"),
        }
        let _ = fs::remove_dir_all(&cfg);
    }

    #[test]
    fn fallo_al_desactivar_no_miente() {
        let _t = TEST_LOCK.lock().unwrap();
        let _ov = with_systemctl(|args| match args.first().copied() {
            Some("cat") => (true, "[Unit]".into()),
            Some("disable") => (false, "Permission denied".into()),
            Some("is-enabled") => (true, "enabled".into()),
            _ => (false, String::new()),
        });
        let err = set_enabled(false).unwrap_err();
        assert!(err.contains("disable") || err.contains("falló"));
        assert!(is_enabled(), "sigue habilitada tras fallo al desactivar");
    }

    #[test]
    fn enable_fallido_no_escribe_xdg() {
        let _t = TEST_LOCK.lock().unwrap();
        let _ov = with_systemctl(|args| match args.first().copied() {
            Some("cat") => (true, "[Unit]".into()),
            Some("enable") => (false, "error".into()),
            Some("is-enabled") => (false, "disabled".into()),
            _ => (false, String::new()),
        });
        let pid = std::process::id();
        let cfg = PathBuf::from(format!("/tmp/ilutex-autostart-fail-{pid}"));
        let _ = fs::remove_dir_all(&cfg);
        let prev = std::env::var_os("XDG_CONFIG_HOME");
        std::env::set_var("XDG_CONFIG_HOME", &cfg);

        assert!(set_enabled(true).is_err());
        assert!(!autostart_file().is_file());

        match prev {
            Some(v) => std::env::set_var("XDG_CONFIG_HOME", v),
            None => std::env::remove_var("XDG_CONFIG_HOME"),
        }
        let _ = fs::remove_dir_all(&cfg);
    }
}
