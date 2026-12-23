//! Reading lines of a tool's output: their text, a place in a file, a message.
use regex::Regex;
use std::sync::LazyLock;

const MESSAGE_LINES: usize = 24;
const MESSAGE_CHARS: usize = 2_000;

/// A line without its colours, as it ended up when a tool wrote over it.
pub(super) fn plain(raw: &str, max: usize) -> String {
    let text = crate::action_exec::strip_ansi_keeping(raw, |c| {
        !c.is_control() || matches!(c, '\t' | '\r')
    });
    let text = text.trim_end();
    let text = text.rsplit('\r').next().unwrap_or(text);
    match text.char_indices().nth(max) {
        Some((cut, _)) => text[..cut].to_string(),
        None => text.to_string(),
    }
}

/// "5 failed | 4 passed" or "3 failed, 1 error" as (count, word).
pub(super) fn counts(text: &str) -> Vec<(u32, &str)> {
    text.split(['|', ','])
        .filter_map(|part| {
            let (count, word) = part.trim().split_once(' ')?;
            Some((count.parse().ok()?, word.trim()))
        })
        .collect()
}

pub(super) fn count_of(counts: &[(u32, &str)], word: &str) -> u32 {
    counts
        .iter()
        .find(|(_, w)| *w == word)
        .map_or(0, |(count, _)| *count)
}

/// The one line `re` matches; more than one is two runs, or a test's own output.
pub(super) fn only<'a>(lines: &[&'a str], re: &Regex) -> Option<regex::Captures<'a>> {
    let mut found = lines.iter().filter_map(|line| re.captures(line));
    let first = found.next()?;
    found.next().is_none().then_some(first)
}

/// `path:12:3` or `path:12`, with whatever a stack trace puts around it.
pub(super) fn place(text: &str) -> Option<(String, u32)> {
    static PLACE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^(.*?[^:\s]):(\d+)(?::\d+)?$").unwrap());
    let text = text.trim();
    let text = match text.rsplit_once(" (") {
        Some((_, inner)) => inner.trim_end_matches(')'),
        None => text.trim_start_matches("async "),
    };
    let found = PLACE.captures(text)?;
    let path = found[1].trim_start_matches("file://");
    Some((path.replace('\\', "/"), found[2].parse().ok()?))
}

/// Whether a path is a library's or the tool's own rather than the project's.
pub(super) fn foreign(path: &str) -> bool {
    const LIBRARIES: [&str; 8] = [
        "node_modules/",
        "site-packages/",
        "dist-packages/",
        "/lib/python",
        "/rustc/",
        ".cargo/registry/",
        "/toolchains/",
        ".yarn/",
    ];
    let internal = ["node:", "<", "internal/", "webpack"];
    LIBRARIES.iter().any(|l| path.contains(l)) || internal.iter().any(|i| path.starts_with(i))
}

/// The first of the project's own places in a JavaScript stack trace.
pub(super) fn js_place<'a>(lines: impl Iterator<Item = &'a str>) -> Option<(String, u32)> {
    lines
        .filter_map(|line| line.trim_start().strip_prefix("at "))
        .filter_map(place)
        .find(|(path, _)| !foreign(path))
}

/// Whether a line is one of the code a tool shows around a failure.
pub(super) fn code_frame(line: &str) -> bool {
    static FRAME: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^\s*(?:> *)?\d+ ?\|(?: |$)").unwrap());
    FRAME.is_match(line)
}

/// Lines as a failure's message: moved to the margin, without blank ends, and
/// no longer than fits a list.
pub(super) fn message<'a>(lines: impl IntoIterator<Item = &'a str>) -> String {
    let mut lines: Vec<&str> = lines.into_iter().map(str::trim_end).collect();
    while lines.last().is_some_and(|l| l.is_empty()) {
        lines.pop();
    }
    let start = lines.iter().take_while(|l| l.is_empty()).count();
    let lines = &lines[start..];
    let margin = lines
        .iter()
        .filter(|l| !l.is_empty())
        .map(|l| l.len() - l.trim_start().len())
        .min()
        .unwrap_or(0);
    let mut out: Vec<&str> = Vec::new();
    for line in lines {
        let line = line.get(margin..).unwrap_or(line.trim_start());
        if line.is_empty() && out.last().is_some_and(|l| l.is_empty()) {
            continue;
        }
        out.push(line);
    }
    let cut = out.len() > MESSAGE_LINES;
    out.truncate(MESSAGE_LINES);
    let mut text = out.join("\n");
    let long = text.char_indices().nth(MESSAGE_CHARS).map(|(at, _)| at);
    if let Some(at) = long {
        text.truncate(at);
    }
    if cut || long.is_some() {
        text.push('…');
    }
    text
}

/// The ways a path inside `folder` may start: macOS names one folder two ways.
pub(super) fn spellings(folder: &str) -> Vec<String> {
    let real = std::fs::canonicalize(folder).ok();
    let real = real.as_ref().map(|p| p.to_string_lossy());
    [Some(folder), real.as_deref()]
        .into_iter()
        .flatten()
        .map(|folder| {
            let folder = folder.replace('\\', "/");
            let folder = folder.trim_start_matches("//?/").trim_end_matches('/');
            format!("{folder}/")
        })
        .filter(|folder| folder != "/")
        .collect()
}

/// `path` from the folder with these `spellings`, when it's inside.
pub(super) fn from_folder(path: &str, spellings: &[String]) -> String {
    spellings
        .iter()
        .find_map(|folder| path.strip_prefix(folder.as_str()))
        .unwrap_or(path)
        .to_string()
}

/// The lines after the one at `at`, up to the first that isn't `part` of it.
pub(super) fn body<'a>(
    lines: &[&'a str],
    at: Option<usize>,
    part: impl Fn(&str) -> bool,
) -> Vec<&'a str> {
    at.map_or(&[][..], |at| &lines[at + 1..])
        .iter()
        .copied()
        .take_while(|line| part(line))
        .collect()
}

/// `lines` cut where each of `starts` is, without what comes before the first.
pub(super) fn sections<'l, 'a>(
    lines: &'l [&'a str],
    starts: &'l [usize],
) -> impl Iterator<Item = &'l [&'a str]> {
    let ends = starts.iter().skip(1).copied().chain([lines.len()]);
    starts
        .iter()
        .zip(ends)
        .map(move |(start, end)| &lines[*start..end])
}

/// Titles under their groups, from an indented list of results.
#[derive(Default)]
pub(super) struct Tree {
    open: Vec<(usize, String)>,
}

impl Tree {
    pub(super) fn group(&mut self, indent: usize, title: &str) {
        self.close(indent);
        self.open.push((indent, title.to_string()));
    }

    pub(super) fn test(&mut self, indent: usize, title: &str) -> String {
        self.close(indent);
        let groups = self.open.iter().map(|(_, title)| title.as_str());
        groups.chain([title]).collect::<Vec<_>>().join(" › ")
    }

    pub(super) fn clear(&mut self) {
        self.open.clear();
    }

    fn close(&mut self, indent: usize) {
        while self.open.last().is_some_and(|(at, _)| *at >= indent) {
            self.open.pop();
        }
    }
}

pub(super) fn indent(line: &str) -> usize {
    line.len() - line.trim_start().len()
}

/// A test's title without the time it took.
pub(super) fn untimed(title: &str) -> &str {
    static TIME: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r" \(\d+(?:\.\d+)? ?(?:ms|s|m)\)$").unwrap());
    match TIME.find(title) {
        Some(time) => &title[..time.start()],
        None => title,
    }
}
