use super::{text, Failure, Found, Passes, Tool, ERROR, NOT_RUN};
use regex::Regex;
use std::sync::LazyLock;

static SUMMARY: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^(?:=+ )?(\d+ [a-z]+(?:, \d+ [a-z]+)*) in [\d.]+s(?: \([\d:, a-z]+\))?(?: =+)?$")
        .unwrap()
});
static HEADING: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^=+ (.+?) =+$").unwrap());
static TITLE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^_+ ([^_\s].*?|_\w.*?) _+$").unwrap());
static PLACE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^((?:[A-Za-z]:)?[^\s:][^:]*):(\d+):(?: .*)?$").unwrap());
static DOTS: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^(?:(\S+[./]\S+) )?([.FEsxXR]+)(?:\s+\[\s*[\d/%]+\])?$").unwrap()
});
static NAMED: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"^(?:\[gw\d+\] \[\s*\d+%\] PASSED (\S+::.+?)|(\S+::.+?) PASSED(?:\s+\[\s*[\d/%]+\])?)$",
    )
    .unwrap()
});

pub(super) fn read(lines: &[&str]) -> Option<Found> {
    let summary = text::only(lines, &SUMMARY)?;
    let counts = text::counts(summary.get(1)?.as_str());
    let failed = text::count_of(&counts, "failed");
    let passed = text::count_of(&counts, "passed");
    let errors = text::count_of(&counts, "error") + text::count_of(&counts, "errors");
    if failed + passed + errors == 0 {
        return None;
    }
    let mut details = Details::read(lines);
    let mut failures = Vec::new();
    for (word, said) in [("FAILED ", failed), ("ERROR ", errors)] {
        let listed: Vec<&str> = summary_of(lines)
            .iter()
            .filter_map(|line| line.strip_prefix(word))
            .collect();
        if listed.len() != said as usize {
            return None;
        }
        failures.extend(
            listed
                .iter()
                .map(|line| details.failure(line, word == "ERROR ")),
        );
    }
    Some(Found {
        tool: Tool::Pytest,
        failed,
        not_run: errors,
        passed,
        failures,
        passes: passes(lines),
    })
}

fn heading(line: &str) -> Option<&str> {
    Some(HEADING.captures(line)?.get(1)?.as_str())
}

fn summary_of<'a, 'b>(lines: &'b [&'a str]) -> &'b [&'a str] {
    match lines
        .iter()
        .rposition(|line| heading(line) == Some("short test summary info"))
    {
        Some(at) => &lines[at + 1..],
        None => &[],
    }
}

/// The tracebacks above the summary, by the title over each.
struct Details<'a> {
    sections: Vec<(bool, &'a str, Vec<&'a str>)>,
}

impl<'a> Details<'a> {
    fn read(lines: &[&'a str]) -> Self {
        let mut sections: Vec<(bool, &'a str, Vec<&'a str>)> = Vec::new();
        let mut errors = None;
        for line in lines {
            if let Some(found) = heading(line) {
                errors = match found {
                    "ERRORS" => Some(true),
                    "FAILURES" => Some(false),
                    _ => None,
                };
                continue;
            }
            let Some(errors) = errors else { continue };
            match TITLE.captures(line).and_then(|found| found.get(1)) {
                Some(title) => sections.push((errors, title.as_str(), Vec::new())),
                None => {
                    if let Some((_, _, body)) = sections.last_mut() {
                        body.push(line);
                    }
                }
            }
        }
        Details { sections }
    }

    /// "test_price.py::TestTotal::test_adds_tax - assert 200 == 210"
    fn failure(&mut self, listed: &str, error: bool) -> Failure {
        let (id, said) = split_id(listed);
        let (file, test) = id.split_once("::").unwrap_or((id, ""));
        let not_run = error && test.is_empty();
        let title = test.replace("::", ".");
        let last = test.rsplit("::").next().unwrap_or(test);
        let found = self.sections.iter().position(|(errors, named, _)| {
            *errors == error
                && match (not_run, error) {
                    (true, _) => named.strip_prefix("ERROR collecting ") == Some(file),
                    (_, true) => {
                        let rest = named.strip_prefix("ERROR at ");
                        let of = rest.and_then(|r| r.split_once(" of "));
                        of.is_some_and(|(_, name)| name == title || name == last)
                    }
                    _ => *named == title,
                }
        });
        let body = found
            .map(|at| self.sections.remove(at).2)
            .unwrap_or_default();
        let place = body
            .iter()
            .filter_map(|line| PLACE.captures(line))
            .filter_map(|found| Some((found[1].replace('\\', "/"), found[2].parse().ok()?)))
            .rfind(|(path, _)| !text::foreign(path));
        let message = raised(&body);
        let (path, line) = match place {
            Some((path, line)) => (path, Some(line)),
            None => (file.to_string(), None),
        };
        Failure {
            name: if test.is_empty() { file } else { test }.to_string(),
            file: path,
            line,
            message: if message.is_empty() {
                said.to_string()
            } else {
                message
            },
            tag: match (not_run, error) {
                (true, _) => NOT_RUN,
                (_, true) => ERROR,
                _ => "",
            },
            spec: file.to_string(),
            title: vec![id.to_string()],
        }
    }
}

/// A parameter in the test's name may have " - " in it too.
fn split_id(listed: &str) -> (&str, &str) {
    let dash = listed.find(" - ");
    let bracket = listed
        .find('[')
        .filter(|at| dash.is_none_or(|dash| *at < dash));
    let from = bracket
        .and_then(|at| listed[at..].find("] - ").map(|end| at + end + 1))
        .unwrap_or(0);
    match listed[from..].find(" - ") {
        Some(at) => (&listed[..from + at], &listed[from + at + 3..]),
        None => (listed, ""),
    }
}

/// The error a traceback ends with: its last run of "E" lines.
fn raised(body: &[&str]) -> String {
    let is_error = |line: &&str| *line == "E" || line.starts_with("E  ");
    let Some(end) = body.iter().rposition(|line| is_error(line)) else {
        return String::new();
    };
    let start = body[..end]
        .iter()
        .rposition(|line| !is_error(line))
        .map_or(0, |at| at + 1);
    text::message(body[start..=end].iter().map(|line| &line[1..]))
}

fn passes(lines: &[&str]) -> Passes {
    let end = lines
        .iter()
        .position(|line| {
            heading(line).is_some_and(|h| h != "test session starts") && !SUMMARY.is_match(line)
        })
        .unwrap_or(lines.len());
    let names: Vec<String> = lines[..end]
        .iter()
        .filter_map(|line| NAMED.captures(line))
        .filter_map(|found| Some(found.get(1).or(found.get(2))?.as_str().to_string()))
        .collect();
    if !names.is_empty() {
        return Passes::Tests(names);
    }
    let mut files: Vec<(String, u32)> = Vec::new();
    for found in lines[..end].iter().filter_map(|line| DOTS.captures(line)) {
        let passed = found[2].matches('.').count() as u32;
        match found.get(1) {
            Some(file) => files.push((file.as_str().to_string(), passed)),
            // A long file's marks go on under its first line.
            None => {
                if let Some((_, count)) = files.last_mut() {
                    *count += passed;
                }
            }
        }
    }
    Passes::Files(files)
}
