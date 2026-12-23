//! The end of what each command in the menu (workruns.rs) printed, for the user to
//! read while it runs and, for the last ones to finish, after it. In memory only.
use crate::action_exec::plain_line;
use serde::Serialize;
use std::sync::{Mutex, MutexGuard};

/// As much of what a command printed as is shown.
pub(crate) const SHOWN: usize = 64 * 1024;
/// How many commands that are over it is kept for.
const OVER: usize = 20;

struct Printed {
    id: u64,
    project: String,
    bytes: Vec<u8>,
    /// The start of it is gone.
    cut: bool,
    ended: Option<Ended>,
    /// Read since [`add`] last asked to say that there is more.
    read: bool,
}

impl Printed {
    fn keep_end(&mut self) {
        let from = self.bytes.len().saturating_sub(SHOWN);
        self.bytes.drain(..from);
        self.cut |= from > 0;
    }
}

/// How a command went. Without a `code` it was stopped or cut off.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Ended {
    pub(crate) ran_ms: i64,
    pub(crate) code: Option<i64>,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Output {
    text: String,
    /// None while it runs.
    ended: Option<Ended>,
}

fn printed() -> MutexGuard<'static, Vec<Printed>> {
    static PRINTED: Mutex<Vec<Printed>> = Mutex::new(Vec::new());
    PRINTED.lock().unwrap_or_else(|e| e.into_inner())
}

/// Command `id` of `project` starts, or starts over on another computer.
pub(crate) fn begins(id: u64, project: &str) {
    let mut all = printed();
    if let Some(known) = all.iter_mut().find(|p| p.id == id) {
        known.bytes.clear();
        known.cut = false;
        return;
    }
    all.push(Printed {
        id,
        project: project.to_string(),
        bytes: Vec::new(),
        cut: false,
        ended: None,
        read: false,
    });
}

/// `id` printed `bytes`. Whether to say so: once for each time it was read, so
/// that a command nobody looks at costs nothing more.
pub(crate) fn add(id: u64, bytes: &[u8]) -> bool {
    let mut all = printed();
    let Some(known) = all.iter_mut().find(|p| p.id == id) else {
        return false;
    };
    known.bytes.extend_from_slice(bytes);
    if known.bytes.len() > 2 * SHOWN {
        known.keep_end();
    }
    std::mem::take(&mut known.read)
}

/// `id` is over. The last ones to end are kept, in that order.
pub(crate) fn ends(id: u64, how: Ended) {
    let mut all = printed();
    let Some(at) = all.iter().position(|p| p.id == id) else {
        return;
    };
    let mut known = all.remove(at);
    known.ended = Some(how);
    known.keep_end();
    known.bytes.shrink_to_fit();
    all.push(known);
    let over = all.iter().filter(|p| p.ended.is_some()).count();
    let mut gone = over.saturating_sub(OVER);
    all.retain(|p| {
        let goes = p.ended.is_some() && gone > 0;
        gone -= usize::from(goes);
        !goes
    });
}

pub(crate) fn is_kept(id: u64) -> bool {
    printed().iter().any(|p| p.id == id && !p.bytes.is_empty())
}

/// What command `id` of `project` printed so far. None once it isn't kept.
pub(crate) fn read(project: &str, id: u64) -> Option<Output> {
    let mut all = printed();
    let known = all
        .iter_mut()
        .find(|p| p.id == id && p.project == project)?;
    known.read = true;
    let ended = known.ended.clone();
    let from = known.bytes.len().saturating_sub(SHOWN);
    let cut = known.cut || from > 0;
    let mut end = &known.bytes[from..];
    if cut {
        let line = end.iter().position(|&b| b == b'\n').map_or(0, |i| i + 1);
        end = &end[line..];
    }
    let lines = String::from_utf8_lossy(end);
    let lines: Vec<String> = lines.split('\n').map(plain_line).collect();
    let text = lines.join("\n");
    Some(Output { text, ended })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text(project: &str, id: u64) -> String {
        read(project, id).unwrap().text
    }

    fn done() -> Ended {
        Ended {
            ran_ms: 5,
            code: Some(0),
        }
    }

    #[test]
    fn a_command_is_read_as_it_prints_and_only_by_its_project() {
        begins(1, "out-a");
        assert!(!add(1, b"one\n"), "nobody reads it");
        assert_eq!(read("out-b", 1), None);
        assert_eq!(text("out-a", 1), "one\n");
        assert!(add(1, b"two\n"), "it was read");
        assert!(!add(1, b"three\n"), "that was said already");
        assert_eq!(text("out-a", 1), "one\ntwo\nthree\n");
        begins(1, "out-a");
        assert_eq!(text("out-a", 1), "", "it starts over");
        assert!(!add(2, b"unknown"));
    }

    #[test]
    fn only_the_end_of_a_long_one_is_kept_in_whole_lines() {
        begins(3, "out-c");
        let line = format!("{}\n", "x".repeat(99));
        for _ in 0..SHOWN * 5 / 200 {
            add(3, line.as_bytes());
        }
        add(3, "last ✓".as_bytes());
        let kept = read("out-c", 3).unwrap();
        assert!(kept.text.len() <= SHOWN && kept.text.len() > SHOWN - 200);
        assert!(kept.text.starts_with(&line) && kept.text.ends_with("last ✓"));
    }

    #[test]
    fn colors_go_and_a_line_written_over_reads_as_it_was_last() {
        begins(4, "out-e");
        add(4, b"\x1b[32mok\x1b[0m a\r\n10%\r55%\r100%\nb\tc");
        assert_eq!(text("out-e", 4), "ok a\n100%\nb\tc");
    }

    #[test]
    fn the_last_ones_to_finish_can_still_be_read() {
        let first = 1_000;
        let last = first + OVER as u64;
        begins(999, "out-d");
        add(999, b"still runs");
        for id in first..=last {
            begins(id, "out-d");
            add(id, b"x");
            ends(id, done());
        }
        assert!(!is_kept(first) && is_kept(last) && is_kept(999));
        assert_eq!(read("out-d", 999).unwrap().ended, None);
        ends(999, done());
        assert_eq!(read("out-d", 999).unwrap().ended, Some(done()));
    }
}
