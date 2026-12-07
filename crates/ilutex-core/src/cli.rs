//! Modelo estructurado de comandos y despacho del CLI.
//!
//! `parse` valida los argumentos y `run` despacha a los `cmd_*`. Códigos de
//! salida: 0 éxito (incluida ayuda pedida), 2 uso incorrecto o valor inválido,
//! 1 error de ejecución (dispositivo, I/O, candado).
//! Cambiar color detiene la animación; el brillo no (ADR 4 / contrato).

use std::io::{self, Write};

use crate::animation::{self, MAX_FPS};
use crate::color::{self, Rgb};
use crate::error::Error;
use crate::lamp::Lamp;
use crate::state;
use crate::writer;

/// Nombre del binario usado en la ayuda y en los errores.
pub const BIN: &str = "ilutex";

/// Comando ya validado que `run` sabe ejecutar.
pub enum Command {
    /// Muestra la ayuda (salida 0 si se pidió explícitamente).
    Help,
    /// Imprime nombre y versión.
    Version,
    /// Muestra dispositivo, lámparas, tipo y estado.
    Info {
        /// Salida JSON estable (para la GUI) en vez del formato humano.
        json: bool,
    },
    /// Fija el color base y lo persiste con el brillo actual.
    Set(Rgb),
    /// Apaga la zona sin perder el estado.
    Off,
    /// Ajusta el porcentaje de brillo y reaplica el color.
    Brightness(BrightnessChange),
    /// Activa o desactiva los efectos autónomos del firmware.
    FirmwareEffects(bool),
    /// Ejecuta una animación hasta que llega una señal.
    Animation {
        /// Modo de animación.
        mode: Mode,
        /// Fotogramas por segundo, ya acotados a 1–`MAX_FPS`.
        fps: u64,
    },
    /// Detiene la animación y restaura el color base.
    Stop,
    /// Reaplica el color y brillo guardados (p. ej. al iniciar sesión).
    Restore {
        /// Si es true, respeta `restore_policy=never` (unidad systemd).
        on_login: bool,
    },
}

/// Modo de animación en primer plano.
pub enum Mode {
    /// Respiración suave sobre el color base.
    Breathe,
    /// Ciclo de arcoíris completo.
    Rainbow,
}

impl Mode {
    fn as_str(&self) -> &'static str {
        match self {
            Mode::Breathe => "breathe",
            Mode::Rainbow => "rainbow",
        }
    }
}

/// Cambio pedido para el porcentaje de brillo.
pub enum BrightnessChange {
    /// Fija el porcentaje absoluto (acotado luego a 0–100).
    Set(u32),
    /// Suma `N` al porcentaje actual.
    Up(u32),
    /// Resta `N` al porcentaje actual.
    Down(u32),
}

fn help_text() -> String {
    format!(
        "uso: {BIN} <comando>\n\
         \n  iLutex — una zona, instancia única de animación\n\
         \n  info                     información del dispositivo (nº de lámparas, ruta hidraw)\n  set <color>              asigna color — hex 'ff6400' o nombre de predefinido\n  off                      apaga (el estado se conserva)\n  brightness <+N|-N|N>     brillo — escala RGB, persistente (alias: bright)\n  firmware-effects on|off  efectos del firmware (alias: auto)\n  animation <breathe|rainbow> [--fps N]\n                           animación en primer plano; instancia única (alias: anim)\n  stop                     detiene la animación y restaura el color base\n  restore [--on-login]     reaplica el color guardado (--on-login respeta restore_policy)\n  --help, -h               muestra esta ayuda\n  --version, -V            muestra la versión\n\
         \npredefinidos: {}",
        crate::color::PRESETS
            .iter()
            .map(|(n, _)| *n)
            .collect::<Vec<_>>()
            .join(", ")
    )
}

/// Imprime la ayuda en stderr y sale con código 2 (uso incorrecto).
pub fn usage() -> ! {
    eprintln!("{}", help_text());
    std::process::exit(2)
}

fn print_help_ok() {
    println!("{}", help_text());
}

/// Aborta si la animación anterior sigue viva (no hay exclusión limpia).
fn require_writer_clear() -> Result<(), Error> {
    let r = animation::stop_animation();
    if !r.writer_cleared() {
        return Err(Error::Io(io::Error::new(
            io::ErrorKind::AlreadyExists,
            "la animación anterior sigue viva; no se escribe en el dispositivo",
        )));
    }
    Ok(())
}

/// Toma el candado y solo entonces abre el HID. `info` no pasa por aquí.
fn with_hid_write(op: impl FnOnce() -> Result<(), Error>) -> Result<(), Error> {
    let _guard = writer::WriterGuard::acquire()?;
    if animation::animation_pid_alive().is_some() {
        return Err(Error::Io(io::Error::new(
            io::ErrorKind::AlreadyExists,
            "la animación anterior sigue viva; no se abre el dispositivo",
        )));
    }
    op()
}

/// Valida `args` (sin el nombre del binario) y construye el comando.
pub fn parse(args: &[String]) -> Result<Command, Error> {
    match args.first().map(String::as_str) {
        Some("--help" | "-h" | "help") => Ok(Command::Help),
        Some("--version" | "-V") => Ok(Command::Version),
        Some("info") => match args.get(1).map(String::as_str) {
            None => Ok(Command::Info { json: false }),
            Some("--json") if args.len() == 2 => Ok(Command::Info { json: true }),
            _ => Err(Error::Usage),
        },
        Some("set") => {
            if args.len() > 2 {
                return Err(Error::Usage);
            }
            let s = args.get(1).map_or("", String::as_str);
            let c = color::parse_color(s).map_err(|e| Error::Invalid(e.to_string()))?;
            Ok(Command::Set(c))
        }
        Some("off") if args.len() == 1 => Ok(Command::Off),
        Some("brightness" | "bright") => {
            if args.len() > 2 {
                return Err(Error::Usage);
            }
            let a = args.get(1).map_or("", String::as_str);
            Ok(Command::Brightness(parse_brightness(a)?))
        }
        Some("firmware-effects" | "auto") => {
            if args.len() > 2 {
                return Err(Error::Usage);
            }
            let a = args.get(1).map_or("", String::as_str);
            let on = match a {
                "on" => true,
                "off" => false,
                "" => {
                    return Err(Error::Invalid(
                        "firmware-effects requiere 'on' u 'off'".into(),
                    ));
                }
                other => {
                    return Err(Error::Invalid(format!(
                        "firmware-effects: '{other}' no válido (válidos: on, off)"
                    )));
                }
            };
            Ok(Command::FirmwareEffects(on))
        }
        Some("animation" | "anim") => parse_animation(args),
        Some("stop") if args.len() == 1 => Ok(Command::Stop),
        Some("restore") => match args.get(1).map(String::as_str) {
            None => Ok(Command::Restore { on_login: false }),
            Some("--on-login") if args.len() == 2 => Ok(Command::Restore { on_login: true }),
            _ => Err(Error::Usage),
        },
        _ => Err(Error::Usage),
    }
}

fn parse_brightness(a: &str) -> Result<BrightnessChange, Error> {
    if let Some(d) = a.strip_prefix('+') {
        let n = if d.is_empty() {
            10
        } else {
            d.parse()
                .map_err(|_| Error::Invalid("el brillo relativo debe ser un número (+N)".into()))?
        };
        return Ok(BrightnessChange::Up(n));
    }
    if let Some(d) = a.strip_prefix('-') {
        let n = if d.is_empty() {
            10
        } else {
            d.parse()
                .map_err(|_| Error::Invalid("el brillo relativo debe ser un número (-N)".into()))?
        };
        return Ok(BrightnessChange::Down(n));
    }
    a.parse()
        .map(BrightnessChange::Set)
        .map_err(|_| Error::Invalid("el brillo debe ser un número".into()))
}

fn parse_animation(args: &[String]) -> Result<Command, Error> {
    let mode = args.get(1).cloned().unwrap_or_else(|| "breathe".into());
    let mode = match mode.as_str() {
        "breathe" => Mode::Breathe,
        "rainbow" => Mode::Rainbow,
        _ => {
            return Err(Error::Invalid(format!(
                "modo desconocido: '{mode}' (válidos: breathe, rainbow)"
            )))
        }
    };
    let mut fps: u64 = 60;
    let mut i = 2;
    while i < args.len() {
        match args[i].as_str() {
            "--fps" => {
                let v = args
                    .get(i + 1)
                    .ok_or_else(|| Error::Invalid("animation: --fps requiere un valor".into()))?;
                fps = v.parse().map_err(|_| {
                    Error::Invalid(format!(
                        "animation: --fps '{v}' no es un número (válidos: 1–{MAX_FPS})"
                    ))
                })?;
                i += 2;
            }
            other => {
                return Err(Error::Invalid(format!(
                    "animation: argumento inesperado '{other}'"
                )));
            }
        }
    }
    Ok(Command::Animation {
        mode,
        fps: fps.clamp(1, MAX_FPS),
    })
}

/// Lee los argumentos reales y ejecuta el comando resultante.
pub fn run() -> Result<(), Error> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match parse(&args)? {
        Command::Help => {
            print_help_ok();
            Ok(())
        }
        Command::Version => {
            println!("{} {}", BIN, env!("CARGO_PKG_VERSION"));
            Ok(())
        }
        Command::Info { json } => cmd_info(json),
        Command::Set(c) => cmd_set(c),
        Command::Off => cmd_off(),
        Command::Brightness(change) => cmd_brightness(change),
        Command::FirmwareEffects(on) => cmd_firmware_effects(on),
        Command::Animation { mode, fps } => cmd_animation(mode, fps),
        Command::Stop => cmd_stop(),
        Command::Restore { on_login } => cmd_restore(on_login),
    }
}

/// CLI-06: el hardware se consulta antes que las preferencias. Un fallo de
/// XDG/estado no debe impedir el diagnóstico del dispositivo; el informe
/// parcial deja explícito que faltan preferencias.
fn cmd_info(json: bool) -> Result<(), Error> {
    let path = Lamp::find()?;
    let mut l = Lamp::open()?;
    let (count, kind) = l.attrs()?;
    let prefs = state::load_persisted();
    print!(
        "{}",
        format_info_report(&path, count, kind, prefs.as_ref(), json)
    );
    Ok(())
}

/// Formatea `info` / `info --json` a partir de HW ya leído y prefs opcionales.
///
/// Separado de `cmd_info` para poder fijar el fallo parcial sin hardware.
fn format_info_report(
    path: &std::path::Path,
    count: u16,
    kind: u32,
    prefs: Result<&state::PersistedState, &io::Error>,
    json: bool,
) -> String {
    let version = env!("CARGO_PKG_VERSION");
    let device = path.to_string_lossy();
    match prefs {
        Ok(st) => {
            let hex = color::to_hex(st.base_color);
            if json {
                format!(
                    "{{\"version\":\"{version}\",\"device\":\"{}\",\"lamps\":{count},\"kind\":{kind},\
                     \"state\":\"{hex}\",\"brightness\":{},\"power\":\"{}\",\"mode\":\"{}\",\
                     \"state_origin\":\"persisted_preference\",\
                     \"brightness_origin\":\"persisted_preference\"}}\n",
                    json_escape(&device),
                    st.brightness,
                    json_escape(&st.power),
                    json_escape(&st.mode),
                )
            } else {
                format!(
                    "dispositivo : {}\n\
                     nº lámparas : {count}\n\
                     tipo        : {kind} (lo que declara el firmware; en este modelo es engañoso)\n\
                     preferencia : #{hex} @ %{} (no es una medición física)\n\
                     modo        : {} · power={}\n",
                    path.display(),
                    st.brightness,
                    st.mode,
                    st.power,
                )
            }
        }
        Err(e) => {
            if json {
                format!(
                    "{{\"version\":\"{version}\",\"device\":\"{}\",\"lamps\":{count},\"kind\":{kind},\
                     \"state\":null,\"brightness\":null,\"power\":null,\"mode\":null,\
                     \"state_origin\":\"unavailable\",\"brightness_origin\":\"unavailable\",\
                     \"preference_error\":\"{}\"}}\n",
                    json_escape(&device),
                    json_escape(&e.to_string()),
                )
            } else {
                format!(
                    "dispositivo : {}\n\
                     nº lámparas : {count}\n\
                     tipo        : {kind} (lo que declara el firmware; en este modelo es engañoso)\n\
                     preferencia : no disponible ({e})\n",
                    path.display(),
                )
            }
        }
    }
}

/// Escapa un texto para incrustarlo entre comillas en JSON (sin dependencias).
fn json_escape(s: &str) -> String {
    use std::fmt::Write as _;
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            c if c < '\u{20}' => {
                // `c < '\u{20}'` → código 0–31; cabe en u32 sin truncar.
                // `clippy::cast_possible_truncation`: char es u32 en Rust; cast es no-op.
                #[allow(clippy::cast_possible_truncation)]
                let code = c as u32;
                let _ = write!(out, "\\u{code:04x}");
            }
            c => out.push(c),
        }
    }
    out
}

fn cmd_set(c: Rgb) -> Result<(), Error> {
    // Un solo camino: brillo leído bajo el candado (H10 / `api::set_color`).
    crate::api::set_color(c)?;
    Ok(())
}

fn cmd_off() -> Result<(), Error> {
    require_writer_clear()?;
    with_hid_write(|| {
        let mut l = Lamp::open()?;
        l.autonomous(false)?;
        l.color((0, 0, 0))?;
        state::set_runtime_mode("fijar", "off")?;
        Ok(())
    })
}

fn brightness_delta(change: &BrightnessChange, current: u32) -> u32 {
    match change {
        BrightnessChange::Set(n) => *n,
        BrightnessChange::Up(n) => current.saturating_add(*n),
        BrightnessChange::Down(n) => current.saturating_sub(*n),
    }
    .clamp(0, 100)
}

/// Transición única a color fijo tras un ajuste de brillo sin animación (KBC-17).
fn apply_fixed_brightness_transition(st: &mut state::PersistedState, new_brightness: u32) {
    st.brightness = new_brightness;
    st.power = "on".into();
    st.mode = "fijar".into();
}

/// `BrightnessChange` es `Copy` pequeño (discriminante + u32, 8 bytes);
/// pasar por valor es más eficiente que por referencia.
/// `clippy::needless_pass_by_value`: tipo `Copy` trivial; valor preferido.
#[allow(clippy::needless_pass_by_value)]
fn cmd_brightness(change: BrightnessChange) -> Result<(), Error> {
    // Barrera de test antes del candado de estado: ambos hijos se sincronizan
    // y luego serializan el RMW (KBC-03). Producción no compila este bloque.
    #[cfg(test)]
    wait_brightness_test_barrier();
    // No detiene la animación: relee el porcentaje (ADR 4).
    // Sin animación: candado HID y, dentro, transacción breve de estado
    // (orden HID → estado). Con animación: solo el candado de estado.
    let new = if animation::animation_pid_alive().is_none() {
        require_writer_clear()?;
        let mut saved = 0u32;
        with_hid_write(|| {
            saved = state::with_state_txn(|| {
                let mut st = state::load_persisted()?;
                let new = brightness_delta(&change, st.brightness);
                // KBC-17: tras desactivar autónomos y escribir color fijo, el
                // modo persistido debe ser `fijar`/`on` aunque power ya era on
                // (p. ej. mode=firmware). Antes solo se actualizaba si power=off.
                apply_fixed_brightness_transition(&mut st, new);
                let mut l = Lamp::open()?;
                l.autonomous(false)?;
                l.color(color::scale(st.base_color, new))?;
                state::save_persisted(&st)?;
                Ok(new)
            })?;
            Ok(())
        })?;
        saved
    } else {
        state::update_brightness(|cur| brightness_delta(&change, cur), false)?.1
    };
    println!("brillo: %{new}");
    Ok(())
}

/// Espera el fichero «go» de `ILUTEX_TEST_BRIGHTNESS_BARRIER` tras anunciar listo.
/// Solo existe bajo `cfg(test)`; producción no la compila.
#[cfg(test)]
fn wait_brightness_test_barrier() {
    use std::path::PathBuf;
    use std::time::{Duration, Instant};

    let Ok(go) = std::env::var("ILUTEX_TEST_BRIGHTNESS_BARRIER") else {
        return;
    };
    let go = PathBuf::from(go);
    let Some(dir) = go.parent() else {
        return;
    };
    let ready = dir.join(format!("ready-{}", std::process::id()));
    let _ = std::fs::write(&ready, b"ready\n");
    let deadline = Instant::now() + Duration::from_secs(10);
    while !go.exists() {
        assert!(
            Instant::now() < deadline,
            "timeout esperando barrera de brillo en {}",
            go.display()
        );
        std::thread::sleep(Duration::from_millis(5));
    }
}

fn cmd_firmware_effects(on: bool) -> Result<(), Error> {
    require_writer_clear()?;
    let mode = if on { "firmware" } else { "fijar" };
    with_hid_write(|| {
        Lamp::open()?.autonomous(on)?;
        state::set_runtime_mode(mode, "on")?;
        Ok(())
    })
}

/// `Mode` es `Copy` trivial (discriminante solo, 1 byte); `fps` es u64.
/// Ambos por valor: más eficiente que referencias para tipos `Copy` pequeños.
/// `clippy::needless_pass_by_value`: tipos `Copy` triviales; valor preferido.
#[allow(clippy::needless_pass_by_value)]
fn cmd_animation(mode: Mode, fps: u64) -> Result<(), Error> {
    // KBC-04/05: run_animation publica el modo tras adquirir recursos y hace
    // el guardado final antes de liberar AnimationLock.
    animation::run_animation(mode.as_str(), fps).map_err(Error::from)
}

fn cmd_stop() -> Result<(), Error> {
    use animation::StopResult;
    let (base, pct) = state::load_state()?;
    let r = animation::stop_animation();
    match r {
        StopResult::SigueViva => {
            return Err(Error::Io(io::Error::new(
                io::ErrorKind::TimedOut,
                "la animación no respondió a SIGTERM; no se escribe en el dispositivo",
            )));
        }
        StopResult::Detenida => {
            with_hid_write(|| {
                state::apply(&mut Lamp::open()?, base, pct)?;
                Ok(())
            })?;
            println!("animación detenida; color base restaurado");
        }
        StopResult::NoHabia => {
            debug_assert!(!r.had_animation());
            println!("no hay ninguna animación en marcha");
        }
    }
    Ok(())
}

/// Código de salida del CLI para un error ya listo (H13: `Invalid` → 2).
pub(crate) fn exit_code(err: &Error) -> i32 {
    match err {
        Error::Usage | Error::Invalid(_) => 2,
        Error::Io(_) => 1,
    }
}

/// Gramática CLI: `ilutex: <qué falló>. <por qué>. <qué hacer>.`
fn format_cli_error(err: &Error) -> String {
    let raw = err.to_string();
    let lower = raw.to_lowercase();
    let (what, why, action) = if lower.contains("permission")
        || lower.contains("permiso")
        || lower.contains("eacces")
        || lower.contains("hidraw")
    {
        (
            "no pude escribir en el teclado",
            "falta permiso sobre hidraw o el grupo ilutex",
            "añade tu usuario al grupo (`sudo usermod -aG ilutex \"$USER\"`) y vuelve a iniciar sesión",
        )
    } else if lower.contains("0750")
        || lower.contains("debe ser modo")
        || (lower.contains("/run/ilutex") && lower.contains("modo"))
    {
        (
            "el directorio de control no es seguro",
            "se esperaba /run/ilutex en modo 0750 root:ilutex",
            "reaplica tmpfiles (`sudo systemd-tmpfiles --create`)",
        )
    } else if lower.contains("writer.lock") || lower.contains("flock") || lower.contains("ocupado")
    {
        (
            "otro proceso está escribiendo",
            "el candado del escritor está tomado",
            "espera unos segundos o ejecuta `ilutex stop`",
        )
    } else if lower.contains("desconect") || lower.contains("enodev") || lower.contains("enxio") {
        (
            "el teclado se desconectó",
            "el dispositivo HID ya no responde",
            "reconecta el USB y comprueba con `ilutex info`",
        )
    } else if lower.contains("no encontr")
        || lower.contains("not found")
        || lower.contains("ausente")
    {
        (
            "no encuentro el teclado",
            "ningún hidraw coincide con el perfil LampArray",
            "comprueba el cable y ejecuta `ilutex info`",
        )
    } else if matches!(err, Error::Usage) {
        (
            "uso incorrecto",
            "faltan argumentos o el comando no existe",
            "consulta `ilutex --help`",
        )
    } else if matches!(err, Error::Invalid(_)) {
        (
            "valor inválido",
            raw.as_str(),
            "corrige el argumento y reintenta",
        )
    } else {
        (
            "la operación falló",
            raw.as_str(),
            "reintenta o ejecuta `ilutex info`",
        )
    };
    format!("{BIN}: {what}. {why}. {action}.")
}

/// Punto de entrada: traduce el resultado a stderr y al código de salida
/// (2 para uso o valor inválido, 1 para fallos de ejecución).
pub fn main() {
    match run() {
        Ok(()) => {}
        Err(Error::Usage) => usage(),
        Err(e) => {
            let code = exit_code(&e);
            let _ = writeln!(io::stderr(), "{}", format_cli_error(&e));
            std::process::exit(code);
        }
    }
}

fn cmd_restore(on_login: bool) -> Result<(), Error> {
    if on_login && !state::should_restore_on_login()? {
        println!("restauración omitida (restore_policy=never)");
        return Ok(());
    }
    let (base, pct) = state::load_state()?;
    require_writer_clear()?;
    with_hid_write(|| {
        state::apply(&mut Lamp::open()?, base, pct)?;
        Ok(())
    })?;
    println!(
        "restaurado: #{:02x}{:02x}{:02x} @ %{pct}",
        base.0, base.1, base.2
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt};
    use std::path::{Path, PathBuf};
    use std::process::Stdio;
    use std::sync::MutexGuard;
    use std::time::{Duration, Instant};

    fn args(v: &[&str]) -> Vec<String> {
        v.iter().map(ToString::to_string).collect()
    }

    struct BrightnessEnv {
        _lock: MutexGuard<'static, ()>,
        prev_state: Option<std::ffi::OsString>,
        prev_runtime: Option<std::ffi::OsString>,
        prev_writer: Option<std::ffi::OsString>,
    }

    impl Drop for BrightnessEnv {
        fn drop(&mut self) {
            // SAFETY: TEST_ENV_LOCK sigue tomado; restauramos el entorno.
            unsafe {
                match self.prev_state.take() {
                    Some(v) => std::env::set_var("XDG_STATE_HOME", v),
                    None => std::env::remove_var("XDG_STATE_HOME"),
                }
                match self.prev_runtime.take() {
                    Some(v) => std::env::set_var("XDG_RUNTIME_DIR", v),
                    None => std::env::remove_var("XDG_RUNTIME_DIR"),
                }
                match self.prev_writer.take() {
                    Some(v) => std::env::set_var("ILUTEX_WRITER_LOCK", v),
                    None => std::env::remove_var("ILUTEX_WRITER_LOCK"),
                }
            }
        }
    }

    fn tmp_brightness_env(tag: &str) -> (PathBuf, PathBuf, BrightnessEnv) {
        let guard = crate::TEST_ENV_LOCK
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let root = PathBuf::from(format!(
            "/tmp/ilutex-brightness-{}-{tag}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&root);
        let state = root.join("state");
        let runtime = root.join("runtime");
        fs::DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(state.join("ilutex"))
            .unwrap();
        fs::DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(runtime.join("ilutex"))
            .unwrap();
        let writer = runtime.join("writer.lock");
        fs::OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .mode(0o660)
            .open(&writer)
            .unwrap();
        let prev_state = std::env::var_os("XDG_STATE_HOME");
        let prev_runtime = std::env::var_os("XDG_RUNTIME_DIR");
        let prev_writer = std::env::var_os("ILUTEX_WRITER_LOCK");
        // SAFETY: TEST_ENV_LOCK serializa el entorno de tests.
        unsafe {
            std::env::set_var("XDG_STATE_HOME", &state);
            std::env::set_var("XDG_RUNTIME_DIR", &runtime);
            std::env::set_var("ILUTEX_WRITER_LOCK", &writer);
        }
        (
            root,
            state,
            BrightnessEnv {
                _lock: guard,
                prev_state,
                prev_runtime,
                prev_writer,
            },
        )
    }

    /// Hijo del patrón `writer.rs`: `--exact` + env. Solo actúa con la marca.
    #[test]
    fn brightness_hijo_concurrencia() {
        if std::env::var_os("ILUTEX_BRIGHTNESS_CHILD").is_none() {
            return;
        }
        match cmd_brightness(BrightnessChange::Up(10)) {
            Ok(()) => std::process::exit(0),
            Err(e) => {
                // `process::exit` salta el flush del capture de libtest: volcar
                // el error junto a la barrera para que el padre lo muestre.
                if let Ok(go) = std::env::var("ILUTEX_TEST_BRIGHTNESS_BARRIER") {
                    let err =
                        PathBuf::from(go).with_file_name(format!("err-{}", std::process::id()));
                    let _ = fs::write(&err, format!("brightness hijo: {e}\n"));
                }
                eprintln!("brightness hijo: {e}");
                let _ = std::io::Write::flush(&mut std::io::stderr());
                std::process::exit(1);
            }
        }
    }

    fn spawn_brightness_hijo(state: &Path, runtime: &Path, go: &Path) -> std::process::Child {
        let mut cmd = std::process::Command::new(std::env::current_exe().unwrap());
        cmd.args(["--exact", "cli::tests::brightness_hijo_concurrencia"])
            .env("ILUTEX_BRIGHTNESS_CHILD", "1")
            .env("ILUTEX_TEST_BRIGHTNESS_BARRIER", go)
            .env("XDG_STATE_HOME", state)
            .env("XDG_RUNTIME_DIR", runtime)
            .env_remove("RUST_TEST_THREADS")
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        // El candado HID del padre no siempre se hereda en todos los runners.
        if let Ok(lock) = std::env::var("ILUTEX_WRITER_LOCK") {
            cmd.env("ILUTEX_WRITER_LOCK", lock);
        }
        cmd.spawn().expect("hijo de brillo")
    }

    /// KBC-03: dos `+10` concurrentes desde 50 con animación viva → 70.
    #[test]
    fn kbc03_dos_up_concurrentes_serializan_a_70() {
        let (root, state_home, _env) = tmp_brightness_env("kbc03");
        let runtime = root.join("runtime");
        let barrier_dir = root.join("barrier");
        fs::create_dir_all(&barrier_dir).unwrap();
        let go = barrier_dir.join("go");

        let st = state::PersistedState {
            brightness: 50,
            mode: "breathe".into(),
            ..Default::default()
        };
        state::save_persisted(&st).unwrap();
        assert_eq!(state::load_persisted().unwrap().brightness, 50);

        // Identidad estricta (KBC-06): basename exacto de exe/argv0, no subcadena.
        // Copia del binario de test (no `sleep`/uutils multicall) para que el
        // proceso viva y `/proc/<pid>/exe` resuelva a `ilutex`.
        let fixtures = runtime.join("fixtures");
        fs::create_dir_all(&fixtures).unwrap();
        let anim_bin = fixtures.join("ilutex");
        let _ = fs::remove_file(&anim_bin);
        fs::copy(std::env::current_exe().unwrap(), &anim_bin)
            .expect("copiar binario de test como fixture ilutex");
        {
            use std::os::unix::fs::PermissionsExt;
            let mut perms = fs::metadata(&anim_bin).unwrap().permissions();
            perms.set_mode(perms.mode() | 0o111);
            fs::set_permissions(&anim_bin, perms).unwrap();
        }
        let mut anim = std::process::Command::new(&anim_bin)
            .args(["--exact", "animation::tests::fixture_sleep_child"])
            .env("ILUTEX_ANIM_FIXTURE_SLEEP", "8")
            .env_remove("RUST_TEST_THREADS")
            .spawn()
            .expect("animación falsa");
        let anim_pid = anim.id().cast_signed();
        let pid_path = runtime.join("ilutex/animation.pid");
        fs::write(&pid_path, anim_pid.to_string()).unwrap();
        // Esperar identidad completa (exe+argv0+uid): cmdline puede ir vacío
        // un instante tras exec; si validamos pronto, se borraba el pidfile.
        let deadline = Instant::now() + Duration::from_secs(2);
        loop {
            if animation::animation_pid_alive() == Some(anim_pid) {
                break;
            }
            // Si la carrera borró el pidfile, reponerlo mientras el proceso vive.
            if !pid_path.exists() && Path::new(&format!("/proc/{anim_pid}")).exists() {
                let _ = fs::write(&pid_path, anim_pid.to_string());
            }
            assert!(
                Instant::now() < deadline,
                "animación falsa no pasó identidad estricta (KBC-06)"
            );
            std::thread::sleep(Duration::from_millis(5));
        }

        let a = spawn_brightness_hijo(&state_home, &runtime, &go);
        let b = spawn_brightness_hijo(&state_home, &runtime, &go);
        let ready_deadline = Instant::now() + Duration::from_secs(5);
        loop {
            let ready: Vec<_> = fs::read_dir(&barrier_dir)
                .unwrap()
                .filter_map(Result::ok)
                .filter(|e| e.file_name().to_string_lossy().starts_with("ready-"))
                .collect();
            if ready.len() >= 2 {
                break;
            }
            assert!(
                Instant::now() < ready_deadline,
                "timeout esperando listos de ambos hijos"
            );
            std::thread::sleep(Duration::from_millis(5));
        }
        fs::write(&go, b"go\n").unwrap();

        let out_a = a.wait_with_output().expect("wait A");
        let out_b = b.wait_with_output().expect("wait B");
        let code_a = out_a.status.code();
        let code_b = out_b.status.code();
        let final_brightness = state::load_persisted().unwrap().brightness;
        let err_files: String = fs::read_dir(&barrier_dir)
            .into_iter()
            .flatten()
            .filter_map(Result::ok)
            .filter(|e| e.file_name().to_string_lossy().starts_with("err-"))
            .filter_map(|e| fs::read_to_string(e.path()).ok())
            .collect();

        let _ = anim.kill();
        let _ = anim.wait();
        let _ = fs::remove_dir_all(&root);

        assert_eq!(
            code_a,
            Some(0),
            "hijo A\nstdout: {}\nstderr: {}\nerrfiles: {err_files}",
            String::from_utf8_lossy(&out_a.stdout),
            String::from_utf8_lossy(&out_a.stderr)
        );
        assert_eq!(
            code_b,
            Some(0),
            "hijo B\nstdout: {}\nstderr: {}\nerrfiles: {err_files}",
            String::from_utf8_lossy(&out_b.stdout),
            String::from_utf8_lossy(&out_b.stderr)
        );
        assert_eq!(
            final_brightness, 70,
            "KBC-03: ambos exit 0 → brillo 70; códigos A={code_a:?} B={code_b:?}"
        );
    }

    /// Hijo H10: `set` verde; cede antes del candado para que el brillo gane.
    #[test]
    fn h10_set_color_hijo() {
        if std::env::var_os("ILUTEX_SET_CHILD").is_none() {
            return;
        }
        match cmd_set((0, 255, 0)) {
            Ok(()) => std::process::exit(0),
            Err(e) => {
                if let Ok(go) = std::env::var("ILUTEX_H10_PRE_LOCK") {
                    let err =
                        PathBuf::from(go).with_file_name(format!("err-{}", std::process::id()));
                    let _ = fs::write(&err, format!("set hijo: {e}\n"));
                }
                eprintln!("set hijo: {e}");
                let _ = std::io::Write::flush(&mut std::io::stderr());
                std::process::exit(1);
            }
        }
    }

    /// Hijo H10: fija brillo absoluto 80 con transporte falso.
    #[test]
    fn h10_brightness_set_hijo() {
        if std::env::var_os("ILUTEX_BRIGHTNESS_SET_CHILD").is_none() {
            return;
        }
        match cmd_brightness(BrightnessChange::Set(80)) {
            Ok(()) => std::process::exit(0),
            Err(e) => {
                eprintln!("brightness set hijo: {e}");
                let _ = std::io::Write::flush(&mut std::io::stderr());
                std::process::exit(1);
            }
        }
    }

    /// H10: brillo confirmado entre clear y candado; `set` lee el pct bajo el
    /// candado y conserva color nuevo + último brillo (80).
    #[test]
    fn h10_set_y_brillo_bajo_candado_conservan_color_y_pct() {
        let (root, state_home, _env) = tmp_brightness_env("h10");
        let runtime = root.join("runtime");
        let barrier_dir = root.join("barrier");
        fs::create_dir_all(&barrier_dir).unwrap();
        let go = barrier_dir.join("go");
        let fake_hid = root.join("fake-hid.log");

        let st = state::PersistedState {
            base_color: (255, 120, 0),
            brightness: 50,
            mode: "fijar".into(),
            power: "on".into(),
            ..Default::default()
        };
        state::save_persisted(&st).unwrap();

        // SAFETY: TEST_ENV_LOCK vía BrightnessEnv.
        unsafe {
            std::env::set_var("ILUTEX_FAKE_HID", &fake_hid);
        }

        let mut set_cmd = std::process::Command::new(std::env::current_exe().unwrap());
        set_cmd
            .args(["--exact", "cli::tests::h10_set_color_hijo"])
            .env("ILUTEX_SET_CHILD", "1")
            .env("ILUTEX_H10_PRE_LOCK", &go)
            .env("ILUTEX_FAKE_HID", &fake_hid)
            .env("XDG_STATE_HOME", &state_home)
            .env("XDG_RUNTIME_DIR", &runtime)
            .env_remove("RUST_TEST_THREADS")
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        if let Ok(lock) = std::env::var("ILUTEX_WRITER_LOCK") {
            set_cmd.env("ILUTEX_WRITER_LOCK", lock);
        }
        let set_child = set_cmd.spawn().expect("hijo set");

        let ready_deadline = Instant::now() + Duration::from_secs(5);
        loop {
            let ready = fs::read_dir(&barrier_dir)
                .unwrap()
                .filter_map(Result::ok)
                .any(|e| e.file_name().to_string_lossy().starts_with("set-ready-"));
            if ready {
                break;
            }
            assert!(
                Instant::now() < ready_deadline,
                "timeout esperando set-ready H10"
            );
            std::thread::sleep(Duration::from_millis(5));
        }

        // Brillo mientras `set` cede antes del candado.
        let mut bright_cmd = std::process::Command::new(std::env::current_exe().unwrap());
        bright_cmd
            .args(["--exact", "cli::tests::h10_brightness_set_hijo"])
            .env("ILUTEX_BRIGHTNESS_SET_CHILD", "1")
            .env("ILUTEX_FAKE_HID", &fake_hid)
            .env("XDG_STATE_HOME", &state_home)
            .env("XDG_RUNTIME_DIR", &runtime)
            .env_remove("RUST_TEST_THREADS")
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        if let Ok(lock) = std::env::var("ILUTEX_WRITER_LOCK") {
            bright_cmd.env("ILUTEX_WRITER_LOCK", lock);
        }
        let bright_out = bright_cmd.output().expect("hijo brillo");
        assert_eq!(
            bright_out.status.code(),
            Some(0),
            "bright stderr: {}",
            String::from_utf8_lossy(&bright_out.stderr)
        );
        assert_eq!(state::load_persisted().unwrap().brightness, 80);

        fs::write(&go, b"go\n").unwrap();
        let set_out = set_child.wait_with_output().expect("wait set");
        let after = state::load_persisted().unwrap();
        let fake_log = fs::read_to_string(&fake_hid).unwrap_or_default();
        let err_files: String = fs::read_dir(&barrier_dir)
            .into_iter()
            .flatten()
            .filter_map(Result::ok)
            .filter(|e| e.file_name().to_string_lossy().starts_with("err-"))
            .filter_map(|e| fs::read_to_string(e.path()).ok())
            .collect();

        unsafe {
            std::env::remove_var("ILUTEX_FAKE_HID");
        }
        let _ = fs::remove_dir_all(&root);

        assert_eq!(
            set_out.status.code(),
            Some(0),
            "set\nstderr: {}\nerrfiles: {err_files}\nfake: {fake_log}",
            String::from_utf8_lossy(&set_out.stderr)
        );
        assert_eq!(after.base_color, (0, 255, 0), "color nuevo bajo candado");
        assert_eq!(
            after.brightness, 80,
            "último brillo confirmado; fake={fake_log}"
        );
        assert!(
            !fake_log.is_empty(),
            "el transporte falso debe registrar escrituras"
        );
    }

    /// KBC-17: firmware on + brillo → modo `fijar`/`on` aunque power ya era on.
    #[test]
    fn kbc17_brillo_tras_firmware_transiciona_a_fijar() {
        let mut st = state::PersistedState {
            power: "on".into(),
            mode: "firmware".into(),
            brightness: 50,
            ..Default::default()
        };
        apply_fixed_brightness_transition(&mut st, 70);
        assert_eq!(st.brightness, 70);
        assert_eq!(st.power, "on");
        assert_eq!(
            st.mode, "fijar",
            "KBC-17: no debe quedar mode=firmware tras escribir color fijo"
        );

        // También desde off (regresión del camino previo).
        let mut off = state::PersistedState {
            power: "off".into(),
            mode: "firmware".into(),
            brightness: 10,
            ..Default::default()
        };
        apply_fixed_brightness_transition(&mut off, 40);
        assert_eq!(off.power, "on");
        assert_eq!(off.mode, "fijar");
        assert_eq!(off.brightness, 40);
    }

    /// KBC-04: si falla al adquirir recursos, no se publica modo/on; off se conserva.
    #[test]
    fn kbc04_fallo_de_arranque_conserva_off() {
        let (root, _state_home, _env) = tmp_brightness_env("kbc04");
        let st = state::PersistedState {
            power: "off".into(),
            mode: "fijar".into(),
            brightness: 40,
            ..Default::default()
        };
        state::save_persisted(&st).unwrap();

        // Ocupa el candado HID para que AnimationLock::claim falle sin abrir HID.
        let _busy = crate::writer::WriterGuard::acquire().expect("candado de prueba");
        let err = animation::run_animation("breathe", 30).unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::AlreadyExists, "{err}");

        let after = state::load_persisted().unwrap();
        assert_eq!(after.power, "off");
        assert_eq!(after.mode, "fijar");
        assert_eq!(after.brightness, 40);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn parse_restore_devuelve_restore() {
        assert!(matches!(
            parse(&args(&["restore"])),
            Ok(Command::Restore { on_login: false })
        ));
        assert!(matches!(
            parse(&args(&["restore", "--on-login"])),
            Ok(Command::Restore { on_login: true })
        ));
    }

    #[test]
    fn parse_help_y_version() {
        assert!(matches!(parse(&args(&["--help"])), Ok(Command::Help)));
        assert!(matches!(parse(&args(&["-h"])), Ok(Command::Help)));
        assert!(matches!(parse(&args(&["help"])), Ok(Command::Help)));
        assert!(matches!(parse(&args(&["--version"])), Ok(Command::Version)));
        assert!(matches!(parse(&args(&["-V"])), Ok(Command::Version)));
    }

    #[test]
    fn parse_set_off_stop_y_brightness_absoluto() {
        assert!(matches!(
            parse(&args(&["set", "red"])),
            Ok(Command::Set((255, 0, 0)))
        ));
        assert!(matches!(
            parse(&args(&["set", "no-color"])),
            Err(Error::Invalid(_))
        ));
        assert!(matches!(parse(&args(&["set"])), Err(Error::Invalid(_))));
        assert!(matches!(parse(&args(&["off"])), Ok(Command::Off)));
        assert!(matches!(parse(&args(&["stop"])), Ok(Command::Stop)));
        assert!(matches!(
            parse(&args(&["brightness", "40"])),
            Ok(Command::Brightness(BrightnessChange::Set(40)))
        ));
        assert!(matches!(
            parse(&args(&["brightness", "x"])),
            Err(Error::Invalid(_))
        ));
        assert!(matches!(parse(&args(&[])), Err(Error::Usage)));
        assert!(matches!(parse(&args(&["desconocido"])), Err(Error::Usage)));
    }

    #[test]
    fn help_text_mode_y_brightness_delta_puros() {
        let h = help_text();
        assert!(h.contains(BIN), "{h}");
        assert!(h.contains("predefinidos:"), "{h}");
        assert!(h.contains("red"), "{h}");
        assert!(h.contains("animation"), "{h}");
        assert_eq!(Mode::Breathe.as_str(), "breathe");
        assert_eq!(Mode::Rainbow.as_str(), "rainbow");
        assert_eq!(brightness_delta(&BrightnessChange::Set(40), 10), 40);
        assert_eq!(brightness_delta(&BrightnessChange::Set(200), 10), 100);
        assert_eq!(brightness_delta(&BrightnessChange::Up(15), 90), 100);
        assert_eq!(brightness_delta(&BrightnessChange::Down(15), 10), 0);
        assert_eq!(brightness_delta(&BrightnessChange::Up(5), 50), 55);
        assert_eq!(brightness_delta(&BrightnessChange::Down(5), 50), 45);
    }

    #[test]
    fn info_humano_con_prefs_ok() {
        let path = std::path::Path::new("/dev/hidraw9");
        let st = state::PersistedState {
            base_color: (1, 2, 3),
            brightness: 33,
            power: "on".into(),
            mode: "fijar".into(),
            ..Default::default()
        };
        let human = format_info_report(path, 2, 7, Ok(&st), false);
        assert!(human.contains("dispositivo : /dev/hidraw9"), "{human}");
        assert!(human.contains("nº lámparas : 2"), "{human}");
        assert!(human.contains("#010203"), "{human}");
        assert!(human.contains("%33"), "{human}");
        assert!(human.contains("modo        : fijar"), "{human}");
    }

    #[test]
    fn firmware_effects_solo_on_u_off() {
        assert!(matches!(
            parse(&args(&["firmware-effects", "on"])),
            Ok(Command::FirmwareEffects(true))
        ));
        assert!(matches!(
            parse(&args(&["auto", "off"])),
            Ok(Command::FirmwareEffects(false))
        ));
        assert!(matches!(
            parse(&args(&["firmware-effects"])),
            Err(Error::Invalid(_))
        ));
        assert!(matches!(
            parse(&args(&["firmware-effects", "maybe"])),
            Err(Error::Invalid(_))
        ));
    }

    #[test]
    fn brightness_relativo_exige_número_o_vacío() {
        assert!(matches!(
            parse(&args(&["brightness", "+"])),
            Ok(Command::Brightness(BrightnessChange::Up(10)))
        ));
        assert!(matches!(
            parse(&args(&["bright", "-5"])),
            Ok(Command::Brightness(BrightnessChange::Down(5)))
        ));
        assert!(matches!(
            parse(&args(&["brightness", "+abc"])),
            Err(Error::Invalid(_))
        ));
        assert!(matches!(
            parse(&args(&["brightness", "-x"])),
            Err(Error::Invalid(_))
        ));
    }

    #[test]
    fn animation_fps_exige_número_y_rechaza_extras() {
        assert!(matches!(
            parse(&args(&["animation"])),
            Ok(Command::Animation { fps: 60, .. })
        ));
        assert!(matches!(
            parse(&args(&["animation", "rainbow"])),
            Ok(Command::Animation {
                mode: Mode::Rainbow,
                ..
            })
        ));
        assert!(matches!(
            parse(&args(&["animation", "breathe", "--fps", "30"])),
            Ok(Command::Animation { fps: 30, .. })
        ));
        // Fuera de rango se acota al máximo (documentado), no da error.
        assert!(matches!(
            parse(&args(&["animation", "breathe", "--fps", "500"])),
            Ok(Command::Animation { fps: 60, .. })
        ));
        assert!(matches!(
            parse(&args(&["animation", "breathe", "--fps"])),
            Err(Error::Invalid(_))
        ));
        assert!(matches!(
            parse(&args(&["animation", "breathe", "--fps", "abc"])),
            Err(Error::Invalid(_))
        ));
        assert!(matches!(
            parse(&args(&["animation", "breathe", "30"])),
            Err(Error::Invalid(_))
        ));
        assert!(matches!(
            parse(&args(&["animation", "breathe", "--fps", "30", "extra"])),
            Err(Error::Invalid(_))
        ));
    }

    #[test]
    fn info_json_y_aridad_estricta() {
        assert!(matches!(
            parse(&args(&["info"])),
            Ok(Command::Info { json: false })
        ));
        assert!(matches!(
            parse(&args(&["info", "--json"])),
            Ok(Command::Info { json: true })
        ));
        assert!(matches!(
            parse(&args(&["info", "extra"])),
            Err(Error::Usage)
        ));
        assert!(matches!(
            parse(&args(&["set", "red", "extra"])),
            Err(Error::Usage)
        ));
        assert!(matches!(parse(&args(&["off", "x"])), Err(Error::Usage)));
        assert!(matches!(parse(&args(&["stop", "x"])), Err(Error::Usage)));
        assert!(matches!(parse(&args(&["restore", "x"])), Err(Error::Usage)));
        assert!(matches!(
            parse(&args(&["brightness", "50", "x"])),
            Err(Error::Usage)
        ));
    }

    /// CLI-06: un error de preferencias no oculta el hardware ya consultado.
    #[test]
    fn info_parcial_cuando_prefs_fallan() {
        let path = std::path::Path::new("/dev/hidraw0");
        let prefs_err = io::Error::new(io::ErrorKind::PermissionDenied, "xdg ilegible");
        let human = format_info_report(path, 5, 1, Err(&prefs_err), false);
        assert!(human.contains("dispositivo : /dev/hidraw0"));
        assert!(human.contains("nº lámparas : 5"));
        assert!(human.contains("preferencia : no disponible"));
        assert!(human.contains("xdg ilegible"));
        assert!(!human.contains("modo"));

        let json = format_info_report(path, 5, 1, Err(&prefs_err), true);
        assert!(json.contains("\"device\":\"/dev/hidraw0\""));
        assert!(json.contains("\"lamps\":5"));
        assert!(json.contains("\"state\":null"));
        assert!(json.contains("\"state_origin\":\"unavailable\""));
        assert!(json.contains("\"preference_error\":\"xdg ilegible\""));

        let st = state::PersistedState {
            base_color: (255, 100, 0),
            brightness: 40,
            power: "on".into(),
            mode: "fijar".into(),
            ..Default::default()
        };
        let full = format_info_report(path, 5, 1, Ok(&st), true);
        assert!(full.contains("\"state\":\"ff6400\""));
        assert!(full.contains("\"brightness\":40"));
        assert!(full.contains("\"state_origin\":\"persisted_preference\""));
        assert!(!full.contains("preference_error"));
    }

    #[test]
    fn json_escape_escapa_lo_escapable() {
        assert_eq!(json_escape("/dev/hidraw0"), "/dev/hidraw0");
        assert_eq!(json_escape("a\"b\\c"), "a\\\"b\\\\c");
        assert_eq!(json_escape("a\u{1}b"), "a\\u0001b");
    }

    /// H13: `Usage` e `Invalid` → 2; I/O (dispositivo) → 1.
    #[test]
    fn h13_exit_code_usage_invalid_y_io() {
        assert_eq!(exit_code(&Error::Usage), 2);
        assert_eq!(exit_code(&Error::Invalid("color".into())), 2);
        assert_eq!(exit_code(&Error::Invalid("brillo oops".into())), 2);
        assert_eq!(
            exit_code(&Error::Io(io::Error::new(
                io::ErrorKind::NotFound,
                "dispositivo ausente"
            ))),
            1
        );
    }

    /// H13 in-process: parse Invalid → mismo mapa que `main` (exit 2 + prefijo).
    #[test]
    fn h13_invalid_desde_parse_sale_2_como_main() {
        for argv in [
            &["set", "zzzzzz"][..],
            &["brightness", "oops"],
            &["animation", "bad"],
            &["set"],
            &["brightness", "+x"],
            &["brightness", "-x"],
        ] {
            let err = match parse(&args(argv)) {
                Err(e @ Error::Invalid(_)) => e,
                Err(e) => panic!("se esperaba Invalid para {argv:?}, obtuvo {e}"),
                Ok(_) => panic!("se esperaba Invalid para {argv:?}"),
            };
            assert_eq!(exit_code(&err), 2, "argv={argv:?}");
            // Mismo formato de stderr que el brazo Err(e) de `main`.
            let line = format_cli_error(&err);
            assert!(
                line.starts_with(&format!("{BIN}: ")),
                "stderr simulado: {line}"
            );
            assert!(
                line.contains(". "),
                "gramática qué/por qué/qué hacer: {line}"
            );
            assert_ne!(err.to_string(), "");
        }
    }

    /// H10 in-process: `cmd_set` delega en `api::set_color` bajo candado + `FAKE_HID`.
    #[test]
    fn h10_cmd_set_bajo_candado_con_fake_hid() {
        let (root, _state_home, _env) = tmp_brightness_env("h10-cmd");
        let fake_hid = root.join("fake-hid.log");
        let st = state::PersistedState {
            base_color: (255, 120, 0),
            brightness: 55,
            mode: "fijar".into(),
            power: "on".into(),
            ..Default::default()
        };
        state::save_persisted(&st).unwrap();
        // SAFETY: BrightnessEnv ya toma TEST_ENV_LOCK.
        unsafe {
            std::env::set_var("ILUTEX_FAKE_HID", &fake_hid);
        }
        cmd_set((10, 20, 30)).expect("cmd_set con FAKE_HID");
        let after = state::load_persisted().unwrap();
        assert_eq!(after.base_color, (10, 20, 30));
        assert_eq!(after.brightness, 55);
        let log = fs::read_to_string(&fake_hid).unwrap_or_default();
        assert!(!log.is_empty(), "FAKE_HID debe registrar el set");
        unsafe {
            std::env::remove_var("ILUTEX_FAKE_HID");
        }
        let _ = fs::remove_dir_all(&root);
    }

    /// Hijo que aplica el mismo mapa de salida que `main` (sin `usage()`).
    #[test]
    fn h13_exit_codes_hijo() {
        let Ok(mode) = std::env::var("ILUTEX_EXIT_CHILD") else {
            return;
        };
        let err = match mode.as_str() {
            "invalid-set" => match parse(&args(&["set", "zzzzzz"])) {
                Err(e) => e,
                Ok(_) => panic!("se esperaba Invalid"),
            },
            "invalid-bright" => match parse(&args(&["brightness", "oops"])) {
                Err(e) => e,
                Ok(_) => panic!("se esperaba Invalid"),
            },
            "invalid-anim" => match parse(&args(&["animation", "bad"])) {
                Err(e) => e,
                Ok(_) => panic!("se esperaba Invalid"),
            },
            "usage" => match parse(&args(&["desconocido"])) {
                Err(e) => e,
                Ok(_) => panic!("se esperaba Usage"),
            },
            "device" => Error::Io(io::Error::new(
                io::ErrorKind::NotFound,
                "no se encontró un LampArray admitido",
            )),
            other => panic!("modo hijo desconocido: {other}"),
        };
        let _ = writeln!(io::stderr(), "{BIN}: {err}");
        std::process::exit(exit_code(&err));
    }

    fn spawn_exit_hijo(mode: &str) -> std::process::Output {
        std::process::Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "cli::tests::h13_exit_codes_hijo"])
            .env("ILUTEX_EXIT_CHILD", mode)
            .env_remove("RUST_TEST_THREADS")
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .output()
            .expect("hijo H13")
    }

    #[test]
    fn h13_procesos_invalid_y_usage_salen_2_device_1() {
        for mode in ["invalid-set", "invalid-bright", "invalid-anim", "usage"] {
            let out = spawn_exit_hijo(mode);
            assert_eq!(
                out.status.code(),
                Some(2),
                "modo={mode}\nstderr={}",
                String::from_utf8_lossy(&out.stderr)
            );
            assert!(
                String::from_utf8_lossy(&out.stderr).contains(BIN),
                "stderr debe nombrar el binario: {}",
                String::from_utf8_lossy(&out.stderr)
            );
        }
        let device = spawn_exit_hijo("device");
        assert_eq!(
            device.status.code(),
            Some(1),
            "stderr={}",
            String::from_utf8_lossy(&device.stderr)
        );
    }

    #[test]
    fn h13_ayuda_pedida_sale_0() {
        assert!(matches!(parse(&args(&["--help"])), Ok(Command::Help)));
        assert!(matches!(parse(&args(&["-V"])), Ok(Command::Version)));
        // Éxito de despacho sin hardware: Help/Version no abren el dispositivo.
        match parse(&args(&["help"])).unwrap() {
            Command::Help => {}
            _ => panic!("help"),
        }
    }
}
