//! What `lpm exec` says: the command's own output as it comes or at the end, how
//! far the run is, and what came back with it.

use crate::util::files_count;
use serde_json::Value;
use std::io::Write;
use std::time::Instant;

pub const WAITING: &str = "Waiting for you to allow the command in lpm…";
pub const ALONE: &str =
    "Only this computer can take it now. Another one that connects meanwhile joins in.";

pub fn lost(computer: &str) -> String {
    format!("The connection to {computer} was lost, so the command starts over on a free computer.")
}

pub fn unhex(text: &str) -> Vec<u8> {
    let nibble = |c: u8| (c as char).to_digit(16).unwrap_or(0) as u8;
    text.as_bytes()
        .chunks_exact(2)
        .map(|pair| nibble(pair[0]) << 4 | nibble(pair[1]))
        .collect()
}

/// What the command prints, written out as it comes, or kept for `--json` and
/// for the total of a command split into parts.
pub struct Output {
    kept: bool,
    /// Only this many of the last lines are printed, once the command has ended.
    /// Both streams are kept in `stdout` then, in the order they came.
    last: Option<usize>,
    /// What the setup script printed, shown only when it failed.
    setup: Vec<u8>,
    /// The computer as typed, then as it is called, for what is said about it.
    pub on: String,
    /// The user said no to it.
    pub denied: bool,
    /// Since when it has run there.
    pub since: Option<Instant>,
    /// Said once, however many lines say how far it is.
    sending: bool,
    bringing: bool,
    pub stdout: Vec<u8>,
    pub stderr: Vec<u8>,
    /// Told everything the app says about the run while its output is kept.
    pub also: Option<Box<dyn Fn(&str) + Send>>,
}

impl Output {
    pub fn new(on: &str, kept: bool) -> Self {
        Output {
            kept,
            last: None,
            setup: Vec::new(),
            on: on.to_string(),
            denied: false,
            since: None,
            sending: false,
            bringing: false,
            stdout: Vec::new(),
            stderr: Vec::new(),
            also: None,
        }
    }

    pub fn only_last(on: &str, lines: usize) -> Self {
        Output {
            last: Some(lines),
            ..Output::new(on, true)
        }
    }

    pub fn is_kept(&self) -> bool {
        self.kept
    }

    pub fn is_only_last(&self) -> bool {
        self.last.is_some()
    }

    /// Something about the run itself, beside what the command prints.
    pub fn say(&self, text: &str) {
        if !self.kept || self.is_only_last() {
            eprintln!("{text}");
        }
    }

    /// Print the last lines of `printed`, when that is all that is wanted, and
    /// say how much was left out.
    pub fn print_last(&self, printed: &[u8], mut to: impl Write) {
        let Some(lines) = self.last else {
            return;
        };
        let (end, all) = last_lines(printed, lines);
        if all > lines {
            self.say(&format!("The last {lines} of {all} lines:"));
        }
        let _ = to.write_all(end).and_then(|_| to.flush());
    }

    /// It runs on `computer` from now on.
    pub fn runs_on(&mut self, computer: &str) {
        self.on = computer.to_string();
        self.since = Some(Instant::now());
    }

    pub fn line(&mut self, payload: &str) {
        if let Some(also) = &self.also {
            also(payload);
        }
        let (kind, rest) = payload.split_once(' ').unwrap_or((payload, ""));
        let text = || String::from_utf8_lossy(&unhex(rest)).into_owned();
        match kind {
            "waiting" => self.say(WAITING),
            "sending" if !self.sending => {
                self.sending = true;
                self.say(&format!("Sending this code to {}…", self.on));
            }
            "on" => self.runs_on(&text()),
            "again" => {
                self.sending = false;
                self.stdout.clear();
                self.stderr.clear();
                self.setup.clear();
                self.say(&lost(&text()));
            }
            "alone" => self.say(ALONE),
            "busy" => self.say("Waiting for a free computer…"),
            "queued" => self.say(&format!(
                "Waiting for another run on {} to finish: {}",
                self.on,
                text()
            )),
            "bringing" if !self.bringing => {
                self.bringing = true;
                self.say("Bringing back the results…");
            }
            "out" if self.kept => self.stdout.extend(unhex(rest)),
            "setup" if self.is_only_last() => self.setup.extend(unhex(rest)),
            // After the setup script printed something, lpm's word is that it failed.
            "note" if self.is_only_last() => {
                let mut setup = std::mem::take(&mut self.setup);
                if setup.last().is_some_and(|&end| end != b'\n') {
                    setup.push(b'\n');
                }
                self.print_last(&setup, std::io::stderr());
                let _ = std::io::stderr().lock().write_all(&unhex(rest));
            }
            "err" if self.is_only_last() => self.stdout.extend(unhex(rest)),
            "err" | "setup" | "note" if self.kept => self.stderr.extend(unhex(rest)),
            "out" => {
                let mut out = std::io::stdout().lock();
                let _ = out.write_all(&unhex(rest)).and_then(|_| out.flush());
            }
            "err" | "setup" | "note" => {
                let _ = std::io::stderr().lock().write_all(&unhex(rest));
            }
            _ => {}
        }
    }
}

/// The last `lines` lines of `printed`, as `tail` takes them, and how many it has.
fn last_lines(printed: &[u8], lines: usize) -> (&[u8], usize) {
    let body = printed.strip_suffix(b"\n").unwrap_or(printed);
    if body.is_empty() {
        return (printed, 0);
    }
    let breaks: Vec<usize> = (0..body.len()).filter(|&i| body[i] == b'\n').collect();
    let start = match breaks.len().checked_sub(lines) {
        Some(before) => breaks[before] + 1,
        None => 0,
    };
    (&printed[start..], breaks.len() + 1)
}

/// The exit code `lpm exec` passes on: the command's own, or 128 + the signal
/// that ended it, as a shell reports it.
pub fn exit_code(v: &Value) -> i32 {
    if let Some(code) = v.get("code").and_then(Value::as_i64) {
        return code as i32;
    }
    match v.get("signal").and_then(Value::as_i64) {
        Some(signal) => 128 + signal as i32,
        None => 1,
    }
}

/// What `--bring` did, a line for each thing worth knowing.
pub fn brought_lines(brought: &Value) -> Vec<String> {
    let mut lines = Vec::new();
    let names = |key: &str| {
        brought[key]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .collect::<Vec<_>>()
    };
    let files = brought["files"].as_u64().unwrap_or(0);
    let (missing, kept) = (names("missing"), names("changedHere"));
    if files > 0 {
        let replaced = match brought["replaced"].as_u64().unwrap_or(0) {
            0 => String::new(),
            n => format!(", {n} replaced"),
        };
        lines.push(format!("Brought back {}{replaced}.", files_count(files)));
    }
    if !missing.is_empty() {
        lines.push(format!(
            "Nothing there to bring back: {}",
            missing.join(", ")
        ));
    }
    if !kept.is_empty() {
        let more = brought["changedHereCount"]
            .as_u64()
            .unwrap_or(0)
            .saturating_sub(kept.len() as u64);
        let more = if more > 0 {
            format!(" and {more} more")
        } else {
            String::new()
        };
        lines.push(format!(
            "Left alone, since it changed here too: {}{more}",
            kept.join(", ")
        ));
    }
    if let Some(e) = brought["error"].as_str() {
        lines.push(format!("Couldn't bring back everything: {e}"));
    } else if lines.is_empty() {
        lines.push("Nothing new there to bring back.".into());
    }
    lines
}

/// A command that worked but whose results didn't all come back still failed.
pub fn final_code(code: i32, brought: &Value) -> i32 {
    if code == 0 && brought["error"].is_string() {
        1
    } else {
        code
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_exit_code_is_the_commands_own() {
        assert_eq!(exit_code(&json!({ "code": 3 })), 3);
        assert_eq!(exit_code(&json!({ "code": 0 })), 0);
        assert_eq!(exit_code(&json!({ "code": null, "signal": 15 })), 143);
        assert_eq!(exit_code(&json!({})), 1);
    }

    #[test]
    fn what_came_back_is_said_in_a_line_each() {
        let lines = brought_lines(&json!({ "files": 12, "replaced": 2, "missing": ["b"],
            "changedHere": ["c"], "changedHereCount": 4, "error": null }));
        assert_eq!(
            lines,
            [
                "Brought back 12 files, 2 replaced.",
                "Nothing there to bring back: b",
                "Left alone, since it changed here too: c and 3 more",
            ]
        );
        let none = brought_lines(&json!({ "files": 0, "replaced": 0, "missing": [] }));
        assert_eq!(none, ["Nothing new there to bring back."]);
        let failed = brought_lines(&json!({ "files": 0, "error": "the disk is full" }));
        assert_eq!(failed, ["Couldn't bring back everything: the disk is full"]);
    }

    #[test]
    fn results_that_did_not_come_back_fail_a_command_that_worked() {
        let failed = json!({ "error": "the disk is full" });
        assert_eq!(final_code(0, &failed), 1);
        assert_eq!(final_code(3, &failed), 3);
        assert_eq!(final_code(0, &json!({ "files": 2, "error": null })), 0);
        assert_eq!(final_code(0, &Value::Null), 0);
    }

    #[test]
    fn printed_bytes_come_back_from_hex() {
        assert_eq!(unhex("610aff"), b"a\n\xff");
        assert_eq!(unhex(""), b"");
    }

    #[test]
    fn only_the_last_lines_are_shown_as_tail_would() {
        let end = |printed: &'static str, lines| {
            let (end, all) = last_lines(printed.as_bytes(), lines);
            (std::str::from_utf8(end).unwrap(), all)
        };
        assert_eq!(end("1\n2\n3\n", 2), ("2\n3\n", 3));
        assert_eq!(end("1\n2\n3", 2), ("2\n3", 3));
        assert_eq!(end("1\n2\n", 2), ("1\n2\n", 2));
        assert_eq!(end("1\n", 5), ("1\n", 1));
        assert_eq!(end("1\n\n\n", 1), ("\n", 3));
        assert_eq!(end("", 3), ("", 0));
    }

    #[test]
    fn the_last_lines_take_both_streams_in_the_order_they_came() {
        let mut out = Output::only_last("mini", 2);
        out.line("out 610a");
        out.line("err 620a");
        out.line("out 630a");
        assert!(out.stderr.is_empty());
        let mut shown = Vec::new();
        out.print_last(&out.stdout, &mut shown);
        assert_eq!(shown, b"b\nc\n");
        let mut all = Vec::new();
        Output::new("mini", true).print_last(b"a\n", &mut all);
        assert!(all.is_empty(), "nothing asked for them");
    }

    #[test]
    fn the_last_lines_are_the_commands_not_the_setup_scripts() {
        let mut out = Output::only_last("mini", 2);
        out.line("note 7365740a");
        out.line("setup 610a");
        assert_eq!(out.setup, b"a\n");
        out.line("note 6661696c65640a");
        assert!(out.setup.is_empty(), "shown with the word that it failed");
        out.line("out 620a");
        assert_eq!(out.stdout, b"b\n");
        let mut kept = Output::new("mini", true);
        kept.line("setup 610a");
        kept.line("note 620a");
        assert_eq!(kept.stderr, b"a\nb\n");
    }

    #[test]
    fn json_keeps_what_was_printed() {
        let mut out = Output::new("mini", true);
        out.line("waiting");
        out.line("out 68690a");
        out.line("err 6e6f");
        out.line("tick");
        assert_eq!(out.stdout, b"hi\n");
        assert_eq!(out.stderr, b"no");
        assert!(out.since.is_none());
        out.line("on 53747564696f");
        assert_eq!(out.on, "Studio");
        assert!(out.since.is_some());
        out.line("again 53747564696f");
        assert!(
            out.stdout.is_empty() && out.stderr.is_empty(),
            "it starts over"
        );
    }
}
