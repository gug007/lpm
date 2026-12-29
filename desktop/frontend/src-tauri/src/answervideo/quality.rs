//! How good a video's picture is, and so how long it takes to make: explaincast's
//! own three levels, asked for with its `--quality`.
use crate::detect::node::read_json;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::Path;

#[derive(Debug, Clone, Copy, Default, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Quality {
    Low,
    #[default]
    Normal,
    High,
}

impl Quality {
    pub(super) fn of(id: &str) -> Option<Self> {
        match id {
            "low" => Some(Self::Low),
            "normal" => Some(Self::Normal),
            "high" => Some(Self::High),
            _ => None,
        }
    }

    pub(super) fn id(self) -> &'static str {
        match self {
            Self::Low => "low",
            Self::Normal => "normal",
            Self::High => "high",
        }
    }

    /// The one every new video starts with, from Video settings.
    pub(super) fn usual() -> Self {
        Self::saved(&crate::config::load_settings())
    }

    fn saved(settings: &Value) -> Self {
        settings
            .get("videoQuality")
            .and_then(Value::as_str)
            .and_then(Self::of)
            .unwrap_or_default()
    }

    /// The one asked for, else the usual. An explaincast from before it had
    /// qualities makes them all alike.
    pub(super) fn asked(id: Option<&str>) -> Self {
        if !crate::video_setup::takes_quality() {
            return Self::Normal;
        }
        id.and_then(Self::of).unwrap_or_else(Self::usual)
    }

    /// What asks explaincast for it. Normal goes unsaid, which leaves a
    /// project's own default in place.
    pub(super) fn flag(self) -> String {
        match self {
            Self::Normal => String::new(),
            other => format!(" --quality {}", other.id()),
        }
    }

    /// The one the video in `folder` names, if it does.
    pub(crate) fn named(folder: &Path) -> Option<Self> {
        let video = read_json(&folder.join("video.json"))?;
        Self::of(video.get("quality")?.as_str()?)
    }

    /// The one the video in `folder` was made at.
    pub(super) fn made(folder: &Path) -> Self {
        Self::named(folder).unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_usual_quality_is_normal_until_another_is_saved() {
        assert_eq!(Quality::saved(&json!({})), Quality::Normal);
        assert_eq!(
            Quality::saved(&json!({ "videoQuality": "low" })),
            Quality::Low
        );
        assert_eq!(
            Quality::saved(&json!({ "videoQuality": "4k" })),
            Quality::Normal
        );
    }

    #[test]
    fn only_what_differs_from_normal_is_asked_for() {
        assert_eq!(Quality::Low.flag(), " --quality low");
        assert_eq!(Quality::Normal.flag(), "");
        assert_eq!(Quality::High.flag(), " --quality high");
    }

    #[test]
    fn reads_what_a_video_was_made_at() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(Quality::made(dir.path()), Quality::Normal);
        let script = dir.path().join("video.json");
        std::fs::write(&script, r#"{"title":"Coupons","quality":"high"}"#).unwrap();
        assert_eq!(Quality::made(dir.path()), Quality::High);
    }
}
