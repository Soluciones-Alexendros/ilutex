//! Lanzamiento del binario `ilutex` para acciones puntuales (restore/off).
//! La animación usa `ilutex-animctl` (spawn no bloqueante).

use std::path::PathBuf;
use std::process::Command;

const KNOWN_ANIM_BASENAMES: &[&str] = &["ilutex", "keybackcon", "kbd-rgb"];

fn ilutex_bin() -> PathBuf {
    std::env::var_os("ILUTEX_CLI_PATH").map_or_else(|| PathBuf::from("ilutex"), PathBuf::from)
}

fn run_ilutex(args: &[&str]) -> Result<(), String> {
    let bin = ilutex_bin();
    let base = bin.file_name().and_then(|n| n.to_str()).unwrap_or("");
    if !KNOWN_ANIM_BASENAMES.contains(&base) {
        return Err(format!("binario inesperado: {}", bin.display()));
    }
    let output = Command::new(&bin)
        .args(args)
        .output()
        .map_err(|e| format!("no se pudo lanzar {}: {e}", bin.display()))?;
    if output.status.success() {
        return Ok(());
    }
    let stderr = String::from_utf8_lossy(&output.stderr);
    let stdout = String::from_utf8_lossy(&output.stdout);
    Err(if stderr.trim().is_empty() {
        stdout.trim().to_string()
    } else {
        stderr.trim().to_string()
    })
}

pub fn restore() -> Result<(), String> {
    run_ilutex(&["restore"])
}

pub fn off() -> Result<(), String> {
    run_ilutex(&["off"])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn known_basenames_incluyen_ilutex() {
        assert!(KNOWN_ANIM_BASENAMES.contains(&"ilutex"));
    }
}
