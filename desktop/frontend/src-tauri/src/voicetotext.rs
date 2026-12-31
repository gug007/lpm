// VoiceToText is a macOS app; elsewhere dictation reports itself unavailable.
// A copy that speaks its local app API records for lpm, which draws its own
// recorder (voicetotext_api.rs); an older copy is toggled through its URL
// scheme and pastes into the focused field itself.
use crate::rt::AppHandle;
use crate::talkplan::TalkProject;
use serde::Deserialize;
#[cfg(target_os = "macos")]
use crate::voicetotext_api::{self as api, Unavailable};
#[cfg(target_os = "macos")]
use std::process::Command;

#[tauri::command]
pub fn voice_to_text_available() -> bool {
    #[cfg(target_os = "macos")]
    {
        crate::openin::detect_by_paths(&[
            "/Applications/VoiceToText.app",
            "/Applications/VoiceToText-Dev.app",
        ])
        .is_some()
    }
    #[cfg(not(target_os = "macos"))]
    {
        false
    }
}

#[tauri::command(async)]
pub fn voice_to_text_toggle() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        // `-g` launches the handler in the background so VoiceToText never steals
        // focus — the dictated text then pastes into the composer, which stays
        // frontmost.
        let status = Command::new("open")
            .args(["-g", "voicetotext://toggle"])
            .status()
            .map_err(|e| e.to_string())?;
        if !status.success() {
            return Err("could not reach VoiceToText".into());
        }
        Ok(())
    }
    #[cfg(not(target_os = "macos"))]
    {
        Err("Voice dictation is not available on this platform".into())
    }
}

/// Starts recording through the API: "api" once the request is on its way —
/// progress, levels and the transcript arrive as `voice-to-text` events — or
/// "legacy" when only a copy without the API is there, for the caller to fall
/// back to `voice_to_text_toggle`. The names of `projects`, their open agent
/// tabs, actions and services are hinted to the model, those of the project the
/// words are for, `here`, first.
#[tauri::command(async)]
pub fn voice_to_text_start(
    app: AppHandle,
    projects: Option<Vec<TalkProject>>,
    here: Option<String>,
) -> Result<&'static str, String> {
    #[cfg(target_os = "macos")]
    {
        let vocabulary = projects
            .map(|projects| crate::talkplan::vocabulary_for(&app, &projects, here.as_deref()))
            .unwrap_or_default();
        match api::start(&app, &vocabulary) {
            Ok(()) => Ok("api"),
            Err(Unavailable::Legacy) => Ok("legacy"),
            Err(Unavailable::NotInstalled) => Err("VoiceToText is not installed".into()),
            Err(Unavailable::Failed(message)) => Err(message),
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, projects, here);
        Err("Voice dictation is not available on this platform".into())
    }
}

/// Stops recording and transcribes; the text arrives as a `transcript` event.
#[tauri::command(async)]
pub fn voice_to_text_stop() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        if api::send_if_connected("stop") {
            Ok(())
        } else {
            Err("VoiceToText isn't recording".into())
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        Err("Voice dictation is not available on this platform".into())
    }
}

#[tauri::command(async)]
pub fn voice_to_text_cancel() {
    #[cfg(target_os = "macos")]
    api::send_if_connected("cancel");
}

/// Whether macOS lets VoiceToText use the microphone, asked of it again after a
/// take it refused.
#[tauri::command(async)]
pub fn voice_to_text_microphone_allowed() -> bool {
    #[cfg(target_os = "macos")]
    {
        api::microphone_allowed()
    }
    #[cfg(not(target_os = "macos"))]
    {
        false
    }
}

#[derive(Debug, Clone, Copy, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum VoicePlace {
    /// The apps macOS lets use the microphone.
    Microphone,
    /// Which microphone the Mac listens to, and how loud.
    Sound,
    /// VoiceToText's own window, with the recordings it keeps.
    App,
}

#[tauri::command(async)]
pub fn voice_to_text_open(place: VoicePlace) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let Some(page) = settings_page(place) else {
            return api::show_app();
        };
        tauri_plugin_opener::open_url(page, None::<&str>).map_err(|e| e.to_string())
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = place;
        Err("Voice dictation is not available on this platform".into())
    }
}

#[cfg(target_os = "macos")]
fn settings_page(place: VoicePlace) -> Option<&'static str> {
    match place {
        VoicePlace::Microphone => {
            Some("x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone")
        }
        VoicePlace::Sound => {
            Some("x-apple.systempreferences:com.apple.Sound-Settings.extension?input")
        }
        VoicePlace::App => None,
    }
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;

    #[test]
    fn each_place_has_its_own_page() {
        let place = |name: &str| serde_json::from_str::<VoicePlace>(&format!("\"{name}\"")).unwrap();
        assert!(settings_page(place("microphone"))
            .unwrap()
            .ends_with("Privacy_Microphone"));
        assert!(settings_page(place("sound")).unwrap().ends_with("?input"));
        assert_eq!(settings_page(place("app")), None);
    }
}
