// Cloud voices: OpenAI's and Google's speech models behind one call. Read
// aloud, the phone's Mac voice, `lpm generate speech` and voice samples all
// speak through `speak`. Each API's audio is used as it comes when it is what
// the caller wants; otherwise it is turned into samples, joined, stretched to
// a speed the API can't reach, and written in the format asked for.
pub(crate) mod aloud;
pub(crate) mod catalog;
#[cfg(test)]
mod catalog_tests;
pub(crate) mod choice;
pub(crate) mod commands;
pub(crate) mod encode;
pub(crate) mod gcloud;
mod gemini;
pub(crate) mod http;
pub(crate) mod key_check;
mod openai;
pub(crate) mod pcm;
mod realtime;
mod table;
pub(crate) mod text;
mod voices;

use catalog::{Api, Key, Model};
pub(crate) use encode::Want;
use pcm::Pcm;

pub(crate) struct Ask<'a> {
    pub model: &'static Model,
    pub voice: &'a str,
    pub text: &'a str,
    pub speed: f64,
}

pub(crate) struct Clip {
    pub bytes: Vec<u8>,
    pub format: &'static str,
}

impl Clip {
    pub(crate) fn mime(&self) -> &'static str {
        mime_of(self.format)
    }
}

pub(crate) fn mime_of(format: &str) -> &'static str {
    mime_guess::from_ext(format)
        .first_raw()
        .unwrap_or("audio/wav")
}

pub(crate) fn saved_key(key: Key) -> Result<String, String> {
    crate::secrets::get(key.secret())?
        .filter(|k| !k.trim().is_empty())
        .ok_or_else(|| {
            format!(
                "No {} API key is saved in lpm yet. Add one in Settings.",
                key.label()
            )
        })
}

/// Speak with the key saved for the model.
pub(crate) fn speak(ask: &Ask, want: Want) -> Result<Clip, String> {
    let key = saved_key(ask.model.key())?;
    speak_with(&key, ask, want)
}

/// The formats `lpm generate speech` can save with `model`, its own first.
pub(crate) fn formats(model: &Model) -> Vec<&'static str> {
    let own: &[&str] = match model.api {
        Api::OpenAiSpeech => &["mp3", "wav", "aac", "opus", "flac"],
        Api::GoogleCloud => &["mp3", "wav", "opus"],
        Api::OpenAiRealtime | Api::Gemini => &[],
    };
    let mut all = own.to_vec();
    for f in encode::pcm_formats() {
        if !all.contains(f) {
            all.push(f);
        }
    }
    all
}

fn max_bytes(api: Api) -> usize {
    match api {
        Api::OpenAiSpeech => openai::MAX_BYTES,
        Api::OpenAiRealtime => realtime::MAX_BYTES,
        Api::Gemini => gemini::MAX_BYTES,
        Api::GoogleCloud => gcloud::MAX_BYTES,
    }
}

/// The format the API can send that the caller takes as it comes. Only
/// formats made of self-contained frames survive joining several pieces.
fn as_sent(api: Api, want: Want, pieces: usize) -> Option<&'static str> {
    let one = pieces == 1;
    match (api, want) {
        (Api::OpenAiSpeech, Want::Exact(f @ ("mp3" | "aac"))) => Some(f),
        (Api::OpenAiSpeech, Want::Exact(f @ ("opus" | "flac" | "wav"))) if one => Some(f),
        (Api::OpenAiSpeech, Want::Small | Want::Any) => Some("aac"),
        (Api::GoogleCloud, Want::Exact("mp3") | Want::Small | Want::Any) => Some("mp3"),
        (Api::GoogleCloud, Want::Exact("opus")) if one => Some("opus"),
        _ => None,
    }
}

pub(crate) fn speak_with(key: &str, ask: &Ask, want: Want) -> Result<Clip, String> {
    let model = ask.model;
    let voice = model.voice_or_default(ask.voice);
    let speed = if ask.speed > 0.0 {
        ask.speed.clamp(0.25, 4.0)
    } else {
        1.0
    };
    let native = speed.clamp(model.speed.0, model.speed.1);
    let rest = speed / native;
    let stretched = (rest - 1.0).abs() > 0.01;
    let pieces = text::chunk(ask.text, max_bytes(model.api));
    if pieces.is_empty() {
        return Err("there's no text to speak".into());
    }
    if let Want::Exact("opus") = want {
        if pieces.len() > 1 && !stretched {
            return Err(
                "that text is too long for one opus file; use mp3, or split the text".into(),
            );
        }
    }
    if !stretched {
        if let Some(format) = as_sent(model.api, want, pieces.len()) {
            let mut bytes = Vec::new();
            for piece in &pieces {
                bytes.extend(sent(key, ask, &voice, piece, native, format)?);
            }
            return Ok(Clip { bytes, format });
        }
    }
    let mut pcm = samples(key, ask, &voice, &pieces, native)?;
    if pcm.samples.is_empty() {
        return Err(format!("{} sent no audio", model.provider.name()));
    }
    if stretched {
        pcm = pcm::stretch(&pcm, rest);
    }
    let (bytes, format) = encode::from_pcm(&pcm, want)?;
    Ok(Clip { bytes, format })
}

fn sent(
    key: &str,
    ask: &Ask,
    voice: &str,
    piece: &str,
    speed: f64,
    format: &str,
) -> Result<Vec<u8>, String> {
    match ask.model.api {
        Api::OpenAiSpeech => openai::speak(key, ask.model, voice, piece, speed, format),
        Api::GoogleCloud => {
            let encoding = if format == "opus" { "OGG_OPUS" } else { "MP3" };
            gcloud::speak(key, voice, piece, speed, encoding)
        }
        Api::OpenAiRealtime | Api::Gemini => Err("this voice sends samples only".into()),
    }
}

fn samples(
    key: &str,
    ask: &Ask,
    voice: &str,
    pieces: &[String],
    speed: f64,
) -> Result<Pcm, String> {
    let model = ask.model;
    let mut all = Pcm::default();
    match model.api {
        Api::OpenAiRealtime => return realtime::speak(key, model, voice, pieces, speed),
        Api::OpenAiSpeech => {
            for piece in pieces {
                let raw = openai::speak(key, model, voice, piece, speed, "pcm")?;
                all.append(pcm::from_le(&raw, 24000));
            }
        }
        Api::Gemini => {
            for piece in pieces {
                all.append(gemini::speak(key, model, voice, piece)?);
            }
        }
        Api::GoogleCloud => {
            for piece in pieces {
                let wav = gcloud::speak(key, voice, piece, speed, "LINEAR16")?;
                all.append(pcm::parse_wav(&wav)?);
            }
        }
    }
    Ok(all)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn audio_is_used_as_sent_only_where_it_joins() {
        assert_eq!(
            as_sent(Api::OpenAiSpeech, Want::Exact("mp3"), 3),
            Some("mp3")
        );
        assert_eq!(as_sent(Api::OpenAiSpeech, Want::Exact("wav"), 3), None);
        assert_eq!(
            as_sent(Api::OpenAiSpeech, Want::Exact("wav"), 1),
            Some("wav")
        );
        assert_eq!(as_sent(Api::OpenAiSpeech, Want::Small, 2), Some("aac"));
        assert_eq!(as_sent(Api::GoogleCloud, Want::Any, 2), Some("mp3"));
        assert_eq!(as_sent(Api::GoogleCloud, Want::Exact("wav"), 1), None);
        assert_eq!(as_sent(Api::Gemini, Want::Small, 1), None);
        assert_eq!(as_sent(Api::OpenAiRealtime, Want::Exact("mp3"), 1), None);
    }

    #[test]
    fn every_model_saves_wav_and_its_own_formats_come_first() {
        for m in catalog::MODELS {
            let f = formats(m);
            assert!(f.contains(&"wav"), "{}", m.id);
        }
        let gemini = catalog::find("gemini-3.8-flash-tts").unwrap();
        assert_eq!(formats(gemini)[0], "wav");
        assert!(!formats(gemini).contains(&"mp3"));
        assert_eq!(formats(catalog::find("tts-1").unwrap())[0], "mp3");
    }

    #[test]
    fn each_format_is_sent_with_its_own_mime_type() {
        let mimes: Vec<&str> = ["mp3", "aac", "opus", "flac", "wav"]
            .into_iter()
            .map(mime_of)
            .collect();
        assert_eq!(
            mimes,
            [
                "audio/mpeg",
                "audio/aac",
                "audio/ogg",
                "audio/flac",
                "audio/wav"
            ]
        );
    }

    #[test]
    fn empty_text_is_refused_before_any_request() {
        let ask = Ask {
            model: catalog::find("gemini-3.8-flash-tts").unwrap(),
            voice: "Kore",
            text: "  \n\n ",
            speed: 1.0,
        };
        assert!(speak_with("k", &ask, Want::Any).is_err());
    }
}
