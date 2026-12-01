//! Spike Tauri 2: backends real (`ilutex::api`) y mock en memoria.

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

/// Contrato de persistencia / hardware tras un trait.
pub trait Backend: Send + Sync {
    /// Nombre mostrado en la UI (`real` o `mock`).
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
        api::set_color(rgb).map_err(|e| e.to_string())
    }

    fn status(&self) -> Result<StatusDto, String> {
        api::status()
            .map_err(|e| e.to_string())
            .map(|s| StatusDto::from_persisted(s, self.name()))
    }
}

struct MockBackend {
    inner: Mutex<StatusDto>,
}

fn lock_mock(inner: &Mutex<StatusDto>) -> Result<std::sync::MutexGuard<'_, StatusDto>, String> {
    inner
        .lock()
        .map_err(|_| "mutex envenenado".to_string())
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

#[tauri::command]
fn set_color(hex: &str, handle: State<'_, BackendHandle>) -> Result<(), String> {
    let rgb = api::parse_color(hex)?;
    handle.0.set_color(rgb)
}

#[tauri::command]
fn get_status(handle: State<'_, BackendHandle>) -> Result<StatusDto, String> {
    handle.0.status()
}

/// Arranca la aplicación Tauri del spike.
pub fn run() {
    let backend = backend_from_env();
    tauri::Builder::default()
        .manage(BackendHandle(backend))
        .invoke_handler(tauri::generate_handler![set_color, get_status])
        .run(tauri::generate_context!())
        .expect("error al ejecutar ilutex-gui");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mock_backend_set_y_status() {
        let b = MockBackend::new();
        b.set_color((0, 255, 0)).expect("set mock");
        let s = b.status().expect("status mock");
        assert_eq!(s.base_hex, "00ff00");
        assert_eq!(b.name(), "mock");
    }
}