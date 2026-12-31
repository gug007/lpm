//! `lpm logs <service> -f`: the last lines, then each new one as it comes. A pane
//! is a screen with a history, not a stream, so what is new is what one look at
//! it has beyond the last.

use crate::config::ResolvedProject;
use crate::error::RunError;
use crate::logs::ended_text;
use crate::sessions::{self, Pane};
use crate::term;
use crate::wait_exit;
use std::io::{ErrorKind, Write};
use std::time::{Duration, Instant};

const LOOK_EVERY: Duration = Duration::from_millis(250);
/// As much history as is read each time: more lines than come between two looks.
const HISTORY: i64 = 1000;
/// How much of the end may be redrawn (a spinner, a progress bar) before it is
/// rather a screen that was cleared.
const REDRAWN: usize = 12;

pub fn run(
    project: &ResolvedProject,
    pane: &Pane,
    service: Option<&str>,
    restarts: bool,
    lines: i64,
    at: &str,
) -> Result<(), RunError> {
    let style = term::stderr_style();
    let name = service.unwrap_or("the pane");
    eprintln!(
        "{}",
        style.dim(&format!(
            "Following {name} in {}. Ctrl-C stops following; the service keeps running.",
            project.file_name
        ))
    );

    let mut screen = Screen::default();
    let mut first = true;
    let mut ended: Option<(i64, Instant)> = None;
    loop {
        let Some(now) = still_there(&project.session, pane, service) else {
            flush(&screen.rest());
            eprintln!("{}", style.dim(&format!("{name} was stopped.")));
            return Ok(());
        };
        // An unread pane is one being restarted: the next look has it.
        if let Some(text) = sessions::capture(&now.id, lines.max(HISTORY)) {
            let mut new = screen.look(&text);
            if first {
                new.drain(..new.len().saturating_sub(lines as usize));
                first = false;
            }
            if !flush(&new) {
                return Ok(());
            }
        }
        if now.ended && now.has_run() {
            let since = ended.filter(|(run, _)| *run == now.started);
            let (_, since) = *ended.insert(since.unwrap_or((now.started, Instant::now())));
            if since.elapsed() >= wait_exit::settled(restarts, now.code) {
                flush(&screen.rest());
                eprintln!("\n{}", ended_text(&style, name, now.code, at));
                return Ok(());
            }
        } else {
            ended = None;
        }
        std::thread::sleep(LOOK_EVERY);
    }
}

/// The pane as it is now. A restart may put the service in another one.
fn still_there(session: &str, pane: &Pane, service: Option<&str>) -> Option<Pane> {
    let named = |now: &Pane| match service {
        Some(service) if !pane.service.is_empty() => now.service == service,
        _ => now.id == pane.id,
    };
    sessions::list_panes_brief(session).into_iter().find(named)
}

/// Prints the lines. False once nobody reads them.
fn flush(lines: &[String]) -> bool {
    let mut out = std::io::stdout().lock();
    let printed = lines
        .iter()
        .try_for_each(|line| writeln!(out, "{line}"))
        .and_then(|()| out.flush());
    match printed {
        Err(e) if e.kind() != ErrorKind::BrokenPipe => panic!("failed printing to stdout: {e}"),
        printed => printed.is_ok(),
    }
}

/// What was on the pane at the last look.
#[derive(Default)]
struct Screen {
    seen: Vec<String>,
    /// How many of `seen` were printed. A last line may still be being written,
    /// so it waits until it stands still.
    printed: usize,
}

impl Screen {
    /// The lines to print after a look at `text`.
    fn look(&mut self, text: &str) -> Vec<String> {
        let now: Vec<String> = text
            .trim_end()
            .lines()
            .map(|line| line.trim_end().to_string())
            .collect();
        let (gone, same) = moved(&self.seen, &now);
        let steady = now == self.seen;
        let printed = self.printed.saturating_sub(gone).min(same);
        let upto = if steady {
            now.len()
        } else {
            now.len().saturating_sub(1).max(printed)
        };
        let new = now[printed..upto].to_vec();
        self.seen = now;
        self.printed = upto;
        new
    }

    /// The last line, when it was still waiting.
    fn rest(&mut self) -> Vec<String> {
        let rest = self.seen[self.printed..].to_vec();
        self.printed = self.seen.len();
        rest
    }
}

/// How `was` became `now`: how many of its first lines are gone, and how many of
/// the lines after them `now` still starts with. Zeros for a screen that was
/// cleared.
fn moved(was: &[String], now: &[String]) -> (usize, usize) {
    let mut best = (0, 0);
    for gone in 0..was.len() {
        let same = was[gone..]
            .iter()
            .zip(now)
            .take_while(|(was, now)| was == now)
            .count();
        if same > best.1 {
            best = (gone, same);
        }
        if gone + same == was.len() {
            break;
        }
    }
    let redrawn = was.len() - best.0 - best.1;
    if redrawn > REDRAWN {
        (was.len(), 0)
    } else {
        best
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Everything printed after looking at each screen in turn.
    fn follow(screens: &[&str]) -> Vec<String> {
        let mut screen = Screen::default();
        let mut out: Vec<String> = screens.iter().flat_map(|text| screen.look(text)).collect();
        out.extend(screen.rest());
        out
    }

    #[test]
    fn each_new_line_is_printed_once() {
        assert_eq!(
            follow(&["a\nb", "a\nb", "a\nb\nc", "a\nb\nc\nd\n\n", "a\nb\nc\nd"]),
            ["a", "b", "c", "d"]
        );
        assert_eq!(follow(&["", "", "a"]), ["a"]);
    }

    #[test]
    fn lines_that_repeat_are_each_printed() {
        assert_eq!(
            follow(&["ok\nok", "ok\nok", "ok\nok\nok", "ok\nok\nok\nok"]),
            ["ok"; 4]
        );
        assert_eq!(follow(&["a\n\nb", "a\n\nb\n\nb"]), ["a", "", "b", "", "b"]);
    }

    #[test]
    fn a_full_history_that_moves_on_loses_nothing() {
        let window = |from: usize| {
            (from..from + 40)
                .map(|n| format!("line {n}"))
                .collect::<Vec<_>>()
                .join("\n")
        };
        let looks: Vec<String> = [0, 0, 3, 10, 10, 31].map(window).into();
        let looks: Vec<&str> = looks.iter().map(String::as_str).collect();
        let want: Vec<String> = (0..71).map(|n| format!("line {n}")).collect();
        assert_eq!(follow(&looks), want);
    }

    #[test]
    fn a_line_still_being_written_waits_until_it_is_done() {
        assert_eq!(
            follow(&[
                "building 1%",
                "building 40%",
                "building 99%",
                "built\nready",
                "built\nready"
            ]),
            ["built", "ready"]
        );
        assert_eq!(
            follow(&["a\nCompiling", "a\nCompiling", "a\nCompiling done"]),
            ["a", "Compiling", "Compiling done"]
        );
    }

    #[test]
    fn a_cleared_screen_starts_over() {
        let old: Vec<String> = (0..30).map(|n| format!("old {n}")).collect();
        let old = format!("ready\n{}", old.join("\n"));
        let mut screen = Screen::default();
        screen.look(&old);
        screen.look(&old);
        assert_eq!(screen.look("ready\nnew"), ["ready"]);
        assert_eq!(screen.look("ready\nnew"), ["new"]);
    }
}
