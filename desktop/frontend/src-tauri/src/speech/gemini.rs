// Gemini's speech models through the Gemini API's Interactions endpoint, with
// the same key Nano Banana uses. A piece comes back as 24 kHz WAV (or raw L16).
use base64::Engine as _;
use serde_json::{json, Value};

use super::catalog::Model;
use super::http;
use super::pcm::{self, Pcm};

const ENDPOINT: &str = "https://generativelanguage.googleapis.com/v1beta/interactions";

pub(crate) const MAX_BYTES: usize = 3000;

pub(crate) fn body(model: &Model, voice: &str, piece: &str) -> Value {
    json!({
        "model": model.api_name,
        "input": [{ "type": "user_input", "content": [{ "type": "text", "text": piece }] }],
        "response_format": { "type": "audio" },
        "generation_config": { "speech_config": [{ "voice": voice }] },
    })
}

pub(crate) fn speak(key: &str, model: &Model, voice: &str, piece: &str) -> Result<Pcm, String> {
    let reply = http::post(
        ENDPOINT,
        &[("x-goog-api-key", key)],
        &body(model, voice, piece),
        "Google",
    )?;
    audio_of(&http::json(&reply, "Google")?)
}

/// The last audio in the answer: an Interactions step's, or a part's in a
/// generateContent-shaped answer.
pub(crate) fn audio_of(reply: &Value) -> Result<Pcm, String> {
    let from_steps = reply["steps"]
        .as_array()
        .into_iter()
        .flatten()
        .rev()
        .filter(|s| s["type"] == "model_output")
        .flat_map(|s| s["content"].as_array().into_iter().flatten().rev())
        .filter(|c| c["type"] == "audio")
        .find_map(|c| {
            Some((
                c["data"].as_str()?,
                c["mime_type"].as_str().unwrap_or("audio/wav"),
                c["sample_rate"].as_u64(),
            ))
        });
    let from_parts = || {
        reply["candidates"][0]["content"]["parts"]
            .as_array()?
            .iter()
            .rev()
            .find_map(|p| {
                Some((
                    p["inlineData"]["data"].as_str()?,
                    p["inlineData"]["mimeType"]
                        .as_str()
                        .unwrap_or("audio/L16;rate=24000"),
                    None,
                ))
            })
    };
    let Some((data, mime, rate)) = from_steps.or_else(from_parts) else {
        if let Some(reason) = reply["promptFeedback"]["blockReason"].as_str() {
            return Err(format!("Google refused the text ({reason})"));
        }
        let status = reply["status"].as_str().unwrap_or("no audio came back");
        return Err(format!("Google sent no audio ({status})"));
    };
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data.trim())
        .map_err(|_| "Google sent damaged audio".to_string())?;
    let mime = mime.to_lowercase();
    if mime.contains("wav") || bytes.starts_with(b"RIFF") {
        return pcm::parse_wav(&bytes);
    }
    let rate = rate
        .map(|r| r as u32)
        .or_else(|| rate_in(&mime))
        .unwrap_or(24000);
    Ok(pcm::from_le(&bytes, rate))
}

/// 24000 from "audio/l16;codec=pcm;rate=24000".
fn rate_in(mime: &str) -> Option<u32> {
    mime.split(';')
        .find_map(|p| p.trim().strip_prefix("rate="))
        .and_then(|r| r.parse().ok())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::speech::catalog::find;

    fn b64(bytes: &[u8]) -> String {
        base64::engine::general_purpose::STANDARD.encode(bytes)
    }

    #[test]
    fn the_body_names_the_voice_and_asks_for_audio() {
        let model = find("gemini-3.8-flash-tts").unwrap();
        let plain = body(model, "Kore", "Hello.");
        assert_eq!(plain["model"], "gemini-3.8-flash-tts");
        assert_eq!(
            plain["generation_config"]["speech_config"][0]["voice"],
            "Kore"
        );
        assert_eq!(plain["response_format"]["type"], "audio");
        assert_eq!(plain["input"][0]["content"][0]["text"], "Hello.");
    }

    #[test]
    fn audio_is_read_from_the_last_model_output() {
        let wav = pcm::wav(&Pcm {
            samples: vec![1, 2, 3],
            rate: 24000,
        });
        let reply = json!({ "steps": [
            { "type": "user_input", "content": [] },
            { "type": "model_output", "content": [
                { "type": "audio", "data": b64(&wav), "mime_type": "audio/wav" },
            ] },
        ] });
        assert_eq!(audio_of(&reply).unwrap().samples, vec![1, 2, 3]);
    }

    #[test]
    fn raw_l16_takes_its_rate_from_the_mime_type() {
        let reply = json!({ "candidates": [{ "content": { "parts": [
            { "inlineData": { "mimeType": "audio/L16;codec=pcm;rate=16000", "data": b64(&[1, 0, 2, 0]) } },
        ] } }] });
        let pcm = audio_of(&reply).unwrap();
        assert_eq!(pcm.samples, vec![1, 2]);
        assert_eq!(pcm.rate, 16000);
    }

    #[test]
    fn no_audio_says_why() {
        let refused = json!({ "promptFeedback": { "blockReason": "SAFETY" } });
        assert_eq!(
            audio_of(&refused).unwrap_err(),
            "Google refused the text (SAFETY)"
        );
        assert!(audio_of(&json!({ "status": "failed" }))
            .unwrap_err()
            .contains("failed"));
    }
}
