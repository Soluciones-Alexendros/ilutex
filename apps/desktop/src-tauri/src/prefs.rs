//! Preferencias de mesa: tema y efectos en JSON XDG.
//! La política de restauración vive en el estado del núcleo (`restore_policy`).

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
}

impl Default for Prefs {
    fn default() -> Self {
        Self {
            schema_version: 1,
            theme: "system".into(),
            effects: true,
        }
    }
}

/// Forma heredada del JSON (incluye `restore_on_login` una sola vez).
#[derive(Debug, Deserialize)]
struct PrefsFile {
    #[serde(default = "default_schema")]
    schema_version: u32,
    #[serde(default = "default_theme")]
    theme: String,
    #[serde(default = "default_effects")]
    effects: bool,
    /// Solo para migrar a `restore_policy` del núcleo; no se vuelve a guardar.
    #[serde(default)]
    restore_on_login: Option<bool>,
}

fn default_schema() -> u32 {
    1
}

fn default_theme() -> String {
    "system".into()
}

fn default_effects() -> bool {
    true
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

/// Aplica `restore_on_login: false` heredado → `restore_policy=never` del núcleo.
fn migrate_restore_false_to_core() {
    let _ = ilutex::api::set_restore_policy("never");
}

/// Carga preferencias de mesa; migra restore legado una sola vez al núcleo.
pub fn load() -> Prefs {
    let path = settings_path();
    if let Ok(data) = fs::read_to_string(&path) {
        if let Ok(file) = serde_json::from_str::<PrefsFile>(&data) {
            let prefs = Prefs {
                schema_version: file.schema_version,
                theme: normalize_theme(&file.theme),
                effects: file.effects,
            };
            if file.restore_on_login == Some(false) {
                migrate_restore_false_to_core();
                let _ = save(&prefs);
            } else if file.restore_on_login.is_some() {
                // Campo legado true/omitido: reescribe JSON sin restore_on_login.
                let _ = save(&prefs);
            }
            return prefs;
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
    let legacy_restore = if let Some(raw) = gsettings_raw("restore-on-login") {
        parse_gsettings_bool(&raw)
    } else if config_dir().join("ilutex").join(LEGACY_RESTORE).is_file() {
        Some(legacy_bool(LEGACY_RESTORE, true))
    } else {
        None
    };
    if legacy_restore == Some(false) {
        migrate_restore_false_to_core();
    }
    let _ = save(&p);
    p
}

/// Persiste preferencias de mesa (tema y efectos).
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
    use std::sync::Mutex;

    static ENV_LOCK: Mutex<()> = Mutex::new(());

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

    #[test]
    fn migra_restore_on_login_false_a_never() {
        let _guard = ENV_LOCK.lock().unwrap();
        let pid = std::process::id();
        let cfg = PathBuf::from(format!("/tmp/ilutex-prefs-mig-{pid}"));
        let state = PathBuf::from(format!("/tmp/ilutex-state-mig-{pid}"));
        let _ = fs::remove_dir_all(&cfg);
        let _ = fs::remove_dir_all(&state);
        use std::os::unix::fs::DirBuilderExt;
        fs::create_dir_all(cfg.join("ilutex")).unwrap();
        fs::DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(state.join("ilutex"))
            .unwrap();
        fs::write(
            state.join("ilutex/state"),
            include_str!("../../../../crates/ilutex-core/testdata/state/valid_v1.state"),
        )
        .unwrap();
        fs::write(
            cfg.join("ilutex/settings.json"),
            r#"{"schema_version":1,"theme":"dark","effects":false,"restore_on_login":false}"#,
        )
        .unwrap();

        let prev_cfg = std::env::var_os("XDG_CONFIG_HOME");
        let prev_state = std::env::var_os("XDG_STATE_HOME");
        // Reafirma el entorno justo antes de load/save (otros tests tocan XDG).
        std::env::set_var("XDG_CONFIG_HOME", &cfg);
        std::env::set_var("XDG_STATE_HOME", &state);

        let p = load();
        assert_eq!(p.theme, "dark");
        assert!(!p.effects);
        assert_eq!(ilutex::api::restore_policy().unwrap(), "never");
        std::env::set_var("XDG_CONFIG_HOME", &cfg);
        save(&p).expect("reescribir settings sin restore_on_login");
        let rewritten = fs::read_to_string(cfg.join("ilutex/settings.json")).unwrap();
        assert!(
            !rewritten.contains("restore_on_login"),
            "JSON migrado aún contiene restore_on_login: {rewritten}"
        );

        match prev_cfg {
            Some(v) => std::env::set_var("XDG_CONFIG_HOME", v),
            None => std::env::remove_var("XDG_CONFIG_HOME"),
        }
        match prev_state {
            Some(v) => std::env::set_var("XDG_STATE_HOME", v),
            None => std::env::remove_var("XDG_STATE_HOME"),
        }
        let _ = fs::remove_dir_all(&cfg);
        let _ = fs::remove_dir_all(&state);
    }
}
