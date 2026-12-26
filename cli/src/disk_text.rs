//! What `lpm disk` prints: the list, what goes, and how far it is.

use crate::disk::{Cleaned, Found, Group, Item};
use crate::style::Style;
use crate::util::relative;
use serde::Deserialize;
use serde_json::Value;
use std::collections::HashMap;
use std::io::IsTerminal;

/// Longer groups the user decides about say how many more there are.
const MOST_ROWS: usize = 5;
const LONGEST_NAME: usize = 40;

/// Sizes as the Disk space page says them, the way each system counts.
pub fn size(bytes: u64) -> String {
    let unit = if cfg!(windows) { 1024.0 } else { 1000.0 };
    let mut value = bytes as f64 / (unit * unit);
    let mut name = "MB";
    for bigger in ["GB", "TB"] {
        if value < unit * 0.9995 {
            break;
        }
        value /= unit;
        name = bigger;
    }
    let digits = if name == "MB" || value >= 99.95 { 0 } else { 1 };
    let number = format!("{value:.digits$}");
    format!("{} {name}", number.strip_suffix(".0").unwrap_or(&number))
}

fn total<'a>(items: impl Iterator<Item = &'a Item>) -> u64 {
    items.map(|item| item.bytes).sum()
}

/// Worded as the Disk space page has it.
fn full_when(days: u64) -> String {
    let when = match days {
        0 | 1 => "a day".to_string(),
        2..=13 => format!("{days} days"),
        _ => format!("{} weeks", (days + 3) / 7),
    };
    format!(", full in about {when} at this pace")
}

/// "Build files · web-app", or "Build files · web-app · core/target".
pub fn full_name(group: &Group, item: &Item) -> String {
    format!("{} · {}", group.name, item.title())
}

fn cut(name: &str) -> String {
    match name.chars().count() > LONGEST_NAME {
        true => name.chars().take(LONGEST_NAME - 1).chain(['…']).collect(),
        false => name.to_string(),
    }
}

fn row(s: &Style, item: &Item, mark: &str, width: usize, now_ms: i64) -> String {
    let used = item
        .used_at
        .map(|at| format!("used {}", relative(at * 1000, now_ms)));
    let about: Vec<&str> = [used.as_deref(), item.busy.as_deref(), item.note.as_deref()]
        .into_iter()
        .flatten()
        .collect();
    let line = format!(
        "    {mark} {:<width$}  {:>8}  {}  {}",
        cut(&item.title()),
        size(item.bytes),
        s.dim(&item.id),
        s.dim(&about.join(" · ")),
    );
    format!("{}\n", line.trim_end())
}

fn widest<'a>(items: impl Iterator<Item = &'a Item>) -> usize {
    items
        .map(|item| cut(&item.title()).chars().count())
        .max()
        .unwrap_or(0)
}

/// The items a group lists, and the ones it only counts.
fn shown(group: &Group) -> (&[Item], &[Item]) {
    let most = if group.safe { usize::MAX } else { MOST_ROWS };
    group.items.split_at(group.items.len().min(most))
}

fn group(s: &Style, group: &Group, width: usize, now_ms: i64) -> String {
    let (rows, rest) = shown(group);
    let mut out = format!("  {} · {}\n", group.name, size(group.bytes));
    for item in rows {
        let mark = if item.tick {
            s.green("✓")
        } else {
            " ".into()
        };
        out.push_str(&row(s, item, &mark, width, now_ms));
    }
    if !rest.is_empty() {
        let more = format!(
            "      and {} more, {}\n",
            rest.len(),
            size(total(rest.iter()))
        );
        out.push_str(&s.dim(&more));
    }
    out
}

pub fn list(s: &Style, found: &Found, now_ms: i64) -> String {
    let mut out = String::new();
    if let Some(space) = &found.space {
        let free = s.bold(&size(space.free));
        let full = space.full_in_days.map(full_when).unwrap_or_default();
        out.push_str(&format!("{free} free of {}{full}\n", size(space.total)));
    }
    let width = widest(found.groups.iter().flat_map(|group| shown(group).0));
    let (safe, yours): (Vec<_>, Vec<_>) = found.groups.iter().partition(|group| group.safe);
    let ticked = total(safe.iter().flat_map(|g| &g.items).filter(|item| item.tick));
    out.push_str(&format!("\n{}\n", s.bold("Safe to clean")));
    for own in &safe {
        out.push_str(&group(s, own, width, now_ms));
    }
    out.push_str(&match ticked {
        0 if safe.is_empty() => "  Nothing to clean here now.\n".to_string(),
        0 if safe.iter().flat_map(|g| &g.items).any(|item| item.unticked) => {
            "  None of it is ticked on the Disk space page, so `lpm disk clean` leaves it.\n"
                .to_string()
        }
        0 => "  It was used in the last day, so `lpm disk clean` leaves it.\n".to_string(),
        _ => format!(
            "  `lpm disk clean` frees {} (✓). It all comes back when it's needed.\n",
            size(ticked)
        ),
    });
    if !yours.is_empty() {
        out.push_str(&format!("\n{}\n", s.bold("You decide")));
        for own in yours {
            out.push_str(&group(s, own, width, now_ms));
        }
        out.push_str("  Pick these on the Disk space page in lpm.\n");
    }
    out.push_str(&left_alone(s, found));
    if !found.problems.is_empty() {
        out.push_str(&format!("\n{}\n", s.bold("Couldn't check")));
        for problem in &found.problems {
            out.push_str(&format!("  {}: {}\n", problem.name, problem.problem));
        }
    }
    out.trim_start().to_string()
}

/// One line for each reason, with everything it holds for.
fn left_alone(s: &Style, found: &Found) -> String {
    let mut reasons: Vec<(&str, Vec<&str>)> = Vec::new();
    for left in &found.left_alone {
        match reasons.iter_mut().find(|(why, _)| *why == left.why) {
            Some((_, names)) => names.push(&left.name),
            None => reasons.push((&left.why, vec![&left.name])),
        }
    }
    if reasons.is_empty() {
        return String::new();
    }
    let mut out = format!("\n{}\n", s.bold("Left alone"));
    for (why, names) in reasons {
        out.push_str(&format!("  {why}: {}\n", names.join(", ")));
    }
    out
}

/// What goes, before it does.
pub fn plan(s: &Style, picked: &[(&Group, &Item)], now_ms: i64) -> String {
    let width = widest(picked.iter().map(|(_, item)| *item));
    let mut out = String::new();
    for own in picked.chunk_by(|a, b| a.0.name == b.0.name) {
        out.push_str(&format!("  {}\n", own[0].0.name));
        for (_, item) in own {
            out.push_str(&row(s, item, " ", width, now_ms));
        }
    }
    let bytes = size(total(picked.iter().map(|(_, item)| *item)));
    out.push_str(&format!(
        "{} in all. It comes back when it's needed.\n",
        s.bold(&bytes)
    ));
    out
}

pub fn summary(done: &Value) -> String {
    let freed = size(done["freed"].as_u64().unwrap_or(0));
    match done["space"]["free"].as_u64() {
        Some(free) => format!("Freed {freed}. {} free now.", size(free)),
        None => format!("Freed {freed}."),
    }
}

fn result(cleaned: &Cleaned, name: &str) -> String {
    let mut out = format!("{name}: ");
    match (&cleaned.problem, cleaned.freed) {
        (Some(problem), 0) => out.push_str(&format!("not cleaned. {problem}")),
        (Some(problem), freed) => {
            out.push_str(&format!("freed {}, not all of it. {problem}", size(freed)))
        }
        (None, 0) => out.push_str("nothing left to clean"),
        (None, freed) => out.push_str(&format!("freed {}", size(freed))),
    }
    match cleaned.kept {
        0 => {}
        1 => out.push_str(" (kept 1 finished app)"),
        n => out.push_str(&format!(" (kept {n} finished apps)")),
    }
    out
}

/// How far it is: one line on stderr that keeps changing on a terminal, and only
/// that it started anywhere else. What each item freed goes to stdout for good.
pub struct Progress {
    quiet: bool,
    live: bool,
    shown: bool,
    /// What each item is called, by id.
    pub names: HashMap<String, String>,
}

impl Progress {
    pub fn new(quiet: bool) -> Self {
        Progress {
            quiet,
            live: std::io::stderr().is_terminal(),
            shown: false,
            names: HashMap::new(),
        }
    }

    pub fn starts(&mut self) {
        if !self.quiet {
            eprintln!("Checking what can go on this computer. It can take a few minutes…");
        }
    }

    pub fn step(&mut self, payload: &str) {
        if self.quiet {
            return;
        }
        let Ok(step) = serde_json::from_str::<Value>(payload) else {
            return;
        };
        if let Ok(cleaned) = Cleaned::deserialize(&step["cleaned"]) {
            self.clear();
            println!("{}", result(&cleaned, self.name(&cleaned.id)));
        } else if let Some(line) = self.now(&step).filter(|_| self.live) {
            self.shown = true;
            write_stderr(&format!("\r\x1b[K{line}"));
        }
    }

    fn now(&self, step: &Value) -> Option<String> {
        let what = match (step["checking"].as_str(), step["cleaning"].as_str()) {
            (Some(place), _) => format!("Checking {}", cut(place)),
            (_, Some(id)) => format!("Cleaning {}", cut(self.name(id))),
            _ => return None,
        };
        Some(format!("{what}… {} of {}", step["nth"], step["of"]))
    }

    fn name<'a>(&'a self, id: &'a str) -> &'a str {
        self.names.get(id).map_or(id, String::as_str)
    }

    pub fn clear(&mut self) {
        if std::mem::take(&mut self.shown) {
            write_stderr("\r\x1b[K");
        }
    }
}

fn write_stderr(text: &str) {
    crate::printing::write_to("stderr", std::io::stderr(), format_args!("{text}"));
}

#[cfg(test)]
#[path = "disk_text_tests.rs"]
mod tests;
