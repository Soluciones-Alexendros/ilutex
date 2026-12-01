#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::os::unix::process::CommandExt;
use std::process::Command;

/// Re-ejecuta el binario de bandeja (sin WebKit) manteniendo `Exec=ilutex-gui --tray`.
fn exec_tray_helper() -> ! {
    let exe = std::env::current_exe().expect("current_exe");
    let mut tray = exe;
    tray.set_file_name("ilutex-gui-tray");
    if tray.is_file() {
        let err = Command::new(&tray).exec();
        eprintln!(
            "ilutex-gui --tray: no se pudo ejecutar {}: {err}",
            tray.display()
        );
        std::process::exit(1);
    }
    let err = Command::new("ilutex-gui-tray").exec();
    eprintln!("ilutex-gui --tray: falta ilutex-gui-tray en PATH: {err}");
    std::process::exit(1);
}

fn is_version_flag(arg: &str) -> bool {
    arg == "--version" || arg == "-V"
}

fn main() {
    // Antes de la ventana: `check-installed` y los `.desktop` preguntan --version.
    if std::env::args().skip(1).any(|a| is_version_flag(&a)) {
        println!("ilutex-gui {}", env!("CARGO_PKG_VERSION"));
        return;
    }
    if std::env::args().any(|a| a == "--tray") {
        exec_tray_helper();
    }
    ilutex_desktop_lib::run();
}

#[cfg(test)]
mod tests {
    use super::is_version_flag;

    #[test]
    fn version_reconoce_las_dos_formas() {
        assert!(is_version_flag("--version"));
        assert!(is_version_flag("-V"));
        assert!(!is_version_flag("--tray"));
    }
}
