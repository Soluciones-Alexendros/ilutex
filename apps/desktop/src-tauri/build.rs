fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&["set_color", "get_status"]),
        ),
    )
    .expect("falló la compilación de recursos Tauri");
}