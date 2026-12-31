// Asks a provider whether it takes a key, before the key is saved. Listing its
// models or voices costs nothing.
use super::catalog::Key;
use super::{gcloud, http};
use serde::Serialize;
use std::time::Duration;

/// Longer than this and the key is saved without an answer.
const WAIT: Duration = Duration::from_secs(5);

/// How a key was saved: `checked` is false when its provider couldn't be asked.
#[derive(Serialize, Debug, PartialEq)]
pub struct KeySaved {
    checked: bool,
}

/// Checks `key` and saves it, unless its provider refuses it.
pub(crate) fn save(
    kind: Key,
    key: &str,
    save: impl FnOnce(&str) -> Result<(), String>,
) -> Result<KeySaved, String> {
    let checked = verdict(kind, ask(kind, key))?;
    save(key)?;
    Ok(KeySaved { checked })
}

fn ask(kind: Key, key: &str) -> Result<(u16, String), String> {
    let bearer = format!("Bearer {key}");
    let (url, header) = match kind {
        Key::OpenAI => (
            "https://api.openai.com/v1/models",
            ("authorization", bearer.as_str()),
        ),
        Key::Gemini => (
            "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1",
            ("x-goog-api-key", key),
        ),
        Key::GoogleCloud => (
            "https://texttospeech.googleapis.com/v1/voices?languageCode=en-US",
            ("x-goog-api-key", key),
        ),
    };
    http::ask(url, &[header], WAIT)
}

/// Whether the key was checked, or why it can't be used. An answer that says
/// nothing about the key, such as a busy server's, leaves it unchecked.
fn verdict(kind: Key, answer: Result<(u16, String), String>) -> Result<bool, String> {
    let who = match kind {
        Key::OpenAI => "OpenAI",
        Key::Gemini | Key::GoogleCloud => "Google",
    };
    let Ok((status, body)) = answer else {
        return Ok(false);
    };
    let unknown =
        status == 401 || body.contains("API_KEY_INVALID") || body.contains("API key not valid");
    match status {
        200..=299 => Ok(true),
        _ if unknown => Err(format!(
            "{who} refused this key, so it wasn't saved. Paste the whole key."
        )),
        // A key OpenAI limits to some uses may not list models, and works all the same.
        403 if kind == Key::OpenAI => Ok(true),
        400 | 403 => {
            let said = http::summarize_error(&body);
            let why = match kind {
                Key::GoogleCloud => gcloud::hint(&said),
                _ => said,
            };
            Err(format!("{who} refused this key, so it wasn't saved. {why}"))
        }
        _ => Ok(false),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const INVALID: &str = r#"{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","details":[{"reason":"API_KEY_INVALID"}]}}"#;

    #[test]
    fn a_refused_key_is_not_saved() {
        let refused = |who: &str| {
            Err(format!(
                "{who} refused this key, so it wasn't saved. Paste the whole key."
            ))
        };
        assert_eq!(
            verdict(Key::OpenAI, Ok((401, "{}".into()))),
            refused("OpenAI")
        );
        assert_eq!(
            verdict(Key::Gemini, Ok((400, INVALID.into()))),
            refused("Google")
        );
        assert_eq!(
            verdict(Key::GoogleCloud, Ok((400, INVALID.into()))),
            refused("Google")
        );
    }

    #[test]
    fn a_key_that_may_not_call_the_api_says_what_to_do() {
        let off = r#"{"error":{"message":"Cloud Text-to-Speech API has not been used in project 1"}}"#;
        let why = verdict(Key::GoogleCloud, Ok((403, off.into()))).unwrap_err();
        assert!(why.contains("Turn on the Cloud Text-to-Speech API"), "{why}");
    }

    #[test]
    fn a_limited_openai_key_is_taken() {
        let missing = r#"{"error":{"message":"Missing scopes: api.model.read"}}"#;
        assert_eq!(verdict(Key::OpenAI, Ok((403, missing.into()))), Ok(true));
    }

    #[test]
    fn no_answer_about_the_key_saves_it_unchecked() {
        assert_eq!(verdict(Key::OpenAI, Err("offline".into())), Ok(false));
        assert_eq!(
            verdict(Key::Gemini, Ok((503, "Overloaded".into()))),
            Ok(false)
        );
        assert_eq!(verdict(Key::OpenAI, Ok((429, "{}".into()))), Ok(false));
    }
}
