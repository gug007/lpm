// Google Cloud Text-to-Speech: Chirp 3 HD, Studio, Neural2, WaveNet, Standard
// and the rest, called with a Google Cloud API key on a project that has the
// Text-to-Speech API and billing turned on. Its voices are listed by the API.
use base64::Engine as _;
use serde::Serialize;
use serde_json::{json, Value};
use std::time::Duration;

use super::catalog::cloud_language;
use super::http;
use crate::ttl_cache::TtlCache;

const SYNTHESIZE: &str = "https://texttospeech.googleapis.com/v1/text:synthesize";
const VOICES: &str = "https://texttospeech.googleapis.com/v1/voices";

/// Under the 5,000 bytes a request may carry.
pub(crate) const MAX_BYTES: usize = 4500;

pub(crate) fn body(voice: &str, piece: &str, speed: f64, encoding: &str) -> Value {
    let mut audio = json!({ "audioEncoding": encoding });
    if encoding == "LINEAR16" {
        audio["sampleRateHertz"] = json!(24000);
    }
    if (speed - 1.0).abs() > 0.01 {
        audio["speakingRate"] = json!(speed.clamp(0.25, 2.0));
    }
    json!({
        "input": { "text": piece },
        "voice": { "languageCode": cloud_language(voice).unwrap_or("en-US"), "name": voice },
        "audioConfig": audio,
    })
}

/// One piece in `encoding` (LINEAR16 comes with its WAV header).
pub(crate) fn speak(
    key: &str,
    voice: &str,
    piece: &str,
    speed: f64,
    encoding: &str,
) -> Result<Vec<u8>, String> {
    let reply = http::post(
        SYNTHESIZE,
        &[("x-goog-api-key", key)],
        &body(voice, piece, speed, encoding),
        "Google Cloud",
    )
    .map_err(|e| hint(&e))?;
    let reply = http::json(&reply, "Google Cloud")?;
    let audio = reply["audioContent"]
        .as_str()
        .ok_or("Google Cloud sent no audio")?;
    base64::engine::general_purpose::STANDARD
        .decode(audio)
        .map_err(|_| "Google Cloud sent damaged audio".to_string())
}

/// What to do about the refusals a new key meets, said after Google's words.
pub(crate) fn hint(error: &str) -> String {
    let has = |s: &str| error.contains(s);
    let fix = if has("has not been used") || has("SERVICE_DISABLED") || has("is disabled") {
        "Turn on the Cloud Text-to-Speech API for the key's project: \
         https://console.cloud.google.com/apis/library/texttospeech.googleapis.com"
    } else if has("API_KEY_SERVICE_BLOCKED") || has("are blocked") {
        "The key isn't allowed to call this API. In Google Cloud › Credentials, add it to \
         the key's API restrictions, or use a key without restrictions"
    } else if has("billing") || has("BILLING") {
        "Turn on billing for the key's project: https://console.cloud.google.com/billing"
    } else if has("API key not valid") || has("API_KEY_INVALID") {
        "Google didn't accept the key. Paste it again in Settings"
    } else {
        return error.to_string();
    };
    format!("{error}. {fix}")
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CloudVoice {
    pub name: String,
    pub language: String,
    pub gender: String,
}

pub(crate) fn parse_voices(reply: &Value) -> Vec<CloudVoice> {
    let mut voices: Vec<CloudVoice> = reply["voices"]
        .as_array()
        .map(|list| {
            list.iter()
                .filter_map(|v| {
                    let name = v["name"].as_str()?.to_string();
                    let language = v["languageCodes"][0]
                        .as_str()
                        .map(str::to_string)
                        .or_else(|| cloud_language(&name).map(str::to_string))?;
                    let gender = match v["ssmlGender"].as_str() {
                        Some("FEMALE") => "female",
                        Some("MALE") => "male",
                        Some("NEUTRAL") => "neutral",
                        _ => "",
                    };
                    Some(CloudVoice {
                        name,
                        language,
                        gender: gender.into(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    voices.sort_by(|a, b| a.name.cmp(&b.name));
    voices
}

// The list hardly changes, and Settings asks for it on every open.
static LISTED: TtlCache<String, Vec<CloudVoice>> = TtlCache::new(Duration::from_secs(6 * 60 * 60));

/// Every voice the key's project can use, all families and languages.
pub(crate) fn voices(key: &str) -> Result<Vec<CloudVoice>, String> {
    LISTED.try_get_or(key.to_string(), || {
        let reply =
            http::get(VOICES, &[("x-goog-api-key", key)], "Google Cloud").map_err(|e| hint(&e))?;
        Ok(parse_voices(&http::json(&reply, "Google Cloud")?))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_body_takes_the_language_from_the_voice() {
        let b = body("de-DE-Neural2-B", "Hallo.", 1.0, "MP3");
        assert_eq!(b["voice"]["languageCode"], "de-DE");
        assert_eq!(b["voice"]["name"], "de-DE-Neural2-B");
        assert!(b["audioConfig"].get("speakingRate").is_none());
        assert!(b["audioConfig"].get("sampleRateHertz").is_none());
        let fast = body("en-US-Chirp3-HD-Kore", "Hi.", 3.0, "LINEAR16");
        assert_eq!(fast["audioConfig"]["speakingRate"], json!(2.0));
        assert_eq!(fast["audioConfig"]["sampleRateHertz"], json!(24000));
    }

    #[test]
    fn voices_list_sorted_with_language_and_gender() {
        let reply = json!({ "voices": [
            { "name": "en-US-Wavenet-F", "languageCodes": ["en-US"], "ssmlGender": "FEMALE" },
            { "name": "de-DE-Neural2-B", "languageCodes": ["de-DE"], "ssmlGender": "MALE" },
            { "languageCodes": ["en-US"] },
        ] });
        let voices = parse_voices(&reply);
        assert_eq!(voices.len(), 2);
        assert_eq!(voices[0].name, "de-DE-Neural2-B");
        assert_eq!(voices[0].gender, "male");
        assert_eq!(voices[1].language, "en-US");
    }

    #[test]
    fn a_disabled_api_says_where_to_turn_it_on() {
        let e = hint(
            "Google Cloud returned 403: Cloud Text-to-Speech API has not been used in project 1",
        );
        assert!(e.contains("console.cloud.google.com/apis/library/texttospeech"));
        assert_eq!(
            hint("Google Cloud returned 500: boom"),
            "Google Cloud returned 500: boom"
        );
    }
}
