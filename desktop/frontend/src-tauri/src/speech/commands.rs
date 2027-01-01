// What Settings asks of the cloud voices: the models and voices to pick from,
// a few seconds of one to hear, and Read aloud's speech for a piece of text.
use base64::Engine as _;
use serde::Serialize;

use super::catalog::{self, Api, Model};
use super::{aloud, gcloud, pcm, saved_key, Ask, Want};
use crate::phonon;
use crate::updates::run_off_worker;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VoiceInfo {
    id: String,
    /// What a person calls it: "Kore", "marin", "F".
    name: String,
    /// How it sounds, whether it's recommended, or its gender.
    note: String,
    /// Google Cloud voices speak one language each.
    language: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelInfo {
    id: &'static str,
    label: &'static str,
    provider: &'static str,
    /// "Realtime", "Speech", "Gemini" or "Google Cloud".
    family: &'static str,
    blurb: &'static str,
    cents_per_minute: f64,
    retires: Option<&'static str>,
    replaced_by: Option<&'static str>,
    key: &'static str,
    key_label: &'static str,
    /// Empty when the voices come from `speech_voices`.
    voices: Vec<VoiceInfo>,
    default_voice: &'static str,
    /// What its provider speaks with when nothing is picked.
    is_default: bool,
}

fn family(model: &Model) -> &'static str {
    match model.api {
        Api::OpenAiRealtime => "Realtime",
        Api::OpenAiSpeech => "Speech",
        Api::Gemini => "Gemini",
        Api::GoogleCloud => "Google Cloud",
    }
}

fn listed(model: &Model) -> Vec<VoiceInfo> {
    model
        .voices
        .iter()
        .map(|v| VoiceInfo {
            id: v.id.into(),
            name: v.id.into(),
            note: v.note.into(),
            language: None,
        })
        .collect()
}

/// Every model still working today, OpenAI's first.
#[tauri::command]
pub fn speech_models() -> Vec<ModelInfo> {
    let today = catalog::today();
    catalog::available(today)
        .map(|m| ModelInfo {
            id: m.id,
            label: m.label,
            provider: m.provider.id(),
            family: family(m),
            blurb: m.blurb,
            cents_per_minute: m.cents_per_minute,
            retires: m.retires,
            replaced_by: m.replaced_by,
            key: m.key().id(),
            key_label: m.key().label(),
            voices: listed(m),
            default_voice: m.default_voice,
            is_default: catalog::default_for(m.provider, today).id == m.id,
        })
        .collect()
}

fn model(id: &str) -> Result<&'static Model, String> {
    catalog::find(id).ok_or_else(|| format!("no voice model called {id}"))
}

/// A model's voices, or Phonon's. Google Cloud's are asked of Google with the
/// saved key.
#[tauri::command(async)]
pub fn speech_voices(model: String) -> Result<Vec<VoiceInfo>, String> {
    if model == phonon::ID {
        return Ok(phonons());
    }
    voices_of(&model, None)
}

fn phonons() -> Vec<VoiceInfo> {
    phonon::voices::VOICES
        .iter()
        .map(|v| VoiceInfo {
            id: v.name.into(),
            name: v.name.into(),
            note: v.note.into(),
            language: None,
        })
        .collect()
}

/// `model`'s voices; Google Cloud's asked of Google with `key`, else the key
/// saved in lpm.
pub(crate) fn voices_of(model: &str, key: Option<String>) -> Result<Vec<VoiceInfo>, String> {
    let model = self::model(model)?;
    if model.api != Api::GoogleCloud {
        return Ok(listed(model));
    }
    let key = match key {
        Some(key) => key,
        None => saved_key(model.key())?,
    };
    let all = run_off_worker(move || gcloud::voices(&key))?;
    Ok(all
        .into_iter()
        .filter(|v| model.has_voice(&v.name))
        .map(|v| VoiceInfo {
            name: catalog::short_voice_name(&v.name).to_string(),
            id: v.name,
            note: v.gender,
            language: Some(v.language),
        })
        .collect())
}

/// The voice engine on this computer, sampled as the cloud's models are.
const KOKORO: &str = "kokoro";
const SAMPLE: &str = "Hi! This is how I sound reading your text aloud.";
// Bumped when SAMPLE changes, so a kept clip of the old line isn't played.
const SAMPLE_VERSION: u32 = 1;

fn sample_name(model: &Model, voice: &str) -> String {
    let safe: String = voice
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect();
    format!("{}-{safe}-{SAMPLE_VERSION}", model.id)
}

/// A few seconds of `voice`, as a data: URL. Each is spoken once and kept, so
/// hearing it again is instant and free.
#[tauri::command(async)]
pub fn speech_sample(model: String, voice: String) -> Result<String, String> {
    let dir = dirs::cache_dir()
        .ok_or("No cache folder")?
        .join("lpm")
        .join("speech-samples");
    if model == KOKORO {
        let kept = SAMPLE_VERSION.to_string();
        return crate::tts::kokoro_sample(&dir, &voice, SAMPLE, &kept)
            .map(|wav| data_url(&wav, "wav"));
    }
    if model == phonon::ID {
        let voice = phonon::voices::named(&voice).name;
        let said = run_off_worker(move || phonon::speak(SAMPLE, voice, || true))?;
        return Ok(data_url(&pcm::wav(&said), "wav"));
    }
    let model = self::model(&model)?;
    let voice = model.voice_or_default(&voice);
    let name = sample_name(model, &voice);
    for format in ["aac", "mp3", "wav"] {
        if let Ok(bytes) = std::fs::read(dir.join(format!("{name}.{format}"))) {
            return Ok(data_url(&bytes, format));
        }
    }
    let clip = run_off_worker(move || {
        let ask = Ask {
            model,
            voice: &voice,
            text: SAMPLE,
            speed: 1.0,
        };
        super::speak(&ask, Want::Any)
    })?;
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::fs::write(dir.join(format!("{name}.{}", clip.format)), &clip.bytes);
    Ok(data_url(&clip.bytes, clip.format))
}

fn data_url(bytes: &[u8], format: &str) -> String {
    format!(
        "data:{};base64,{}",
        super::mime_of(format),
        base64::engine::general_purpose::STANDARD.encode(bytes)
    )
}

/// A piece of `reading` in Read aloud's voice, as base64 audio the player
/// decodes whatever its format. Empty when the reading is over.
#[tauri::command(async)]
pub fn speech_speak(text: String, reading: String) -> Result<String, String> {
    aloud::piece(text, &reading).map(|clip| base64::engine::general_purpose::STANDARD.encode(clip))
}

/// Ends a reading `speech_speak` was asked for, when the listener stops it.
#[tauri::command(async)]
pub fn speech_stop(reading: String) {
    crate::phonon::end(&reading);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn retired_models_are_not_offered() {
        let ids: Vec<&str> = speech_models().iter().map(|m| m.id).collect();
        assert!(ids.contains(&"gpt-realtime-2.1-mini"));
        assert!(ids.contains(&"google-chirp3-hd"));
        let today = catalog::today();
        for m in catalog::MODELS.iter().filter(|m| m.is_retired(today)) {
            assert!(!ids.contains(&m.id));
        }
    }

    #[test]
    fn sample_files_are_named_safely() {
        let m = catalog::find("google-neural2").unwrap();
        assert_eq!(
            sample_name(m, "en-US-Neural2-F"),
            "google-neural2-en-US-Neural2-F-1"
        );
        assert_eq!(sample_name(m, "../x y"), "google-neural2-___x_y-1");
    }
}
