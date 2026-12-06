//! Bandeja SNI (Ayatana en hosts compatibles) sin `WebKit`.

mod cli_spawn;

use std::path::PathBuf;
use std::process::Command;
use std::sync::Arc;

use ilutex_animctl::AnimationController;
use ksni::menu::StandardItem;
use ksni::{MenuItem, Tray, TrayMethods};

struct IlutexTray {
    anim: Arc<AnimationController>,
}

impl Tray for IlutexTray {
    fn id(&self) -> String {
        "ilutex".into()
    }

    fn title(&self) -> String {
        "iLutex".into()
    }

    fn icon_name(&self) -> String {
        "ilutex".into()
    }

    fn icon_accessible_desc(&self) -> String {
        "iLutex bandeja del teclado".into()
    }

    fn menu(&self) -> Vec<MenuItem<Self>> {
        let anim_breathe = Arc::clone(&self.anim);
        let anim_rainbow = Arc::clone(&self.anim);
        let anim_stop = Arc::clone(&self.anim);
        vec![
            StandardItem {
                label: "Mesa de luz".into(),
                activate: Box::new(|_| {
                    let bin = std::env::var_os("ILUTEX_GUI_PATH")
                        .map_or_else(|| PathBuf::from("ilutex-gui"), PathBuf::from);
                    let _ = Command::new(bin).spawn();
                }),
                ..Default::default()
            }
            .into(),
            MenuItem::Separator,
            StandardItem {
                label: "Respirar".into(),
                activate: Box::new(move |_| {
                    // No Command::output() aquí: el controlador hace spawn no bloqueante.
                    let _ = anim_breathe.start("breathe");
                }),
                ..Default::default()
            }
            .into(),
            StandardItem {
                label: "Arcoíris".into(),
                activate: Box::new(move |_| {
                    let _ = anim_rainbow.start("rainbow");
                }),
                ..Default::default()
            }
            .into(),
            StandardItem {
                label: "Detener".into(),
                activate: Box::new(move |_| {
                    let _ = anim_stop.stop();
                }),
                ..Default::default()
            }
            .into(),
            StandardItem {
                label: "Restaurar".into(),
                activate: Box::new(|_| {
                    let _ = cli_spawn::restore();
                }),
                ..Default::default()
            }
            .into(),
            StandardItem {
                label: "Apagar".into(),
                activate: Box::new(|_| {
                    let _ = cli_spawn::off();
                }),
                ..Default::default()
            }
            .into(),
            MenuItem::Separator,
            StandardItem {
                label: "Salir".into(),
                icon_name: "application-exit".into(),
                activate: Box::new(|_| std::process::exit(0)),
                ..Default::default()
            }
            .into(),
        ]
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() {
    let anim = Arc::new(AnimationController::new());
    let _handle = IlutexTray { anim }.spawn().await.expect("bandeja SNI");
    // Bucle hasta Salir (el proceso systemd mantiene el servicio vivo).
    futures_util::future::pending::<()>().await;
}
