//! Lanzamiento del binario `ilutex` — única vía para animaciones (ADR 3/13).

use std::path::PathBuf;
use std::process::Command;

const KNOWN_ANIM_BASENAMES: &[&str] = &["ilutex", "keybackcon", "kbd-rgb"];

fn ilutex_bin() -> PathBuf {
    std::env::var_os("ILUTEX_CLI_PATH")
        .map(PathBuf::from)
        .or_else(which_ilutex)
        .unwrap_or_else(|| PathBuf::from("ilutex"))
}

fn which_ilutex() -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&path) {
        let candidate = dir.join("ilutex");
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

fn run_ilutex(args: &[&str]) -> Result<(), String> {
    let bin = ilutex_bin();
    let base = bin.file_name().and_then(|n| n.to_str()).unwrap_or("");
    if !KNOWN_ANIM_BASENAMES.contains(&base) {
        return Err(format!(
            "binario inesperado para animación: {}",
            bin.display()
        ));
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

/// `ilutex animation <mode>` sin hilo de animación en la GUI.
pub fn animation_mode(mode: &str) -> Result<(), String> {
    run_ilutex(&["animation", mode])
}

/// `ilutex stop`.
pub fn stop() -> Result<(), String> {
    run_ilutex(&["stop"])
}

/// `ilutex bright <pct>`.
pub fn brightness(pct: u32) -> Result<(), String> {
    let pct_s = pct.to_string();
    run_ilutex(&["bright", &pct_s])
}

/// `ilutex restore`.
pub fn restore() -> Result<(), String> {
    run_ilutex(&["restore"])
}

/// `ilutex off`.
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
