//! How a command ended, read from what it printed: the summary a test run ends
//! with, as "2 failed, 21 passed". Knows vitest, jest, cargo test, pytest and
//! mocha, and adds up a run of several (cargo prints one per test binary).
use crate::action_exec::strip_ansi_keeping;
use std::borrow::Cow;

#[derive(Default)]
struct Tally {
    failed: usize,
    passed: usize,
    skipped: usize,
}

impl Tally {
    /// "total", "measured" and the like say nothing of how it went.
    fn add(&mut self, n: usize, word: &str) {
        match word {
            "passed" | "passing" => self.passed += n,
            "failed" | "failing" | "error" | "errors" => self.failed += n,
            "skipped" | "ignored" | "pending" | "todo" => self.skipped += n,
            _ => {}
        }
    }
}

/// The test summary `output` ends with, failures first, without what counted
/// none. `None` when it has none, or one that ran nothing.
pub(crate) fn test_summary(output: &str) -> Option<String> {
    let mut tally = Tally::default();
    for line in output.lines() {
        summary(&plain(line), &mut tally);
    }
    let said: Vec<String> = [
        (tally.failed, "failed"),
        (tally.passed, "passed"),
        (tally.skipped, "skipped"),
    ]
    .into_iter()
    .filter(|(n, _)| *n > 0)
    .map(|(n, word)| format!("{n} {word}"))
    .collect();
    (!said.is_empty()).then(|| said.join(", "))
}

fn summary(line: &str, tally: &mut Tally) {
    let line = line.trim();
    // cargo test: "test result: ok. 23 passed; 0 failed; 0 ignored; …"
    if let Some(rest) = line.strip_prefix("test result: ") {
        let rest = rest.split_once(". ").map_or("", |(_, counts)| counts);
        return each(rest, ';', tally);
    }
    // jest: "Tests:       2 failed, 21 passed, 23 total"
    if let Some(rest) = line.strip_prefix("Tests:") {
        return each(rest, ',', tally);
    }
    // vitest: "Tests  2 failed | 21 passed (23)"
    if let Some(rest) = line.strip_prefix("Tests ") {
        return each(rest, '|', tally);
    }
    // pytest: "===== 2 failed, 21 passed in 1.23s =====", or without the rules
    // under -q.
    let ruled = line.trim_matches('=').trim();
    if let Some((counts, took)) = ruled.rsplit_once(" in ") {
        if took.starts_with(|c: char| c.is_ascii_digit()) {
            return strictly(counts.split(", "), &PYTEST, tally);
        }
    }
    // mocha: "23 passing (45ms)", "2 failing"
    strictly(std::iter::once(line), &MOCHA, tally);
}

/// Counts in a line that says it's a summary: what isn't one is passed over.
fn each(counts: &str, separator: char, tally: &mut Tally) {
    for (n, word) in counts.split(separator).filter_map(count) {
        tally.add(n, word);
    }
}

/// Counts in a line that is nothing but counts, each of one of `words`.
fn strictly<'a>(counts: impl Iterator<Item = &'a str>, words: &[&str], tally: &mut Tally) {
    let line = counts
        .map(|part| count(part).filter(|(_, word)| words.contains(word)))
        .collect::<Option<Vec<_>>>();
    for (n, word) in line.into_iter().flatten() {
        tally.add(n, word);
    }
}

const PYTEST: [&str; 11] = [
    "failed",
    "passed",
    "skipped",
    "error",
    "errors",
    "deselected",
    "xfailed",
    "xpassed",
    "warning",
    "warnings",
    "rerun",
];
const MOCHA: [&str; 3] = ["passing", "failing", "pending"];

/// "21 passed (23)" as 21 and "passed".
fn count(part: &str) -> Option<(usize, &str)> {
    let part = part.split('(').next().unwrap_or_default().trim();
    let (n, word) = part.split_once(' ')?;
    Some((n.parse().ok()?, word.trim()))
}

/// Without the escapes that color a terminal's text.
pub(crate) fn plain(line: &str) -> Cow<'_, str> {
    if !line.contains('\u{1b}') {
        return Cow::Borrowed(line);
    }
    Cow::Owned(strip_ansi_keeping(line, |_| true))
}

#[cfg(test)]
#[path = "agent_conversation_outcome_tests.rs"]
mod tests;
