use super::{text, Failure, Found, Passes, Tool, NOT_RUN};
use regex::Regex;
use std::collections::HashMap;
use std::path::Path;
use std::sync::LazyLock;

static PACKAGE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"^(ok  |FAIL)\t(\S+)(?:\t(?:[\d.]+s|\(cached\)))?(?:\s+(?:\[([a-z ]+)\]|coverage: .+))?$",
    )
    .unwrap()
});
static RESULT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^(\s*)--- (FAIL|PASS|SKIP): (.+) \([\d.]+s\)$").unwrap());
static NOW: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^=== (?:RUN|CONT|NAME|PAUSE)\s+(\S.*)$").unwrap());
static LOGGED: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^\s+([^\s:]+\.go):(\d+): ?(.*)$").unwrap());
static TRACE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^\t(\S.*\.go):(\d+) \+0x[0-9a-f]+$").unwrap());
static BUILD: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^(?:vet: )?(\S.*?\.go):(\d+):\d+: .+$").unwrap());

/// go test counts nothing itself, so these are the tests it names as failed.
/// Each package ends with a line of its own, and one that failed without naming
/// a test is more than this can tell.
pub(super) fn read(lines: &[&str]) -> Option<Found> {
    let mut failures = Vec::new();
    let mut tests = Vec::new();
    let mut packages = Vec::new();
    let mut not_run = 0;
    let mut start = 0;
    let mut any = false;
    for (at, line) in lines.iter().enumerate() {
        let Some(found) = PACKAGE.captures(line) else {
            continue;
        };
        any = true;
        let package = &found[2];
        let note = found.get(3).map_or("", |n| n.as_str());
        if note == "build failed" || note == "setup failed" {
            failures.push(unbuilt(package, lines));
            not_run += 1;
            continue;
        }
        let ran = Ran::read(&lines[start..at]);
        start = at + 1;
        if &found[1] == "FAIL" {
            let failed = ran.failed(package);
            if failed.is_empty() {
                return None;
            }
            failures.extend(failed);
        } else if note != "no tests to run" {
            packages.push(package.to_string());
        }
        tests.extend(ran.passed());
    }
    if !any {
        return None;
    }
    // Failures first by package, as printed; what never ran goes before them.
    failures.sort_by_key(|f: &Failure| f.tag != NOT_RUN);
    Some(Found {
        tool: Tool::Go,
        failed: failures.len() as u32 - not_run,
        not_run,
        passed: tests.len() as u32,
        failures,
        passes: match tests.is_empty() {
            true => Passes::Packages(packages),
            false => Passes::Tests(tests),
        },
    })
}

/// What one package's tests printed.
#[derive(Default)]
struct Ran<'a> {
    results: Vec<(&'a str, &'a str)>,
    logs: HashMap<&'a str, Vec<&'a str>>,
}

impl<'a> Ran<'a> {
    /// A test's log is under its result or, with -v, above it as it runs.
    fn read(lines: &[&'a str]) -> Self {
        let mut ran = Ran::default();
        let mut now = None;
        for line in lines {
            if let Some(found) = NOW.captures(line) {
                now = found.get(1).map(|m| m.as_str());
            } else if let Some(found) = RESULT.captures(line) {
                let (Some(result), Some(name)) = (found.get(2), found.get(3)) else {
                    continue;
                };
                ran.results.push((result.as_str(), name.as_str()));
                now = Some(name.as_str());
            } else if let Some(now) = now.filter(|_| !matches!(*line, "FAIL" | "PASS")) {
                ran.logs.entry(now).or_default().push(line);
            }
        }
        ran
    }

    /// A test with subtests in the same state is only their group.
    fn of(&self, state: &str) -> Vec<&'a str> {
        let names = self.results.iter().filter(|(s, _)| *s == state);
        let names: Vec<&str> = names.map(|(_, name)| *name).collect();
        let group = |name: &str| {
            let inside =
                |other: &&str| other.strip_prefix(name).is_some_and(|r| r.starts_with('/'));
            names.iter().any(inside)
        };
        names.iter().filter(|name| !group(name)).copied().collect()
    }

    fn passed(&self) -> Vec<String> {
        self.of("PASS").iter().map(|n| n.to_string()).collect()
    }

    fn failed(&self, package: &str) -> Vec<Failure> {
        self.of("FAIL")
            .iter()
            .map(|name| failure(name, package, self.logs.get(name).map_or(&[], |l| l)))
            .collect()
    }
}

fn failure(name: &str, package: &str, log: &[&str]) -> Failure {
    let panic = log.iter().position(|line| line.starts_with("panic: "));
    let (message, file, line) = match panic {
        Some(at) => {
            let trace = log[at..].iter().filter_map(|line| TRACE.captures(line));
            let place = trace
                .map(|found| (found[1].to_string(), found[2].parse().ok()))
                .find(|(path, _)| !go_own(path));
            let said = log[at].split(" [recovered").next().unwrap_or(log[at]);
            let (file, line) = place.unwrap_or_default();
            (said.to_string(), file, line)
        }
        None => logged(log),
    };
    Failure {
        name: name.to_string(),
        file,
        line,
        message,
        tag: "",
        spec: package.to_string(),
        title: vec![name.to_string()],
    }
}

/// "    calc_test.go:6: total(100) = 200, want 210", and lines after it.
fn logged(log: &[&str]) -> (String, String, Option<u32>) {
    let places: Vec<regex::Captures> = log.iter().filter_map(|l| LOGGED.captures(l)).collect();
    let (file, line) = match places.last() {
        Some(found) => (found[1].to_string(), found[2].parse().ok()),
        None => (String::new(), None),
    };
    let lines = log.iter().map(|line| match LOGGED.captures(line) {
        Some(found) => found.get(3).map_or("", |said| said.as_str()),
        None => line.trim_start(),
    });
    (text::message(lines), file, line)
}

/// Only the file's name is printed, and its package next to it: the folder is
/// the package without its module, which is the longest end of it that exists.
pub(super) fn place_in(failure: &mut Failure, folder: &str) {
    if failure.file.is_empty() || failure.file.contains('/') {
        return;
    }
    let parts: Vec<&str> = failure.spec.split('/').collect();
    let found = (0..=parts.len())
        .map(|from| {
            [&parts[from..], &[failure.file.as_str()]]
                .concat()
                .join("/")
        })
        .find(|path| Path::new(folder).join(path).is_file());
    if let Some(path) = found {
        failure.file = path;
    }
}

fn go_own(path: &str) -> bool {
    [
        "/src/testing/",
        "/src/runtime/",
        "/pkg/mod/",
        "/src/reflect/",
    ]
    .iter()
    .any(|own| path.contains(own))
}

fn unbuilt(package: &str, lines: &[&str]) -> Failure {
    let named = |line: &&str| {
        line.strip_prefix("# ")
            .and_then(|rest| rest.split_whitespace().next())
            .is_some_and(|name| name.trim_end_matches("_test") == package)
    };
    let header = lines.iter().position(|line| named(&line));
    let said = text::body(lines, header, |line| {
        !line.starts_with("# ") && (BUILD.is_match(line) || line.starts_with('\t'))
    });
    let place = said.iter().find_map(|line| BUILD.captures(line));
    let (file, line) = match &place {
        Some(found) => (found[1].replace('\\', "/"), found[2].parse().ok()),
        None => (String::new(), None),
    };
    Failure {
        name: package.to_string(),
        file,
        line,
        message: text::message(said),
        tag: NOT_RUN,
        spec: package.to_string(),
        title: Vec::new(),
    }
}
