// Phonon, Read aloud's second free voice. It reads on this computer, inside
// lpm: its model takes about 50 ms to load, so each text loads it and lets it
// go, and next to nothing stays in memory between readings (phonon/maths.rs).
use crate::rt::AppHandle;
use crate::speech::pcm::{self, Pcm};
use ptts::checkpoint::{Checkpoint, ResolveOptions};
use ptts::preprocess::Lang;
use ptts::synth::{DeviceKind, Quant, SpeechOptions};
use serde_json::Value;
use tauri::Emitter;

mod decimals;
mod install;
mod maths;
mod turn;
pub(crate) mod voices;

pub(crate) const ID: &str = "phonon";
const NOT_INSTALLED: &str = "Phonon isn't installed. Install it in Settings → Text to Speech.";
const DAMAGED: &str =
    "Phonon's files are damaged. Uninstall it in Settings → Text to Speech, then install it again.";

static TURN: turn::Turn = turn::Turn::new();

/// Whether Read aloud's settings pick Phonon.
pub(crate) fn picked(settings: &Value) -> bool {
    settings["ttsEngine"] == ID
}

/// `text` in the voice and at the speed Read aloud's settings say.
pub(crate) fn read(text: &str, settings: &Value) -> Result<Pcm, String> {
    speak(text, saved_voice(settings), || true).map(|said| at_speed(said, settings))
}

/// A sentence of `reading`, or nothing once another reading took its place.
pub(crate) fn read_next(text: &str, settings: &Value, reading: &str) -> Result<Pcm, String> {
    TURN.take(reading);
    let _alone = TURN.alone();
    speak(text, saved_voice(settings), || TURN.is(reading)).map(|said| at_speed(said, settings))
}

/// Ends `reading`: what it still asked for isn't spoken.
pub(crate) fn end(reading: &str) {
    TURN.end(reading);
}

fn saved_voice(settings: &Value) -> &str {
    settings["ttsPhononVoice"].as_str().unwrap_or_default()
}

fn at_speed(said: Pcm, settings: &Value) -> Pcm {
    match settings["ttsSpeed"].as_f64() {
        Some(speed) if speed > 0.0 => pcm::stretch(&said, speed),
        _ => said,
    }
}

/// `text` in the voice called `voice`, for as long as it's `wanted`.
pub(crate) fn speak(text: &str, voice: &str, wanted: impl Fn() -> bool) -> Result<Pcm, String> {
    if !install::installed() {
        return Err(NOT_INSTALLED.into());
    }
    if !wanted() {
        return Ok(Pcm::default());
    }
    maths::settle();
    let dir = install::dir();
    let voice = voices::named(voice);
    let options = ResolveOptions {
        quant: Quant::Q80,
        weights: None,
    };
    let mut synth = Checkpoint::resolve(&dir, options)
        .and_then(|model| model.builder(Lang::En).device(DeviceKind::Cpu).build())
        .map_err(|_| DAMAGED)?;
    synth
        .add_voice_file(voice.name, &dir.join(install::voice_place(voice)))
        .map_err(|_| DAMAGED)?;
    let rate = synth.sample_rate() as u32;
    let failed = |e: ptts::Error| format!("Phonon couldn't read this: {e}");
    let options = SpeechOptions::default().voice(voice.name);
    let parts = match synth.stream_with(&decimals::spelled(text), &options) {
        Ok(parts) => parts,
        // An emoji or a dash has no words: the reading goes on past it.
        Err(ptts::Error::InvalidArgument(_)) => return Ok(quiet(rate)),
        Err(e) => return Err(failed(e)),
    };
    let mut samples = Vec::new();
    for part in parts {
        if !wanted() {
            return Ok(Pcm::default());
        }
        samples.extend(part.map_err(failed)?.into_iter().map(sample));
    }
    if !samples.iter().any(heard) && has_words(text) {
        return Err(DAMAGED.into());
    }
    Ok(Pcm {
        samples: trimmed(&samples, rate),
        rate,
    })
}

/// Whether `text` can't be silent: a letter or two may be, like "Mm".
fn has_words(text: &str) -> bool {
    text.chars().filter(char::is_ascii_alphabetic).count() > 3
}

fn heard(sample: &i16) -> bool {
    sample.unsigned_abs() > 330
}

fn sample(level: f32) -> i16 {
    (level.clamp(-1.0, 1.0) * f32::from(i16::MAX)).round() as i16
}

fn quiet(rate: u32) -> Pcm {
    Pcm {
        samples: vec![0; rate as usize / 4],
        rate,
    }
}

/// Phonon ends with half a second or more of silence, which would part every
/// sentence from the next.
fn trimmed(samples: &[i16], rate: u32) -> Vec<i16> {
    let Some(first) = samples.iter().position(heard) else {
        return quiet(rate).samples;
    };
    let last = samples.iter().rposition(heard).unwrap_or(first);
    let (before, after) = (rate as usize / 20, rate as usize / 4);
    samples[first.saturating_sub(before)..(last + after).min(samples.len())].to_vec()
}

#[tauri::command(async)]
pub fn check_phonon_installed() -> bool {
    install::installed()
}

#[tauri::command(async)]
pub fn install_phonon(app: AppHandle) -> Result<(), String> {
    install::install(move |percent| {
        let arrived = serde_json::json!({ "percent": percent, "unpacking": false });
        let _ = app.emit("phonon-install", arrived);
    })
}

#[tauri::command(async)]
pub fn uninstall_phonon() -> Result<(), String> {
    install::uninstall()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn only_its_own_engine_setting_picks_it() {
        assert!(picked(&json!({ "ttsEngine": "phonon" })));
        assert!(!picked(&json!({ "ttsEngine": "kokoro" })));
        assert!(!picked(&json!({})));
    }

    #[test]
    fn an_unknown_voice_is_read_in_the_default() {
        assert_eq!(voices::named("Harper").name, "Harper");
        assert_eq!(voices::named("").name, voices::DEFAULT);
        assert_eq!(voices::named("../Harper").name, voices::DEFAULT);
    }

    #[test]
    fn the_silence_around_a_sentence_is_cut_short() {
        let rate = 1000;
        let mut samples = vec![0; 200];
        samples.extend([5000; 100]);
        samples.extend([0; 800]);
        assert_eq!(trimmed(&samples, rate).len(), 50 + 100 + 249);
        assert_eq!(trimmed(&[0; 800], rate).len(), 250);
        assert_eq!(trimmed(&[5000; 10], rate).len(), 10);
    }

    #[test]
    fn only_text_with_words_is_expected_to_be_heard() {
        assert!(has_words("Done."));
        assert!(!has_words("Mm… 👍 42"));
    }

    #[test]
    #[ignore = "downloads 72 MB into LPM_DIR"]
    fn installs_and_speaks() {
        let told = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
        let heard = told.clone();
        install::install(move |percent| heard.lock().unwrap().push(percent)).unwrap();
        assert!(install::installed());
        println!("progress {:?}", told.lock().unwrap());

        let settings = json!({ "ttsPhononVoice": "Harper", "ttsSpeed": 1.25 });
        for text in [
            "Done.",
            "👍",
            "—",
            "The build failed because of a missing file.",
        ] {
            let begun = std::time::Instant::now();
            let said = read_next(text, &settings, "one").unwrap();
            let seconds = said.samples.len() as f32 / said.rate as f32;
            println!("{seconds:.2} s of {text:?} in {:?}", begun.elapsed());
            assert!(seconds > 0.1);
        }
        TURN.take("two");
        assert!(read_next("Old.", &settings, "one")
            .unwrap()
            .samples
            .is_empty());
        for voice in voices::VOICES {
            let said = speak("Hello there.", voice.name, || true).unwrap();
            assert!(
                said.samples.iter().any(|s| s.unsigned_abs() > 3000),
                "{}",
                voice.name
            );
        }
    }
}
