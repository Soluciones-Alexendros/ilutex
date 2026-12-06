//! Controlador de animación compartido: estados explícitos y sin bloquear
//! el hilo del callback de la bandeja con `Command::output()`.

use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

const KNOWN_ANIM_BASENAMES: &[&str] = &["ilutex", "keybackcon", "kbd-rgb"];

/// Fase visible para bandeja y mesa.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Phase {
    /// Sin animación en curso.
    Idle,
    /// Proceso de animación lanzado; aún no confirmado vivo.
    Starting,
    /// Hijo de animación en ejecución.
    Active,
    /// Animación terminó sola.
    Finished,
    /// Arranque o parada fallidos (mensaje en español).
    Failed(String),
}

#[derive(Debug)]
struct Inner {
    phase: Phase,
    child: Option<Child>,
}

/// Cómo lanzar el binario `ilutex` (inyectable en tests).
pub trait Spawner: Send + Sync {
    /// Lanza `ilutex` con args; el controlador no espera a que termine.
    ///
    /// # Errors
    ///
    /// Si el binario no arranca.
    fn spawn_ilutex(&self, args: &[&str]) -> Result<Child, String>;
}

/// Spawner real: `ILUTEX_CLI_PATH` o `ilutex` en `PATH`.
#[derive(Debug, Default)]
pub struct CliSpawner;

impl CliSpawner {
    fn bin() -> PathBuf {
        std::env::var_os("ILUTEX_CLI_PATH")
            .map_or_else(|| PathBuf::from("ilutex"), PathBuf::from)
    }
}

impl Spawner for CliSpawner {
    fn spawn_ilutex(&self, args: &[&str]) -> Result<Child, String> {
        let bin = Self::bin();
        let base = bin.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if !KNOWN_ANIM_BASENAMES.contains(&base) {
            return Err(format!("binario inesperado para animación: {}", bin.display()));
        }
        Command::new(&bin)
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("no se pudo lanzar {}: {e}", bin.display()))
    }
}

/// Controlador compartido (clonable vía `Arc`).
#[derive(Clone)]
pub struct AnimationController {
    inner: Arc<Mutex<Inner>>,
    spawner: Arc<dyn Spawner>,
}

impl AnimationController {
    /// Controlador con spawner real del CLI.
    #[must_use]
    pub fn new() -> Self {
        Self::with_spawner(Arc::new(CliSpawner))
    }

    /// Controlador con spawner inyectado (tests / mock).
    #[must_use]
    pub fn with_spawner(spawner: Arc<dyn Spawner>) -> Self {
        Self {
            inner: Arc::new(Mutex::new(Inner {
                phase: Phase::Idle,
                child: None,
            })),
            spawner,
        }
    }

    /// Fase actual (copia).
    #[must_use]
    pub fn phase(&self) -> Phase {
        self.inner.lock().map_or_else(
            |_| Phase::Failed("mutex envenenado".into()),
            |g| g.phase.clone(),
        )
    }

    /// Arranca animación sin bloquear: marca Starting/Active y observa el hijo en otro hilo.
    ///
    /// # Errors
    ///
    /// Si el spawn falla de inmediato.
    pub fn start(&self, mode: &str) -> Result<(), String> {
        let mode = mode.trim().to_lowercase();
        if !matches!(mode.as_str(), "breathe" | "rainbow") {
            let msg = format!("animación desconocida: {mode}");
            self.set_phase(Phase::Failed(msg.clone()));
            return Err(msg);
        }
        {
            let mut g = self.lock()?;
            if matches!(g.phase, Phase::Starting | Phase::Active) {
                return Err("ya hay una animación en curso".into());
            }
            g.phase = Phase::Starting;
        }
        match self.spawner.spawn_ilutex(&["animation", &mode]) {
            Ok(child) => {
                {
                    let mut g = self.lock()?;
                    g.child = Some(child);
                    g.phase = Phase::Active;
                }
                self.watch_child();
                Ok(())
            }
            Err(e) => {
                self.set_phase(Phase::Failed(e.clone()));
                Err(e)
            }
        }
    }

    /// Detiene la animación: lanza `ilutex stop` sin `output()` bloqueante en este hilo.
    ///
    /// # Errors
    ///
    /// Si no se puede lanzar `stop`.
    pub fn stop(&self) -> Result<(), String> {
        // Señalar al hijo local si existe (tests / mismo proceso).
        {
            let mut g = self.lock()?;
            if let Some(ref mut child) = g.child {
                let _ = child.kill();
            }
        }
        let mut stop_child = self.spawner.spawn_ilutex(&["stop"])?;
        // Esperar el stop en segundo plano; el callback de bandeja ya puede volver.
        let ctl = self.clone();
        thread::spawn(move || {
            let status = stop_child.wait();
            let Ok(mut g) = ctl.inner.lock() else {
                return;
            };
            if let Some(mut anim) = g.child.take() {
                let _ = anim.wait();
            }
            match status {
                Ok(s) if s.success() => {
                    g.phase = Phase::Idle;
                }
                Ok(s) => {
                    g.phase = Phase::Failed(format!("stop salió con {s}"));
                }
                Err(e) => {
                    g.phase = Phase::Failed(format!("stop falló: {e}"));
                }
            }
        });
        Ok(())
    }

    fn watch_child(&self) {
        let ctl = self.clone();
        thread::spawn(move || {
            loop {
                thread::sleep(Duration::from_millis(50));
                let Ok(mut g) = ctl.inner.lock() else {
                    return;
                };
                let Some(ref mut child) = g.child else {
                    return;
                };
                match child.try_wait() {
                    Ok(Some(status)) => {
                        g.child = None;
                        if status.success() {
                            g.phase = Phase::Finished;
                        } else {
                            g.phase = Phase::Failed(format!("animación salió con {status}"));
                        }
                        return;
                    }
                    Ok(None) => {}
                    Err(e) => {
                        g.child = None;
                        g.phase = Phase::Failed(format!("animación: {e}"));
                        return;
                    }
                }
            }
        });
    }

    fn lock(&self) -> Result<std::sync::MutexGuard<'_, Inner>, String> {
        self.inner
            .lock()
            .map_err(|_| "mutex envenenado".to_string())
    }

    fn set_phase(&self, phase: Phase) {
        if let Ok(mut g) = self.inner.lock() {
            g.phase = phase;
        }
    }
}

impl Default for AnimationController {
    fn default() -> Self {
        Self::new()
    }
}

/// Espera hasta que la fase deje de ser `Starting` (tests).
#[must_use]
pub fn wait_until_not_starting(ctl: &AnimationController, timeout: Duration) -> Phase {
    let start = Instant::now();
    loop {
        let p = ctl.phase();
        if !matches!(p, Phase::Starting) || start.elapsed() > timeout {
            return p;
        }
        thread::sleep(Duration::from_millis(10));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

    /// Spawner de prueba: hijo que duerme o falla al arrancar.
    struct FakeSpawner {
        fail_animation: AtomicBool,
        fail_stop: AtomicBool,
        sleep_secs: u64,
        stops: AtomicUsize,
    }

    impl FakeSpawner {
        fn lasting(secs: u64) -> Self {
            Self {
                fail_animation: AtomicBool::new(false),
                fail_stop: AtomicBool::new(false),
                sleep_secs: secs,
                stops: AtomicUsize::new(0),
            }
        }
    }

    impl Spawner for FakeSpawner {
        fn spawn_ilutex(&self, args: &[&str]) -> Result<Child, String> {
            if args.first() == Some(&"stop") {
                self.stops.fetch_add(1, Ordering::SeqCst);
                if self.fail_stop.load(Ordering::SeqCst) {
                    return Err("stop simulado falló".into());
                }
                // Proceso trivial que termina ya.
                return Command::new("true")
                    .spawn()
                    .map_err(|e| e.to_string());
            }
            if self.fail_animation.load(Ordering::SeqCst) {
                return Err("arranque simulado falló".into());
            }
            let secs = self.sleep_secs;
            // Hijo que permanece vivo `secs` segundos.
            Command::new("sleep")
                .arg(secs.to_string())
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .map_err(|e| e.to_string())
        }
    }

    #[test]
    fn detener_responde_con_hijo_vivo() {
        let fake = Arc::new(FakeSpawner::lasting(30));
        let ctl = AnimationController::with_spawner(fake.clone());
        ctl.start("breathe").expect("start");
        assert_eq!(ctl.phase(), Phase::Active);
        let t0 = Instant::now();
        ctl.stop().expect("stop no bloquea");
        assert!(
            t0.elapsed() < Duration::from_millis(500),
            "stop del callback debe volver enseguida"
        );
        assert!(fake.stops.load(Ordering::SeqCst) >= 1);
        // Esperar a que el hilo de stop limpie.
        let deadline = Instant::now() + Duration::from_secs(2);
        while Instant::now() < deadline {
            if matches!(ctl.phase(), Phase::Idle | Phase::Failed(_)) {
                break;
            }
            thread::sleep(Duration::from_millis(20));
        }
        assert!(
            matches!(ctl.phase(), Phase::Idle),
            "fase tras stop: {:?}",
            ctl.phase()
        );
    }

    #[test]
    fn arranque_fallido_queda_visible() {
        let fake = Arc::new(FakeSpawner::lasting(1));
        fake.fail_animation.store(true, Ordering::SeqCst);
        let ctl = AnimationController::with_spawner(fake);
        let err = ctl.start("rainbow").unwrap_err();
        assert!(err.contains("falló"));
        match ctl.phase() {
            Phase::Failed(msg) => assert!(msg.contains("falló")),
            other => panic!("esperaba Failed, got {other:?}"),
        }
    }

    #[test]
    fn modo_invalido_falla() {
        let ctl = AnimationController::with_spawner(Arc::new(FakeSpawner::lasting(1)));
        assert!(ctl.start("nope").is_err());
        assert!(matches!(ctl.phase(), Phase::Failed(_)));
    }

    #[test]
    fn known_basename_guard_en_cli_spawner() {
        // El spawner real rechaza basenames raros vía ILUTEX_CLI_PATH.
        let prev = std::env::var_os("ILUTEX_CLI_PATH");
        std::env::set_var("ILUTEX_CLI_PATH", "/tmp/not-ilutex-bin");
        let sp = CliSpawner;
        let err = sp.spawn_ilutex(&["animation", "breathe"]).unwrap_err();
        assert!(err.contains("inesperado"));
        match prev {
            Some(v) => std::env::set_var("ILUTEX_CLI_PATH", v),
            None => std::env::remove_var("ILUTEX_CLI_PATH"),
        }
    }

}
