//! Where in a config file an error is: the line its path leads to, or the one of
//! the entry it belongs to when the value itself isn't there.

use crate::config_problem;
use crate::style::Style;
use crate::util::{cut, shorten_home};
use crate::yamlsplice::entries;
use serde::Serialize;
use serde_norway::Value;
use std::path::{Path, PathBuf};

/// Sections whose entries can come from another file the project reads.
const LAYERED: [&str; 5] = ["services", "actions", "terminals", "profiles", "jobs"];
/// The most of a line that is shown; `--json` has it whole.
const SHOWN: usize = 100;

#[derive(Serialize, Clone, Debug, PartialEq)]
pub(super) struct Place {
    /// None for a config that came on standard input.
    pub(super) file: Option<PathBuf>,
    pub(super) line: Option<usize>,
    pub(super) text: Option<String>,
}

/// A config file as it was read.
pub(super) struct Source {
    file: Option<PathBuf>,
    text: String,
    doc: Value,
}

impl Source {
    pub(super) fn new(file: Option<&Path>, text: &str) -> Self {
        Source {
            file: file.map(Path::to_path_buf),
            text: text.to_string(),
            doc: serde_norway::from_str(text).unwrap_or_default(),
        }
    }

    pub(super) fn read(file: &Path) -> Option<Self> {
        Some(Self::new(Some(file), &std::fs::read_to_string(file).ok()?))
    }

    fn at(&self, line: Option<usize>) -> Place {
        let text = line.and_then(|line| self.text.lines().nth(line - 1));
        Place {
            file: self.file.clone(),
            line,
            text: text.map(|text| text.trim().to_string()),
        }
    }

    /// The line of what `error` is about. None when this file doesn't have it.
    fn line_of(&self, error: &str) -> Option<usize> {
        let of_project = error
            .strip_prefix("project ")
            .and_then(|e| e.split_once(": "));
        let error = of_project.map_or(error, |(_, error)| error);
        let (path, reason) = error.split_once(": ").unwrap_or((error, ""));
        let Some(path) = path.strip_prefix("config.") else {
            return config_problem::placed(reason).0;
        };
        // Some checks run on what the files add up to, which has one name for each.
        let mut spelled = vec![path.to_string()];
        if let Some(named) = path.strip_prefix("actions.") {
            spelled.push(format!("terminals.{named}"));
        }
        if path.contains(".dependsOn") {
            spelled.push(path.replace(".dependsOn", ".depends_on"));
        }
        let found = spelled
            .iter()
            .map(|path| find(Some(&self.text), &self.doc, path))
            .max_by_key(|found| (found.whole, found.depth))?;
        let entry_of = path.split_once('.').map(|(section, _)| section);
        let layered = entry_of.is_some_and(|section| LAYERED.contains(&section));
        if !found.whole && found.depth < 2 && layered {
            return None;
        }
        Some(self.text[..found.at?].matches('\n').count() + 1)
    }
}

/// Where each of `errors` is: in the first of `sources`, the file they were found
/// in, or else in one of the others the project reads.
pub(super) fn places(errors: &[String], sources: &[Source]) -> Vec<Place> {
    let place = |error: &String| {
        let found = sources
            .iter()
            .find_map(|source| Some(source.at(Some(source.line_of(error)?))));
        found.or_else(|| Some(sources.first()?.at(None)))
    };
    errors.iter().filter_map(place).collect()
}

struct Found {
    /// The start of its line, or of the closest one that holds it.
    at: Option<usize>,
    /// How much of the path is there.
    depth: usize,
    whole: bool,
}

/// Follows `path`, such as `.services.web.port` or `[1].cmd`, through `value` and,
/// as far as it's written one entry to a line, through the `text` that holds it.
fn find(text: Option<&str>, value: &Value, path: &str) -> Found {
    let path = path.strip_prefix('.').unwrap_or(path);
    let none = |whole| Found {
        at: None,
        depth: 0,
        whole,
    };
    if path.is_empty() {
        return none(true);
    }
    inside(value, path)
        .into_iter()
        .map(|(index, child, rest)| {
            let part = text.and_then(|text| part(text, value, index));
            let inner = find(part.as_ref().map(|p| p.inner.as_str()), child, rest);
            Found {
                at: part.map(|p| inner.at.map_or(p.start, |at| p.inner_start + at)),
                depth: inner.depth + 1,
                whole: inner.whole,
            }
        })
        .max_by_key(|found| (found.whole, found.depth))
        .unwrap_or(none(false))
}

/// What `path` can start with in `value`, and the path left after it: more than one
/// when names with dots in them make it read two ways.
fn inside<'a>(value: &'a Value, path: &'a str) -> Vec<(usize, &'a Value, &'a str)> {
    match value {
        Value::Mapping(map) => map
            .iter()
            .enumerate()
            .filter_map(|(i, (key, value))| Some((i, value, path.strip_prefix(key.as_str()?)?)))
            .filter(|(_, _, rest)| rest.is_empty() || rest.starts_with(['.', '[']))
            .collect(),
        Value::Sequence(items) => path
            .strip_prefix('[')
            .and_then(|path| path.split_once(']'))
            .and_then(|(index, rest)| {
                let index = index.parse().ok()?;
                Some((index, items.get(index)?, rest))
            })
            .into_iter()
            .collect(),
        _ => Vec::new(),
    }
}

struct Part {
    start: usize,
    inner_start: usize,
    inner: String,
}

/// The entry of `value` at `index` in the `text` that holds it.
fn part(text: &str, value: &Value, index: usize) -> Option<Part> {
    match value {
        Value::Mapping(map) => {
            let (entries, _, _) = entries(text)?;
            if entries.len() != map.len() {
                return None;
            }
            let before: usize = entries[..index]
                .iter()
                .map(|e| e.lead.len() + e.body.len())
                .sum();
            let start = before + entries[index].lead.len();
            let body = entries[index].body;
            let first = body.find('\n').map_or(body.len(), |i| i + 1);
            Some(Part {
                start,
                inner_start: start + first,
                inner: body[first..].to_string(),
            })
        }
        Value::Sequence(items) => {
            let starts = items_of(text);
            if starts.len() != items.len() {
                return None;
            }
            let start = starts[index];
            let end = starts.get(index + 1).copied().unwrap_or(text.len());
            Some(Part {
                start,
                inner_start: start,
                inner: text[start..end].replacen('-', " ", 1),
            })
        }
        _ => None,
    }
}

/// Where the lines that start an item of the block sequence in `text` begin.
fn items_of(text: &str) -> Vec<usize> {
    let mut indent = None;
    let mut starts = Vec::new();
    let mut at = 0;
    for line in text.split_inclusive('\n') {
        let start = at;
        at += line.len();
        let bare = line.trim();
        if !(bare == "-" || bare.starts_with("- ")) {
            continue;
        }
        let depth = line.len() - line.trim_start_matches(' ').len();
        if *indent.get_or_insert(depth) == depth {
            starts.push(start);
        }
    }
    starts
}

/// The errors in the order of the file, each under its file and line with the text
/// of that line. Those of one line share it, and a blank line parts the lines.
pub(super) fn listing(s: &Style, errors: &[String], places: &[Place]) -> String {
    let own = places.first().map(|place| place.file.clone());
    let mut all: Vec<(&Place, &String)> = places.iter().zip(errors).collect();
    all.sort_by_key(|(place, _)| (Some(&place.file) != own.as_ref(), &place.file, place.line));
    let head = |place: &Place| {
        let file = place
            .file
            .as_ref()
            .map(|file| shorten_home(&file.to_string_lossy()));
        let line = place
            .line
            .map(|line| format!(":{line}"))
            .unwrap_or_default();
        format!("{}{line}", file.unwrap_or("stdin".into()))
    };
    let width = all
        .iter()
        .map(|(place, _)| head(place).chars().count())
        .max()
        .unwrap_or(0);
    let mut out = String::new();
    for group in all.chunk_by(|(a, _), (b, _)| a.file == b.file && a.line == b.line) {
        let place = group[0].0;
        let head = head(place);
        out.push_str(if out.is_empty() { "" } else { "\n" });
        out.push_str(&s.cyan(&head));
        if let Some(text) = place.text.as_deref().filter(|text| !text.is_empty()) {
            let gap = " ".repeat(width + 3 - head.chars().count());
            out.push_str(&format!("{gap}{}", s.bold(&cut(text, SHOWN))));
        }
        out.push('\n');
        for (_, error) in group {
            out.push_str(&format!("error: {error}\n"));
        }
    }
    out
}

#[cfg(test)]
#[path = "places_tests.rs"]
mod tests;
