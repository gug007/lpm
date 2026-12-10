// The voices each model speaks with, and how a Google Cloud voice's name
// says its language and family.

pub(crate) struct Voice {
    pub id: &'static str,
    /// How it sounds, or that the provider recommends it.
    pub note: &'static str,
}

const fn v(id: &'static str, note: &'static str) -> Voice {
    Voice { id, note }
}

/// "en-US" from "en-US-Neural2-F".
pub(crate) fn cloud_language(voice: &str) -> Option<&str> {
    let mut dashes = voice.match_indices('-').map(|(i, _)| i);
    let _ = dashes.next()?;
    let second = dashes.next()?;
    Some(&voice[..second])
}

/// "Neural2" from "en-US-Neural2-F", "Chirp3-HD" from "en-US-Chirp3-HD-Kore".
pub(crate) fn cloud_family_of(voice: &str) -> Option<&'static str> {
    CLOUD_FAMILIES
        .iter()
        .copied()
        .find(|f| voice.contains(&format!("-{f}-")))
}

/// The part of a voice a person says: "Kore", "F", "marin".
pub(crate) fn short_voice_name(voice: &str) -> &str {
    match cloud_family_of(voice) {
        Some(family) => voice
            .split_once(&format!("-{family}-"))
            .map_or(voice, |(_, name)| name),
        None => voice,
    }
}

const CLOUD_FAMILIES: &[&str] = &[
    "Chirp3-HD",
    "Chirp-HD",
    "Studio",
    "Neural2",
    "Wavenet",
    "Standard",
    "Polyglot",
];

pub(super) const SPEECH_VOICES: &[Voice] = &[
    v("marin", "recommended"),
    v("cedar", "recommended"),
    v("alloy", ""),
    v("ash", ""),
    v("ballad", ""),
    v("coral", ""),
    v("echo", ""),
    v("fable", ""),
    v("nova", ""),
    v("onyx", ""),
    v("sage", ""),
    v("shimmer", ""),
    v("verse", ""),
];

pub(super) const CLASSIC_VOICES: &[Voice] = &[
    v("alloy", ""),
    v("ash", ""),
    v("coral", ""),
    v("echo", ""),
    v("fable", ""),
    v("nova", ""),
    v("onyx", ""),
    v("sage", ""),
    v("shimmer", ""),
];

pub(super) const REALTIME_VOICES: &[Voice] = &[
    v("marin", "recommended"),
    v("cedar", "recommended"),
    v("alloy", ""),
    v("ash", ""),
    v("ballad", ""),
    v("coral", ""),
    v("echo", ""),
    v("sage", ""),
    v("shimmer", ""),
    v("verse", ""),
];

pub(super) const GEMINI_VOICES: &[Voice] = &[
    v("Kore", "Firm"),
    v("Puck", "Upbeat"),
    v("Charon", "Informative"),
    v("Zephyr", "Bright"),
    v("Fenrir", "Excitable"),
    v("Leda", "Youthful"),
    v("Orus", "Firm"),
    v("Aoede", "Breezy"),
    v("Callirrhoe", "Easy-going"),
    v("Autonoe", "Bright"),
    v("Enceladus", "Breathy"),
    v("Iapetus", "Clear"),
    v("Umbriel", "Easy-going"),
    v("Algieba", "Smooth"),
    v("Despina", "Smooth"),
    v("Erinome", "Clear"),
    v("Algenib", "Gravelly"),
    v("Rasalgethi", "Informative"),
    v("Laomedeia", "Upbeat"),
    v("Achernar", "Soft"),
    v("Alnilam", "Firm"),
    v("Schedar", "Even"),
    v("Gacrux", "Mature"),
    v("Pulcherrima", "Forward"),
    v("Achird", "Friendly"),
    v("Zubenelgenubi", "Casual"),
    v("Vindemiatrix", "Gentle"),
    v("Sadachbia", "Lively"),
    v("Sadaltager", "Knowledgeable"),
    v("Sulafat", "Warm"),
];
