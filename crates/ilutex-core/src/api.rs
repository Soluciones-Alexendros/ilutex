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

/// Escala un color base con brillo 0–100 (vista previa / mesa Tauri).
///
/// # Errors
///
/// Mismo criterio que [`parse_color`].
pub fn scaled_rgb(hex: &str, pct: u32) -> Result<Rgb, String> {
    let rgb = parse_color(hex)?;
    Ok(color::scale(rgb, pct.clamp(0, 100)))
}

/// Convierte HSV (h 0–360, s/v 0–1) a RGB como en el núcleo.
#[must_use]
pub fn hsv_to_rgb(h: f64, s: f64, v: f64) -> Rgb {
    color::hsv(h, s, v)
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

/// Política de restauración al login (`user` | `never`).
///
/// # Errors
///
/// Fallos de lectura del fichero de estado en XDG.
pub fn restore_policy() -> io::Result<String> {
    state::restore_policy()
}

/// Si el login debe reaplicar el color (`restore_policy != never`).
///
/// # Errors
///
/// Fallos de lectura del fichero de estado en XDG.
pub fn should_restore_on_login() -> io::Result<bool> {
    state::should_restore_on_login()
}

/// Escribe la política de restauración en el estado del núcleo.
///
/// # Errors
///
/// Fallos de lectura/escritura del fichero de estado en XDG.
pub fn set_restore_policy(policy: &str) -> io::Result<()> {
    state::set_restore_policy(policy)
}

/// Fija el color con el mismo contrato que `ilutex set`: detiene la animación,
/// toma el candado y escala con el brillo persistido.
///
/// # Errors
///
/// Los mismos fallos de I/O, candado o animación viva que el comando `set`.
pub fn set_color(rgb: Rgb) -> io::Result<()> {
    require_writer_clear()?;
    let (_, pct) = state::load_state()?;
    with_hid_write(|| {
        state::apply(&mut lamp::Lamp::open()?, rgb, pct)?;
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
    use std::path::PathBuf;

    fn tmp_dir_with_valid_state(label: &str) -> PathBuf {
        use std::os::unix::fs::DirBuilderExt;
        let tmp = PathBuf::from(format!("/tmp/ilutex-api-{label}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        fs::DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(tmp.join("ilutex"))
            .unwrap();
        fs::write(
            tmp.join("ilutex/state"),
            include_str!("../testdata/state/valid_v1.state"),
        )
        .unwrap();
        tmp
    }

    #[test]
    fn parse_color_hex_y_rechazo() {
        assert_eq!(parse_color("aabbcc").unwrap(), (170, 187, 204));
        assert_eq!(parse_color("#aabbcc").unwrap(), (170, 187, 204));
        assert!(parse_color("zzzzzz").is_err());
    }

    #[test]
    fn status_lee_estado_persistido_sin_hid() {
        let mut env = crate::EnvGuard::lock();
        let tmp = tmp_dir_with_valid_state("status");
        env.set("XDG_STATE_HOME", &tmp);
        let s = status().unwrap();
        assert_eq!(s.base_hex, "ff7800");
        assert_eq!(s.brightness, 60);
        assert_eq!(s.power, "on");
        assert_eq!(s.mode, "fijar");
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn restore_policy_never_desactiva_login() {
        let mut env = crate::EnvGuard::lock();
        let tmp = tmp_dir_with_valid_state("restore-policy");
        env.set("XDG_STATE_HOME", &tmp);
        assert!(should_restore_on_login().unwrap());
        set_restore_policy("never").unwrap();
        assert_eq!(restore_policy().unwrap(), "never");
        assert!(!should_restore_on_login().unwrap());
        set_restore_policy("user").unwrap();
        assert!(should_restore_on_login().unwrap());
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn set_color_recorre_fachada_hasta_fallo_de_dispositivo() {
        let mut env = crate::EnvGuard::lock();
        let state_tmp = tmp_dir_with_valid_state("set");
        let lock_dir = PathBuf::from(format!("/tmp/ilutex-api-lock-{}", std::process::id()));
        let _ = fs::remove_dir_all(&lock_dir);
        fs::create_dir_all(&lock_dir).unwrap();
        let lock_path = lock_dir.join("writer.lock");
        let file = fs::OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .mode(0o660)
            .open(&lock_path)
            .unwrap();
        file.set_permissions(fs::Permissions::from_mode(0o660))
            .unwrap();
        env.set("XDG_STATE_HOME", &state_tmp);
        env.set("ILUTEX_WRITER_LOCK", &lock_path);
        assert!(set_color((0, 255, 0)).is_err());
        let _ = fs::remove_dir_all(&state_tmp);
        let _ = fs::remove_dir_all(&lock_dir);
    }
}
