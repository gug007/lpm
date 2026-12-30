//! `lpm exec --on NAME[:PATH] [--with-changes [--bring PATH]…] [--last N | --json] --
//! COMMAND…` — run a command on a computer this one connects to. That computer
//! decides whether this one's agents may run commands there, and lpm asks the
//! person here before it runs. What it prints comes back as it prints it, and
//! `lpm exec` exits with its exit code; stopping `lpm exec` stops the command
//! there. With `--with-changes` the app sends this folder's code there first, and
//! copies `--bring` paths back. `--on any` takes the first free computer, which
//! may be this one (exec_here.rs), and `--parts` splits the command over them
//! (exec_parts.rs).

use crate::config::Ctx;
use crate::control;
use crate::error::RunError;
use crate::exec_output::{brought_lines, exit_code, final_code, Output};
use crate::statussock::{self, net::UnixStream};
use crate::util::print_json;
use crate::{exec_here, exec_parts};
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
        return Err(RunError::NotFound(
            "say what to run after --, e.g. lpm exec --on mini -- npm test".into(),
        ));
    }
    if line.contains('\0') {
        return Err(RunError::NotFound(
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

/// `--on any`: whichever computer is free first.
const ANY: &str = "any";
/// `--on here`: this computer, in turn with the runs other computers send it.
const HERE: &str = "here";
/// How it is called in what is said.
const THIS_ONE: &str = "this computer";

/// What goes with the command: the code here, and what to copy back.
pub struct Along<'a> {
    pub changes: bool,
    pub bring: &'a [String],
    /// The computer `--on any` tries first.
    pub prefer: Option<&'a str>,
    /// Split into this many, each on the first free computer (exec_parts.rs).
    pub parts: Option<u32>,
    /// Not again on another computer when the connection to one is lost.
    pub once: bool,
}

fn refuse(why: impl Into<String>) -> RunError {
    RunError::NotFound(why.into())
}

/// What can't go together. `spot` is [`ANY`] or [`HERE`] when it's one of them,
/// and `in_turn` whether this already runs in this computer's turn.
fn check(spot: Option<&str>, line: &str, along: &Along, in_turn: bool) -> Result<(), RunError> {
    if let Some(spot) = spot {
        if !along.changes {
            return Err(refuse(format!(
                "--on {spot} needs --with-changes: the command runs on a copy of the code here"
            )));
        }
        if in_turn {
            return Err(refuse(format!(
                "this already runs in this computer's turn, so --on {spot} would wait for itself. \
                 Run the command directly"
            )));
        }
    }
    if along.prefer.is_some() && spot != Some(ANY) {
        return Err(refuse(
            "--prefer goes with --on any; --on NAME always runs there",
        ));
    }
    if along.once && spot != Some(ANY) {
        return Err(refuse(
            "--once goes with --on any; nothing else runs a command twice",
        ));
    }
    if along.parts.is_some() {
        if spot.is_none() {
            return Err(refuse("--parts goes with --on any"));
        }
        if !line.contains("{part}") {
            return Err(refuse(
                "with --parts, say {part} where its number goes in the command, \
                 e.g. npm test -- --shard={part}/{parts}",
            ));
        }
    }
    Ok(())
}

/// Run the command on this computer, whose turn it is: what another computer's
/// reply would have said.
fn run_here(
    mut value: Value,
    mut conn: UnixStream,
    line: &str,
    brings: bool,
    output: &mut Output,
) -> Result<Value, RunError> {
    let text = |key: &str| value[key].as_str().unwrap_or_default().to_string();
    let (shell, cwd) = (text("shell"), text("cwd"));
    let shows = value["output"].as_u64().map(|bytes| bytes as usize);
    output.runs_on(THIS_ONE);
    if let Some(why) = value["said"].as_str() {
        output.say(why);
        if output.is_kept() {
            output.stderr.extend(format!("{why}\n").bytes());
        }
    }
    if value["setup"].is_object() {
        conn = exec_here::set_up(conn, &shell, &value["setup"], output, shows)?;
    }
    output.say(&format!("Running on this computer, in {cwd}"));
    let code = exec_here::run(&mut conn, &shell, Path::new(&cwd), line, output, shows)?;
    value["machine"] = json!(THIS_ONE);
    value["code"] = json!(code);
    let reply = statussock::read_reply(conn, |p| output.line(p));
    let reply = reply.map_err(RunError::Internal);
    value["brought"] = match reply.and_then(|(reply, _)| control::parse_json(&reply)) {
        Ok(reply) => {
            control::agent_ok(&reply, "the command was stopped")?;
            reply["brought"].clone()
        }
        // The command is over, so without anything to copy back nothing is lost.
        Err(_) if !brings => Value::Null,
        Err(e) => json!({ "files": 0, "replaced": 0, "error": e.message() }),
    };
    Ok(value)
}

/// Run `line`, as `request` asks the app for it with `verb`, to its end: what
/// the app said about it, with its exit code as `code`.
pub fn run_one(
    ctx: &Ctx,
    verb: &str,
    request: Value,
    line: &str,
    output: &mut Output,
) -> Result<Value, RunError> {
    let brings = request["bring"].as_array().is_some_and(|b| !b.is_empty());
    let (value, conn) = control::agent_open(ctx, verb, request, |p| output.line(p))?;
    output.denied = value["denied"] == true;
    control::agent_ok(&value, "the command failed to run")?;
    let mut value = if value["here"] == true {
        run_here(value, conn, line, brings, output)?
    } else {
        value
    };
    value["code"] = json!(final_code(exit_code(&value), &value["brought"]));
    Ok(value)
}

/// A finished run for `--json`.
pub fn as_json(value: &Value, output: &Output) -> Value {
    let text = |b: &[u8]| String::from_utf8_lossy(b).into_owned();
    let mut reply = json!({
        "ok": true,
        "machine": value["machine"],
        "cwd": value["cwd"],
        "code": value["code"],
        "stdout": text(&output.stdout),
        "stderr": text(&output.stderr),
    });
    if !value["brought"].is_null() {
        reply["brought"] = value["brought"].clone();
    }
    if value["here"] == true {
        reply["here"] = json!(true);
    }
    reply
}

pub fn run(
    ctx: &Ctx,
    on: &str,
    words: &[String],
    along: Along,
    last: Option<u32>,
    json: bool,
) -> Result<(), RunError> {
    let line = command_line(words)?;
    let spot = [ANY, HERE].into_iter().find(|s| on.eq_ignore_ascii_case(s));
    check(spot, &line, &along, exec_here::in_turn())?;
    let mut request = json!({ "on": spot.unwrap_or(on), "command": line });
    // Its own verb: an app from before it must refuse, not run the command on
    // whatever code is there.
    let verb = if along.changes {
        let cwd = std::env::current_dir().map_err(|e| refuse(e.to_string()))?;
        request["cwd"] = json!(cwd);
        request["bring"] = json!(along.bring);
        if let Some(prefer) = along.prefer {
            let here = prefer.eq_ignore_ascii_case(HERE);
            request["prefer"] = json!(if here { HERE } else { prefer });
        }
        if along.once {
            request["once"] = json!(true);
        }
        if spot.is_some() {
            "agent_exec_any"
        } else {
            "agent_exec_code"
        }
    } else {
        "agent_exec"
    };
    if let Some(parts) = along.parts {
        return exec_parts::run(ctx, verb, &request, &line, parts, json);
    }
    if last.is_some() {
        request["together"] = json!(true);
    }
    let mut output = match last {
        Some(lines) => Output::only_last(on, lines as usize),
        None => Output::new(on, json),
    };
    let ran = run_one(ctx, verb, request, &line, &mut output);
    output.print_last(&output.stdout, std::io::stdout());
    let value = ran?;
    if json {
        print_json(&as_json(&value, &output));
    } else if !value["brought"].is_null() {
        let _ = std::io::stdout().flush();
        for line in brought_lines(&value["brought"]) {
            eprintln!("{line}");
        }
    }
    let _ = std::io::stdout().flush();
    std::process::exit(exit_code(&value));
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
    fn options_that_need_another_one_say_so() {
        let along = |change: &dyn Fn(&mut Along)| {
            let mut along = Along {
                changes: true,
                bring: &[],
                prefer: None,
                parts: None,
                once: false,
            };
            change(&mut along);
            along
        };
        let ok = |spot, line, change: &dyn Fn(&mut Along)| {
            check(spot, line, &along(change), false).is_ok()
        };
        assert!(ok(Some(ANY), "x", &|_| {}));
        assert!(ok(None, "x", &|a| a.changes = false));
        assert!(!ok(Some(ANY), "x", &|a| a.changes = false));
        assert!(ok(Some(ANY), "x", &|a| a.prefer = Some("mini")));
        assert!(!ok(Some(HERE), "x", &|a| a.prefer = Some("mini")));
        assert!(ok(Some(ANY), "x", &|a| a.once = true));
        assert!(!ok(None, "x", &|a| a.once = true));
        let split = |a: &mut Along| a.parts = Some(4);
        assert!(ok(Some(ANY), "t {part}/{parts}", &split));
        assert!(ok(Some(HERE), "t {part}", &split));
        assert!(!ok(Some(ANY), "t {parts}", &split), "every one the same");
        assert!(!ok(None, "t {part}", &split));
        assert!(check(Some(ANY), "x", &along(&|_| {}), true).is_err());
        assert!(check(None, "x", &along(&|_| {}), true).is_ok());
    }
}
