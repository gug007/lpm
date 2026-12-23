use super::{text, Failure, Found, Passes, Tool};
use regex::Regex;
use std::sync::LazyLock;

static PASSING: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^  (\d+) passing(?: \(.+\))?$").unwrap());
static FAILING: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^  (\d+) failing$").unwrap());
static NUMBERED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^  (\d+)\) (.+)$").unwrap());
static PASSED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s+[✔✓√] (.+)$").unwrap());
static OTHER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s+(?:\d+\)|-) ").unwrap());

pub(super) fn read(lines: &[&str]) -> Option<Found> {
    let passed = text::only(lines, &PASSING)?[1].parse().ok()?;
    let end = lines.iter().position(|line| PASSING.is_match(line))?;
    let failing = lines[end..].iter().position(|line| FAILING.is_match(line));
    let (failed, failures) = match failing {
        Some(at) => {
            let start = end + at;
            let said: u32 = FAILING.captures(lines[start])?[1].parse().ok()?;
            (said, failures(&lines[start + 1..]))
        }
        None => (0, Vec::new()),
    };
    if failures.len() != failed as usize {
        return None;
    }
    Some(Found {
        tool: Tool::Mocha,
        failed,
        not_run: 0,
        passed,
        failures,
        passes: Passes::Tests(names(&lines[..end])),
    })
}

fn failures(lines: &[&str]) -> Vec<Failure> {
    let starts: Vec<usize> = lines
        .iter()
        .enumerate()
        .filter_map(|(at, line)| NUMBERED.captures(line).map(|found| (at, found)))
        .scan(1u32, |next, (at, found)| {
            // Numbered one after another; a message may have a number too.
            let is_next = found[1].parse() == Ok(*next);
            *next += u32::from(is_next);
            Some(is_next.then_some(at))
        })
        .flatten()
        .collect();
    text::sections(lines, &starts).filter_map(failure).collect()
}

/// The groups and the test, one per line, the last with a ":" after it.
fn failure(lines: &[&str]) -> Option<Failure> {
    let named = lines.iter().take(12).position(|line| line.ends_with(':'))?;
    let first = NUMBERED.captures(lines[0])?.get(2)?.as_str();
    let mut title: Vec<String> = vec![first.trim().to_string()];
    title.extend(lines[1..=named].iter().map(|line| line.trim().to_string()));
    let last = title.last_mut()?;
    last.pop();

    let body = &lines[named + 1..];
    let error = body
        .iter()
        .take_while(|line| !line.trim_start().starts_with("at "))
        .map(|line| &line[text::indent(line).min(6)..]);
    let message = text::message(error);
    let place = text::js_place(body.iter().copied());
    let spec = place
        .as_ref()
        .map(|(file, _)| file.clone())
        .unwrap_or_default();
    Some(Failure {
        name: title.join(" › "),
        file: spec.clone(),
        line: place.map(|(_, line)| line),
        message,
        tag: "",
        spec,
        title,
    })
}

fn names(lines: &[&str]) -> Vec<String> {
    let mut tree = text::Tree::default();
    let mut names = Vec::new();
    for line in lines {
        let indent = text::indent(line);
        if let Some(found) = PASSED.captures(line) {
            names.push(tree.test(indent, text::untimed(&found[1])));
        } else if !line.is_empty() && indent > 0 && !OTHER.is_match(line) {
            tree.group(indent, line.trim());
        }
    }
    names
}
