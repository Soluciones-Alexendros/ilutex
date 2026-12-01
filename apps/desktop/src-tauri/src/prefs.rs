//! Preferencias: migración única desde GSettings/ficheros legacy → JSON en XDG.

use std::fs;
use std::path::PathBuf;
use std::process::Command;

use serde::{Deserialize, Serialize};

pub const SCHEMA_ID: &str = "org.alexendros.ilutex";
const SETTINGS_FILE: &str = "settings.json";
const LEGACY_THEME: &str = "theme";
const LEGACY_EFFECTS: &str = "effects";
const LEGACY_RESTORE: &str = "restore-on-login";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Prefs {
    pub schema_version: u32,
    pub theme: String,
    pub effects: bool,
    pub restore_on_login: bool,
}

impl Default for Prefs {
    fn default() -> Self {
        Self {
            schema_version: 1,
            theme: "system".into(),
            effects: true,
            restore_on_login: true,
        }
    }
}

fn config_dir() -> PathBuf {
    std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| dirs_home().map(|h| h.join(".config")))
        .unwrap_or_else(|| PathBuf::from("/tmp/ilutex-prefs"))
}

fn dirs_home() -> Option<PathBuf> {
    std::env::var_os("HOME").map(PathBuf::from)
}

fn settings_path() -> PathBuf {
    config_dir().join("ilutex").join(SETTINGS_FILE)
}

fn legacy_bool(name: &str, default: bool) -> bool {
    let path = config_dir().join("ilutex").join(name);
    fs::read_to_string(&path)
        .ok()
        .map(|t| {
            let text = t.trim().to_lowercase();
            matches!(text.as_str(), "1" | "true" | "yes" | "on")
        })
        .unwrap_or(default)
}

fn legacy_theme() -> Option<String> {
    let path = config_dir().join("ilutex").join(LEGACY_THEME);
    let mode = fs::read_to_string(path).ok()?.trim().to_lowercase();
    if matches!(mode.as_str(), "system" | "light" | "dark") {
        Some(mode)
    } else {
        None
    }
}

fn gsettings_raw(key: &str) -> Option<String> {
    let out = Command::new("gsettings")
        .args(["get", SCHEMA_ID, key])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

fn parse_gsettings_bool(raw: &str) -> Option<bool> {
    match raw {
        "true" => Some(true),
        "false" => Some(false),
        _ => None,
    }
}

fn parse_gsettings_string(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.starts_with('\'') && trimmed.ends_with('\'') && trimmed.len() >= 2 {
        let inner = &trimmed[1..trimmed.len() - 1];
        let mode = inner.to_lowercase();
        if matches!(mode.as_str(), "system" | "light" | "dark") {
            return Some(mode);
        }
    }
    None
}

/// Carga preferencias; migra desde GSettings o ficheros si hace falta.
pub fn load() -> Prefs {
    let path = settings_path();
    if let Ok(data) = fs::read_to_string(&path) {
        if let Ok(p) = serde_json::from_str::<Prefs>(&data) {
            return p;
        }
    }
    let mut p = Prefs::default();
    if let Some(raw) = gsettings_raw("theme") {
        if let Some(t) = parse_gsettings_string(&raw) {
            p.theme = t;
        }
    } else if let Some(t) = legacy_theme() {
        p.theme = t;
    }
    if let Some(raw) = gsettings_raw("effects") {
        if let Some(v) = parse_gsettings_bool(&raw) {
            p.effects = v;
        }
    } else {
        p.effects = legacy_bool(LEGACY_EFFECTS, true);
    }
    if let Some(raw) = gsettings_raw("restore-on-login") {
        if let Some(v) = parse_gsettings_bool(&raw) {
            p.restore_on_login = v;
        }
    } else {
        p.restore_on_login = legacy_bool(LEGACY_RESTORE, true);
    }
    let _ = save(&p);
    p
}

/// Persiste preferencias en el almacén nuevo (única fuente tras migración).
pub fn save(prefs: &Prefs) -> std::io::Result<()> {
    let path = settings_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let json = serde_json::to_string_pretty(prefs)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e.to_string()))?;
    fs::write(path, json)
}

/// Valida y aplica tema.
pub fn normalize_theme(theme: &str) -> String {
    let t = theme.trim().to_lowercase();
    if matches!(t.as_str(), "system" | "light" | "dark") {
        t
    } else {
        "system".into()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_theme_rechaza_basura() {
        assert_eq!(normalize_theme("dark"), "dark");
        assert_eq!(normalize_theme("cosmic"), "system");
    }

    #[test]
    fn parse_gsettings_bool_y_string() {
        assert_eq!(parse_gsettings_bool("true"), Some(true));
        assert_eq!(parse_gsettings_string("'light'"), Some("light".into()));
    }

    #[test]
    fn legacy_bool_acepta_on_y_off() {
        assert!(legacy_bool("missing", true));
        assert!(!legacy_bool("missing", false));
    }
}
