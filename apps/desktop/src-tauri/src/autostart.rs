//! Autostart de bandeja: unidad systemd de usuario o respaldo XDG (como la GUI Python).

use std::fs;
use std::path::PathBuf;
use std::process::Command;

pub const AUTOSTART_NAME: &str = "ilutex-tray.desktop";
pub const AUTOSTART_EXEC: &str = "ilutex-gui --tray";
pub const TRAY_UNIT: &str = "ilutex-tray.service";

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

fn systemctl(args: &[&str]) -> (bool, String) {
    let output = Command::new("systemctl").arg("--user").args(args).output();
    match output {
        Ok(o) => (
            o.status.success(),
            String::from_utf8_lossy(&o.stdout).trim().to_string(),
        ),
        Err(_) => (false, String::new()),
    }
}

fn unit_installed() -> bool {
    let unit_path = config_home().join("systemd").join("user").join(TRAY_UNIT);
    if unit_path.is_file() {
        return true;
    }
    let (ok, _) = systemctl(&["cat", TRAY_UNIT]);
    ok
}

fn remove_desktop_autostart() {
    let _ = fs::remove_file(autostart_file());
}

/// ¿Arranca la bandeja al iniciar sesión?
pub fn is_enabled() -> bool {
    if unit_installed() {
        let (ok, out) = systemctl(&["is-enabled", TRAY_UNIT]);
        return ok
            && matches!(
                out.as_str(),
                "enabled" | "enabled-runtime" | "static" | "alias"
            );
    }
    match fs::read_to_string(autostart_file()) {
        Ok(content) => {
            !content.contains("Hidden=true") && content.contains(&format!("Exec={AUTOSTART_EXEC}"))
        }
        Err(_) => false,
    }
}

/// Activa o desactiva autostart (una sola fuente).
pub fn set_enabled(enabled: bool) -> Result<bool, String> {
    if unit_installed() {
        let action = if enabled { "enable" } else { "disable" };
        let (ok, _) = systemctl(&[action, TRAY_UNIT]);
        if ok {
            remove_desktop_autostart();
            return Ok(enabled);
        }
    }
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn autostart_content_incluye_exec() {
        assert!(autostart_content().contains(AUTOSTART_EXEC));
    }
}
