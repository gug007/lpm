// What Kokoro's Python runs.

// From desktop/tts.go, plus each chunk's text and token timings (leading +
// trailing newline preserved). Older kokoro releases yield bare
// (graphemes, phonemes, audio) tuples with no tokens; their chunks go out with
// no words. r#"..."# avoids escaping the embedded JSON double-quotes.
pub(super) const TTS_SCRIPT: &str = r#"
import sys, json, base64, io, math
try:
    import soundfile as sf
    from kokoro import KPipeline
except ImportError as e:
    print(json.dumps({"type":"error","error":"Missing dependency: "+str(e)+". Install with: pip install kokoro soundfile"}))
    sys.exit(1)

text = sys.argv[1]
voice = sys.argv[2]
speed = float(sys.argv[3])

def timed(result):
    words = []
    for t in getattr(result, "tokens", None) or []:
        start, end = getattr(t, "start_ts", None), getattr(t, "end_ts", None)
        if start is None or end is None:
            continue
        start, end = float(start), float(end)
        if math.isfinite(start) and math.isfinite(end):
            words.append([t.text, start, end])
    return words

try:
    pipeline = KPipeline(lang_code=voice[0])
    for result in pipeline(text, voice=voice, speed=speed):
        gs, ps, audio = result
        buf = io.BytesIO()
        sf.write(buf, audio, 24000, format="WAV")
        b64 = base64.b64encode(buf.getvalue()).decode()
        print(json.dumps({"type":"audio","audio":b64,"text":gs,"words":timed(result)}))
        sys.stdout.flush()
    print(json.dumps({"type":"done","percent":100}))
except Exception as e:
    print(json.dumps({"type":"error","error":str(e)}))
    sys.exit(1)
"#;

/// Windows caps a whole command line at 32,767 UTF-16 units, short of a long
/// reply, so there the text goes over stdin and argv[1] is a placeholder.
pub(super) const TEXT_ON_STDIN: bool = cfg!(windows);
const TEXT_FROM_ARGV: &str = "text = sys.argv[1]\n";
// Raw bytes: Windows Python decodes a text stdin with the ANSI code page.
const TEXT_FROM_STDIN: &str = "text = sys.stdin.buffer.read().decode(\"utf-8\")\n";

pub(super) fn stdin_script() -> String {
    TTS_SCRIPT.replacen(TEXT_FROM_ARGV, TEXT_FROM_STDIN, 1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_stdin_script_takes_the_text_from_stdin_and_keeps_the_rest() {
        assert_eq!(TTS_SCRIPT.matches(TEXT_FROM_ARGV).count(), 1);
        let script = stdin_script();
        assert!(!script.contains(TEXT_FROM_ARGV));
        assert_eq!(script.matches(TEXT_FROM_STDIN).count(), 1);
        assert_eq!(
            script.replacen(TEXT_FROM_STDIN, TEXT_FROM_ARGV, 1),
            TTS_SCRIPT
        );
    }
}
