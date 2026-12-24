//! Claude Code's question about something its sandbox kept a command from: a host
//! (2.1.353), or a folder (2.1.354). It is drawn in the transcript under the
//! command's output, not over the message box, which still takes messages, so
//! nothing says the agent waits on it. It is answered with the chords its last row
//! names:
//!   ╭ Allow /srv/notes in the sandbox? Sandboxed commands
//!   │ could then read it
//!   ╰ ctrl+x o this session · ctrl+x d deny · Learn more
//! Once answered, its rows give way to what was decided. The twin of
//! src/agentDialogSandbox.ts.
use super::{re, wrap::join_wrapped, AgentDialog, AgentDialogOption};
use regex::Regex;
use std::sync::LazyLock;

static TOP: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*╭\s+(\S.*?)\s*$"));
static ROW: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*│\s+\S"));
static KEYS: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*╰\s+(\S.*?)\s*$"));
static CHORD: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)^ctrl\+([a-z]) ([a-z]) (\S.*)$"));
// What it asks, and what saying yes means.
static ASKS: LazyLock<Regex> = LazyLock::new(|| re(r"^(.+?\?)(?:\s+(\S.*))?$"));
const MAX_ROWS: usize = 8;

/// What the question whose keys are on the row `end` says, its rows joined back.
fn read_asked<S: AsRef<str>>(
    lines: &[S],
    end: usize,
    cols: usize,
) -> Option<(String, Option<String>)> {
    let line = |i: usize| lines[i].as_ref();
    let mut top = end.checked_sub(1)?;
    while top > 0 && end - top < MAX_ROWS && ROW.is_match(line(top)) {
        top -= 1;
    }
    let mut said = TOP.captures(line(top))?[1].to_string();
    for i in top + 1..end {
        join_wrapped(&mut said, line(i - 1), line(i), cols);
    }
    let asks = ASKS.captures(&said)?;
    Some((
        asks[1].to_string(),
        asks.get(2).map(|m| m.as_str().to_string()),
    ))
}

fn control(letter: &str) -> char {
    char::from(letter.as_bytes()[0].to_ascii_lowercase() - b'a' + 1)
}

/// The last such question still open on a screen `cols` wide, its chords as its options.
pub fn read_sandbox_ask<S: AsRef<str>>(lines: &[S], cols: usize) -> Option<AgentDialog> {
    let (keys, (question, means)) = (1..lines.len()).rev().find_map(|i| {
        let keys = KEYS.captures(lines[i].as_ref())?;
        Some((keys[1].to_string(), read_asked(lines, i, cols)?))
    })?;
    let options: Vec<AgentDialogOption> = keys
        .split(" · ")
        .filter_map(|part| CHORD.captures(part.trim()))
        .enumerate()
        .map(|(i, chord)| AgentDialogOption {
            key: (i + 1).to_string(),
            label: crate::agentapprove::capitalized(&chord[3]),
            press: Some(format!("{}{}", control(&chord[1]), &chord[2])),
            ..Default::default()
        })
        .collect();
    (options.len() > 1).then(|| AgentDialog {
        question,
        details: means.into_iter().collect(),
        options,
        aside: true,
        ..Default::default()
    })
}
