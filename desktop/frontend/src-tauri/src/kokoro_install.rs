// Downloads Kokoro and its model, saying how far along it is: pip's packages,
// then the model Kokoro would otherwise fetch while someone waits to hear it.
// Neither pip nor Hugging Face reports progress the same way in every version,
// so what has arrived on disk is measured instead.
use crate::rt::AppHandle;
use std::io::{BufRead, Read};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::Emitter;

const EVENT: &str = "kokoro-install";
const LOOK_EVERY: Duration = Duration::from_millis(700);

const MB: u64 = 1_000_000;
/// What pip downloads: torch is most of it, and on Linux it brings NVIDIA's
/// libraries. The page says the sum of the two (src/tts/kokoroSize.ts).
const PACKAGES: u64 = if cfg!(target_os = "linux") {
    2750 * MB
} else {
    220 * MB
};
const MODEL: u64 = 327 * MB;

#[derive(serde::Serialize, Clone, PartialEq, Debug)]
struct Progress {
    percent: u8,
    /// The download is unpacked, which moves no number.
    unpacking: bool,
}

/// Installs Kokoro with `python`'s pip and fetches its model.
pub fn install(app: &AppHandle, python: &Path) -> Result<(), String> {
    let landing = crate::config::lpm_dir().join("kokoro-download");
    let _ = std::fs::remove_dir_all(&landing);
    std::fs::create_dir_all(&landing).map_err(|e| format!("create {}: {e}", landing.display()))?;
    let done = packages(app, python, &landing);
    let _ = std::fs::remove_dir_all(&landing);
    done?;
    model(app, python);
    Ok(())
}

fn packages(app: &AppHandle, python: &Path, landing: &Path) -> Result<(), String> {
    let mut cmd = crate::osproc::command(python);
    cmd.args([
        "-m",
        "pip",
        "install",
        "--disable-pip-version-check",
        "kokoro",
        "soundfile",
    ]);
    // pip keeps what it downloads in the temporary folder until it unpacks it.
    for var in ["TMPDIR", "TEMP", "TMP"] {
        cmd.env(var, landing);
    }
    let mut child = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("start pip: {e}"))?;
    let stderr = child.stderr.take();
    let errors = std::thread::spawn(move || {
        let mut said = Vec::new();
        if let Some(mut stderr) = stderr {
            let _ = stderr.read_to_end(&mut said);
        }
        String::from_utf8_lossy(&said).into_owned()
    });
    let watch = Watch::start(app, landing.to_path_buf(), 0, PACKAGES);
    let mut said = String::new();
    if let Some(stdout) = child.stdout.take() {
        each_line(stdout, |line| {
            if line.starts_with("Installing collected packages") {
                watch.stop();
                tell(app, percent(PACKAGES), true);
            }
            said.push_str(line);
            said.push('\n');
        });
    }
    let status = child.wait().map_err(|e| e.to_string())?;
    watch.stop();
    if status.success() {
        return Ok(());
    }
    said.push_str(&errors.join().unwrap_or_default());
    Err(format!("pip install failed: {status}\n{said}"))
}

/// Every line `from` has, to its end. On Windows pip prints folder names in the
/// system's own encoding; stopping at one that isn't UTF-8 would close its pipe,
/// which fails the install.
fn each_line(from: impl Read, mut heard: impl FnMut(&str)) {
    let mut from = std::io::BufReader::new(from);
    let mut line = Vec::new();
    while from.read_until(b'\n', &mut line).is_ok_and(|read| read > 0) {
        heard(String::from_utf8_lossy(&line).trim_end_matches(['\r', '\n']));
        line.clear();
    }
}

/// Loading a voice downloads the model. Kokoro is installed whether or not this
/// works: its first reading tries again, and says what's wrong.
fn model(app: &AppHandle, python: &Path) {
    const LOAD: &str =
        "from kokoro import KPipeline; KPipeline(lang_code='a').load_voice('af_heart')";
    let watch = model_dir().map(|dir| {
        let there = size(&dir).min(MODEL);
        Watch::start(app, dir, PACKAGES, MODEL.max(there))
    });
    crate::kokoro_python::runs(python, LOAD);
    if let Some(watch) = watch {
        watch.stop();
    }
}

/// Where Hugging Face keeps what it downloads of the model.
fn model_dir() -> Option<PathBuf> {
    let var = |name: &str| std::env::var_os(name).map(PathBuf::from);
    let hub = var("HF_HUB_CACHE")
        .or_else(|| var("HF_HOME").map(|home| home.join("hub")))
        .or_else(|| var("XDG_CACHE_HOME").map(|cache| cache.join("huggingface").join("hub")))
        .or_else(|| {
            dirs::home_dir().map(|home| home.join(".cache").join("huggingface").join("hub"))
        })?;
    Some(hub.join("models--hexgrad--Kokoro-82M").join("blobs"))
}

/// Measures a folder a download lands in, while it does.
struct Watch(Arc<AtomicBool>);

impl Watch {
    fn start(app: &AppHandle, dir: PathBuf, before: u64, whole: u64) -> Watch {
        let on = Arc::new(AtomicBool::new(true));
        let (app, going) = (app.clone(), on.clone());
        std::thread::spawn(move || {
            let mut told = None;
            while going.load(Ordering::SeqCst) {
                let now = percent(before + size(&dir).min(whole));
                if told != Some(now) && going.load(Ordering::SeqCst) {
                    told = Some(now);
                    tell(&app, now, false);
                }
                std::thread::sleep(LOOK_EVERY);
            }
        });
        Watch(on)
    }

    fn stop(&self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

fn tell(app: &AppHandle, percent: u8, unpacking: bool) {
    let _ = app.emit(EVENT, Progress { percent, unpacking });
}

/// Sizes change with each release, so the last percent waits for the end.
fn percent(arrived: u64) -> u8 {
    (arrived * 100 / (PACKAGES + MODEL)).min(99) as u8
}

fn size(dir: &Path) -> u64 {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return 0;
    };
    entries
        .flatten()
        .map(|entry| match entry.metadata() {
            Ok(meta) if meta.is_dir() => size(&entry.path()),
            Ok(meta) => meta.len(),
            Err(_) => 0,
        })
        .sum()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_download_is_measured_through_its_folders() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir(dir.path().join("pip-unpack-1")).unwrap();
        std::fs::write(dir.path().join("pip-unpack-1/torch.whl"), [0; 300]).unwrap();
        std::fs::write(dir.path().join("log"), [0; 5]).unwrap();
        assert_eq!(size(dir.path()), 305);
        assert_eq!(size(&dir.path().join("missing")), 0);
    }

    #[test]
    fn a_line_that_is_not_utf8_does_not_end_the_reading() {
        let mut heard = Vec::new();
        each_line(
            &b"Collecting kokoro\r\nin c:\\users\\j\xfcrgen\r\nInstalling collected packages: kokoro"[..],
            |line| heard.push(line.to_string()),
        );
        assert_eq!(
            heard,
            [
                "Collecting kokoro",
                "in c:\\users\\j\u{fffd}rgen",
                "Installing collected packages: kokoro"
            ]
        );
    }

    #[test]
    fn the_end_is_never_told_early() {
        assert_eq!(percent(0), 0);
        assert!(percent(PACKAGES) < 99);
        assert_eq!(percent((PACKAGES + MODEL) * 2), 99);
    }
}
