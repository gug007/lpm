// The Video settings window: the choices that reach explaincast, which the agent runs
// rather than lpm. The narrator goes into explaincast's own settings file, which it
// reads on every run, so a change reaches agents already running; the cloud voices'
// keys through the Keychain items explaincast reads.
use serde::Serialize;
#[cfg(any(target_os = "macos", test))]
use serde_json::Value;

/// What an explaincast too old to read its settings file takes the narrator
/// from. It's fixed when a terminal starts.
#[cfg(target_os = "macos")]
pub(crate) const VOICE_ENV: &str = "EXPLAINCAST_VOICE";

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VideoSettingsInfo {
    /// Which of explaincast's own keys are in the Keychain.
    pub keys: VideoKeys,
    /// Where finished videos are, once there is one.
    pub videos_dir: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
pub struct VideoKeys {
    pub openai: bool,
    pub gemini: bool,
    #[serde(rename = "google-cloud")]
    pub google_cloud: bool,
}

/// The Keychain account explaincast reads a provider's key from.
fn account(provider: &str) -> Result<&'static str, String> {
    use crate::speech::catalog::Key;
    Key::from_id(provider)
        .map(Key::id)
        .ok_or_else(|| format!("no key called {provider}"))
}

/// The cloud voice a video narrator setting means.
#[cfg(any(target_os = "macos", test))]
fn video_cloud(
    settings: &Value,
    provider: crate::speech::catalog::Provider,
) -> crate::speech::choice::Choice {
    use crate::speech::{catalog::Provider, choice};
    let (model_key, voice_key, fallback) = match provider {
        Provider::OpenAI => ("videoOpenAiModel", "videoCloudVoice", "marin"),
        Provider::Google => ("videoGoogleModel", "videoGoogleVoice", ""),
    };
    choice::pick(settings, provider, model_key, voice_key, fallback)
}

/// A cloud narrator as explaincast spells it: "openai/marin" for the model it
/// always had, so an explaincast from before the choice of model still reads
/// it, else "google:gemini-3.8-flash-tts/Kore".
#[cfg(any(target_os = "macos", test))]
pub(crate) fn cloud_narrator(choice: &crate::speech::choice::Choice) -> String {
    if choice.model.id == "gpt-4o-mini-tts" {
        format!("openai/{}", choice.voice)
    } else {
        format!(
            "{}:{}/{}",
            choice.model.provider.id(),
            choice.model.id,
            choice.voice
        )
    }
}

/// `EXPLAINCAST_VOICE` for a new terminal from the saved settings, or None to
/// leave explaincast's own default.
#[cfg(target_os = "macos")]
pub(crate) fn narrator_env() -> Option<String> {
    narrator_from(&crate::config::load_settings())
}

#[cfg(any(target_os = "macos", test))]
fn narrator_from(settings: &Value) -> Option<String> {
    let text = |key: &str| settings.get(key).and_then(Value::as_str);
    let narrator = text("videoNarrator")?;
    if narrator == "local" {
        return Some(
            match text("videoLocalVoice").filter(|v| is_local_voice(v)) {
                Some(v) => format!("local/{v}"),
                None => "local".to_string(),
            },
        );
    }
    let provider = crate::speech::catalog::Provider::from_id(narrator)?;
    Some(cloud_narrator(&video_cloud(settings, provider)))
}

/// Puts the saved narrator in explaincast's settings file, outside the skill so
/// updating the skill keeps it. With no narrator picked the file is left alone.
#[cfg(target_os = "macos")]
pub(crate) fn sync_narrator(settings: &Value) {
    static WRITTEN: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);
    let Some(voice) = narrator_from(settings) else {
        return;
    };
    let mut written = WRITTEN.lock().unwrap_or_else(|e| e.into_inner());
    if written.as_deref() == Some(voice.as_str()) {
        return;
    }
    match write_narrator(&voice) {
        Ok(()) => *written = Some(voice),
        Err(e) => eprintln!("warning: couldn't save the video narrator for explaincast: {e}"),
    }
}

#[cfg(target_os = "macos")]
fn write_narrator(voice: &str) -> std::io::Result<()> {
    let home = dirs::home_dir().ok_or_else(|| std::io::Error::other("no home folder"))?;
    let dir = home.join("Library/Application Support/explaincast");
    let path = dir.join("settings.json");
    let Some(bytes) = with_voice(std::fs::read(&path).ok().as_deref(), voice) else {
        return Ok(());
    };
    std::fs::create_dir_all(&dir)?;
    crate::fsatomic::write(&path, &bytes, crate::fsatomic::Mode::Preserve(0o644))
}

// The settings file with `voice` set, keeping its other fields, or None when
// it already says so.
#[cfg(any(target_os = "macos", test))]
fn with_voice(file: Option<&[u8]>, voice: &str) -> Option<Vec<u8>> {
    let mut doc = file
        .and_then(|b| serde_json::from_slice::<Value>(b).ok())
        .filter(Value::is_object)
        .unwrap_or_else(|| Value::Object(Default::default()));
    if doc.get("voice").and_then(Value::as_str) == Some(voice) {
        return None;
    }
    doc["voice"] = Value::String(voice.to_string());
    serde_json::to_vec_pretty(&doc).ok()
}

// Kokoro names a voice by accent and sex, then a name: af_heart, bm_george.
#[cfg(any(target_os = "macos", test))]
pub(crate) fn is_local_voice(v: &str) -> bool {
    let b = v.as_bytes();
    b.len() > 3
        && b[0].is_ascii_lowercase()
        && matches!(b[1], b'f' | b'm')
        && b[2] == b'_'
        && b[3..].iter().all(u8::is_ascii_lowercase)
}

// OpenAI and Google keys are letters, digits, `-` and `_`. Anything else would
// also break the line handed to `security`.
fn is_key_shaped(key: &str) -> bool {
    (20..=512).contains(&key.len())
        && key
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

#[cfg(not(target_os = "macos"))]
use crate::video_setup::NOT_MAC;

#[tauri::command(async)]
pub fn video_settings_info() -> Result<VideoSettingsInfo, String> {
    #[cfg(target_os = "macos")]
    {
        let [openai, gemini, google_cloud] = std::thread::scope(|s| {
            ["openai", "gemini", "google-cloud"]
                .map(|account| s.spawn(move || keychain::has(account)))
                .map(|asked| asked.join().unwrap_or(false))
        });
        Ok(VideoSettingsInfo {
            keys: VideoKeys {
                openai,
                gemini,
                google_cloud,
            },
            videos_dir: videos_dir(),
        })
    }
    #[cfg(not(target_os = "macos"))]
    {
        Err(NOT_MAC.into())
    }
}

/// Save `provider`'s key (openai, gemini or google-cloud) where explaincast
/// reads it.
#[tauri::command(async)]
pub fn video_set_key(provider: String, key: String) -> Result<(), String> {
    let account = account(&provider)?;
    let key = key.trim();
    if !is_key_shaped(key) {
        return Err("That doesn't look like an API key".into());
    }
    #[cfg(target_os = "macos")]
    {
        keychain::set(account, key)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = account;
        Err(NOT_MAC.into())
    }
}

#[tauri::command(async)]
pub fn video_clear_key(provider: String) -> Result<(), String> {
    let account = account(&provider)?;
    #[cfg(target_os = "macos")]
    {
        keychain::delete(account)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = account;
        Err(NOT_MAC.into())
    }
}

/// A model's voices for the Video settings window. Google Cloud's are asked of
/// Google with videos' own key, else the one Images & speech saved.
#[tauri::command(async)]
pub fn video_voices(model: String) -> Result<Vec<crate::speech::commands::VoiceInfo>, String> {
    #[cfg(target_os = "macos")]
    let key = keychain::get("google-cloud");
    #[cfg(not(target_os = "macos"))]
    let key = None;
    crate::speech::commands::voices_of(&model, key)
}

// explaincast's videos folder, once it exists: EXPLAINCAST_DIR, else
// ~/Movies/explaincast.
#[cfg(target_os = "macos")]
pub(crate) fn videos_dir() -> Option<String> {
    let dir = videos_root()?;
    dir.is_dir().then(|| dir.to_string_lossy().into_owned())
}

/// Where explaincast makes its videos, before the first one too.
#[cfg(target_os = "macos")]
pub(crate) fn videos_root() -> Option<std::path::PathBuf> {
    std::env::var_os("EXPLAINCAST_DIR")
        .map(std::path::PathBuf::from)
        .or_else(|| dirs::home_dir().map(|h| h.join("Movies").join("explaincast")))
}

// The item explaincast's scripts read with `security find-generic-password`.
// It is written by `security` too: an item lpm wrote itself would make macOS
// ask before explaincast could read it.
#[cfg(target_os = "macos")]
mod keychain {
    use std::io::Write;
    use std::process::Stdio;

    const SERVICE: &str = "explaincast";
    const SECURITY: &str = "/usr/bin/security";

    pub fn has(account: &str) -> bool {
        crate::osproc::command(SECURITY)
            .args(["find-generic-password", "-s", SERVICE, "-a", account])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .is_ok_and(|s| s.success())
    }

    // Read here only to ask Google for its voice list; never sent to the window.
    pub fn get(account: &str) -> Option<String> {
        let out = crate::osproc::command(SECURITY)
            .args(["find-generic-password", "-s", SERVICE, "-a", account, "-w"])
            .stderr(Stdio::null())
            .output()
            .ok()?;
        let key = String::from_utf8(out.stdout).ok()?.trim().to_string();
        (out.status.success() && !key.is_empty()).then_some(key)
    }

    // The key goes to `security -i` on its stdin, never in an argument a
    // process list would show.
    pub fn set(account: &str, key: &str) -> Result<(), String> {
        let mut child = crate::osproc::command(SECURITY)
            .arg("-i")
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("couldn't run security: {e}"))?;
        let line = format!("add-generic-password -s {SERVICE} -a {account} -U -w \"{key}\"\n");
        child
            .stdin
            .take()
            .ok_or("couldn't talk to security")?
            .write_all(line.as_bytes())
            .map_err(|e| e.to_string())?;
        let out = child.wait_with_output().map_err(|e| e.to_string())?;
        if has(account) {
            return Ok(());
        }
        let said = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(if said.is_empty() {
            "The Keychain didn't save the key".into()
        } else {
            said
        })
    }

    // `security` exits 44 when there's no such item: already gone.
    pub fn delete(account: &str) -> Result<(), String> {
        let out = crate::osproc::command(SECURITY)
            .args(["delete-generic-password", "-s", SERVICE, "-a", account])
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .output()
            .map_err(|e| e.to_string())?;
        if out.status.success() || out.status.code() == Some(44) {
            Ok(())
        } else {
            Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn no_narrator_leaves_explaincast_its_default() {
        assert_eq!(narrator_from(&json!({})), None);
        assert_eq!(narrator_from(&json!({ "videoNarrator": "radio" })), None);
    }

    #[test]
    fn the_narrator_carries_its_engines_voice() {
        let s = json!({ "videoNarrator": "openai", "videoCloudVoice": "cedar", "videoLocalVoice": "bm_george" });
        assert_eq!(narrator_from(&s).as_deref(), Some("openai/cedar"));
        let s = json!({ "videoNarrator": "local", "videoCloudVoice": "cedar", "videoLocalVoice": "bm_george" });
        assert_eq!(narrator_from(&s).as_deref(), Some("local/bm_george"));
    }

    #[test]
    fn an_unknown_voice_falls_back_to_the_models_own() {
        let s = json!({ "videoNarrator": "openai", "videoCloudVoice": "nobody" });
        assert_eq!(narrator_from(&s).as_deref(), Some("openai/marin"));
        let s = json!({ "videoNarrator": "local", "videoLocalVoice": "af_heart; rm -rf" });
        assert_eq!(narrator_from(&s).as_deref(), Some("local"));
    }

    #[test]
    fn another_model_is_named_with_its_provider() {
        let s = json!({ "videoNarrator": "google", "videoGoogleModel": "google-chirp3-hd", "videoGoogleVoice": "Kore" });
        assert_eq!(
            narrator_from(&s).as_deref(),
            Some("google:google-chirp3-hd/en-US-Chirp3-HD-Kore")
        );
        let s = json!({ "videoNarrator": "openai", "videoOpenAiModel": "gpt-realtime-2.1", "videoCloudVoice": "cedar" });
        assert_eq!(
            narrator_from(&s).as_deref(),
            Some("openai:gpt-realtime-2.1/cedar")
        );
        let s = json!({ "videoNarrator": "google" });
        assert_eq!(
            narrator_from(&s).as_deref(),
            Some("google:gemini-3.8-flash-tts/Kore")
        );
    }

    #[test]
    fn keys_are_kept_under_explaincasts_account_names() {
        assert_eq!(account("openai").unwrap(), "openai");
        assert_eq!(account("gemini").unwrap(), "gemini");
        assert_eq!(account("google-cloud").unwrap(), "google-cloud");
        assert!(account("telegram").is_err());
    }

    #[test]
    fn the_settings_file_gets_the_voice_and_keeps_the_rest() {
        let fresh = with_voice(None, "openai/marin").unwrap();
        assert_eq!(
            serde_json::from_slice::<Value>(&fresh).unwrap(),
            json!({ "voice": "openai/marin" })
        );
        let kept =
            with_voice(Some(br#"{"voice":"local","style":"calm"}"#), "openai/cedar").unwrap();
        assert_eq!(
            serde_json::from_slice::<Value>(&kept).unwrap(),
            json!({ "voice": "openai/cedar", "style": "calm" })
        );
        assert_eq!(
            with_voice(Some(br#"{"voice":"openai/cedar"}"#), "openai/cedar"),
            None
        );
        assert!(with_voice(Some(b"not json"), "local").is_some());
    }

    #[test]
    fn only_key_shaped_text_is_saved() {
        assert!(is_key_shaped("sk-proj-abcdefghijklmnopqrstuvwxyz_0123-XYZ"));
        assert!(!is_key_shaped("sk-short"));
        assert!(!is_key_shaped("sk-abcdefghijklmnopqrstu\" -T /bin/sh"));
    }
}
