//! Fachada pública del núcleo para la GUI del spike: color y estado sin
//! exponer módulos internos.

use std::io;

use crate::{animation, color, lamp, state, writer};

/// Color RGB con un byte por canal (misma definición que el CLI).
pub type Rgb = color::Rgb;

/// Instantánea del estado persistido, sin consultar el hardware.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Status {
    /// Color base en hex de seis dígitos, sin `#`.
    pub base_hex: String,
    /// Brillo 0–100.
    pub brightness: u32,
    /// `on` u `off`.
    pub power: String,
    /// Modo de ejecución persistido (`fijar`, `breathe`, etc.).
    pub mode: String,
}

/// Interpreta un color como en `ilutex set` (predefinido o hex).
///
/// # Errors
///
/// Devuelve el mensaje en español que mostraría el CLI si la entrada no es válida.
pub fn parse_color(s: &str) -> Result<Rgb, String> {
    color::parse_color(s).map_err(|e| e.to_string())
}

/// Lee preferencias persistidas; no abre hidraw ni toma el candado de escritura.
///
/// # Errors
///
/// Fallos de lectura del fichero de estado en XDG.
pub fn status() -> io::Result<Status> {
    let st = state::load_persisted()?;
    Ok(Status {
        base_hex: color::to_hex(st.base_color),
        brightness: st.brightness,
        power: st.power,
        mode: st.mode,
    })
}

/// Fija el color con el mismo contrato que `ilutex set`: detiene la animación,
/// toma el candado y escala con el brillo persistido.
///
/// # Errors
///
/// Los mismos fallos de I/O, candado o animación viva que el comando `set`.
pub fn set_color(c: Rgb) -> io::Result<()> {
    require_writer_clear()?;
    let (_, pct) = state::load_state()?;
    with_hid_write(|| {
        state::apply(&mut lamp::Lamp::open()?, c, pct)?;
        Ok(())
    })
}

fn require_writer_clear() -> io::Result<()> {
    let r = animation::stop_animation();
    if !r.writer_cleared() {
        return Err(io::Error::new(
            io::ErrorKind::AlreadyExists,
            "la animación anterior sigue viva; no se escribe en el dispositivo",
        ));
    }
    Ok(())
}

fn with_hid_write(op: impl FnOnce() -> io::Result<()>) -> io::Result<()> {
    let _guard = writer::WriterGuard::acquire()?;
    if animation::animation_pid_alive().is_some() {
        return Err(io::Error::new(
            io::ErrorKind::AlreadyExists,
            "la animación anterior sigue viva; no se abre el dispositivo",
        ));
    }
    op()
}
