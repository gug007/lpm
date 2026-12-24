//! `lpm exec --on any --parts N`: the command N times at once, with `{part}` and
//! `{parts}` in it for the numbers, each on the first free computer. Every part
//! is a run of its own to the app, which asks about them once; here they end in
//! one total: what passed, what failed, and where.

use crate::config::Ctx;
use crate::error::RunError;
use crate::exec::{as_json, run_one};
use crate::exec_output::{brought_lines, exit_code, lost, Output, ALONE, WAITING};
use crate::util::print_json;
use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::io::Write;
use std::sync::mpsc::channel;
use std::sync::Mutex;
use std::time::Duration;

/// How much of what a part that passed printed is shown.
const LAST_LINES: usize = 5;

/// How one part ended.
struct Part {
    number: u32,
    /// What the app said about it, or why it didn't run.
    ran: Result<Value, RunError>,
    output: Output,
    took: Duration,
}

impl Part {
    fn code(&self) -> i32 {
        self.ran.as_ref().map_or(1, exit_code)
    }

    fn passed(&self) -> bool {
        self.code() == 0
    }

    /// The line that says how it ended.
    fn line(&self, parts: u32) -> String {
        let name = format!("{}/{parts}", self.number);
        match &self.ran {
            Err(e) => format!("{name} didn't run: {}", e.message()),
            Ok(_) => {
                let how = match self.code() {
                    0 => "passed".to_string(),
                    code => format!("failed with exit code {code}"),
                };
                format!("{name} {how} on {}, {}", self.output.on, took(self.took))
            }
        }
    }

    fn json(&self) -> Value {
        let mut reply = match &self.ran {
            Ok(value) => as_json(value, &self.output),
            Err(e) => json!({ "ok": false, "error": e.message() }),
        };
        reply["part"] = json!(self.number);
        reply["seconds"] = json!(self.took.as_secs());
        reply
    }
}

fn took(time: Duration) -> String {
    let seconds = time.as_secs();
    match seconds / 60 {
        0 => format!("{seconds}s"),
        minutes => format!("{minutes}m {}s", seconds % 60),
    }
}

fn number(text: &str, part: u32, parts: u32) -> String {
    text.replace("{parts}", &parts.to_string())
        .replace("{part}", &part.to_string())
}

/// The exit code of all of them: the first failed one's.
fn total_code(parts: &[Part]) -> i32 {
    parts
        .iter()
        .find(|part| !part.passed())
        .map_or(0, Part::code)
}

fn total(parts: &[Part]) -> String {
    let count = parts.len();
    let failed: Vec<String> = parts
        .iter()
        .filter(|part| !part.passed())
        .map(|part| format!("{}/{count}", part.number))
        .collect();
    if failed.is_empty() {
        return format!("All {count} parts passed.");
    }
    format!(
        "{} of {count} parts passed. Failed: {}.",
        count - failed.len(),
        failed.join(", ")
    )
}

/// Why nothing ran, when that is so and it is the same for every part.
fn same_error(parts: &[Part]) -> Option<&RunError> {
    let errors: Vec<&RunError> = parts
        .iter()
        .map(|p| p.ran.as_ref().err())
        .collect::<Option<_>>()?;
    let first = *errors.first()?;
    let same = |e: &&RunError| e.message() == first.message();
    errors.iter().all(same).then_some(first)
}

/// What is said the same about every part, once.
fn say_once(payload: &str, part: &str) {
    static SAID: Mutex<BTreeSet<&str>> = Mutex::new(BTreeSet::new());
    let (kind, rest) = payload.split_once(' ').unwrap_or((payload, ""));
    let text = match kind {
        "waiting" => WAITING,
        "alone" => ALONE,
        "again" => {
            let name = crate::exec_output::unhex(rest);
            eprintln!("{part}: {}", lost(&String::from_utf8_lossy(&name)));
            return;
        }
        _ => return,
    };
    if SAID.lock().unwrap().insert(text) {
        eprintln!("{text}");
    }
}

/// The last of what a part printed. A command that ends in a pipe (`npm test |
/// tail`) exits as `tail` does, so a failure may show only here.
fn last_lines(output: &Output) -> String {
    let lines = |bytes: &[u8]| {
        let text = String::from_utf8_lossy(bytes);
        let printed = text.lines().rev().filter(|l| !l.trim().is_empty());
        let last: Vec<&str> = printed.take(LAST_LINES).collect();
        last.iter()
            .rev()
            .map(|line| format!("  {}\n", line.trim_end()))
            .collect::<String>()
    };
    let out = lines(&output.stdout);
    if out.is_empty() {
        return lines(&output.stderr);
    }
    out
}

/// Say how `part` ended, with all it printed when it failed and the end of that
/// when it passed.
fn report(part: &Part, parts: u32) {
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "{}", part.line(parts));
    let _ = if part.passed() {
        out.write_all(last_lines(&part.output).as_bytes())
    } else {
        out.write_all(&part.output.stdout)
    };
    let _ = out.flush();
    let mut err = std::io::stderr().lock();
    if !part.passed() {
        let _ = err.write_all(&part.output.stderr);
    }
    let brought = part.ran.as_ref().ok().map(|value| &value["brought"]);
    for line in brought
        .filter(|b| !b.is_null())
        .into_iter()
        .flat_map(brought_lines)
    {
        let _ = writeln!(err, "{}/{parts}: {line}", part.number);
    }
}

/// Run `line`, as `request` asks the app for it, `parts` times.
pub fn run(
    ctx: &Ctx,
    verb: &str,
    request: &Value,
    line: &str,
    parts: u32,
    json: bool,
) -> Result<(), RunError> {
    if !json {
        eprintln!("Running {parts} parts, each on the first free computer…");
    }
    let one = |part: u32| {
        let mut request = request.clone();
        request["part"] = json!(part);
        request["parts"] = json!(parts);
        let name = format!("{part}/{parts}");
        let mut output = Output::new("", true);
        if !json {
            output.also = Some(Box::new(move |payload| say_once(payload, &name)));
        }
        let ran = run_one(ctx, verb, request, &number(line, part, parts), &mut output);
        let took = output.since.map(|since| since.elapsed());
        Part {
            number: part,
            ran,
            output,
            took: took.unwrap_or_default(),
        }
    };
    let mut ended = std::thread::scope(|scope| {
        let (tx, rx) = channel();
        for part in 1..=parts {
            let (tx, one) = (tx.clone(), &one);
            scope.spawn(move || tx.send(one(part)));
        }
        drop(tx);
        rx.into_iter()
            .inspect(|part| {
                if let (true, Err(error)) = (part.output.denied, &part.ran) {
                    // A no is for all of it: going away stops what already runs.
                    eprintln!("lpm: {}", error.message());
                    std::process::exit(1);
                }
                if !json && part.ran.is_ok() {
                    report(part, parts);
                }
            })
            .collect::<Vec<_>>()
    });
    ended.sort_by_key(|part| part.number);
    if let Some(error) = same_error(&ended) {
        return Err(error.clone());
    }
    let code = total_code(&ended);
    if json {
        let passed = ended.iter().filter(|part| part.passed()).count();
        print_json(&json!({ "ok": true, "code": code, "passed": passed,
            "failed": ended.len() - passed,
            "parts": ended.iter().map(Part::json).collect::<Vec<_>>() }));
    } else {
        for part in ended.iter().filter(|part| part.ran.is_err()) {
            report(part, parts);
        }
        println!("{}", total(&ended));
    }
    let _ = std::io::stdout().flush();
    std::process::exit(code);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn part(number: u32, ran: Result<i32, &str>) -> Part {
        let mut output = Output::new("Studio", true);
        output.stdout = b"hi\n".to_vec();
        Part {
            number,
            ran: ran
                .map(|code| json!({ "ok": true, "machine": "Studio", "code": code }))
                .map_err(|e| RunError::Internal(e.into())),
            output,
            took: Duration::from_secs(72),
        }
    }

    #[test]
    fn every_part_gets_its_number() {
        assert_eq!(number("--shard={part}/{parts}", 3, 8), "--shard=3/8");
    }

    #[test]
    fn the_total_says_what_failed_and_takes_its_exit_code() {
        let good = [part(1, Ok(0)), part(2, Ok(0))];
        assert_eq!(total(&good), "All 2 parts passed.");
        assert_eq!(total_code(&good), 0);
        let bad = [
            part(1, Ok(0)),
            part(2, Ok(7)),
            part(3, Err("denied")),
            part(4, Ok(1)),
        ];
        assert_eq!(total(&bad), "1 of 4 parts passed. Failed: 2/4, 3/4, 4/4.");
        assert_eq!(total_code(&bad), 7);
    }

    #[test]
    fn each_part_says_how_and_where_it_ended() {
        assert_eq!(part(1, Ok(0)).line(4), "1/4 passed on Studio, 1m 12s");
        let failed = part(2, Ok(7)).line(4);
        assert_eq!(failed, "2/4 failed with exit code 7 on Studio, 1m 12s");
        let denied = part(3, Err("denied"));
        assert_eq!(denied.line(4), "3/4 didn't run: denied");
        assert_eq!(denied.json()["ok"], false);
        let json = part(2, Ok(7)).json();
        assert_eq!((&json["part"], &json["code"]), (&json!(2), &json!(7)));
        assert_eq!(json["stdout"], "hi\n");
        assert_eq!(json["seconds"], 72);
    }

    #[test]
    fn a_part_that_passed_shows_the_end_of_what_it_printed() {
        let mut output = Output::new("Studio", true);
        assert_eq!(last_lines(&output), "");
        output.stderr = b"warning\n".to_vec();
        assert_eq!(last_lines(&output), "  warning\n");
        output.stdout = b"1\n2\n3\n\n Test Files  1 failed\r\n5\n6\n\n".to_vec();
        assert_eq!(
            last_lines(&output),
            "  2\n  3\n   Test Files  1 failed\n  5\n  6\n"
        );
    }

    #[test]
    fn one_error_is_said_once_when_nothing_ran() {
        let all = [part(1, Err("denied")), part(2, Err("denied"))];
        assert_eq!(same_error(&all).map(RunError::message), Some("denied"));
        let some = [part(1, Err("denied")), part(2, Ok(0))];
        assert!(same_error(&some).is_none());
        let others = [part(1, Err("denied")), part(2, Err("lost"))];
        assert!(same_error(&others).is_none());
    }
}
