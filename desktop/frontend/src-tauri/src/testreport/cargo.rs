use super::{text, Failure, Found, Passes, Tool};
use regex::Regex;
use std::sync::LazyLock;

static RUNNING: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^running \d+ tests?$").unwrap());
static RESULT: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^test result: (?:ok|FAILED)\. (\d+) passed; (\d+) failed; \d+ ignored; ").unwrap()
});
static SECTION: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^---- (.+) (?:stdout|stderr) ----$").unwrap());
static PASSED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^test (.+) \.\.\. ok$").unwrap());
static PANICKED: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^thread '.*'(?: \(\d+\))? panicked at (.+):(\d+):\d+:$").unwrap()
});
/// Before Rust 1.73, on one line with the message.
static PANICKED_OLD: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?s)^thread '.*' panicked at '(.*)', ([^\n]+):(\d+):\d+$").unwrap()
});
static NO_PANIC: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^(note: test did not panic as expected) at (.+):(\d+):\d+$").unwrap()
});

/// One summary per test binary, added up. A binary that ran and has none
/// crashed, and took the tests it was running with it.
pub(super) fn read(lines: &[&str]) -> Option<Found> {
    let results: Vec<(usize, u32, u32)> = lines
        .iter()
        .enumerate()
        .filter_map(|(at, line)| {
            let found = RESULT.captures(line)?;
            Some((at, found[1].parse().ok()?, found[2].parse().ok()?))
        })
        .collect();
    let running = lines.iter().filter(|line| RUNNING.is_match(line)).count();
    if results.is_empty() || running != results.len() {
        return None;
    }
    let mut failures = Vec::new();
    let mut start = 0;
    for (end, _, failed) in &results {
        let listed = failed_in(&lines[start..*end]);
        if listed.len() != *failed as usize {
            return None;
        }
        failures.extend(listed);
        start = end + 1;
    }
    let names = lines
        .iter()
        .filter_map(|line| Some(plain_name(PASSED.captures(line)?.get(1)?.as_str()).to_string()))
        .collect();
    Some(Found {
        tool: Tool::Cargo,
        failed: failures.len() as u32,
        not_run: 0,
        passed: results.iter().map(|(_, passed, _)| passed).sum(),
        failures,
        passes: Passes::Tests(names),
    })
}

fn plain_name(name: &str) -> &str {
    name.strip_suffix(" - should panic").unwrap_or(name)
}

/// The names under a binary's last "failures:", with what each printed.
fn failed_in(lines: &[&str]) -> Vec<Failure> {
    let Some(list) = lines.iter().rposition(|line| *line == "failures:") else {
        return Vec::new();
    };
    lines[list + 1..]
        .iter()
        .map_while(|line| line.strip_prefix("    "))
        .map(|name| failure(name, &lines[..list]))
        .collect()
}

fn failure(name: &str, lines: &[&str]) -> Failure {
    let section = lines.iter().position(|line| {
        SECTION
            .captures(line)
            .is_some_and(|found| &found[1] == name)
    });
    let body = text::body(lines, section, |line| !SECTION.is_match(line));
    let (message, place) = panicked(&body);
    let place = place.filter(|(path, _)| !text::foreign(path));
    Failure {
        name: name.to_string(),
        file: place.as_ref().map(|(f, _)| f.clone()).unwrap_or_default(),
        line: place.map(|(_, line)| line),
        message,
        title: vec![name.to_string()],
        ..Failure::default()
    }
}

fn panicked(body: &[&str]) -> (String, Option<(String, u32)>) {
    let placed = |path: &str, line: &str| Some((path.replace('\\', "/"), line.parse().ok()?));
    let said = |lines: &[&str]| {
        let until = lines.iter().take_while(|line| {
            !line.starts_with("note: run with ") && **line != "stack backtrace:"
        });
        text::message(until.copied())
    };
    for (at, line) in body.iter().enumerate() {
        if let Some(found) = PANICKED.captures(line) {
            return (said(&body[at + 1..]), placed(&found[1], &found[2]));
        }
        if let Some(found) = NO_PANIC.captures(line) {
            return (
                "test did not panic as expected".into(),
                placed(&found[2], &found[3]),
            );
        }
        if line.starts_with("thread '") {
            let whole = said(&body[at..]);
            if let Some(found) = PANICKED_OLD.captures(&whole) {
                return (
                    text::message(found[1].split('\n')),
                    placed(&found[2], &found[3]),
                );
            }
        }
    }
    (said(body), None)
}
