//! Mesa de luz Tauri 2: núcleo en proceso + animaciones solo vía CLI.

mod autostart;
mod cli_spawn;
mod permissions;
mod prefs;

use std::sync::{Arc, Mutex};

use ilutex::api::{self, Rgb};
use ilutex_animctl::{AnimationController, Phase};
use tauri::{Manager, State};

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
#[serde(deny_unknown_fields)]
pub struct PrefsDto {
    pub theme: String,
    pub effects: bool,
    pub restore_on_login: bool,
    pub autostart: bool,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct ParsedColorDto {
    pub r: u8,
    pub g: u8,
    pub b: u8,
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

/// Contrato de dispositivo: color, brillo, apagado, restauración y animación.
pub trait Backend: Send + Sync {
    fn name(&self) -> &'static str;
    fn set_color(&self, rgb: Rgb) -> Result<(), String>;
    fn status(&self) -> Result<StatusDto, String>;
    fn set_brightness(&self, pct: u32) -> Result<(), String>;
    fn power_off(&self) -> Result<(), String>;
    fn restore(&self) -> Result<(), String>;
    fn start_animation(&self, mode: &str) -> Result<(), String>;
    fn stop_animation(&self) -> Result<(), String>;
}

struct RealBackend {
    anim: Arc<AnimationController>,
}

impl Backend for RealBackend {
    fn name(&self) -> &'static str {
        "real"
    }

    fn set_color(&self, rgb: Rgb) -> Result<(), String> {
        api::set_color(rgb).map_err(|e| String::from(permissions::map_error(&e.to_string())))
    }

    fn status(&self) -> Result<StatusDto, String> {
        let mut dto = api::status()
            .map_err(|e| String::from(permissions::map_error(&e.to_string())))
            .map(|s| StatusDto::from_persisted(s, self.name()))?;
        // La ventana muestra activa mientras el controlador aún no ha terminado.
        match self.anim.phase() {
            Phase::Starting | Phase::Active => {
                if dto.mode == "fijar" {
                    dto.mode = "animacion".into();
                }
            }
            Phase::Failed(msg) => {
                return Err(String::from(permissions::map_error(&msg)));
            }
            Phase::Idle | Phase::Finished => {}
        }
        Ok(dto)
    }

    fn set_brightness(&self, pct: u32) -> Result<(), String> {
        map_cli_err(cli_spawn::brightness(pct))
    }

    fn power_off(&self) -> Result<(), String> {
        map_cli_err(cli_spawn::off())
    }

    fn restore(&self) -> Result<(), String> {
        map_cli_err(cli_spawn::restore())
    }

    fn start_animation(&self, mode: &str) -> Result<(), String> {
        self.anim
            .start(mode)
            .map_err(|e| String::from(permissions::map_error(&e)))
    }

    fn stop_animation(&self) -> Result<(), String> {
        self.anim
            .stop()
            .map_err(|e| String::from(permissions::map_error(&e)))
    }
}

struct MockBackend {
    inner: Mutex<StatusDto>,
}

fn lock_status(inner: &Mutex<StatusDto>) -> Result<std::sync::MutexGuard<'_, StatusDto>, String> {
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
        let mut guard = lock_status(&self.inner)?;
        guard.base_hex = hex;
        guard.power = "on".into();
        guard.mode = "fijar".into();
        Ok(())
    }

    fn status(&self) -> Result<StatusDto, String> {
        Ok(lock_status(&self.inner)?.clone())
    }

    fn set_brightness(&self, pct: u32) -> Result<(), String> {
        let mut guard = lock_status(&self.inner)?;
        guard.brightness = pct.min(100);
        if guard.power == "off" {
            guard.power = "on".into();
            guard.mode = "fijar".into();
        }
        Ok(())
    }

    fn power_off(&self) -> Result<(), String> {
        let mut guard = lock_status(&self.inner)?;
        guard.power = "off".into();
        guard.mode = "fijar".into();
        Ok(())
    }

    fn restore(&self) -> Result<(), String> {
        let mut guard = lock_status(&self.inner)?;
        guard.power = "on".into();
        guard.mode = "fijar".into();
        Ok(())
    }

    fn start_animation(&self, mode: &str) -> Result<(), String> {
        let mode = mode.trim().to_lowercase();
        if !matches!(mode.as_str(), "breathe" | "rainbow") {
            return Err(format!("animación desconocida: {mode}"));
        }
        let mut guard = lock_status(&self.inner)?;
        guard.power = "on".into();
        guard.mode = mode;
        Ok(())
    }

    fn stop_animation(&self) -> Result<(), String> {
        let mut guard = lock_status(&self.inner)?;
        guard.mode = "fijar".into();
        guard.power = "on".into();
        Ok(())
    }
}

fn backend_from_env(anim: Arc<AnimationController>) -> Arc<dyn Backend> {
    match std::env::var("ILUTEX_BACKEND").as_deref() {
        Ok("mock") => Arc::new(MockBackend::new()),
        _ => Arc::new(RealBackend { anim }),
    }
}

struct BackendHandle(Arc<dyn Backend>);
struct AnimHandle(Arc<AnimationController>);

fn phase_label(phase: &Phase) -> String {
    match phase {
        Phase::Idle => "idle".into(),
        Phase::Starting => "starting".into(),
        Phase::Active => "active".into(),
        Phase::Finished => "finished".into(),
        Phase::Failed(msg) => format!("failed:{msg}"),
    }
}

fn map_cli_err(r: Result<(), String>) -> Result<(), String> {
    r.map_err(|e| String::from(permissions::map_error(&e)))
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

/// Parser único del núcleo (hex o nombre); la UI no reimplementa la gramática.
#[tauri::command]
async fn parse_color(input: String) -> Result<ParsedColorDto, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (r, g, b) = api::parse_color(&input)?;
        Ok(ParsedColorDto { r, g, b })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Variante de UI: `ILUTEX_UI=v1|v2` (defecto v1 hasta la RC).
#[tauri::command]
fn ui_variant() -> String {
    match std::env::var("ILUTEX_UI") {
        Ok(v) if v.trim().eq_ignore_ascii_case("v2") => "v2".into(),
        _ => "v1".into(),
    }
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

#[derive(Debug, Clone, serde::Serialize)]
pub struct DiagnosisLine {
    pub id: String,
    pub ok: bool,
    pub detail: String,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct DiagnosisDto {
    pub lines: Vec<DiagnosisLine>,
}

/// Cinco comprobaciones de acceso (solo lectura).
#[tauri::command]
async fn run_diagnosis() -> Result<DiagnosisDto, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let mut lines = Vec::new();
        let status = api::status();
        let keyboard_ok = status.is_ok();
        lines.push(DiagnosisLine {
            id: "keyboard".into(),
            ok: keyboard_ok,
            detail: match &status {
                Ok(s) => format!("detectado · {}", s.base_hex),
                Err(e) => e.to_string(),
            },
        });
        // Hidraw / grupo / candado se infieren del mensaje si falla el status.
        let err = status
            .as_ref()
            .err()
            .map(|e| e.to_string())
            .unwrap_or_default();
        let lower = err.to_lowercase();
        let hidraw_ok = keyboard_ok || !lower.contains("hidraw") && !lower.contains("permission");
        lines.push(DiagnosisLine {
            id: "hidraw".into(),
            ok: keyboard_ok || hidraw_ok,
            detail: if keyboard_ok {
                "nodo accesible".into()
            } else if lower.contains("permission") || lower.contains("hidraw") {
                err.clone()
            } else {
                "sin evidencia de denegación hidraw".into()
            },
        });
        let group_ok = !lower.contains("grupo ilutex");
        lines.push(DiagnosisLine {
            id: "group".into(),
            ok: group_ok,
            detail: if group_ok {
                "sin rechazo por grupo".into()
            } else {
                err.clone()
            },
        });
        let dir_ok = !lower.contains("0750") && !lower.contains("modo");
        lines.push(DiagnosisLine {
            id: "lockdir".into(),
            ok: dir_ok,
            detail: if dir_ok {
                "sin rechazo de modo /run/ilutex".into()
            } else {
                err.clone()
            },
        });
        let systemd_ok = matches!(
            autostart::resolve_mechanism(),
            autostart::Mechanism::Systemd
        );
        lines.push(DiagnosisLine {
            id: "systemd".into(),
            ok: systemd_ok,
            detail: if systemd_ok {
                "unidad de usuario visible".into()
            } else {
                "sin systemd de usuario; bandeja al inicio vía XDG o deshabilitada".into()
            },
        });
        Ok(DiagnosisDto { lines })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
async fn set_brightness(pct: u32, handle: State<'_, BackendHandle>) -> Result<(), String> {
    if pct > 100 {
        return Err("INVALID_INPUT: brightness must be 0..=100".into());
    }
    let backend = handle.0.clone();
    tauri::async_runtime::spawn_blocking(move || backend.set_brightness(pct))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn run_animation(mode: String, handle: State<'_, BackendHandle>) -> Result<(), String> {
    let normalized = mode.trim().to_ascii_lowercase();
    if normalized != "breathe" && normalized != "rainbow" {
        return Err("INVALID_INPUT: effect must be breathe|rainbow".into());
    }
    let backend = handle.0.clone();
    tauri::async_runtime::spawn_blocking(move || backend.start_animation(&normalized))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn stop_animation(handle: State<'_, BackendHandle>) -> Result<(), String> {
    let backend = handle.0.clone();
    tauri::async_runtime::spawn_blocking(move || backend.stop_animation())
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn restore_color(handle: State<'_, BackendHandle>) -> Result<(), String> {
    let backend = handle.0.clone();
    tauri::async_runtime::spawn_blocking(move || backend.restore())
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn power_off(handle: State<'_, BackendHandle>) -> Result<(), String> {
    let backend = handle.0.clone();
    tauri::async_runtime::spawn_blocking(move || backend.power_off())
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn animation_phase(handle: State<'_, AnimHandle>) -> Result<String, String> {
    Ok(phase_label(&handle.0.phase()))
}

/// Arranca la aplicación Tauri.
///
/// Abrir la ventana no escribe en el dispositivo: la restauración al login
/// la hace `ilutex restore --on-login` (systemd), no el arranque de la mesa.
pub fn run() {
    let anim = Arc::new(AnimationController::new());
    let backend = backend_from_env(Arc::clone(&anim));
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }
        }))
        .manage(BackendHandle(backend))
        .manage(AnimHandle(anim))
        .setup(|app| {
            if ui_variant() == "v2" {
                if let Some(window) = app.get_webview_window("main") {
                    if let Ok(mut url) = window.url() {
                        url.set_path("v2.html");
                        let _ = window.navigate(url);
                    }
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            set_color,
            parse_color,
            ui_variant,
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
            animation_phase,
            run_diagnosis,
            app_version,
        ])
        .run(tauri::generate_context!())
        .expect("error al ejecutar ilutex-gui");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    /// Backend de prueba: cuenta escrituras sin tocar hardware ni CLI.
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

        fn note_write(&self) {
            self.writes.fetch_add(1, Ordering::SeqCst);
        }
    }

    impl Backend for CountingBackend {
        fn name(&self) -> &'static str {
            "counting"
        }

        fn set_color(&self, rgb: Rgb) -> Result<(), String> {
            self.note_write();
            let hex = format!("{:02x}{:02x}{:02x}", rgb.0, rgb.1, rgb.2);
            let mut guard = lock_status(&self.inner)?;
            guard.base_hex = hex;
            guard.power = "on".into();
            guard.mode = "fijar".into();
            Ok(())
        }

        fn status(&self) -> Result<StatusDto, String> {
            Ok(lock_status(&self.inner)?.clone())
        }

        fn set_brightness(&self, pct: u32) -> Result<(), String> {
            self.note_write();
            let mut guard = lock_status(&self.inner)?;
            guard.brightness = pct.min(100);
            Ok(())
        }

        fn power_off(&self) -> Result<(), String> {
            self.note_write();
            let mut guard = lock_status(&self.inner)?;
            guard.power = "off".into();
            guard.mode = "fijar".into();
            Ok(())
        }

        fn restore(&self) -> Result<(), String> {
            self.note_write();
            let mut guard = lock_status(&self.inner)?;
            guard.power = "on".into();
            guard.mode = "fijar".into();
            Ok(())
        }

        fn start_animation(&self, mode: &str) -> Result<(), String> {
            self.note_write();
            let mut guard = lock_status(&self.inner)?;
            guard.mode = mode.into();
            guard.power = "on".into();
            Ok(())
        }

        fn stop_animation(&self) -> Result<(), String> {
            self.note_write();
            let mut guard = lock_status(&self.inner)?;
            guard.mode = "fijar".into();
            Ok(())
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
    fn mock_cubre_todas_las_acciones_sin_cli() {
        let b = MockBackend::new();
        b.set_brightness(40).unwrap();
        assert_eq!(b.status().unwrap().brightness, 40);
        b.start_animation("breathe").unwrap();
        assert_eq!(b.status().unwrap().mode, "breathe");
        b.stop_animation().unwrap();
        assert_eq!(b.status().unwrap().mode, "fijar");
        b.start_animation("rainbow").unwrap();
        b.power_off().unwrap();
        let off = b.status().unwrap();
        assert_eq!(off.power, "off");
        assert_eq!(off.mode, "fijar");
        b.restore().unwrap();
        let on = b.status().unwrap();
        assert_eq!(on.power, "on");
        assert_eq!(on.mode, "fijar");
        assert!(b.start_animation("nope").is_err());
    }

    #[test]
    fn mock_impl_no_usa_command() {
        let src = include_str!("lib.rs");
        let mock_impl = src
            .split("impl Backend for MockBackend")
            .nth(1)
            .unwrap_or("")
            .split("fn backend_from_env")
            .next()
            .unwrap_or("");
        assert!(
            !mock_impl.contains("cli_spawn") && !mock_impl.contains("Command"),
            "MockBackend no debe lanzar el CLI real"
        );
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
        let src = include_str!("lib.rs");
        let run_body = src
            .split("pub fn run()")
            .nth(1)
            .unwrap_or("")
            .split("#[cfg(test)]")
            .next()
            .unwrap_or("");
        // setup solo puede navegar a v2; no restaurar HID al abrir.
        let setup_body = run_body
            .split(".setup(|app| {")
            .nth(1)
            .unwrap_or("")
            .split("})")
            .next()
            .unwrap_or("");
        assert!(
            !setup_body.contains("restore"),
            "abrir la ventana no debe restaurar el teclado"
        );
        assert!(
            !run_body.contains("restore_on_login"),
            "la mesa no usa restore_on_login del JSON al arrancar"
        );
        assert!(src.contains("async fn restore_color"));
    }
}
