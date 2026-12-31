// A few seconds of a Kokoro voice, to hear it before picking it. Each voice is
// spoken once and kept, so hearing it again is instant.
use super::{speaker, TtsChunk};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use std::io::BufRead;
use std::path::Path;

/// `text` in `voice`, as WAV. `kept` names the clip that's kept, which changes
/// with the text, in `dir`.
pub(crate) fn kokoro_sample(
    dir: &Path,
    voice: &str,
    text: &str,
    kept: &str,
) -> Result<Vec<u8>, String> {
    if !is_voice(voice) {
        return Err(format!("Kokoro has no voice \"{voice}\""));
    }
    let file = dir.join(format!("kokoro-{voice}-{kept}.wav"));
    if let Ok(wav) = std::fs::read(&file) {
        return Ok(wav);
    }
    let wav = speak(voice, text)?;
    let _ = std::fs::create_dir_all(dir);
    let _ = std::fs::write(&file, &wav);
    Ok(wav)
}

/// Kokoro names a voice "af_heart", which also names the kept clip's file.
fn is_voice(voice: &str) -> bool {
    voice.contains('_') && voice.chars().all(|c| c.is_ascii_lowercase() || c == '_')
}

// One sentence is one chunk, so the first that comes is all of it.
fn speak(voice: &str, text: &str) -> Result<Vec<u8>, String> {
    let mut child = speaker(text.to_string(), voice, 1.0)?;
    let stdout = child.stdout.take().ok_or("create stdout pipe")?;
    let said = std::io::BufReader::new(stdout)
        .lines()
        .map_while(Result::ok)
        .find_map(|line| said_in(&line));
    let _ = child.wait();
    said.unwrap_or_else(|| Err("Kokoro said nothing".into()))
}

fn said_in(line: &str) -> Option<Result<Vec<u8>, String>> {
    let chunk: TtsChunk = serde_json::from_str(line).ok()?;
    match chunk.kind.as_str() {
        "audio" => Some(STANDARD.decode(chunk.audio).map_err(|e| e.to_string())),
        "error" => Some(Err(chunk.error)),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_voice_is_only_what_kokoro_names_one() {
        assert!(is_voice("af_heart"));
        for not in ["", "heart", "../af_heart", "af_heart.wav", "AF_heart"] {
            assert!(!is_voice(not), "{not}");
        }
    }

    #[test]
    fn the_first_clip_or_error_answers() {
        assert_eq!(said_in("a warning from torch"), None);
        assert_eq!(said_in(r#"{"type":"done","percent":100}"#), None);
        assert_eq!(
            said_in(r#"{"type":"audio","audio":"UklGRg=="}"#),
            Some(Ok(b"RIFF".to_vec()))
        );
        assert_eq!(
            said_in(r#"{"type":"error","error":"no voice"}"#),
            Some(Err("no voice".into()))
        );
    }
}
