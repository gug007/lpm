// Which cloud voice a setting means: the provider, the model saved for it
// (or what replaced it), and a voice that model has.
use serde_json::Value;

use super::catalog::{self, Model, Provider};
use super::Ask;

pub(crate) struct Choice {
    pub model: &'static Model,
    pub voice: String,
    pub speed: f64,
}

impl Choice {
    /// `text` in this voice, at this speed.
    pub(crate) fn ask<'a>(&'a self, text: &'a str) -> Ask<'a> {
        Ask {
            model: self.model,
            voice: &self.voice,
            text,
            speed: self.speed,
        }
    }
}

/// A provider's model and voice from two settings. An unset voice is
/// `fallback`, then the model's own default.
pub(crate) fn pick(
    settings: &Value,
    provider: Provider,
    model_key: &str,
    voice_key: &str,
    fallback: &str,
) -> Choice {
    let text = |k: &str| settings[k].as_str().unwrap_or("").trim().to_string();
    let model = catalog::resolve(provider, &text(model_key), catalog::today());
    let saved = text(voice_key);
    let voice = model.voice_or_default(if saved.is_empty() { fallback } else { &saved });
    Choice {
        model,
        voice,
        speed: 1.0,
    }
}

/// The cloud voice Read aloud speaks with, or None for Kokoro and Phonon.
pub(crate) fn read_aloud(settings: &Value) -> Option<Choice> {
    let provider = Provider::from_id(settings["ttsEngine"].as_str()?)?;
    Some(read_aloud_for(settings, provider))
}

/// The phone's "Mac" voice from the cloud: Read aloud's, or OpenAI's when Read
/// aloud speaks with Kokoro, as it always did.
pub(crate) fn phone(settings: &Value) -> Choice {
    read_aloud(settings).unwrap_or_else(|| read_aloud_for(settings, Provider::OpenAI))
}

pub(crate) fn read_aloud_for(settings: &Value, provider: Provider) -> Choice {
    // Read aloud's OpenAI voice was alloy before there was a choice of model.
    let (model_key, voice_key, fallback) = match provider {
        Provider::OpenAI => ("ttsOpenAiModel", "ttsOpenAiVoice", "alloy"),
        Provider::Google => ("ttsGoogleModel", "ttsGoogleVoice", ""),
    };
    let mut choice = pick(settings, provider, model_key, voice_key, fallback);
    choice.speed = settings["ttsSpeed"]
        .as_f64()
        .filter(|s| *s > 0.0)
        .unwrap_or(1.0);
    choice
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn kokoro_has_no_cloud_voice_but_the_phone_still_gets_openai() {
        let settings = json!({ "ttsEngine": "kokoro", "ttsOpenAiVoice": "nova" });
        assert!(read_aloud(&settings).is_none());
        let phone = phone(&settings);
        assert_eq!(phone.model.provider, Provider::OpenAI);
        assert_eq!(phone.voice, "nova");
    }

    #[test]
    fn google_uses_its_own_model_and_voice() {
        let settings = json!({
            "ttsEngine": "google",
            "ttsGoogleModel": "google-neural2",
            "ttsGoogleVoice": "de-DE-Neural2-B",
            "ttsSpeed": 1.5,
        });
        let c = read_aloud(&settings).unwrap();
        assert_eq!(c.model.id, "google-neural2");
        assert_eq!(c.voice, "de-DE-Neural2-B");
        assert_eq!(c.speed, 1.5);
    }

    #[test]
    fn a_voice_the_model_lacks_falls_back() {
        let settings = json!({ "ttsEngine": "openai", "ttsOpenAiModel": "gpt-realtime-2.1", "ttsOpenAiVoice": "fable" });
        let c = read_aloud(&settings).unwrap();
        assert_eq!(c.voice, "marin");
        let unset = read_aloud(&json!({ "ttsEngine": "google" })).unwrap();
        assert_eq!(unset.voice, "Kore");
    }
}
