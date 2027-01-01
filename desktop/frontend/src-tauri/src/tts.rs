// Kokoro text-to-speech — port of desktop/tts.go.
//
// One session at a time: python3 runs an inline Kokoro script that prints
// {"type":"audio","audio":"<base64 WAV>","text":...,"words":[[token,start,end]]}
// JSON lines; a reader thread re-emits each as a "tts-audio" event — a complete
// 24kHz WAV the frontend's Web Audio player decodes per chunk, with the text it
// speaks and when each token is heard, so the word being read can be marked —
// and the end of its output as "tts-done". Both carry the frontend's `reading`
// id, so a chunk of a reading it has moved on from is never played. State
// transitions go out as "tts-state" ("playing"/"paused"/"stopped"/"error");
// errors as "tts-error".
// Pause/Resume are SIGSTOP/SIGCONT; Stop wakes (SIGCONT) then kills. Windows
// has no such signals, so it suspends and resumes the process's threads.
use crate::config;
use crate::rt::AppHandle;
use std::io::{BufRead, Write};
use std::process::{Child, Stdio};
use tauri::{Emitter, Manager, State};

mod sample;
mod script;
mod session;
mod voice_files;
pub(crate) use sample::kokoro_sample;
use script::{stdin_script, TEXT_ON_STDIN, TTS_SCRIPT};
pub use session::TtsState;

const NOT_INSTALLED: &str = "Kokoro isn't installed. Install it in Settings → Text to Speech.";

const PLAYING: &str = "playing";
const PAUSED: &str = "paused";
const STOPPED: &str = "stopped";

#[derive(serde::Deserialize)]
struct TtsChunk {
    #[serde(rename = "type")]
    kind: String,
    #[serde(default)]
    audio: String,
    #[serde(default)]
    text: String,
    #[serde(default)]
    words: Vec<(String, f64, f64)>,
    #[serde(default)]
    error: String,
}

/// Kokoro speaking `text`, a JSON line on stdout for each chunk of it.
fn speaker(text: String, voice: &str, speed: f64) -> Result<Child, String> {
    let python = crate::kokoro_python::find().ok_or(NOT_INSTALLED)?;
    let mut cmd = crate::osproc::command(python);
    if voice_files::downloaded(voice) {
        cmd.env("HF_HUB_OFFLINE", "1");
    }
    cmd.arg("-c");
    if TEXT_ON_STDIN {
        cmd.arg(stdin_script()).arg("-").stdin(Stdio::piped());
    } else {
        cmd.arg(TTS_SCRIPT)
            .arg(&text) // sys.argv[1]
            .stdin(Stdio::null());
    }
    let mut child = cmd
        .arg(voice) // sys.argv[2]
        .arg(format!("{speed:.2}")) // sys.argv[3]
        .stdout(Stdio::piped())
        .stderr(Stdio::null()) // errors arrive as JSON on stdout
        .spawn()
        .map_err(|e| format!("start tts process: {e}"))?;
    if let Some(mut stdin) = child.stdin.take() {
        std::thread::spawn(move || {
            let _ = stdin.write_all(text.as_bytes());
        });
    }
    Ok(child)
}

#[tauri::command(async)]
pub fn start_tts(
    app: AppHandle,
    state: State<'_, TtsState>,
    text: String,
    reading: u64,
) -> Result<(), String> {
    if text.trim().is_empty() {
        return Err("text is empty".into());
    }
    let id = state.claim();
    let s = config::load_settings();
    let mut voice = s
        .get("ttsVoice")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let mut speed = s.get("ttsSpeed").and_then(|v| v.as_f64()).unwrap_or(0.0);
    if voice.is_empty() {
        voice = "af_heart".into();
    }
    if speed <= 0.0 {
        speed = 1.0;
    }

    if state.end() {
        let _ = app.emit("tts-state", STOPPED);
    }

    let mut child = speaker(text, &voice, speed)?;
    let stdout = child.stdout.take().ok_or("create stdout pipe")?;
    if !state.keep(child, id) {
        return Ok(());
    }
    let _ = app.emit("tts-state", PLAYING);

    let app2 = app.clone();
    let state = state.inner().clone();
    std::thread::spawn(move || {
        // BufRead::lines grows unbounded, so base64 WAV chunks aren't truncated
        // (Go needed an explicit 10 MB scanner buffer; here it's automatic).
        for line in std::io::BufReader::new(stdout)
            .lines()
            .map_while(Result::ok)
        {
            let Ok(chunk) = serde_json::from_str::<TtsChunk>(&line) else {
                continue;
            };
            // A Stop or a new Start (the frontend restarts synthesis when the
            // speed changes) has already killed this child, but its pipe can
            // still hold whole chunks -- emitting them would play the previous
            // reading's audio over the current one.
            if !state.is_current(id) {
                break;
            }
            match chunk.kind.as_str() {
                "audio" => {
                    let _ = app2.emit(
                        "tts-audio",
                        serde_json::json!({
                            "reading": reading,
                            "audio": chunk.audio,
                            "text": chunk.text,
                            "words": chunk.words,
                        }),
                    );
                }
                "error" => {
                    let _ = app2.emit("tts-state", "error");
                    let _ = app2.emit("tts-error", chunk.error);
                }
                _ => {}
            }
        }
        // EOF: if this is still the current session, reap it and emit "stopped"
        // (iff it was playing). A Stop / new Start already took it -> do nothing.
        // Ended either way, by "done" or a crash: the player ends the reading
        // once it has played what came.
        if let Some(was_playing) = state.finished(id) {
            if was_playing {
                let _ = app2.emit("tts-state", STOPPED);
            }
            let _ = app2.emit("tts-done", reading);
        }
    });
    Ok(())
}

#[tauri::command(async)]
pub fn stop_tts(app: AppHandle, state: State<'_, TtsState>) {
    stop(&app, &state);
}

fn stop(app: &AppHandle, state: &TtsState) {
    if state.stop() {
        let _ = app.emit("tts-state", STOPPED);
    }
}

#[tauri::command(async)]
pub fn pause_tts(app: AppHandle, state: State<'_, TtsState>) -> Result<(), String> {
    state.pause(true)?;
    let _ = app.emit("tts-state", PAUSED);
    Ok(())
}

#[tauri::command(async)]
pub fn resume_tts(app: AppHandle, state: State<'_, TtsState>) -> Result<(), String> {
    state.pause(false)?;
    let _ = app.emit("tts-state", PLAYING);
    Ok(())
}

#[tauri::command(async)]
pub fn check_kokoro_installed() -> bool {
    crate::kokoro_python::find()
        .is_some_and(|python| crate::kokoro_python::runs(&python, crate::kokoro_python::IMPORTS))
}

#[tauri::command(async)]
pub fn install_kokoro(app: AppHandle) -> Result<(), String> {
    let _changing = crate::kokoro_python::changing();
    #[cfg(unix)]
    {
        crate::kokoro_venv::install(&app)
    }
    #[cfg(windows)]
    {
        crate::kokoro_install::install(&app, crate::kokoro_python::DEFAULT.as_ref())
    }
}

/// Removes lpm's own copy, then any other a Python on PATH still has, so
/// Settings doesn't go on finding one.
#[tauri::command(async)]
pub fn uninstall_kokoro() -> Result<(), String> {
    let _changing = crate::kokoro_python::changing();
    #[cfg(unix)]
    crate::kokoro_venv::uninstall()?;
    let Some(python) = crate::kokoro_python::find() else {
        return Ok(());
    };
    let out = crate::osproc::command(python)
        .args(["-m", "pip", "uninstall", "-y", "kokoro", "soundfile"])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(format!(
            "pip uninstall failed: {}\n{}",
            out.status,
            combined(&out)
        ));
    }
    Ok(())
}

fn combined(out: &std::process::Output) -> String {
    let mut s = String::from_utf8_lossy(&out.stdout).into_owned();
    s.push_str(&String::from_utf8_lossy(&out.stderr));
    s
}

/// Ends Kokoro as lpm exits: a paused one would stay behind, stopped for good.
pub fn stop_on_exit(app: &AppHandle) {
    stop(app, &app.state::<TtsState>());
}

// ---- Cloud voices ----------------------------------------------------------
//
// The Kokoro path above streams chunked WAV to the desktop's Web Audio player.
// A cloud voice (speech/) returns one clip per piece instead, so it needs no
// session state: the command speaks and hands the clip back, and the caller
// plays it. That difference is why the phone gets real scrubbing on a cloud
// voice and not on Kokoro.

#[tauri::command(async)]
pub fn set_openai_key(key: String) -> Result<(), String> {
    crate::secrets::set(crate::secrets::OPENAI_API_KEY, &key)
}

#[tauri::command(async)]
pub fn has_openai_key() -> bool {
    crate::secrets::has(crate::secrets::OPENAI_API_KEY)
}

#[tauri::command(async)]
pub fn clear_openai_key() -> Result<(), String> {
    crate::secrets::delete(crate::secrets::OPENAI_API_KEY)
}

/// The voices of Read aloud's OpenAI model, for a desktop that predates the
/// choice of model.
#[tauri::command(async)]
pub fn openai_voices() -> Vec<String> {
    let settings = config::load_settings();
    crate::speech::choice::read_aloud_for(&settings, crate::speech::catalog::Provider::OpenAI)
        .model
        .voices
        .iter()
        .map(|v| v.id.to_string())
        .collect()
}
