//! `lpm exec --on NAME[:PATH] [--with-changes [--bring PATH]…] [--json] --
//! COMMAND…` — run a command on a computer this one connects to. That computer
//! decides whether this one's agents may run commands there, and lpm asks the
//! person here before it runs. What it prints comes back as it prints it, and
//! `lpm exec` exits with its exit code; stopping `lpm exec` stops the command
//! there. With `--with-changes` the app sends this folder's code there first, and
//! copies `--bring` paths back. `--on any` takes the first free computer, which
//! may be this one (exec_here.rs).

use crate::config::Ctx;
use crate::control;
use crate::error::RunError;
use crate::exec_here;
use crate::statussock::{self, net::UnixStream};
use crate::util::{files_count, print_json};
use serde_json::{json, Value};
use std::io::Write;
use std::path::Path;

/// `words` as one shell line for the other computer: a single word is that
/// line as written (it may hold `&&` or a pipe); several are each kept whole.
fn command_line(words: &[String]) -> Result<String, RunError> {
    let line = match words {
        [] => String::new(),
        [one] => one.clone(),
        many => many
            .iter()
            .map(|w| shell_word(w))
            .collect::<Vec<_>>()
            .join(" "),
    };
    if line.trim().is_empty() {
        return Err(RunError::Internal(
            "say what to run after --, e.g. lpm exec --on mini -- npm test".into(),
        ));
    }
    if line.contains('\0') {
        return Err(RunError::Internal(
            "the command can't hold a NUL byte".into(),
        ));
    }
    Ok(line)
}

fn shell_word(word: &str) -> String {
    let plain = !word.is_empty()
        && word
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "_@%+=:,./-".contains(c));
    if plain {
        word.to_string()
    } else {
        statussock::quote_arg(word)
    }
}

fn unhex(text: &str) -> Vec<u8> {
    let nibble = |c: u8| (c as char).to_digit(16).unwrap_or(0) as u8;
    text.as_bytes()
        .chunks_exact(2)
        .map(|pair| nibble(pair[0]) << 4 | nibble(pair[1]))
        .collect()
}

/// What the command prints, written out as it comes, or kept for `--json`.
struct Output {
    json: bool,
    /// The computer as typed, for what is said about it on stderr.
    on: String,
    /// Said once, however many lines say how far it is.
    sending: bool,
    bringing: bool,
    stdout: Vec<u8>,
    stderr: Vec<u8>,
}

impl Output {
    fn line(&mut self, payload: &str) {
        let (kind, rest) = payload.split_once(' ').unwrap_or((payload, ""));
        match kind {
            "waiting" if !self.json => {
                eprintln!("Waiting for you to allow the command in lpm…");
            }
            "sending" if !self.json && !self.sending => {
                self.sending = true;
                eprintln!("Sending this code to {}…", self.on);
            }
            "on" => self.on = String::from_utf8_lossy(&unhex(rest)).into_owned(),
            "alone" if !self.json => {
                eprintln!("No other computer can take this now, so it runs on this one.");
            }
            "busy" if !self.json => eprintln!("Waiting for a free computer…"),
            "queued" if !self.json => {
                let behind = String::from_utf8_lossy(&unhex(rest)).into_owned();
                eprintln!("Waiting for another run on {} to finish: {behind}", self.on);
            }
            "bringing" if !self.json && !self.bringing => {
                self.bringing = true;
                eprintln!("Bringing back the results…");
            }
            "out" if self.json => self.stdout.extend(unhex(rest)),
            "err" if self.json => self.stderr.extend(unhex(rest)),
            "out" => {
                let mut out = std::io::stdout().lock();
                let _ = out.write_all(&unhex(rest)).and_then(|_| out.flush());
            }
            "err" => {
                let _ = std::io::stderr().lock().write_all(&unhex(rest));
            }
            _ => {}
        }
    }
}

/// The exit code `lpm exec` passes on: the command's own, or 128 + the signal
/// that ended it, as a shell reports it.
fn exit_code(v: &Value) -> i32 {
    if let Some(code) = v.get("code").and_then(Value::as_i64) {
        return code as i32;
    }
    match v.get("signal").and_then(Value::as_i64) {
        Some(signal) => 128 + signal as i32,
        None => 1,
    }
}

/// What `--bring` did, a line for each thing worth knowing.
fn brought_lines(brought: &Value) -> Vec<String> {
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
fn final_code(code: i32, brought: &Value) -> i32 {
    if code == 0 && brought["error"].is_string() {
        1
    } else {
        code
    }
}

/// `--on any`: whichever computer is free first.
const ANY: &str = "any";
/// `--on here`: this computer, in turn with the runs other computers send it.
const HERE: &str = "here";

/// What goes with the command: the code here, and what to copy back.
pub struct Along<'a> {
    pub changes: bool,
    pub bring: &'a [String],
    /// The computer `--on any` tries first.
    pub prefer: Option<&'a str>,
}

/// Run the command on this computer, whose turn it is: what another computer's
/// reply would have said.
fn run_here(
    mut value: Value,
    mut conn: UnixStream,
    line: &str,
    output: &mut Output,
) -> Result<Value, RunError> {
    let text = |key: &str| value[key].as_str().unwrap_or_default().to_string();
    let (shell, cwd) = (text("shell"), text("cwd"));
    if !output.json {
        eprintln!("Running on this computer, in {cwd}");
    }
    let ran = exec_here::run(&mut conn, &shell, Path::new(&cwd), line, output.json)?;
    output.stdout = ran.stdout.into_bytes();
    output.stderr = ran.stderr.into_bytes();
    value["machine"] = json!("this computer");
    value["code"] = json!(ran.code);
    let reply = statussock::read_reply(conn, |p| output.line(p));
    value["brought"] = match reply.and_then(|(reply, _)| {
        serde_json::from_str::<Value>(&reply).map_err(|e| format!("unreadable reply: {e}"))
    }) {
        Ok(reply) => reply["brought"].clone(),
        Err(e) => json!({ "files": 0, "replaced": 0, "error": e }),
    };
    Ok(value)
}

pub fn run(
    ctx: &Ctx,
    on: &str,
    words: &[String],
    along: Along,
    as_json: bool,
) -> Result<(), RunError> {
    let line = command_line(words)?;
    let spot = [ANY, HERE].into_iter().find(|s| on.eq_ignore_ascii_case(s));
    if let Some(spot) = spot {
        if !along.changes {
            return Err(RunError::Internal(format!(
                "--on {spot} needs --with-changes: the command runs on a copy of the code here"
            )));
        }
        if exec_here::in_turn() {
            return Err(RunError::Internal(format!(
                "this already runs in this computer's turn, so --on {spot} would wait for itself. \
                 Run the command directly"
            )));
        }
    }
    if along.prefer.is_some() && spot != Some(ANY) {
        return Err(RunError::Internal(
            "--prefer goes with --on any; --on NAME always runs there".into(),
        ));
    }
    let mut request = json!({ "on": spot.unwrap_or(on), "command": line });
    // Its own verb: an app from before it must refuse, not run the command on
    // whatever code is there.
    let verb = if along.changes {
        let cwd = std::env::current_dir().map_err(|e| RunError::Internal(e.to_string()))?;
        request["cwd"] = json!(cwd);
        request["bring"] = json!(along.bring);
        if let Some(prefer) = along.prefer {
            let here = prefer.eq_ignore_ascii_case(HERE);
            request["prefer"] = json!(if here { HERE } else { prefer });
        }
        if spot.is_some() {
            "agent_exec_any"
        } else {
            "agent_exec_code"
        }
    } else {
        "agent_exec"
    };
    let mut output = Output {
        json: as_json,
        on: on.to_string(),
        sending: false,
        bringing: false,
        stdout: Vec::new(),
        stderr: Vec::new(),
    };
    let (value, conn) = control::agent_open(ctx, verb, request, |p| output.line(p))?;
    control::agent_ok(&value, "the command failed to run")?;
    let value = if value["here"] == true {
        run_here(value, conn, &line, &mut output)?
    } else {
        value
    };
    let brought = &value["brought"];
    let code = final_code(exit_code(&value), brought);
    if as_json {
        let text = |b: &[u8]| String::from_utf8_lossy(b).into_owned();
        let mut reply = json!({
            "ok": true,
            "machine": value["machine"],
            "cwd": value["cwd"],
            "code": code,
            "stdout": text(&output.stdout),
            "stderr": text(&output.stderr),
        });
        if !brought.is_null() {
            reply["brought"] = brought.clone();
        }
        if value["here"] == true {
            reply["here"] = json!(true);
        }
        print_json(&reply);
    } else if !brought.is_null() {
        let _ = std::io::stdout().flush();
        for line in brought_lines(brought) {
            eprintln!("{line}");
        }
    }
    let _ = std::io::stdout().flush();
    std::process::exit(code);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn words(list: &[&str]) -> Vec<String> {
        list.iter().map(|w| w.to_string()).collect()
    }

    #[test]
    fn one_word_is_the_line_as_written() {
        assert_eq!(
            command_line(&words(&["cd app && npm test | tail -5"])).unwrap(),
            "cd app && npm test | tail -5"
        );
    }

    #[test]
    fn several_words_each_stay_whole() {
        assert_eq!(
            command_line(&words(&["git", "commit", "-m", "fix the bug"])).unwrap(),
            "git commit -m 'fix the bug'"
        );
        assert_eq!(
            command_line(&words(&["ls", "-la", "~/Projects", "it's"])).unwrap(),
            "ls -la '~/Projects' 'it'\"'\"'s'"
        );
        assert_eq!(command_line(&words(&["echo", ""])).unwrap(), "echo ''");
    }

    #[test]
    fn nothing_to_run_is_an_error() {
        assert!(command_line(&[]).is_err());
        assert!(command_line(&words(&["  "])).is_err());
    }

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
    fn json_keeps_what_was_printed() {
        let mut out = Output {
            json: true,
            on: "mini".into(),
            sending: false,
            bringing: false,
            stdout: Vec::new(),
            stderr: Vec::new(),
        };
        out.line("waiting");
        out.line("out 68690a");
        out.line("err 6e6f");
        out.line("tick");
        assert_eq!(out.stdout, b"hi\n");
        assert_eq!(out.stderr, b"no");
    }
}
