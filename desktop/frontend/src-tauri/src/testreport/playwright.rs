use super::{text, Failure, Found, Passes, Tool};
use regex::Regex;
use std::sync::LazyLock;

static RUNNING: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^Running \d+ tests? using \d+ workers?").unwrap());
static COUNT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^  (\d+) (failed|passed)(?: \([\d.]+m?s?[^)]*\))?$").unwrap());
static DETAIL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^  \d+\) (.+?)(?: ─+)?$").unwrap());
static PASSED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^  [✓√ok]+ +\d+ (.+)$").unwrap());
static TITLE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^(?:\[([^\]]+)\] › )?(\S.*?):(\d+):\d+ › (.+)$").unwrap());
static FRAME: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s+at (.+)$").unwrap());

struct Title {
    project: String,
    spec: String,
    line: u32,
    title: Vec<String>,
}

pub(super) fn read(lines: &[&str]) -> Option<Found> {
    text::only(lines, &RUNNING)?;
    let failed = count(lines, "failed")?;
    let passed = count(lines, "passed")?;
    if failed.is_none() && passed.is_none() {
        return None;
    }
    let listed: Vec<Title> = match failed {
        Some((at, _)) => lines[at + 1..]
            .iter()
            .map_while(|line| title(line.strip_prefix("    ")?))
            .collect(),
        None => Vec::new(),
    };
    let failed = failed.map_or(0, |(_, count)| count);
    if listed.len() != failed as usize {
        return None;
    }
    let passes: Vec<Title> = lines
        .iter()
        .filter_map(|line| PASSED.captures(line))
        .filter(|found| !found[1].contains(" (retry #"))
        .filter_map(|found| title(text::untimed(&found[1])))
        .collect();
    let mut projects: Vec<&str> = listed
        .iter()
        .chain(&passes)
        .map(|t| t.project.as_str())
        .collect();
    projects.sort_unstable();
    projects.dedup();
    let one_project = projects.len() < 2;
    let names = passes.iter().map(|t| t.name(one_project)).collect();
    let failures = listed
        .iter()
        .map(|title| failure(title, lines, one_project))
        .collect();
    Some(Found {
        tool: Tool::Playwright,
        failed,
        not_run: 0,
        passed: passed.map_or(0, |(_, count)| count),
        failures,
        passes: Passes::Tests(names),
    })
}

/// The summary's line for `word`: none is fine, and two are no summary.
fn count(lines: &[&str], word: &str) -> Option<Option<(usize, u32)>> {
    let mut found = lines.iter().enumerate().filter_map(|(at, line)| {
        let found = COUNT.captures(line)?;
        (&found[2] == word).then(|| found[1].parse().ok().map(|count| (at, count)))?
    });
    let first = found.next();
    found.next().is_none().then_some(first)
}

fn title(printed: &str) -> Option<Title> {
    let printed = printed.trim_end_matches('─').trim_end();
    let found = TITLE.captures(printed)?;
    Some(Title {
        project: found.get(1).map_or(String::new(), |p| p.as_str().into()),
        spec: found[2].replace('\\', "/"),
        line: found[3].parse().ok()?,
        title: found[4].split(" › ").map(str::to_string).collect(),
    })
}

impl Title {
    fn name(&self, one_project: bool) -> String {
        let name = self.title.join(" › ");
        match one_project || self.project.is_empty() {
            true => name,
            false => format!("{name} [{}]", self.project),
        }
    }

    fn same(&self, other: &Title) -> bool {
        self.project == other.project
            && self.spec == other.spec
            && self.line == other.line
            && self.title == other.title
    }
}

fn failure(test: &Title, lines: &[&str], one_project: bool) -> Failure {
    let detail = lines.iter().position(|line| {
        DETAIL
            .captures(line)
            .and_then(|found| title(&found[1]))
            .is_some_and(|t| t.same(test))
    });
    let body = text::body(lines, detail, |line| {
        line.is_empty() || line.starts_with("    ")
    });
    let error = body.iter().take_while(|line| {
        !text::code_frame(line) && !FRAME.is_match(line) && !line.starts_with("    Error Context:")
    });
    let place = body
        .iter()
        .filter_map(|line| FRAME.captures(line).and_then(|f| text::place(&f[1])))
        .find(|(path, _)| !text::foreign(path));
    let (file, line) = place.unwrap_or_else(|| (test.spec.clone(), test.line));
    Failure {
        name: test.name(one_project),
        file,
        line: Some(line),
        message: text::message(error.copied()),
        tag: "",
        spec: format!("{}:{}", test.spec, test.line),
        // Where it's run again, the project says what the title can't.
        title: vec![test.project.clone()],
    }
}
