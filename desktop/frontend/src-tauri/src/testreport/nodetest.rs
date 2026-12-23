use super::{text, Failure, Found, Passes, Tool};
use regex::Regex;
use std::sync::LazyLock;

static COUNT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^ℹ (pass|fail|cancelled) (\d+)$").unwrap());
static PASSED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s*✔ (.+)$").unwrap());
static GROUP: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s*▶ (.+)$").unwrap());
static AT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^test at (.+:\d+:\d+)$").unwrap());

pub(super) fn read(lines: &[&str]) -> Option<Found> {
    let passed = count(lines, "pass")?;
    // A cancelled test is listed as one that failed.
    let failed = count(lines, "fail")? + count(lines, "cancelled")?;
    let end = lines.iter().position(|line| COUNT.is_match(line))?;
    let failures = failures(&lines[end..]);
    if failures.len() != failed as usize {
        return None;
    }
    Some(Found {
        tool: Tool::Node,
        failed,
        not_run: 0,
        passed,
        failures,
        passes: Passes::Tests(names(&lines[..end])),
    })
}

fn count(lines: &[&str], word: &str) -> Option<u32> {
    let mut found = lines
        .iter()
        .filter_map(|line| COUNT.captures(line))
        .filter(|found| &found[1] == word);
    let first = found.next()?[2].parse().ok()?;
    found.next().is_none().then_some(first)
}

fn failures(lines: &[&str]) -> Vec<Failure> {
    let starts: Vec<usize> = (0..lines.len())
        .filter(|at| AT.is_match(lines[*at]))
        .collect();
    text::sections(lines, &starts).filter_map(failure).collect()
}

fn failure(lines: &[&str]) -> Option<Failure> {
    let declared = text::place(&AT.captures(lines[0])?[1]);
    let name = lines.get(1)?.trim().strip_prefix("✖ ")?;
    let body = &lines[2..];
    let error = body
        .iter()
        .take_while(|line| !line.trim_start().starts_with("at "));
    let message = text::message(error.copied());
    let (file, line) = text::js_place(body.iter().copied()).or(declared)?;
    Some(Failure {
        name: text::untimed(name).to_string(),
        file,
        line: Some(line),
        message,
        ..Failure::default()
    })
}

/// A group is named again below its tests, with its own mark.
fn names(lines: &[&str]) -> Vec<String> {
    let mut tree = text::Tree::default();
    let mut groups: Vec<(usize, String)> = Vec::new();
    let mut names = Vec::new();
    for line in lines {
        let indent = text::indent(line);
        if let Some(found) = GROUP.captures(line) {
            tree.group(indent, &found[1]);
            groups.push((indent, found[1].to_string()));
        } else if let Some(found) = PASSED.captures(line) {
            let title = text::untimed(&found[1]).to_string();
            let closed = groups.iter().rposition(|g| *g == (indent, title.clone()));
            match closed {
                Some(at) => groups.truncate(at),
                None => names.push(tree.test(indent, &title)),
            }
        }
    }
    names
}
