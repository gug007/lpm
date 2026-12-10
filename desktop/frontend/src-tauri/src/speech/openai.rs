// OpenAI's speech endpoint, POST /v1/audio/speech: tts-1, tts-1-hd and
// gpt-4o-mini-tts, which all stop working on 2027-01-06.
use serde_json::json;

use super::catalog::Model;
use super::http;

const ENDPOINT: &str = "https://api.openai.com/v1/audio/speech";

/// Well under the model's per-request input cap.
pub(crate) const MAX_BYTES: usize = 4000;

/// One piece spoken in `format`: mp3, aac, wav, opus, flac, or pcm (24 kHz).
pub(crate) fn speak(
    key: &str,
    model: &Model,
    voice: &str,
    piece: &str,
    speed: f64,
    format: &str,
) -> Result<Vec<u8>, String> {
    let body = json!({
        "model": model.api_name,
        "input": piece,
        "voice": voice,
        "speed": speed.clamp(0.25, 4.0),
        "response_format": format,
    });
    let auth = format!("Bearer {key}");
    http::post(ENDPOINT, &[("authorization", &auth)], &body, "OpenAI")
}
