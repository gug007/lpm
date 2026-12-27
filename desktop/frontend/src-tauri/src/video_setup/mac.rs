//! A Mac's tools for videos: Homebrew's Node and ffmpeg, Apple's command line
//! tools, Playwright's Chromium and explaincast's local voice.
use super::{run, skill_lib, VideoSetupPart, NEEDS_NODE};
use crate::{osproc, sys};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

const NEEDS_HOMEBREW: &str = "Needs Homebrew first, from brew.sh";
const APPLE_WAIT: Duration = Duration::from_secs(45 * 60);
const _: () = assert!(APPLE_WAIT.as_secs() < super::LONGEST_INSTALL.as_secs());
// Where explaincast finds Playwright under a global npm root.
const CORE_PATHS: [&str; 4] = [
    "playwright-core",
    "@playwright/cli/node_modules/playwright-core",
    "playwright/node_modules/playwright-core",
    "@playwright/test/node_modules/playwright-core",
];
const VOICE_SETUP: &str =
    "require(process.argv[1]).setup().then(()=>process.exit(0),e=>{console.error(e.message);process.exit(1)})";

/// Whether a Playwright browsers folder holds a downloaded Chromium (not just
/// its headless shell).
fn chromium_in(browsers: &Path) -> bool {
    std::fs::read_dir(browsers)
        .map(|entries| {
            entries.flatten().any(|e| {
                e.file_name().to_string_lossy().starts_with("chromium-") && e.path().is_dir()
            })
        })
        .unwrap_or(false)
}

// The files explaincast's local voice (scripts/lib/local.js) looks for: its
// runtime, and the speech and word-timing models.
const VOICE_FILES: [&str; 4] = [
    "node_modules/kokoro-js/package.json",
    "models/onnx-community/Kokoro-82M-v1.0-ONNX/onnx/model.onnx",
    "models/onnx-community/whisper-small.en_timestamped/onnx/encoder_model_quantized.onnx",
    "models/onnx-community/whisper-small.en_timestamped/onnx/decoder_model_merged_quantized.onnx",
];

fn voice_in(home: &Path) -> bool {
    VOICE_FILES.iter().all(|f| home.join(f).is_file())
}

fn caches() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_default()
        .join("Library")
        .join("Caches")
}

fn has_node() -> bool {
    sys::which("node") && sys::which("npm")
}

fn require_node() -> Result<(), String> {
    if has_node() {
        Ok(())
    } else {
        Err(NEEDS_NODE.into())
    }
}

fn xcode_tools() -> bool {
    osproc::command("/usr/bin/xcode-select")
        .arg("-p")
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

// The root beside the `node` binary first, and `npm root -g` (a slow npm
// start) only when Playwright isn't there.
fn playwright_core() -> Option<PathBuf> {
    let core_in = |root: PathBuf| {
        CORE_PATHS
            .iter()
            .map(|rel| root.join(rel))
            .find(|dir| dir.join("package.json").is_file())
    };
    let beside_node = sys::find_on_path("node").and_then(|node| {
        node.parent()
            .map(|bin| bin.join("..").join("lib").join("node_modules"))
    });
    beside_node.and_then(core_in).or_else(|| {
        let out = osproc::command("npm").args(["root", "-g"]).output().ok()?;
        let root = String::from_utf8_lossy(&out.stdout).trim().to_string();
        (out.status.success() && !root.is_empty())
            .then(|| PathBuf::from(root))
            .and_then(core_in)
    })
}

fn browsers_dir() -> PathBuf {
    std::env::var_os("PLAYWRIGHT_BROWSERS_PATH")
        .map(PathBuf::from)
        .unwrap_or_else(|| caches().join("ms-playwright"))
}

pub fn check() -> Vec<VideoSetupPart> {
    let homebrew = sys::which("brew");
    let node = has_node();
    let ffmpeg = sys::which("ffmpeg") && sys::which("ffprobe");
    let from_brew = |ready: bool| !ready && !homebrew;
    // Chromium and the voice need Node, which comes from Homebrew.
    let after_node = |ready: bool| !ready && from_brew(node);
    let chromium = node && chromium_in(&browsers_dir()) && playwright_core().is_some();
    let voice = voice_in(&caches().join("explaincast").join("voice"));
    let part = |id, ready, needs_homebrew| VideoSetupPart {
        needs_homebrew,
        ..VideoSetupPart::new(id, ready)
    };
    vec![
        part("node", node, from_brew(node)),
        part("ffmpeg", ffmpeg, from_brew(ffmpeg)),
        part("chromium", chromium, after_node(chromium)),
        part("voice", voice, after_node(voice)),
        part("xcodeTools", xcode_tools(), false),
    ]
}

pub fn install(part: &str) -> Result<(), String> {
    match part {
        "node" => brew_install("node"),
        "ffmpeg" => brew_install("ffmpeg"),
        "xcodeTools" => install_xcode_tools(),
        "chromium" => install_chromium(),
        "voice" => install_voice(),
        other => Err(format!("Unknown part: {other}")),
    }
}

fn brew_install(formula: &str) -> Result<(), String> {
    let brew = sys::find_on_path("brew").ok_or(NEEDS_HOMEBREW)?;
    run(osproc::command(brew)
        .args(["install", formula])
        .env("HOMEBREW_NO_AUTO_UPDATE", "1")
        .env("NONINTERACTIVE", "1"))
}

// Apple's installer is its own window: ask for it, then wait for the
// person to finish it there.
fn install_xcode_tools() -> Result<(), String> {
    if xcode_tools() {
        return Ok(());
    }
    let _ = osproc::command("/usr/bin/xcode-select")
        .arg("--install")
        .output();
    let started = Instant::now();
    while started.elapsed() < APPLE_WAIT {
        if xcode_tools() {
            return Ok(());
        }
        std::thread::sleep(Duration::from_secs(5));
    }
    Err("Apple's installer didn't finish. Run it again from here when it's done.".into())
}

fn install_chromium() -> Result<(), String> {
    require_node()?;
    let core = match playwright_core() {
        Some(core) => core,
        None => {
            run(osproc::command("npm").args(["install", "-g", "@playwright/cli"]))?;
            playwright_core().ok_or("Playwright installed, but lpm can't find it")?
        }
    };
    run(osproc::command("node")
        .arg(core.join("cli.js"))
        .args(["install", "chromium"]))
}

// The skill sets its own voice up, the same way its first video would.
fn install_voice() -> Result<(), String> {
    require_node()?;
    let local = skill_lib()?.join("local.js");
    if !local.is_file() {
        return Err("This explaincast has no local voice: update the skill".into());
    }
    run(osproc::command("node")
        .args(["-e", VOICE_SETUP])
        .arg(&local))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chromium_needs_the_browser_not_just_the_headless_shell() {
        let dir = tempfile::tempdir().unwrap();
        assert!(!chromium_in(dir.path()));
        std::fs::create_dir(dir.path().join("chromium_headless_shell-1217")).unwrap();
        assert!(!chromium_in(dir.path()));
        std::fs::create_dir(dir.path().join("chromium-1217")).unwrap();
        assert!(chromium_in(dir.path()));
        assert!(!chromium_in(&dir.path().join("missing")));
    }

    #[test]
    fn voice_needs_its_runtime_and_both_models() {
        let dir = tempfile::tempdir().unwrap();
        for (i, file) in VOICE_FILES.iter().enumerate() {
            assert!(!voice_in(dir.path()), "ready before {file}");
            let path = dir.path().join(file);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(&path, "x").unwrap();
            assert_eq!(voice_in(dir.path()), i == VOICE_FILES.len() - 1);
        }
    }
}
