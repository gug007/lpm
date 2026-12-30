use regex::Regex;
use serde_json::{json, Value};
use std::sync::LazyLock;

/// The phone shows it on one line.
const MAX_CHARS: usize = 200;

static MARKS: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^(?:[#>*+-]+|\d+\.)\s+|\*\*|`").unwrap());
static LIST_ITEM: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s*(?:[*+-]|\d+\.)\s").unwrap());
static TIMELINE: LazyLock<Regex> = LazyLock::new(|| section_heading("Timeline"));
static STATE: LazyLock<Regex> = LazyLock::new(|| section_heading("Current state"));
static HEADING: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^##?\s").unwrap());

/// Where the work stands, read off the whole document as the desktop's
/// memoryStage.ts does: the "Next:" line of the newest timeline entry, else the
/// first sentence of Current state. Null for a session with neither.
pub(super) fn of(content: &str) -> Value {
    let stage = |next: bool, text: String| {
        let text: String = text.chars().take(MAX_CHARS).collect();
        json!({ "next": next, "text": text })
    };
    if let Some(next) = next_of(content) {
        return stage(true, next);
    }
    first_sentence(&section(content, &STATE)).map_or(Value::Null, |s| stage(false, s))
}

fn plain(line: &str) -> String {
    MARKS.replace_all(line.trim(), "").into_owned()
}

fn section_heading(title: &str) -> Regex {
    Regex::new(&format!(r"(?i)^##\s+{title}\b")).unwrap()
}

fn section<'a>(content: &'a str, heading: &Regex) -> Vec<&'a str> {
    content
        .split('\n')
        .skip_while(|l| !heading.is_match(l.trim()))
        .skip(1)
        .take_while(|l| !HEADING.is_match(l.trim()))
        .collect()
}

fn next_of(content: &str) -> Option<String> {
    let timeline = section(content, &TIMELINE);
    let newest = timeline.iter().rposition(|l| {
        l.trim()
            .strip_prefix("###")
            .is_some_and(|r| r.starts_with(char::is_whitespace))
    })?;
    let entry: Vec<String> = timeline[newest + 1..].iter().map(|l| plain(l)).collect();
    let said = |l: &String| {
        let (head, rest) = l.split_at_checked("next:".len())?;
        head.eq_ignore_ascii_case("next:")
            .then(|| rest.trim().to_string())
    };
    let (at, text) = entry
        .iter()
        .enumerate()
        .find_map(|(i, l)| Some((i, said(l)?)))?;
    let text = if text.is_empty() {
        entry.get(at + 1).cloned().unwrap_or_default()
    } else {
        text
    };
    (!text.is_empty()).then_some(text)
}

fn first_sentence(lines: &[&str]) -> Option<String> {
    let start = lines.iter().position(|l| !l.trim().is_empty())?;
    let text = lines[start..]
        .iter()
        .enumerate()
        .take_while(|(i, l)| *i == 0 || !(l.trim().is_empty() || LIST_ITEM.is_match(l)))
        .map(|(_, l)| plain(l))
        .collect::<Vec<_>>()
        .join(" ");
    let end = text.char_indices().find_map(|(i, c)| {
        let rest = &text[i + c.len_utf8()..];
        (matches!(c, '.' | '!' | '?') && (rest.is_empty() || rest.starts_with(char::is_whitespace)))
            .then_some(i + c.len_utf8())
    });
    Some(end.map_or(text.clone(), |end| text[..end].to_string())).filter(|t| !t.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn doc(state: &str, timeline: &str) -> String {
        format!("# Billing\n\n## Goal\nChange a plan.\n\n## Current state\n{state}\n\n## Timeline\n{timeline}\n")
    }

    #[test]
    fn it_is_what_the_newest_entry_says_is_next() {
        let text = doc(
            "Upgrades work.",
            "\n### 2026-12-25 10:00 — codex\n- Next: upgrades\n\n### 2026-12-26 16:40 — claude\n- Done: upgrades\n- **Next:** set `proration_behavior`, then test",
        );
        assert_eq!(
            of(&text),
            json!({ "next": true, "text": "set proration_behavior, then test" })
        );
        let under = doc("", "### 2026-12-26 — claude\nNext:\n- run it");
        assert_eq!(of(&under), json!({ "next": true, "text": "run it" }));
    }

    #[test]
    fn else_the_first_sentence_of_current_state() {
        let old = "\n### 2026-12-25 — codex\n- Next: upgrades\n\n### 2026-12-26 — claude\n- Done: all of it";
        let state = |state: &str, timeline: &str| of(&doc(state, timeline))["text"].clone();
        assert_eq!(
            state("Released in 2.3.0. Nothing is left\nto do.", old),
            "Released in 2.3.0."
        );
        assert_eq!(
            state("- Upgrades work\n- Downgrades don't", ""),
            "Upgrades work"
        );
        assert_eq!(state("Waits for\nthe review", ""), "Waits for the review");
        assert_eq!(
            state(&"é".repeat(300), "")
                .as_str()
                .unwrap()
                .chars()
                .count(),
            MAX_CHARS
        );
    }

    #[test]
    fn a_session_with_neither_says_nothing() {
        assert!(of(&doc("", "")).is_null());
        assert!(of("# Only a title").is_null());
    }
}
