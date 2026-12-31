//! The services `lpm wait` waits on whose command ended by itself. One that stays
//! that way isn't going to be ready, so the wait says which and stops there. Not
//! at once: a restart leaves its old exit on show for a moment. A service lpm
//! restarts on a crash is waited for as before.

use crate::near::quoted;
use crate::style::Style;
use crate::util::span;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::time::{Duration, Instant};

const SETTLED: Duration = Duration::from_secs(2);
/// A little over the longest lpm lets pass between two of its restarts
/// (autorestart.rs): a crash that stands for longer is one it gave up on.
const GIVEN_UP: Duration = Duration::from_secs(40);

/// How long a service has to stay ended before it is over for good. lpm restarts
/// one that failed, not one that finished or was told to end.
pub fn settled(restarts: bool, code: Option<i32>) -> Duration {
    let asked_to_end = [0, 129, 130, 143, -1_073_741_510];
    if restarts && code.is_some_and(|code| !asked_to_end.contains(&code)) {
        GIVEN_UP
    } else {
        SETTLED
    }
}

/// How much of what a service last wrote goes with the news that it crashed.
const LAST_LINES: i64 = 10;

#[derive(Clone, Debug, PartialEq)]
pub struct Exited {
    pub service: String,
    pub pane: String,
    pub code: i32,
    /// When the run that ended was started, in unix milliseconds; 0 when unknown.
    pub started: i64,
    pub restarts: bool,
}

/// A run that ended, and how long it was up when that is known.
#[derive(Clone, Copy)]
struct End {
    run: i64,
    since: Instant,
    up_ms: Option<i64>,
}

#[derive(Default)]
pub struct ExitWatch {
    ends: HashMap<String, End>,
    polled: bool,
}

impl ExitWatch {
    /// Takes one poll's exits; true once a service has stayed ended too long to be
    /// restarting.
    pub fn gave_up(&mut self, exited: &[Exited], now: Instant, now_ms: i64) -> bool {
        self.ends.retain(|service, end| {
            exited.iter().any(|e| e.service == *service && e.started == end.run)
        });
        let mut over = false;
        for e in exited {
            // One that was over before the wait began ended at a time unknown.
            let up_ms = (self.polled && e.started > 0).then_some(now_ms - e.started);
            let end = *self.ends.entry(e.service.clone()).or_insert(End {
                run: e.started,
                since: now,
                up_ms,
            });
            over |= now.duration_since(end.since) >= settled(e.restarts, Some(e.code));
        }
        self.polled = true;
        over
    }

    fn up_for(&self, service: &str) -> Option<i64> {
        self.ends.get(service)?.up_ms
    }
}

/// A service that crashed, with the last lines it wrote.
pub struct Crash<'a> {
    exited: &'a Exited,
    up_ms: Option<i64>,
    lines: Vec<String>,
}

pub fn crashes<'a>(exited: &'a [Exited], watch: &ExitWatch) -> Vec<Crash<'a>> {
    exited
        .iter()
        .map(|e| Crash {
            exited: e,
            up_ms: watch.up_for(&e.service),
            lines: last_lines(&crate::sessions::capture_pane(&e.pane, LAST_LINES + 1).unwrap_or_default()),
        })
        .collect()
}

fn last_lines(text: &str) -> Vec<String> {
    let mut lines: Vec<&str> = text.trim_end().lines().map(str::trim_end).collect();
    if lines.last().is_some_and(|line| is_shell_prompt(line)) {
        lines.pop();
    }
    let text = crate::logs::tail_lines(lines.join("\n").trim_end(), LAST_LINES);
    text.lines().map(String::from).collect()
}

/// A service's shell outlives it and draws its prompt under what it wrote.
fn is_shell_prompt(line: &str) -> bool {
    let line = line.trim();
    line == "%" || line.ends_with(" %") || line.ends_with(['$', '#', '❯', '➜', '›', '»', 'λ'])
}

/// Why `waiting_for` can't get ready, for each crash, with its last lines. `at` is
/// the project's flag, when the command that shows the rest needs one.
pub fn crash_text(s: &Style, crashes: &[Crash], waiting_for: &str, at: &str) -> String {
    let mut blocks = Vec::new();
    let mut rest = Vec::new();
    for crash in crashes {
        let service = &crash.exited.service;
        let after = match crash.up_ms {
            Some(ms) => format!(" after {}", span(ms)),
            None => String::new(),
        };
        let ended = if crash.exited.code == 0 { "ended" } else { "crashed" };
        let mut block = format!(
            "{service} {ended}{after} with exit code {}, so {waiting_for} can't get ready.",
            crash.exited.code
        );
        if !crash.lines.is_empty() {
            block.push_str(" Its last lines:");
            for line in &crash.lines {
                block.push_str(&format!("\n  {line}"));
            }
            rest.push(s.dim(&format!("All of it: lpm logs {}{at}", quoted(service))));
        }
        blocks.push(block);
    }
    blocks.extend(rest);
    blocks.join("\n")
}

pub fn crashes_json(crashes: &[Crash]) -> Value {
    crashes
        .iter()
        .map(|c| {
            json!({
                "service": c.exited.service,
                "exitCode": c.exited.code,
                "lines": c.lines,
            })
        })
        .collect()
}

/// `api exited with code 1`, for each, and where to read why.
pub fn said(exited: &[Exited], project: &str) -> Option<String> {
    let first = exited.first()?;
    let each: Vec<String> = exited
        .iter()
        .map(|e| format!("{} exited with code {}", e.service, e.code))
        .collect();
    Some(format!(
        "{}\nsee `lpm logs {} -p {project}`",
        each.join(", "),
        first.service
    ))
}

#[cfg(test)]
#[path = "wait_exit_tests.rs"]
mod tests;
