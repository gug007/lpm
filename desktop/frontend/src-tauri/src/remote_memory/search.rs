// `memorySearch`: which sessions a query finds, by the same rule as the desktop
// Memory page (src/memorySearch.ts): every word somewhere in the title, the id
// or the text. The phone holds previews only, so the text is searched here.
use crate::session_memory_files::MemorySession;
use serde::Serialize;

pub(crate) const FEATURE: &str = "memorySearch";

const LINE_CHARS: usize = 200;
const BEFORE: usize = 48;

#[derive(Serialize, Debug, PartialEq)]
pub(super) struct Hit {
    pub name: String,
    /// The line of the text with most of the words the title doesn't have,
    /// "" when the title has them all or no line has any.
    pub line: String,
}

pub(super) fn search(sessions: &[MemorySession], query: &str) -> Vec<Hit> {
    let query = query.to_lowercase();
    let words: Vec<&str> = query.split_whitespace().collect();
    sessions.iter().filter_map(|s| hit(s, &words)).collect()
}

fn hit(s: &MemorySession, words: &[&str]) -> Option<Hit> {
    let title = s.title.to_lowercase();
    let content = s.content.to_lowercase();
    let found = |w: &&str| title.contains(*w) || s.name.contains(*w) || content.contains(*w);
    if !words.iter().all(found) {
        return None;
    }
    let missing: Vec<&str> = words
        .iter()
        .copied()
        .filter(|w| !title.contains(w))
        .collect();
    let mut best = ("", 0);
    for line in s.content.lines() {
        let low = line.to_lowercase();
        let held = missing.iter().filter(|w| low.contains(**w)).count();
        if held > best.1 {
            best = (line, held);
        }
    }
    Some(Hit {
        name: s.name.clone(),
        line: clip(best.0.trim(), &missing),
    })
}

/// A long line from near its first word on, so a phone's row shows the word.
fn clip(line: &str, words: &[&str]) -> String {
    let low = line.to_lowercase();
    let at = words
        .iter()
        .filter_map(|w| low.find(w))
        .min()
        .map_or(0, |i| low[..i].chars().count());
    let from = if at > BEFORE { at - BEFORE / 2 } else { 0 };
    let cut: String = line.chars().skip(from).take(LINE_CHARS).collect();
    if from > 0 {
        format!("…{cut}")
    } else {
        cut
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn session(name: &str, title: &str, content: &str) -> MemorySession {
        MemorySession {
            name: name.into(),
            title: title.into(),
            path: String::new(),
            updated_at: 0,
            size: 0,
            content: content.into(),
        }
    }

    fn all() -> Vec<MemorySession> {
        vec![
            session("billing-flow", "Billing with Stripe", "# Billing with Stripe\n\n## Goal\nRetire the invoice job.\n- The Webhook runs twice.\n"),
            session("login", "Login loop", "# Login loop\n"),
        ]
    }

    fn names(query: &str) -> Vec<String> {
        search(&all(), query).into_iter().map(|h| h.name).collect()
    }

    #[test]
    fn every_word_has_to_be_in_the_title_the_id_or_the_text() {
        assert_eq!(names("STRIPE webhook"), ["billing-flow"]);
        assert_eq!(names("billing-flow"), ["billing-flow"]);
        assert_eq!(names("stripe login"), Vec::<String>::new());
        assert_eq!(names(" "), ["billing-flow", "login"]);
    }

    #[test]
    fn a_hit_carries_the_line_only_when_the_title_does_not_say_it() {
        assert_eq!(
            search(&all(), "stripe webhook")[0].line,
            "- The Webhook runs twice."
        );
        assert_eq!(search(&all(), "stripe")[0].line, "");
    }

    #[test]
    fn a_long_line_starts_near_the_word() {
        let long = format!("{} needle {}", "é".repeat(300), "x".repeat(500));
        let line = &search(&[session("a", "A", &long)], "needle")[0].line;
        assert!(line.starts_with('…'));
        assert!(line
            .chars()
            .take(BEFORE + 8)
            .collect::<String>()
            .contains("needle"));
        assert!(line.chars().count() <= LINE_CHARS + 1);
    }
}
