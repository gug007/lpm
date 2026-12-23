use super::{text, Failure, Found, Passes, Tool, NOT_RUN};
use regex::Regex;
use std::sync::LazyLock;

static FILES: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^ Test Files  (.+) \(\d+\)$").unwrap());
static TESTS: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^      Tests  (?:(.+) \(\d+\)|no tests)$").unwrap());
static SECTION: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^⎯+ (Failed Suites|Failed Tests|[A-Z][A-Za-z ]+?) (?:(\d+) )?⎯+$").unwrap()
});
static FILE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^ [✓❯×] (?:.+  |\|[^|]+\| )?(\S.*?)\s+\((\d+)(?: tests?)?((?: \| \d+ [a-z]+)*)\)")
        .unwrap()
});
static FRAME: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^ ❯ (?:.*\s)?(\S+:\d+:\d+)$").unwrap());

pub(super) fn read(lines: &[&str]) -> Option<Found> {
    let files = text::only(lines, &FILES)?;
    text::counts(files.get(1)?.as_str()).first()?;
    let tests = text::only(lines, &TESTS)?;
    let counts = tests
        .get(1)
        .map_or(Vec::new(), |t| text::counts(t.as_str()));
    let failed = text::count_of(&counts, "failed");
    let passed = text::count_of(&counts, "passed");

    let (suites, said_suites) = section(lines, "Failed Suites")?;
    let (tests, said_tests) = section(lines, "Failed Tests")?;
    if said_tests != failed {
        return None;
    }
    let suites = named(suites, said_suites)?;
    let mut failures: Vec<Failure> = suites
        .into_iter()
        .map(|failure| Failure {
            tag: NOT_RUN,
            ..failure
        })
        .collect();
    failures.extend(named(tests, said_tests)?);
    Some(Found {
        tool: Tool::Vitest,
        failed,
        not_run: said_suites,
        passed,
        failures,
        passes: Passes::Files(passes(lines)),
    })
}

/// One failure per test: a test with several errors is printed once for each.
fn named(printed: Vec<Failure>, said: u32) -> Option<Vec<Failure>> {
    if printed.len() == said as usize {
        return Some(printed);
    }
    let mut failures: Vec<Failure> = Vec::new();
    for failure in printed {
        match failures
            .iter_mut()
            .find(|f| f.name == failure.name && f.spec == failure.spec)
        {
            Some(first) if !first.message.contains(&failure.message) => {
                first.message = text::message(
                    [&first.message, "", &failure.message]
                        .iter()
                        .flat_map(|m| m.split('\n')),
                );
            }
            Some(_) => {}
            None => failures.push(failure),
        }
    }
    (failures.len() == said as usize).then_some(failures)
}

/// What a "Failed …" section lists, and how many it says there are.
fn section(lines: &[&str], title: &str) -> Option<(Vec<Failure>, u32)> {
    let mut starts = lines.iter().enumerate().filter_map(|(at, line)| {
        let found = SECTION.captures(line)?;
        (&found[1] == title).then(|| (at, found.get(2).and_then(|n| n.as_str().parse().ok())))
    });
    let Some((start, said)) = starts.next() else {
        return Some((Vec::new(), 0));
    };
    if starts.next().is_some() {
        return None;
    }
    let mut failures: Vec<Failure> = Vec::new();
    // Tests that failed the same way share one error, under all their names.
    let mut names: Vec<(String, Vec<String>)> = Vec::new();
    let mut body: Vec<&str> = Vec::new();
    for line in &lines[start + 1..] {
        let ended = SECTION.is_match(line) || FILES.is_match(line);
        if let Some(name) = line.strip_prefix(" FAIL  ") {
            if !body.is_empty() {
                close(&mut failures, &mut names, &mut body);
            }
            names.push(title_of(name));
        } else if ended || line.starts_with("⎯⎯⎯") {
            close(&mut failures, &mut names, &mut body);
        } else if !names.is_empty() {
            body.push(line);
        }
        if ended {
            break;
        }
    }
    close(&mut failures, &mut names, &mut body);
    Some((failures, said?))
}

fn close(
    failures: &mut Vec<Failure>,
    names: &mut Vec<(String, Vec<String>)>,
    body: &mut Vec<&str>,
) {
    let error = body
        .iter()
        .take_while(|line| !line.starts_with(" ❯ ") && !text::code_frame(line));
    let message = text::message(error.copied());
    let place = body
        .iter()
        .filter_map(|line| FRAME.captures(line).and_then(|f| text::place(&f[1])))
        .find(|(path, _)| !text::foreign(path));
    for (spec, title) in names.drain(..) {
        let (file, line) = match &place {
            Some((file, line)) => (file.clone(), Some(*line)),
            None => (spec.clone(), None),
        };
        let name = if title.is_empty() {
            spec.clone()
        } else {
            title.join(" › ")
        };
        failures.push(Failure {
            name,
            file,
            line,
            message: message.clone(),
            tag: "",
            spec,
            title,
        });
    }
    body.clear();
}

/// "src/a.test.ts > group > test", after a project's name when there is one.
fn title_of(printed: &str) -> (String, Vec<String>) {
    let printed = printed.trim_start();
    let printed = match printed.strip_prefix('|').and_then(|p| p.split_once("| ")) {
        Some((_, rest)) => rest,
        None => printed
            .split_once("  ")
            .map_or(printed, |(_, rest)| rest.trim_start()),
    };
    let printed = printed
        .rsplit_once(" [ ")
        .map_or(printed, |(before, _)| before);
    let mut parts = printed.split(" > ").map(str::to_string);
    let spec = parts.next().unwrap_or_default();
    (spec, parts.collect())
}

fn passes(lines: &[&str]) -> Vec<(String, u32)> {
    lines
        .iter()
        .filter_map(|line| {
            let found = FILE.captures(line)?;
            let all: u32 = found[2].parse().ok()?;
            let rest: u32 = text::counts(&found[3]).iter().map(|(n, _)| n).sum();
            Some((found[1].to_string(), all.saturating_sub(rest)))
        })
        .collect()
}
