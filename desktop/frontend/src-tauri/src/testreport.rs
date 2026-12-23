//! What a test tool's output says: the tests that failed, with their message
//! and place, and the ones that passed. Read once a run ends, from what the
//! tool printed, so it works the same over SSH and from a paired computer.
//! Anything that doesn't add up to the tool's own summary is no report at all.
use serde::Serialize;
use std::collections::VecDeque;

mod cargo;
mod golang;
mod jest;
mod mocha;
mod nodetest;
mod playwright;
mod pytest;
mod rerun;
mod shellwords;
mod text;
mod vitest;

/// The end of a run's output kept to read results from. A tool prints them
/// last, so what a chatty run printed before that can go.
const MAX_BYTES: usize = 2 << 20;
const MAX_LINE: usize = 4_000;
/// The start of the output, where a package manager names the script it runs.
const HEAD_LINES: usize = 40;
/// Lists longer than this are cut, and say how many more there are.
const MAX_PASSES: usize = 300;
const MAX_FAILURES: usize = 100;

#[derive(Clone, Copy, Debug, PartialEq)]
enum Tool {
    Vitest,
    Jest,
    Pytest,
    Cargo,
    Go,
    Playwright,
    Mocha,
    Node,
}

impl Tool {
    fn name(self) -> &'static str {
        match self {
            Tool::Vitest => "Vitest",
            Tool::Jest => "Jest",
            Tool::Pytest => "pytest",
            Tool::Cargo => "cargo test",
            Tool::Go => "go test",
            Tool::Playwright => "Playwright",
            Tool::Mocha => "Mocha",
            Tool::Node => "Node",
        }
    }
}

/// Phones and paired computers get this as it is, so what it says about the
/// counts is worded here once.
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TestReport {
    /// "5 failed, 1 not run"; empty when nothing did.
    pub failed_label: String,
    /// "4 passed"; empty when nothing did.
    pub passed_label: String,
    pub failures: Vec<Failure>,
    pub passes: Vec<Passed>,
    /// What the lists leave out, under them.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub failures_note: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub passes_note: String,
    /// The command that runs only what failed, where there's a safe one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rerun: Option<String>,
}

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Failure {
    pub name: String,
    /// As the tool printed it, or from the run's folder where it was inside.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub file: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line: Option<u32>,
    pub message: String,
    /// "Not run" for a file that never got to its tests, "Error" for a test
    /// pytest couldn't set up.
    #[serde(skip_serializing_if = "str::is_empty")]
    pub tag: &'static str,
    /// The test file and the test's title in it, for running it again.
    #[serde(skip)]
    spec: String,
    #[serde(skip)]
    title: Vec<String>,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Passed {
    pub name: String,
    /// How many tests a file stands for.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub count: Option<u32>,
}

const NOT_RUN: &str = "Not run";
const ERROR: &str = "Error";

/// What a tool's output came to, checked against its own summary.
struct Found {
    tool: Tool,
    failed: u32,
    /// Files, suites or packages that never got to their tests.
    not_run: u32,
    passed: u32,
    failures: Vec<Failure>,
    passes: Passes,
}

enum Passes {
    Tests(Vec<String>),
    /// Files with how many of their tests passed.
    Files(Vec<(String, u32)>),
    /// Files where everything passed, from a tool that doesn't count per file.
    WholeFiles(Vec<String>),
    /// Packages, from a tool that only says each passed.
    Packages(Vec<String>),
}

/// The run the output came from.
pub(crate) struct Ran<'a> {
    /// The command as it is saved, and the one that ran in its place when only
    /// the failed tests were asked for.
    pub(crate) cmd: &'a str,
    pub(crate) rerun: Option<&'a str>,
    /// Where it ran, which paths in its output may start with.
    pub(crate) folder: &'a str,
}

/// Takes a run's lines as they come, keeping their text and no more of it than
/// the results need.
#[derive(Default)]
pub(crate) struct Reader {
    head: Vec<String>,
    lines: VecDeque<String>,
    bytes: usize,
}

impl Reader {
    pub(crate) fn line(&mut self, raw: &str) {
        let line = text::plain(raw, MAX_LINE);
        if self.head.len() < HEAD_LINES {
            self.head.push(line.clone());
        }
        self.bytes += line.len() + 1;
        self.lines.push_back(line);
        while self.bytes > MAX_BYTES {
            let Some(first) = self.lines.pop_front() else {
                break;
            };
            self.bytes -= first.len() + 1;
        }
    }

    pub(crate) fn report(self, ran: &Ran) -> Option<TestReport> {
        let lines: Vec<&str> = self.lines.iter().map(String::as_str).collect();
        let mut found = find(&lines)?;
        let folder = text::spellings(ran.folder);
        for failure in &mut found.failures {
            failure.file = text::from_folder(&failure.file, &folder);
            if found.tool == Tool::Go {
                golang::place_in(failure, ran.folder);
            }
        }
        let rerun = rerun::command(ran, &self.head, &found);
        Some(found.report(rerun))
    }
}

/// Two tools' results in one output can't be told as one.
fn find(lines: &[&str]) -> Option<Found> {
    let readers: [fn(&[&str]) -> Option<Found>; 8] = [
        vitest::read,
        jest::read,
        pytest::read,
        cargo::read,
        golang::read,
        playwright::read,
        mocha::read,
        nodetest::read,
    ];
    let mut found = readers.iter().filter_map(|read| read(lines));
    let first = found.next()?;
    found.next().is_none().then_some(first)
}

impl Found {
    fn report(self, rerun: Option<String>) -> TestReport {
        let not_run = match self.tool {
            Tool::Pytest => format!(
                "{} error{}",
                self.not_run,
                if self.not_run == 1 { "" } else { "s" }
            ),
            _ => format!("{} not run", self.not_run),
        };
        let failed_label = [
            (self.failed, format!("{} failed", self.failed)),
            (self.not_run, not_run),
        ]
        .into_iter()
        .filter(|(count, _)| *count > 0)
        .map(|(_, label)| label)
        .collect::<Vec<_>>()
        .join(", ");
        let (passed_label, passes, passes_note) = passes(self.tool, self.passed, self.passes);
        let mut failures = self.failures;
        let cut = failures.len().saturating_sub(MAX_FAILURES);
        failures.truncate(MAX_FAILURES);
        TestReport {
            failed_label,
            passed_label,
            failures,
            passes,
            failures_note: more(cut),
            passes_note,
            rerun,
        }
    }
}

fn more(count: usize) -> String {
    if count == 0 {
        return String::new();
    }
    format!("And {count} more")
}

fn passes(tool: Tool, passed: u32, passes: Passes) -> (String, Vec<Passed>, String) {
    let named = |name: String| Passed { name, count: None };
    let label = format!("{passed} passed");
    let (list, listed): (Vec<Passed>, Option<u32>) = match passes {
        Passes::Packages(packages) => {
            let label = match packages.len() {
                0 => String::new(),
                1 => "1 package passed".into(),
                n => format!("{n} packages passed"),
            };
            let cut = packages.len().saturating_sub(MAX_PASSES);
            let list = packages.into_iter().take(MAX_PASSES).map(named).collect();
            return (label, list, more(cut));
        }
        _ if passed == 0 => return (String::new(), Vec::new(), String::new()),
        Passes::Tests(names) => {
            let list: Vec<Passed> = names.into_iter().take(MAX_PASSES).map(named).collect();
            let listed = list.len() as u32;
            (list, Some(listed))
        }
        Passes::Files(files) => {
            let kept = files.into_iter().filter(|(_, n)| *n > 0).take(MAX_PASSES);
            let list: Vec<Passed> = kept
                .map(|(name, n)| Passed {
                    name,
                    count: Some(n),
                })
                .collect();
            let listed = list.iter().filter_map(|p| p.count).sum();
            (list, Some(listed))
        }
        Passes::WholeFiles(names) => (
            names.into_iter().take(MAX_PASSES).map(named).collect(),
            None,
        ),
    };
    match listed {
        // More listed than passed: something else in the output reads like it.
        Some(listed) if listed > passed || list.is_empty() => (label, Vec::new(), silent(tool)),
        Some(listed) => (label, list, more((passed - listed) as usize)),
        None if list.is_empty() => (label, list, silent(tool)),
        None => (
            label,
            list,
            format!("{} names the files where every test passed", tool.name()),
        ),
    }
}

fn silent(tool: Tool) -> String {
    format!("{} doesn't name the tests that passed", tool.name())
}

#[cfg(test)]
#[path = "testreport_tests.rs"]
mod tests;
