use super::{text, Failure, Found, Passes, Tool, NOT_RUN};
use regex::Regex;
use std::sync::LazyLock;

static SUITES: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^Test Suites: (.+), (?:\d+ of )?\d+ total$").unwrap());
static TESTS: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^Tests:       (?:(.+), )?\d+ total$").unwrap());
static HEADER: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^\s?(FAIL|PASS)\s+(\S.*?)(?: \([\d.]+ ?[a-zA-Z ]+\))*$").unwrap()
});
static PASSED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s+[✓√] (.+)$").unwrap());
static OTHER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s+[✕×○✎] ").unwrap());

pub(super) fn read(lines: &[&str]) -> Option<Found> {
    let suites = text::only(lines, &SUITES)?;
    let tests = text::only(lines, &TESTS)?;
    let suites = text::counts(suites.get(1)?.as_str());
    let tests = tests
        .get(1)
        .map_or(Vec::new(), |t| text::counts(t.as_str()));
    let failed = text::count_of(&tests, "failed");
    let passed = text::count_of(&tests, "passed");

    // A long run lists its failures again at the end.
    let again = lines
        .iter()
        .rposition(|line| *line == "Summary of all failing tests")
        .map_or(0, |at| at + 1);
    let (failures, files) = failures(&lines[again..]);
    let not_run = failures.iter().filter(|f| f.tag == NOT_RUN).count() as u32;
    if failures.len() as u32 != failed + not_run || files != text::count_of(&suites, "failed") {
        return None;
    }
    let names = names(lines);
    let passes = if names.len() == passed as usize {
        Passes::Tests(names)
    } else {
        Passes::WholeFiles(passed_files(lines))
    };
    Some(Found {
        tool: Tool::Jest,
        failed,
        not_run,
        passed,
        failures,
        passes,
    })
}

fn header(line: &str) -> Option<(bool, String)> {
    let found = HEADER.captures(line)?;
    let path = found[2].rsplit(' ').next()?.to_string();
    Some((&found[1] == "FAIL", path))
}

/// The failures listed, and how many files they were in.
fn failures(lines: &[&str]) -> (Vec<Failure>, u32) {
    let mut failures = Vec::new();
    let mut files = 0;
    let mut spec = String::new();
    let mut at = 0;
    while at < lines.len() {
        if let Some((failed, path)) = header(lines[at]) {
            files += u32::from(failed);
            spec = if failed { path } else { String::new() };
        }
        let title = lines[at].strip_prefix("  ● ").filter(|_| !spec.is_empty());
        at += 1;
        let Some(title) = title else { continue };
        let body: Vec<&str> = lines[at..]
            .iter()
            .take_while(|line| line.is_empty() || line.starts_with("    "))
            .copied()
            .collect();
        at += body.len();
        if title == "Console" {
            continue;
        }
        failures.push(failure(&spec, title, &body));
    }
    (failures, files)
}

fn failure(spec: &str, title: &str, body: &[&str]) -> Failure {
    let error = body.iter().take_while(|line| {
        !text::code_frame(line) && !line.trim_start().starts_with("at ") && line.trim() != "Cause:"
    });
    let message = text::message(error.copied());
    let (file, line) = match text::js_place(body.iter().copied()) {
        Some((file, line)) => (file, Some(line)),
        None => (spec.to_string(), None),
    };
    let not_run = title == "Test suite failed to run";
    let title: Vec<String> = match not_run {
        true => Vec::new(),
        false => title.split(" › ").map(str::to_string).collect(),
    };
    Failure {
        name: if not_run {
            spec.to_string()
        } else {
            title.join(" › ")
        },
        file,
        line,
        message,
        tag: if not_run { NOT_RUN } else { "" },
        spec: spec.to_string(),
        title,
    }
}

/// The tests a run of one file, or a verbose one, lists by name.
fn names(lines: &[&str]) -> Vec<String> {
    let mut tree = text::Tree::default();
    let mut names = Vec::new();
    let mut listing = false;
    for line in lines {
        if header(line).is_some() {
            listing = true;
            tree.clear();
        } else if line.trim().is_empty() || line.starts_with("  ● ") {
            listing = false;
        } else if let (true, Some(found)) = (listing, PASSED.captures(line)) {
            names.push(tree.test(text::indent(line), text::untimed(&found[1])));
        } else if listing && !OTHER.is_match(line) {
            tree.group(text::indent(line), line.trim());
        }
    }
    names
}

fn passed_files(lines: &[&str]) -> Vec<String> {
    let mut files: Vec<String> = Vec::new();
    for line in lines {
        if let Some((false, path)) = header(line) {
            if !files.contains(&path) {
                files.push(path);
            }
        }
    }
    files
}
