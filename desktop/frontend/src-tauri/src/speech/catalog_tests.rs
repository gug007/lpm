use super::catalog::*;
use chrono::NaiveDate;

fn day(s: &str) -> NaiveDate {
    NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
}

#[test]
fn retired_models_hand_over_to_their_replacement() {
    let before = day("2026-12-10");
    let after = day("2027-01-06");
    assert_eq!(default_for(Provider::OpenAI, before).id, "gpt-4o-mini-tts");
    assert_eq!(
        default_for(Provider::OpenAI, after).id,
        "gpt-realtime-2.1-mini"
    );
    assert_eq!(
        resolve(Provider::OpenAI, "tts-1", after).id,
        "gpt-realtime-2.1-mini"
    );
    assert_eq!(resolve(Provider::OpenAI, "tts-1", before).id, "tts-1");
    assert!(available(after).all(|m| m.retires.is_none()));
    assert!(available(before).any(|m| m.id == "tts-1-hd"));
}

#[test]
fn a_saved_id_from_another_provider_falls_back() {
    let today = day("2026-12-10");
    assert_eq!(
        resolve(Provider::Google, "gpt-realtime-2.1", today).id,
        "gemini-3.8-flash-tts"
    );
    assert_eq!(
        resolve(Provider::Google, "", today).id,
        "gemini-3.8-flash-tts"
    );
    assert_eq!(
        resolve(Provider::Google, "google-neural2", today).id,
        "google-neural2"
    );
}

#[test]
fn names_aliases_and_api_names_find_a_model() {
    assert_eq!(find("openai-speech").unwrap().id, "gpt-4o-mini-tts");
    assert_eq!(find("Chirp3-HD").unwrap().id, "google-chirp3-hd");
    assert_eq!(find("GEMINI").unwrap().id, "gemini-3.8-flash-tts");
    assert!(find("dall-e-3").is_none());
}

#[test]
fn cloud_voices_belong_to_their_family_by_name() {
    let chirp = find("google-chirp3-hd").unwrap();
    let chirp_hd = find("google-chirp-hd").unwrap();
    assert!(chirp.has_voice("de-DE-Chirp3-HD-Kore"));
    assert!(!chirp_hd.has_voice("de-DE-Chirp3-HD-Kore"));
    assert!(chirp_hd.has_voice("en-US-Chirp-HD-F"));
    assert_eq!(cloud_language("cmn-CN-Wavenet-A"), Some("cmn-CN"));
    assert_eq!(short_voice_name("en-US-Chirp3-HD-Kore"), "Kore");
}

#[test]
fn a_voice_carries_over_where_the_name_exists() {
    let chirp = find("google-chirp3-hd").unwrap();
    let gemini = find("gemini-3.8-flash-tts").unwrap();
    let realtime = find("gpt-realtime-2.1-mini").unwrap();
    assert_eq!(chirp.voice_or_default("Kore"), "en-US-Chirp3-HD-Kore");
    assert_eq!(gemini.voice_or_default("fr-FR-Chirp3-HD-Puck"), "Puck");
    assert_eq!(realtime.voice_or_default("fable"), "marin");
    assert_eq!(realtime.voice_or_default("Cedar"), "cedar");
    assert_eq!(
        find("google-neural2").unwrap().voice_or_default("Kore"),
        "en-US-Neural2-F"
    );
}

#[test]
fn every_model_has_its_default_voice() {
    for m in MODELS {
        assert!(
            m.has_voice(m.default_voice),
            "{} lacks {}",
            m.id,
            m.default_voice
        );
        assert!(m.replaced_by.is_none_or(|r| find(r).is_some()));
    }
}
