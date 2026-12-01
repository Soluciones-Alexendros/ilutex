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

fn main() {
    if std::env::args().any(|a| a == "--tray") {
        exec_tray_helper();
    }
    ilutex_desktop_lib::run();
}
