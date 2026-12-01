//! Sonda de latencia por tramos. Apagada por defecto; `ILUTEX_TIMING` la activa.
//!
//! Escribe a stderr líneas `ilutex timing: <tramo>=<µs>`. No certifica el
//! presupuesto de 50 ms p95 (eso es manual en el AERO X16).

use std::time::Instant;

/// ¿Hay que emitir muestras? Lectura barata del entorno en cada tramo.
#[must_use]
pub(crate) fn enabled() -> bool {
    std::env::var_os("ILUTEX_TIMING").is_some()
}

/// Cronometra `f` y, si la sonda está activa, emite el tramo a stderr.
pub(crate) fn measure<T>(label: &'static str, f: impl FnOnce() -> T) -> T {
    if !enabled() {
        return f();
    }
    let start = Instant::now();
    let out = f();
    eprintln!("ilutex timing: {label}={}µs", start.elapsed().as_micros());
    out
}

/// Igual que [`measure`], propagando el `Result`.
pub(crate) fn measure_result<T, E>(
    label: &'static str,
    f: impl FnOnce() -> Result<T, E>,
) -> Result<T, E> {
    if !enabled() {
        return f();
    }
    let start = Instant::now();
    let out = f();
    eprintln!("ilutex timing: {label}={}µs", start.elapsed().as_micros());
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn measure_devuelve_el_valor() {
        assert_eq!(measure("test", || 7), 7);
        assert_eq!(measure_result::<i32, ()>("test_ok", || Ok(3)).unwrap(), 3);
    }

    #[test]
    fn measure_con_sonda_activa_emite_y_devuelve() {
        let mut env = crate::EnvGuard::lock();
        env.set("ILUTEX_TIMING", "1");
        assert!(enabled());
        assert_eq!(measure("probe", || 9), 9);
        assert_eq!(
            measure_result::<i32, &str>("probe_ok", || Ok(4)).unwrap(),
            4
        );
        assert_eq!(
            measure_result::<i32, &str>("probe_err", || Err("x")).unwrap_err(),
            "x"
        );
    }
}
