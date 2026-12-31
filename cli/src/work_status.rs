//! The work status `lpm work-status` puts on a project, as its config file keeps
//! it: a state, and the note that goes with it.

use crate::style::Style;
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize, Clone, Debug, PartialEq)]
pub struct WorkStatus {
    state: String,
    #[serde(default)]
    label: Option<String>,
    #[serde(default)]
    note: Option<String>,
}

fn trimmed(text: Option<&String>) -> Option<&str> {
    text.map(|text| text.trim()).filter(|text| !text.is_empty())
}

impl WorkStatus {
    /// From a config's `work_status:`. One the app wouldn't show is none.
    pub fn read(value: Option<serde_norway::Value>) -> Option<Self> {
        let status: Self = serde_norway::from_value(value?).ok()?;
        status.word().is_some().then_some(status)
    }

    fn word(&self) -> Option<&str> {
        match self.state.as_str() {
            "in_progress" => Some("In progress"),
            "blocked" => Some("Blocked"),
            "done" => Some("Done"),
            "custom" => trimmed(self.label.as_ref()),
            _ => None,
        }
    }

    /// The name it goes by, Blocked in red as in the sidebar.
    pub fn shown(&self, style: &Style) -> String {
        let word = self.word().unwrap_or_default();
        if self.state == "blocked" {
            style.red(word)
        } else {
            word.to_string()
        }
    }

    /// Its note, on one line.
    pub fn note(&self) -> Option<String> {
        let note = trimmed(self.note.as_ref())?;
        Some(note.split_whitespace().collect::<Vec<_>>().join(" "))
    }

    pub fn json(&self) -> Value {
        json!({
            "state": self.state,
            "label": self.word(),
            "note": trimmed(self.note.as_ref()),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(yaml: &str) -> Option<WorkStatus> {
        WorkStatus::read(Some(serde_norway::from_str(yaml).unwrap()))
    }

    #[test]
    fn a_status_goes_by_the_name_the_sidebar_shows() {
        let plain = Style { on: false };
        for (yaml, word) in [
            ("state: in_progress", "In progress"),
            ("state: done\nlabel: Shipped", "Done"),
            ("state: custom\nlabel: Review\nemoji: 👀", "Review"),
        ] {
            assert_eq!(read(yaml).unwrap().shown(&plain), word);
        }
        let blocked = read("state: blocked\nnote: ' needs the\n  Stripe key '\nsince: 4").unwrap();
        assert_eq!(
            blocked.shown(&Style { on: true }),
            "\u{1b}[31mBlocked\u{1b}[0m"
        );
        assert_eq!(blocked.note().unwrap(), "needs the Stripe key");
        assert_eq!(
            blocked.json(),
            json!({"state": "blocked", "label": "Blocked", "note": "needs the Stripe key"})
        );
    }

    #[test]
    fn a_status_the_app_would_not_show_is_none() {
        for yaml in [
            "state: custom",
            "state: paused",
            "note: hi",
            "blocked",
            "[done]",
        ] {
            assert_eq!(read(yaml), None, "{yaml}");
        }
        assert_eq!(WorkStatus::read(None), None);
    }
}
