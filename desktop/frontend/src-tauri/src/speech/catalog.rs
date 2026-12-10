// Every cloud voice lpm can speak with: OpenAI's and Google's speech models,
// their voices, what a minute costs and when a model stops working. Prices are
// estimates for about 900 characters a minute; the providers bill the real
// amount. Google Cloud's per-character prices come from third-party price lists,
// since Google's own pricing page renders only in a browser.
use chrono::NaiveDate;

pub(crate) use super::table::MODELS;
pub(crate) use super::voices::{cloud_family_of, cloud_language, short_voice_name, Voice};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Provider {
    OpenAI,
    Google,
}

impl Provider {
    pub(crate) fn id(self) -> &'static str {
        match self {
            Provider::OpenAI => "openai",
            Provider::Google => "google",
        }
    }

    pub(crate) fn name(self) -> &'static str {
        match self {
            Provider::OpenAI => "OpenAI",
            Provider::Google => "Google",
        }
    }

    pub(crate) fn from_id(id: &str) -> Option<Provider> {
        match id {
            "openai" => Some(Provider::OpenAI),
            "google" => Some(Provider::Google),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Api {
    /// POST /v1/audio/speech.
    OpenAiSpeech,
    /// The Realtime API over a WebSocket, told to read the text as written.
    OpenAiRealtime,
    /// The Gemini API's Interactions endpoint, with the Gemini key.
    Gemini,
    /// Cloud Text-to-Speech, with a Google Cloud key.
    GoogleCloud,
}

/// The saved key a model is called with.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Key {
    OpenAI,
    Gemini,
    GoogleCloud,
}

impl Key {
    /// Its id in Settings, the CLI and the approval card.
    pub(crate) fn id(self) -> &'static str {
        match self {
            Key::OpenAI => "openai",
            Key::Gemini => "gemini",
            Key::GoogleCloud => "google-cloud",
        }
    }

    pub(crate) fn label(self) -> &'static str {
        match self {
            Key::OpenAI => "OpenAI",
            Key::Gemini => "Google Gemini",
            Key::GoogleCloud => "Google Cloud",
        }
    }

    pub(crate) fn secret(self) -> &'static str {
        match self {
            Key::OpenAI => crate::secrets::OPENAI_API_KEY,
            Key::Gemini => crate::secrets::GEMINI_API_KEY,
            Key::GoogleCloud => crate::secrets::GOOGLE_CLOUD_API_KEY,
        }
    }

    pub(crate) fn from_id(id: &str) -> Option<Key> {
        match id {
            "openai" => Some(Key::OpenAI),
            "gemini" | "google" => Some(Key::Gemini),
            "google-cloud" | "googlecloud" | "gcloud" => Some(Key::GoogleCloud),
            _ => None,
        }
    }
}

pub(crate) struct Model {
    pub id: &'static str,
    pub label: &'static str,
    pub provider: Provider,
    pub api: Api,
    /// The model the API is asked for, or the voice family a Cloud voice's
    /// name carries ("Chirp3-HD" in en-US-Chirp3-HD-Kore).
    pub api_name: &'static str,
    pub blurb: &'static str,
    pub cents_per_minute: f64,
    /// The day it stops working, as YYYY-MM-DD.
    pub retires: Option<&'static str>,
    pub replaced_by: Option<&'static str>,
    /// Empty for Google Cloud, whose voices are listed by its API.
    pub voices: &'static [Voice],
    /// Voices a Cloud family also has, by the same names: Chirp 3 HD's Kore
    /// is Gemini's Kore.
    pub named_like: &'static [Voice],
    pub default_voice: &'static str,
    /// The speeds the API itself can speak at; the rest is stretched.
    pub speed: (f64, f64),
    pub aliases: &'static [&'static str],
}

impl Model {
    pub(crate) fn key(&self) -> Key {
        match self.api {
            Api::OpenAiSpeech | Api::OpenAiRealtime => Key::OpenAI,
            Api::Gemini => Key::Gemini,
            Api::GoogleCloud => Key::GoogleCloud,
        }
    }

    pub(crate) fn is_retired(&self, today: NaiveDate) -> bool {
        self.retires
            .and_then(|d| NaiveDate::parse_from_str(d, "%Y-%m-%d").ok())
            .is_some_and(|d| today >= d)
    }

    /// Whether `voice` is one of this model's. A Cloud voice belongs to its
    /// family by name.
    pub(crate) fn has_voice(&self, voice: &str) -> bool {
        match self.api {
            Api::GoogleCloud => cloud_family_of(voice) == Some(self.api_name),
            _ => self.voices.iter().any(|v| v.id == voice),
        }
    }

    /// `voice` when it's one of this model's, else the same name in this
    /// model's family (Kore in Gemini and Chirp 3 HD alike), else its default.
    pub(crate) fn voice_or_default(&self, voice: &str) -> String {
        let voice = voice.trim();
        if self.has_voice(voice) {
            return voice.to_string();
        }
        let short = short_voice_name(voice);
        if self.api == Api::GoogleCloud {
            let lang = cloud_language(voice).unwrap_or("en-US");
            if self.named_like.iter().any(|v| v.id == short) {
                return format!("{lang}-{}-{short}", self.api_name);
            }
            return self.default_voice.to_string();
        }
        self.voices
            .iter()
            .find(|v| v.id.eq_ignore_ascii_case(short))
            .map_or(self.default_voice, |v| v.id)
            .to_string()
    }
}

pub(crate) fn today() -> NaiveDate {
    chrono::Local::now().date_naive()
}

/// The model a name means: its id, the API's name for it or an alias.
pub(crate) fn find(name: &str) -> Option<&'static Model> {
    let name = name.trim().to_lowercase().replace([' ', '_'], "-");
    MODELS.iter().find(|m| {
        m.id == name || m.api_name.eq_ignore_ascii_case(&name) || m.aliases.contains(&name.as_str())
    })
}

/// The models still working on `today`, in the order Settings lists them.
pub(crate) fn available(today: NaiveDate) -> impl Iterator<Item = &'static Model> {
    MODELS.iter().filter(move |m| !m.is_retired(today))
}

/// What a provider speaks with when nothing else is picked. OpenAI keeps the
/// voice lpm always used until the day it stops working.
pub(crate) fn default_for(provider: Provider, today: NaiveDate) -> &'static Model {
    let id = match provider {
        Provider::OpenAI => "gpt-4o-mini-tts",
        Provider::Google => "gemini-3.8-flash-tts",
    };
    current(find(id).expect("default model is listed"), today)
}

/// `model`, or what replaced it once it stopped working.
pub(crate) fn current(model: &'static Model, today: NaiveDate) -> &'static Model {
    let mut model = model;
    for _ in 0..4 {
        if !model.is_retired(today) {
            break;
        }
        match model.replaced_by.and_then(find) {
            Some(next) => model = next,
            None => break,
        }
    }
    model
}

/// The working model a saved id means for `provider`: itself, its
/// replacement, or the provider's default when it's unknown or another's.
pub(crate) fn resolve(provider: Provider, id: &str, today: NaiveDate) -> &'static Model {
    match find(id) {
        Some(m) if m.provider == provider => current(m, today),
        _ => default_for(provider, today),
    }
}
