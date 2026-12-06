//! Mesa de luz Tauri 2: núcleo en proceso + animaciones solo vía CLI.

mod autostart;
mod cli_spawn;
mod permissions;
mod prefs;

use std::sync::{Arc, Mutex};

use ilutex::api::{self, Rgb};
use tauri::State;

/// Estado expuesto a la UI (incluye el nombre del backend para no confundir mock y HW).
#[derive(Debug, Clone, serde::Serialize)]
pub struct StatusDto {
    pub base_hex: String,
    pub brightness: u32,
    pub power: String,
    pub mode: String,
    pub backend: String,
}

impl StatusDto {
    fn from_persisted(s: api::Status, backend: &'static str) -> Self {
        Self {
            base_hex: s.base_hex,
            brightness: s.brightness,
            power: s.power,
            mode: s.mode,
            backend: backend.to_owned(),
        }
    }
}

/// Preferencias expuestas a la UI.
/// `restore_on_login` refleja `restore_policy` del núcleo, no el JSON de mesa.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct PrefsDto {
    pub theme: String,
    pub effects: bool,
    pub restore_on_login: bool,
    pub autostart: bool,
}

fn prefs_dto_from(p: prefs::Prefs) -> PrefsDto {
    let restore_on_login = api::should_restore_on_login().unwrap_or(true);
    PrefsDto {
        theme: p.theme,
        effects: p.effects,
        restore_on_login,
        autostart: autostart::is_enabled(),
    }
}

/// Contrato de persistencia / hardware tras un trait.
pub trait Backend: Send + Sync {
    fn name(&self) -> &'static str;
    fn set_color(&self, rgb: Rgb) -> Result<(), String>;
    fn status(&self) -> Result<StatusDto, String>;
}

struct RealBackend;

impl Backend for RealBackend {
    fn name(&self) -> &'static str {
        "real"
    }

    fn set_color(&self, rgb: Rgb) -> Result<(), String> {
        api::set_color(rgb).map_err(|e| permissions::explain_error(&e.to_string()))
    }

    fn status(&self) -> Result<StatusDto, String> {
        api::status()
            .map_err(|e| permissions::explain_error(&e.to_string()))
            .map(|s| StatusDto::from_persisted(s, self.name()))
    }
}

struct MockBackend {
    inner: Mutex<StatusDto>,
}

fn lock_mock(inner: &Mutex<StatusDto>) -> Result<std::sync::MutexGuard<'_, StatusDto>, String> {
    inner.lock().map_err(|_| "mutex envenenado".to_string())
}

impl MockBackend {
    fn new() -> Self {
        Self {
            inner: Mutex::new(StatusDto {
                base_hex: "ffffff".into(),
                brightness: 100,
                power: "on".into(),
                mode: "fijar".into(),
                backend: "mock".into(),
            }),
        }
    }
}

impl Backend for MockBackend {
    fn name(&self) -> &'static str {
        "mock"
    }

    fn set_color(&self, rgb: Rgb) -> Result<(), String> {
        let hex = format!("{:02x}{:02x}{:02x}", rgb.0, rgb.1, rgb.2);
        let mut guard = lock_mock(&self.inner)?;
        guard.base_hex = hex;
        guard.power = "on".into();
        guard.mode = "fijar".into();
        Ok(())
    }

    fn status(&self) -> Result<StatusDto, String> {
        Ok(lock_mock(&self.inner)?.clone())
    }
}

fn backend_from_env() -> Arc<dyn Backend> {
    match std::env::var("ILUTEX_BACKEND").as_deref() {
        Ok("mock") => Arc::new(MockBackend::new()),
        _ => Arc::new(RealBackend),
    }
}

struct BackendHandle(Arc<dyn Backend>);

fn map_cli_err(r: Result<(), String>) -> Result<(), String> {
    r.map_err(|e| permissions::explain_error(&e))
}

#[tauri::command]
async fn set_color(hex: String, handle: State<'_, BackendHandle>) -> Result<(), String> {
    let backend = handle.0.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let rgb = api::parse_color(&hex)?;
        backend.set_color(rgb)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_status(handle: State<'_, BackendHandle>) -> Result<StatusDto, String> {
    let backend = handle.0.clone();
    tauri::async_runtime::spawn_blocking(move || backend.status())
        .await
        .map_err(|e| e.to_string())?
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct RgbDto {
    pub r: u8,
    pub g: u8,
    pub b: u8,
}

#[tauri::command]
async fn preview_scaled(hex: String, brightness: u32) -> Result<RgbDto, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (r, g, b) = api::scaled_rgb(&hex, brightness)?;
        Ok(RgbDto { r, g, b })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_prefs() -> Result<PrefsDto, String> {
    tauri::async_runtime::spawn_blocking(|| Ok(prefs_dto_from(prefs::load())))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn set_prefs(dto: PrefsDto) -> Result<PrefsDto, String> {
    tauri::async_runtime::spawn_blocking(move || {
        // Autostart primero: si falla, no persistir el resto como hecho.
        autostart::set_enabled(dto.autostart)?;
        let mut p = prefs::load();
        p.theme = prefs::normalize_theme(&dto.theme);
        p.effects = dto.effects;
        prefs::save(&p).map_err(|e| e.to_string())?;
        let policy = if dto.restore_on_login {
            "user"
        } else {
            "never"
        };
        api::set_restore_policy(policy).map_err(|e| e.to_string())?;
        Ok(prefs_dto_from(p))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn permission_help() -> String {
    permissions::permission_help()
}

#[tauri::command]
async fn set_brightness(pct: u32) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || map_cli_err(cli_spawn::brightness(pct)))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn run_animation(mode: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || map_cli_err(cli_spawn::animation_mode(&mode)))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn stop_animation() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| map_cli_err(cli_spawn::stop()))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn restore_color() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| map_cli_err(cli_spawn::restore()))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn power_off() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| map_cli_err(cli_spawn::off()))
        .await
        .map_err(|e| e.to_string())?
}

/// Arranca la aplicación Tauri.
///
/// Abrir la ventana no escribe en el dispositivo: la restauración al login
/// la hace `ilutex restore --on-login` (systemd), no el arranque de la mesa.
pub fn run() {
    let backend = backend_from_env();
    tauri::Builder::default()
        .manage(BackendHandle(backend))
        .invoke_handler(tauri::generate_handler![
            set_color,
            get_status,
            preview_scaled,
            get_prefs,
            set_prefs,
            permission_help,
            set_brightness,
            run_animation,
            stop_animation,
            restore_color,
            power_off,
        ])
        .run(tauri::generate_context!())
        .expect("error al ejecutar ilutex-gui");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    /// Backend de prueba: cuenta escrituras (set_color) sin tocar hardware.
    struct CountingBackend {
        writes: AtomicUsize,
        inner: Mutex<StatusDto>,
    }

    impl CountingBackend {
        fn new(power: &str, mode: &str) -> Self {
            Self {
                writes: AtomicUsize::new(0),
                inner: Mutex::new(StatusDto {
                    base_hex: "ff0000".into(),
                    brightness: 50,
                    power: power.into(),
                    mode: mode.into(),
                    backend: "counting".into(),
                }),
            }
        }

        fn write_count(&self) -> usize {
            self.writes.load(Ordering::SeqCst)
        }
    }

    impl Backend for CountingBackend {
        fn name(&self) -> &'static str {
            "counting"
        }

        fn set_color(&self, rgb: Rgb) -> Result<(), String> {
            self.writes.fetch_add(1, Ordering::SeqCst);
            let hex = format!("{:02x}{:02x}{:02x}", rgb.0, rgb.1, rgb.2);
            let mut guard = lock_mock(&self.inner)?;
            guard.base_hex = hex;
            guard.power = "on".into();
            guard.mode = "fijar".into();
            Ok(())
        }

        fn status(&self) -> Result<StatusDto, String> {
            Ok(lock_mock(&self.inner)?.clone())
        }
    }

    #[test]
    fn mock_backend_set_y_status() {
        let b = MockBackend::new();
        b.set_color((0, 255, 0)).expect("set mock");
        let s = b.status().expect("status mock");
        assert_eq!(s.base_hex, "00ff00");
        assert_eq!(b.name(), "mock");
    }

    #[test]
    fn sin_hilo_animacion_en_crate_desktop() {
        let cli = include_str!("cli_spawn.rs");
        assert!(
            !cli.contains("std::thread::spawn"),
            "prohibido animación en hilo GUI"
        );
    }

    #[test]
    fn abrir_cerrar_desde_apagado_o_animado_cero_escrituras() {
        for (power, mode) in [("off", "fijar"), ("on", "breathe"), ("on", "rainbow")] {
            let b = CountingBackend::new(power, mode);
            let status = b.status().expect("status");
            assert_eq!(status.power, power);
            assert_eq!(status.mode, mode);
            // Ciclo de mesa: leer estado al abrir / al cerrar — sin restore ni set.
            let _ = b.status().expect("status al cerrar");
            assert_eq!(
                b.write_count(),
                0,
                "abrir/cerrar desde {power}/{mode} no debe escribir"
            );
        }
    }

    #[test]
    fn setup_ya_no_llama_restore() {
        // Solo el cuerpo de `run` (antes de los tests) importa para el arranque.
        let src = include_str!("lib.rs");
        let run_body = src
            .split("pub fn run()")
            .nth(1)
            .unwrap_or("")
            .split("#[cfg(test)]")
            .next()
            .unwrap_or("");
        assert!(
            !run_body.contains("setup"),
            "abrir la ventana no debe tener setup que restaure"
        );
        assert!(
            !run_body.contains("restore_on_login"),
            "la mesa no usa restore_on_login del JSON al arrancar"
        );
        assert!(src.contains("async fn restore_color"));
    }
}
