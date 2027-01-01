// Samples written as a file: WAV anywhere, AAC and FLAC through macOS's own
// afconvert. Voices that send only PCM (Gemini, Realtime) reach the phone as
// AAC this way, about eight times smaller than WAV.
use super::pcm::{self, Pcm};

/// What a caller takes: one format, or the smallest it can play.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Want {
    Exact(&'static str),
    /// Crosses the network to the phone.
    Small,
    /// Played here, so whatever costs least to make.
    Any,
}

pub(crate) fn from_pcm(pcm: &Pcm, want: Want) -> Result<(Vec<u8>, &'static str), String> {
    match want {
        Want::Any | Want::Exact("wav") => Ok((pcm::wav(pcm), "wav")),
        Want::Small => Ok(compressed(pcm, "aac")
            .map_or_else(|_| (pcm::wav(&lighter(pcm)), "wav"), |b| (b, "aac"))),
        Want::Exact(f @ ("aac" | "flac")) => compressed(pcm, f).map(|b| (b, f)),
        Want::Exact(other) => Err(format!(
            "this voice can't write {other} files; use {}",
            pcm_formats().join(" or ")
        )),
    }
}

// Three minutes of speech at 24 kHz. Longer than that, WAV goes at half the
// rate, still clear for speech, so twice as much reaches the phone.
const FULL_RATE: usize = 3 * 60 * 24_000;

fn lighter(pcm: &Pcm) -> std::borrow::Cow<'_, Pcm> {
    if pcm.samples.len() > FULL_RATE {
        std::borrow::Cow::Owned(pcm::halved(pcm))
    } else {
        std::borrow::Cow::Borrowed(pcm)
    }
}

/// What samples can be written as on this computer.
pub(crate) fn pcm_formats() -> &'static [&'static str] {
    if cfg!(target_os = "macos") {
        &["wav", "aac", "flac"]
    } else {
        &["wav"]
    }
}

#[cfg(target_os = "macos")]
fn compressed(pcm: &Pcm, format: &'static str) -> Result<Vec<u8>, String> {
    let (file, data) = match format {
        "aac" => ("adts", "aac"),
        _ => ("flac", "flac"),
    };
    let dir = tempfile::Builder::new()
        .prefix("lpm-speech-")
        .tempdir()
        .map_err(|e| e.to_string())?;
    let src = dir.path().join("in.wav");
    let dst = dir.path().join(format!("out.{format}"));
    std::fs::write(&src, pcm::wav(pcm)).map_err(|e| e.to_string())?;
    let out = crate::osproc::command("/usr/bin/afconvert")
        .args(["-f", file, "-d", data])
        .arg(&src)
        .arg(&dst)
        .output()
        .map_err(|e| format!("couldn't run afconvert: {e}"))?;
    if !out.status.success() {
        return Err(format!(
            "afconvert couldn't write {format}: {}",
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    std::fs::read(&dst).map_err(|e| e.to_string())
}

#[cfg(not(target_os = "macos"))]
fn compressed(_pcm: &Pcm, format: &'static str) -> Result<Vec<u8>, String> {
    Err(format!(
        "this voice can write {format} only on a Mac; use {}",
        pcm_formats().join(" or ")
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone() -> Pcm {
        Pcm {
            samples: (0..24000).map(|i| ((i % 100) as i16 - 50) * 100).collect(),
            rate: 24000,
        }
    }

    #[test]
    fn wav_is_always_there_and_mp3_never_from_samples() {
        let (bytes, format) = from_pcm(&tone(), Want::Any).unwrap();
        assert_eq!(format, "wav");
        assert!(bytes.starts_with(b"RIFF"));
        assert!(from_pcm(&tone(), Want::Exact("mp3"))
            .unwrap_err()
            .contains("can't write mp3"));
    }

    #[test]
    fn only_long_speech_goes_to_the_phone_at_half_the_rate() {
        assert_eq!(lighter(&tone()).rate, 24_000);
        let long = Pcm {
            samples: vec![0; FULL_RATE + 2],
            rate: 24_000,
        };
        let sent = lighter(&long);
        assert_eq!((sent.rate, sent.samples.len()), (12_000, FULL_RATE / 2 + 1));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn the_phone_gets_aac_on_a_mac() {
        let (bytes, format) = from_pcm(&tone(), Want::Small).unwrap();
        assert_eq!(format, "aac");
        assert!(bytes.len() < pcm::wav(&tone()).len() / 2);
    }
}
