// Read aloud's voice, for the engines that hand back one clip for a text:
// Phonon, which speaks on this computer, and the cloud voices.
use serde_json::Value;

use super::pcm::Pcm;
use super::{choice, encode, Clip, Want};
use crate::phonon;
use crate::updates::run_off_worker;

// What the phone takes in one message, less the rest of the message around it:
// the iPhone drops the connection over anything longer than 16 MiB.
const PHONE_LONGEST: usize = 16 * 1024 * 1024 - 4096;

/// The next piece of `reading`. Phonon's comes back empty once it was stopped
/// or another reading has taken its place.
pub(crate) fn piece(text: String, reading: &str) -> Result<Vec<u8>, String> {
    let settings = crate::config::load_settings();
    if phonon::picked(&settings) {
        let reading = reading.to_string();
        let said = run_off_worker(move || phonon::read_next(&text, &settings, &reading))?;
        return match said.samples.is_empty() {
            true => Ok(Vec::new()),
            false => clip(&said, Want::Any).map(|clip| clip.bytes),
        };
    }
    let choice = choice::read_aloud(&settings).ok_or("Read aloud speaks with Kokoro")?;
    run_off_worker(move || super::speak(&choice.ask(&text), Want::Any)).map(|clip| clip.bytes)
}

/// The phone's "Mac" voice speaking `text`.
pub(crate) fn for_phone(text: &str, settings: &Value) -> Result<Clip, String> {
    let clip = if phonon::picked(settings) {
        clip(&phonon::read(text, settings)?, Want::Small)?
    } else {
        super::speak(&choice::phone(settings).ask(text), Want::Small)?
    };
    if as_sent(clip.bytes.len()) > PHONE_LONGEST {
        return Err("This is too long to send to your phone as audio.".into());
    }
    Ok(clip)
}

/// How long `bytes` are in base64.
fn as_sent(bytes: usize) -> usize {
    bytes.div_ceil(3) * 4
}

fn clip(said: &Pcm, want: Want) -> Result<Clip, String> {
    let (bytes, format) = encode::from_pcm(said, want)?;
    Ok(Clip { bytes, format })
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::Engine;

    #[test]
    fn what_is_sent_is_counted_as_it_travels() {
        for bytes in [0, 1, 2, 3, 4, 1000] {
            let sent = base64::engine::general_purpose::STANDARD.encode(vec![0; bytes]);
            assert_eq!(as_sent(bytes), sent.len());
        }
    }
}
